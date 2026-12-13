import {
  EMBEDDING_CONFIG,
  normalize,
  terms,
  escapeHtml,
  highlightExact,
  highlightPassage,
  getMatchContext,
  groupBySection,
  keywordMatchesForQuery,
  rankHybridResults,
  normalizePageUrl,
  computeSiteTopSemanticScore,
  rankCurrentPagePassages,
} from "../utils/search.js";
import { decodeBase64UnitVectors } from "../utils/search-content.js";

const form = document.getElementById("search-form");

if (form) {
  const pages = JSON.parse(form.dataset.searchIndex || "[]");
  const searchEndpoint = form.dataset.searchEndpoint || "search-index.json";
  const input = document.getElementById("search-input");
  const button = form.querySelector("button");
  const popover = document.getElementById("search-popover");
  const meta = document.getElementById("search-meta");
  const results = document.getElementById("search-results");
  const empty = document.getElementById("search-empty");

  const DEFAULT_PROMPT = "Semantic & keyword search — current page prioritized";
  const DEBOUNCE_MS = 220;
  const MAX_QUERY_CACHE = 64;

  let indexPromise = null;
  let indexReady = false;
  let worker = null;
  let workerBroken = false;
  let nextWorkerMsgId = 1;
  let latestSearchToken = 0;
  let debounceTimer = null;
  let activeResultIndex = -1;
  let liveDomTargets = null;
  let activeHighlightedEl = null;
  let highlightClearTimer = null;

  const pendingWorkerRequests = new Map();
  const queryVectorCache = new Map();

  const getCurrentPageUrl = () => normalizePageUrl(window.location.pathname);
  const getCurrentPage = () => {
    const currentUrl = getCurrentPageUrl();
    return pages.find((page) => normalizePageUrl(page.url) === currentUrl) || null;
  };

  const formatDate = (value) =>
    new Date(value).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  function setPopoverOpen(open) {
    popover.hidden = !open;
    input.setAttribute("aria-expanded", open ? "true" : "false");
    if (!open) {
      activeResultIndex = -1;
      updateActiveResultHighlight();
    }
  }

  function setMetaStatus(text, isLoading = false) {
    meta.textContent = text;
    meta.classList.toggle("is-loading", isLoading);
  }

  // Scans <main> once so 0ms keystroke searches immediately rank passages on the active page
  // and click/Enter jumps resolve the exact live DOM element even without an explicit #id.
  function ensureLiveDomPassages() {
    if (liveDomTargets) return liveDomTargets;
    const main = document.querySelector("main");
    if (!main) {
      liveDomTargets = [];
      return liveDomTargets;
    }

    const targets = [];
    const cardSelector = ".entry, .project-card, .activity-card, .abstract-quote";

    const nearestHeadingFor = (element) => {
      const role = element.querySelector?.(".entry-role")?.textContent?.trim() || "";
      const org = element.querySelector?.(".entry-org")?.textContent?.replace(/^[·•–—-]\s*/, "").trim() || "";
      if (role) return org ? `${role} · ${org}` : role;

      const cardTitle =
        element.querySelector?.(".project-title, .activity-title, .abstract-label")?.textContent?.trim() || "";
      if (cardTitle) return cardTitle.replace(/\s+/g, " ");

      const sectionContainer = element.closest(".subsection, section, .post-body, main");
      const headingEl = sectionContainer?.querySelector("h2, h3, h1") || main.querySelector("h1");
      return headingEl ? headingEl.textContent.replace(/\s+/g, " ").trim() : "";
    };

    const nearestAnchorFor = (element) => {
      const withId = element.closest("[id]");
      if (withId && main.contains(withId) && withId.id) {
        return `#${withId.id}`;
      }
      const prevHeadingWithId = element.querySelector?.("h1[id], h2[id], h3[id]");
      if (prevHeadingWithId?.id) {
        return `#${prevHeadingWithId.id}`;
      }
      return "";
    };

    // Walk headings + paragraphs/lists in document order so Markdown essays track active h2/h3 headings accurately
    let runningHeading = main.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim() || "";
    let runningAnchor = "";

    const walkerElements = main.querySelectorAll(
      "h1, h2, h3, .entry, .project-card, .activity-card, .abstract-quote, p, li, dd, blockquote"
    );

    for (const el of walkerElements) {
      const tag = el.tagName.toUpperCase();
      if (tag === "H1" || tag === "H2" || tag === "H3") {
        runningHeading = el.textContent.replace(/\s+/g, " ").trim();
        const sectionWithId = el.closest("[id]");
        runningAnchor = el.id
          ? `#${el.id}`
          : sectionWithId && main.contains(sectionWithId)
            ? `#${sectionWithId.id}`
            : "";
        continue;
      }

      const isCard = el.matches(cardSelector);
      if (!isCard && el.closest(cardSelector)) {
        // Already covered by its parent card block, but also register fine-grained <li>/<p> for pinpoint scroll targets
        const text = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (text.length >= 16) {
          targets.push({
            element: el,
            text,
            normText: normalize(text).replace(/\s+/g, " ").trim(),
            tokens: new Set(terms(text)),
            heading: nearestHeadingFor(el.closest(cardSelector)) || runningHeading,
            anchor: nearestAnchorFor(el) || runningAnchor,
            isLeafWithinCard: true,
          });
        }
        continue;
      }

      if (el.classList.contains("back-link")) continue;
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length < 16) continue;

      const heading = isCard ? nearestHeadingFor(el) || runningHeading : runningHeading;
      const anchor = nearestAnchorFor(el) || runningAnchor;

      targets.push({
        element: el,
        text,
        normText: normalize(text).replace(/\s+/g, " ").trim(),
        tokens: new Set(terms(text)),
        heading,
        anchor,
        isLeafWithinCard: false,
      });
    }

    liveDomTargets = targets;
    const currentPage = getCurrentPage();
    if (currentPage && (!currentPage.chunks || !currentPage.chunks.length)) {
      currentPage.livePassages = targets
        .filter((item) => !item.isLeafWithinCard)
        .map((item) => ({
          text: item.text,
          heading: item.heading,
          anchor: item.anchor,
          isMetadata: false,
        }));
    }

    return liveDomTargets;
  }

  function jumpToCurrentPagePassage(card) {
    const targetAnchor = card.dataset.targetAnchor || "";
    const targetHeading = card.dataset.targetHeading || "";
    const targetText = card.dataset.targetText || "";

    const targets = ensureLiveDomPassages();
    const normTarget = normalize(targetText).replace(/\s+/g, " ").trim();
    const targetPrefix = normTarget.slice(0, 64);
    const targetTokens = terms(targetText);
    const normHeading = normalize(targetHeading).replace(/\s+/g, " ").trim();

    let bestElement = null;
    let bestScore = 0;

    for (const candidate of targets) {
      let score = 0;
      if (targetPrefix.length >= 16 && candidate.normText.includes(targetPrefix)) {
        score += 20;
      } else if (candidate.normText.length >= 20 && normTarget.includes(candidate.normText)) {
        score += 16;
      }

      if (targetTokens.length > 0) {
        let overlap = 0;
        for (const token of targetTokens) {
          if (candidate.tokens.has(token)) overlap += 1;
        }
        const coverage = overlap / targetTokens.length;
        score += coverage * 12;
      }

      if (targetAnchor && candidate.anchor === targetAnchor) score += 3;
      if (normHeading && normalize(candidate.heading).replace(/\s+/g, " ").trim() === normHeading) {
        score += 3;
      }
      // Prefer tighter leaf elements (e.g. the specific <li> bullet) when tie-breaking against a multi-bullet .entry
      if (candidate.isLeafWithinCard && score >= 10) score += 1.5;

      if (score > bestScore) {
        bestScore = score;
        bestElement = candidate.element;
      }
    }

    if ((!bestElement || bestScore < 4) && targetAnchor) {
      try {
        bestElement = document.querySelector(targetAnchor);
      } catch {
        bestElement = null;
      }
    }

    if (!bestElement) {
      bestElement = document.querySelector("main");
    }

    setPopoverOpen(false);
    if (!bestElement) return;

    // Ensure timeline reveal animation doesn't hide below-the-fold entries during smooth scroll
    const timelineEntry = bestElement.closest(".timeline .entry");
    if (timelineEntry) {
      timelineEntry.classList.add("is-visible");
    }

    if (activeHighlightedEl) {
      activeHighlightedEl.classList.remove("search-scroll-highlight");
      clearTimeout(highlightClearTimer);
    }

    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const topbarHeight = document.getElementById("topbar")?.getBoundingClientRect().height || 76;
    const rect = bestElement.getBoundingClientRect();
    const scrollTargetY = Math.max(0, rect.top + window.scrollY - topbarHeight - 20);

    window.scrollTo({
      top: scrollTargetY,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });

    if (targetAnchor) {
      try {
        history.replaceState(null, "", targetAnchor);
      } catch {
        // ignore history restrictions
      }
    }

    if (bestElement.tagName.toUpperCase() !== "MAIN") {
      void bestElement.offsetWidth;
      bestElement.classList.add("search-scroll-highlight");
      activeHighlightedEl = bestElement;
      highlightClearTimer = setTimeout(() => {
        bestElement.classList.remove("search-scroll-highlight");
        if (activeHighlightedEl === bestElement) activeHighlightedEl = null;
      }, 2300);
    }
  }

  function ensureWorker() {
    if (worker || workerBroken) return worker;
    try {
      worker = new Worker(new URL("./search-worker.js", import.meta.url), {
        type: "module",
      });
      worker.addEventListener("message", (event) => {
        const { type, id, buffer, message } = event.data || {};
        if (type === "result" && pendingWorkerRequests.has(id)) {
          const { resolve } = pendingWorkerRequests.get(id);
          pendingWorkerRequests.delete(id);
          resolve(new Float32Array(buffer));
        } else if (type === "error" && id !== null && pendingWorkerRequests.has(id)) {
          const { reject } = pendingWorkerRequests.get(id);
          pendingWorkerRequests.delete(id);
          reject(new Error(message || "Worker embedding failed"));
        }
      });
      worker.addEventListener("error", () => {
        workerBroken = true;
        for (const { reject } of pendingWorkerRequests.values()) {
          reject(new Error("Search worker error"));
        }
        pendingWorkerRequests.clear();
      });
      worker.postMessage({ type: "warmup" });
    } catch {
      workerBroken = true;
    }
    return worker;
  }

  async function loadSearchIndex() {
    if (indexPromise) return indexPromise;
    indexPromise = (async () => {
      const response = await fetch(searchEndpoint);
      if (!response.ok) throw new Error(`Failed to fetch search index (${response.status})`);
      const payload = await response.json();
      const dims = payload.dims || EMBEDDING_CONFIG.dims;
      const byUrl = new Map(pages.map((page) => [normalizePageUrl(page.url), page]));

      for (const indexedPage of payload.pages || []) {
        const chunks = indexedPage.chunks || [];
        const embeddings = decodeBase64UnitVectors(indexedPage.vectors, chunks.length, dims);
        const reconstructedBody = chunks
          .filter((chunk) => !chunk.m)
          .map((chunk) => `${chunk.h || ""} ${chunk.t || ""}`.trim())
          .join("\n");
        const target = byUrl.get(normalizePageUrl(indexedPage.url));

        if (target) {
          target.body = indexedPage.body || reconstructedBody;
          target.chunks = chunks;
          target.embeddings = embeddings;
        } else {
          pages.push({
            title: indexedPage.title,
            description: indexedPage.description,
            keywords: indexedPage.keywords || [],
            tags: indexedPage.tags || [],
            date: indexedPage.date || "",
            url: indexedPage.url,
            section: indexedPage.section || "Site",
            body: indexedPage.body || reconstructedBody,
            chunks,
            embeddings,
          });
        }
      }

      indexReady = true;
    })().catch((err) => {
      indexPromise = null;
      throw err;
    });

    return indexPromise;
  }

  function warmupBackground() {
    ensureLiveDomPassages();
    loadSearchIndex().catch(() => {});
    ensureWorker();
  }

  async function embedQuery(queryText) {
    const cacheKey = queryText.trim().toLowerCase().replace(/\s+/g, " ");
    if (queryVectorCache.has(cacheKey)) {
      return queryVectorCache.get(cacheKey);
    }

    const activeWorker = ensureWorker();
    if (!activeWorker || workerBroken) {
      throw new Error("Semantic search worker unavailable");
    }

    const id = nextWorkerMsgId++;
    const vector = await new Promise((resolve, reject) => {
      pendingWorkerRequests.set(id, { resolve, reject });
      activeWorker.postMessage({ type: "embed", id, query: queryText });
    });

    if (queryVectorCache.size >= MAX_QUERY_CACHE) {
      const oldestKey = queryVectorCache.keys().next().value;
      queryVectorCache.delete(oldestKey);
    }
    queryVectorCache.set(cacheKey, vector);
    return vector;
  }

  function renderSemanticPassageHtml(page, query) {
    const match = page.semanticMatch;
    if (!match || !match.text) return "";

    const heading =
      match.heading && match.heading.toLowerCase() !== (page.title || "").toLowerCase()
        ? match.heading
        : "";
    const deepHref = `${page.url}${match.anchor || ""}`;
    const labelHtml = heading
      ? `<a class="search-match-heading" href="${escapeHtml(deepHref)}">${escapeHtml(heading)} &rarr;</a>`
      : `<span class="search-match-label">Matched passage</span>`;

    const passageHtml = highlightPassage(match.text, query, page.matchType || "hybrid");
    return `
      <div class="search-match">
        <div class="search-match-top">
          ${labelHtml}
          ${passageHtml.includes("semantic-highlight") ? `<span class="search-semantic-badge">Semantic</span>` : ""}
        </div>
        <span class="search-match-text">${passageHtml}</span>
      </div>
    `;
  }

  function groupInPageHitsByHeading(hits, currentPage) {
    const order = [];
    const groups = new Map();
    for (const hit of hits) {
      const rawHeading = (hit.heading || "").trim();
      const heading =
        !rawHeading || rawHeading.toLowerCase() === (currentPage.title || "").toLowerCase()
          ? "Overview"
          : rawHeading;
      const key = heading.toLowerCase();
      if (!groups.has(key)) {
        groups.set(key, { heading, anchor: hit.anchor || "", hits: [] });
        order.push(key);
      }
      groups.get(key).hits.push(hit);
    }
    return order.map((key) => groups.get(key));
  }

  function renderInPageSectionGroup(sectionGroup, currentPage, query, nextIndex) {
    const href = sectionGroup.anchor || currentPage.url;
    const passagesHtml = sectionGroup.hits
      .map((hit) => {
        const index = nextIndex();
        const snippetHtml = highlightPassage(hit.text, query, hit.matchType || "exact");
        const isSemantic = hit.matchType === "semantic" || snippetHtml.includes("semantic-highlight");
        return `
          <article
            class="search-result search-result--in-page"
            role="option"
            data-result-index="${index}"
            data-in-page-jump="true"
            data-target-anchor="${escapeHtml(hit.anchor || "")}"
            data-target-heading="${escapeHtml(hit.heading || "")}"
            data-target-text="${escapeHtml(hit.text || "")}"
            aria-selected="false"
          >
            <a class="search-result-link search-in-page-link" href="${escapeHtml(hit.anchor || currentPage.url)}">
              <span class="search-in-page-snippet">${isSemantic ? `<span class="search-semantic-badge">Semantic</span> ` : ""}${snippetHtml}</span>
              <span class="search-jump-indicator" title="Jump to section" aria-hidden="true">&darr;</span>
            </a>
          </article>
        `;
      })
      .join("");

    return `
      <div class="search-in-page-section">
        <div class="search-in-page-heading">
          <a href="${escapeHtml(href)}" data-in-page-header-jump="true" data-target-anchor="${escapeHtml(sectionGroup.anchor || "")}" data-target-heading="${escapeHtml(sectionGroup.heading)}" data-target-text="${escapeHtml(sectionGroup.hits[0]?.text || "")}">${highlightExact(sectionGroup.heading, query)}</a>
        </div>
        ${passagesHtml}
      </div>
    `;
  }

  function renderSiteResult(page, query, index) {
    const queryTerms = terms(query);
    const matchedIn = getMatchContext(page, queryTerms);
    const primaryHref =
      !matchedIn.length && page.semanticMatch?.anchor
        ? `${page.url}${page.semanticMatch.anchor}`
        : page.url;
    const hasPassage = Boolean(page.semanticMatch?.text);
    const matchingTags = (page.tags || []).filter((tag) => {
      const tagLower = tag.toLowerCase();
      return queryTerms.some((term) => tagLower.includes(term));
    });
    const displayTags = matchingTags.length
      ? matchingTags.slice(0, 3)
      : (page.tags || []).slice(0, 2);

    return `
      <article class="search-result search-result--site" role="option" data-result-index="${index}" aria-selected="false">
        <div class="search-result-header">
          <div class="post-list-title"><a class="search-result-link" href="${escapeHtml(primaryHref)}">${highlightExact(page.title, query)}</a></div>
          <div class="search-result-meta">
            ${page.matchType === "semantic" && !hasPassage ? `<span class="search-semantic-badge">Semantic</span>` : ""}
            ${page.date ? `<span class="search-result-date">${formatDate(page.date)}</span>` : ""}
          </div>
        </div>
        ${!hasPassage && page.description ? `<p class="post-list-desc">${highlightPassage(page.description, query, page.matchType || "exact")}</p>` : ""}
        ${hasPassage ? renderSemanticPassageHtml(page, query) : ""}
        ${displayTags.length ? `<div class="tag-row">${displayTags.map((tag) => `<span class="tag">${highlightExact(tag, query)}</span>`).join("")}</div>` : ""}
      </article>
    `;
  }

  function formatCombinedStatus(onThisPageCount, otherPagesCount, suffix = "") {
    const parts = [];
    if (onThisPageCount > 0) {
      parts.push(`${onThisPageCount} on this page`);
    }
    if (otherPagesCount > 0) {
      parts.push(
        onThisPageCount > 0
          ? `${otherPagesCount} other page${otherPagesCount === 1 ? "" : "s"}`
          : `${otherPagesCount} page${otherPagesCount === 1 ? "" : "s"}`
      );
    }
    if (!parts.length) {
      return suffix || "0 results";
    }
    return suffix ? `${parts.join(" · ")} · ${suffix}` : parts.join(" · ");
  }

  function renderCombinedResults(onThisPageHits, rankedSitePages, statusText, query = "", isLoading = false) {
    const currentPage = getCurrentPage();
    const currentUrl = getCurrentPageUrl();
    const otherPages =
      onThisPageHits.length > 0
        ? rankedSitePages.filter((page) => normalizePageUrl(page.url) !== currentUrl)
        : rankedSitePages;

    const groups = groupBySection(otherPages);
    let globalIdx = 0;
    const htmlBlocks = [];

    if (onThisPageHits.length > 0 && currentPage) {
      const inPageSections = groupInPageHitsByHeading(onThisPageHits, currentPage);
      htmlBlocks.push(`
        <div class="search-group search-group--current">
          <div class="search-group-title">
            <span>On this page &middot; ${escapeHtml(currentPage.title)}</span>
            <span class="search-group-count">${onThisPageHits.length}</span>
          </div>
          ${inPageSections.map((group) => renderInPageSectionGroup(group, currentPage, query, () => globalIdx++)).join("")}
        </div>
      `);
    }

    if (onThisPageHits.length > 0 && groups.length > 0) {
      htmlBlocks.push(`<div class="search-divider">Elsewhere on the site</div>`);
    }

    for (const { section, pages: groupPages } of groups) {
      htmlBlocks.push(`
        <div class="search-group">
          <div class="search-group-title">
            <span>${escapeHtml(section)}</span>
            <span class="search-group-count">${groupPages.length}</span>
          </div>
          ${groupPages.map((page) => renderSiteResult(page, query, globalIdx++)).join("")}
        </div>
      `);
    }

    results.innerHTML = htmlBlocks.join("");
    activeResultIndex = -1;

    const totalShown = onThisPageHits.length + otherPages.length;
    setMetaStatus(statusText || formatCombinedStatus(onThisPageHits.length, otherPages.length), isLoading);
    empty.hidden = totalShown > 0 || isLoading;
  }

  function renderInstantKeywordStage(query) {
    const trimmed = query.trim();
    if (!trimmed) {
      results.innerHTML = "";
      empty.hidden = true;
      setMetaStatus(DEFAULT_PROMPT, false);
      return;
    }

    ensureLiveDomPassages();
    const currentPage = getCurrentPage();
    const currentUrl = getCurrentPageUrl();
    const onThisPageHits = currentPage ? rankCurrentPagePassages(currentPage, trimmed, null) : [];

    const queryTerms = terms(trimmed);
    const rankedSite = keywordMatchesForQuery(pages, queryTerms).map((page) => ({
      ...page,
      semanticMatch: null,
    }));
    const otherPagesCount =
      onThisPageHits.length > 0
        ? rankedSite.filter((p) => normalizePageUrl(p.url) !== currentUrl).length
        : rankedSite.length;

    if (!onThisPageHits.length && !rankedSite.length) {
      results.innerHTML = "";
      empty.hidden = true;
      setMetaStatus("Searching semantic passages…", true);
      return;
    }

    const status = formatCombinedStatus(onThisPageHits.length, otherPagesCount, "Refining semantically…");
    renderCombinedResults(onThisPageHits, rankedSite, status, trimmed, true);
  }

  async function runHybridSemanticStage(rawQuery, { manual = false } = {}) {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;

    const token = ++latestSearchToken;
    if (manual) {
      button.disabled = true;
      setPopoverOpen(true);
    }

    ensureLiveDomPassages();
    const currentPage = getCurrentPage();
    const instantOnPage = currentPage ? rankCurrentPagePassages(currentPage, trimmed, null) : [];
    const instantSite = keywordMatchesForQuery(pages, terms(trimmed));
    if (!instantOnPage.length && !instantSite.length) {
      setMetaStatus("Loading semantic search…", true);
      empty.hidden = true;
    }

    try {
      const [, queryVector] = await Promise.all([loadSearchIndex(), embedQuery(trimmed)]);
      if (token !== latestSearchToken) return;

      const siteTopSemanticScore = computeSiteTopSemanticScore(pages, queryVector);
      const refreshedCurrentPage = getCurrentPage();
      const onThisPageHits = refreshedCurrentPage
        ? rankCurrentPagePassages(refreshedCurrentPage, trimmed, queryVector, {
            siteTopSemanticScore,
          })
        : [];
      const rankedSite = rankHybridResults(pages, trimmed, queryVector);

      renderCombinedResults(onThisPageHits, rankedSite, undefined, trimmed, false);
    } catch {
      if (token !== latestSearchToken) return;
      const fallbackCurrent = getCurrentPage();
      const fallbackOnPage = fallbackCurrent ? rankCurrentPagePassages(fallbackCurrent, trimmed, null) : [];
      const fallbackSite = keywordMatchesForQuery(pages, terms(trimmed)).map((page) => ({
        ...page,
        semanticMatch: null,
      }));
      if (fallbackOnPage.length || fallbackSite.length) {
        renderCombinedResults(fallbackOnPage, fallbackSite, undefined, trimmed, false);
      } else {
        results.innerHTML = "";
        empty.hidden = false;
        setMetaStatus(
          manual
            ? "Semantic search could not complete. Please try again."
            : "No exact keyword matches found",
          false
        );
      }
    } finally {
      if (manual && token === latestSearchToken) {
        button.disabled = false;
      }
    }
  }

  function updateActiveResultHighlight() {
    const cards = results.querySelectorAll(".search-result");
    cards.forEach((card, idx) => {
      const isActive = idx === activeResultIndex;
      card.classList.toggle("is-active", isActive);
      card.setAttribute("aria-selected", isActive ? "true" : "false");
      if (isActive) {
        card.scrollIntoView({ block: "nearest" });
      }
    });
  }

  results.addEventListener("click", (event) => {
    const inPageTarget = event.target.closest("[data-in-page-jump='true'], [data-in-page-header-jump='true']");
    if (inPageTarget) {
      event.preventDefault();
      jumpToCurrentPagePassage(inPageTarget);
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(debounceTimer);
    const cards = results.querySelectorAll(".search-result");
    if (activeResultIndex >= 0 && activeResultIndex < cards.length) {
      const activeCard = cards[activeResultIndex];
      if (activeCard.dataset.inPageJump === "true") {
        jumpToCurrentPagePassage(activeCard);
        return;
      }
      const link = activeCard.querySelector(".search-result-link");
      if (link?.href) {
        window.location.href = link.href;
        return;
      }
    }
    runHybridSemanticStage(input.value, { manual: true });
  });

  input.addEventListener("mouseenter", warmupBackground, { once: true });

  input.addEventListener("focus", () => {
    setPopoverOpen(true);
    warmupBackground();
    if (!input.value.trim()) {
      setMetaStatus(DEFAULT_PROMPT, false);
    }
  });

  input.addEventListener("input", () => {
    setPopoverOpen(true);
    warmupBackground();
    clearTimeout(debounceTimer);

    const value = input.value;
    if (!value.trim()) {
      latestSearchToken += 1;
      renderInstantKeywordStage("");
      return;
    }

    renderInstantKeywordStage(value);

    if (!indexReady) {
      const snapshot = value;
      const tokenAtInput = latestSearchToken;
      loadSearchIndex()
        .then(() => {
          if (input.value === snapshot && latestSearchToken === tokenAtInput) {
            renderInstantKeywordStage(snapshot);
          }
        })
        .catch(() => {});
    }

    if (value.trim().length >= 2) {
      debounceTimer = setTimeout(() => {
        runHybridSemanticStage(value, { manual: false });
      }, DEBOUNCE_MS);
    } else {
      setMetaStatus("Keep typing for semantic results", false);
    }
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setPopoverOpen(false);
      input.blur();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const cards = results.querySelectorAll(".search-result");
      if (!cards.length) return;
      event.preventDefault();
      if (popover.hidden) setPopoverOpen(true);
      if (event.key === "ArrowDown") {
        activeResultIndex = activeResultIndex < cards.length - 1 ? activeResultIndex + 1 : 0;
      } else {
        activeResultIndex = activeResultIndex > 0 ? activeResultIndex - 1 : cards.length - 1;
      }
      updateActiveResultHighlight();
    }
  });

  document.addEventListener("keydown", (event) => {
    const isCmdK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
    const targetTag = (event.target?.tagName || "").toUpperCase();
    const isEditable =
      targetTag === "INPUT" || targetTag === "TEXTAREA" || event.target?.isContentEditable;

    if (isCmdK || (event.key === "/" && !isEditable && !event.metaKey && !event.ctrlKey && !event.altKey)) {
      event.preventDefault();
      input.focus();
      input.select();
      setPopoverOpen(true);
      warmupBackground();
    }
  });

  document.addEventListener("click", (event) => {
    if (!form.parentElement.contains(event.target)) {
      setPopoverOpen(false);
    }
  });
}
