// Core lexical + semantic hybrid search utilities shared across build, worker, UI, and tests.

export const EMBEDDING_CONFIG = {
  model: "Xenova/bge-small-en-v1.5",
  dtype: "q8",
  dims: 384,
  pooling: "cls",
  normalize: true,
  queryPrefix: "Represent this sentence for searching relevant passages: ",
};

const stopWords = new Set([
  "a", "about", "an", "and", "are", "as", "at", "be", "by", "for", "from",
  "how", "in", "into", "is", "it", "of", "on", "or", "that", "the", "through",
  "to", "using", "versus", "vs", "was", "what", "when", "where", "which", "who", "why", "with",
]);

const synonymGroups = [
  ["ngo", "nonprofit", "non-profit"],
  ["cv", "resume"],
  ["llm", "llms"],
  ["ml", "machine-learning"],
  ["rl", "reinforcement-learning"],
];

export const normalize = (value = "") =>
  value.toLowerCase().replace(/[^a-z0-9\s-]/g, " ");

export const terms = (value = "") =>
  normalize(value)
    .split(/\s+/)
    .filter((term) => term.length > 1 && !stopWords.has(term));

export const expandTerms = (termList = []) => {
  const expanded = [];
  for (const term of termList) {
    expanded.push(term);
    if (term.includes("-")) {
      for (const part of term.split("-")) {
        if (part.length > 1 && !stopWords.has(part)) {
          expanded.push(part);
        }
      }
    }
  }
  return [...new Set(expanded)];
};

export const stem = (term = "") =>
  term.replace(/(ies|ing|ed|es|s)$/, (ending) => (ending === "ies" ? "y" : ""));

export const equivalentTerms = (term) => {
  const matches = new Set([term]);
  for (const group of synonymGroups) {
    if (group.includes(term)) {
      for (const item of group) {
        matches.add(item);
        if (item.includes("-")) {
          for (const part of item.split("-")) {
            if (part.length > 1 && !stopWords.has(part)) matches.add(part);
          }
        }
      }
    }
  }
  if (term.includes("-")) {
    for (const part of term.split("-")) {
      if (part.length > 1 && !stopWords.has(part)) matches.add(part);
    }
  }
  return [...matches];
};

export const escapeHtml = (value = "") =>
  value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

export const highlightExact = (value, query) => {
  const escapedValue = escapeHtml(value || "");
  const queryWords = [...new Set(terms(query).flatMap(equivalentTerms))]
    .sort((left, right) => right.length - left.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!queryWords.length) return escapedValue;
  return escapedValue.replace(new RegExp(`\\b(${queryWords.join("|")})\\b`, "gi"), "<mark>$1</mark>");
};

export const highlightPassage = (value, query, matchType = "exact") => {
  const highlighted = highlightExact(value, query);
  if (!highlighted || highlighted.includes("<mark>") || matchType === "exact") {
    return highlighted;
  }
  // Highlight the leading/core sentence in soft indigo for pure semantic matches
  const sentenceBreak = highlighted.search(/[.!?]\s+[A-Z0-9"“‘]/);
  if (sentenceBreak > 24 && sentenceBreak < highlighted.length - 12) {
    const lead = highlighted.slice(0, sentenceBreak + 1);
    const rest = highlighted.slice(sentenceBreak + 1);
    return `<mark class="semantic-highlight">${lead}</mark>${rest}`;
  }
  return `<mark class="semantic-highlight">${highlighted}</mark>`;
};

const stemmedFieldTokens = (value = "") =>
  expandTerms(terms(value)).map(stem);

export const keywordScore = (page, queryTerms) => {
  if (!queryTerms || !queryTerms.length) return 0;

  const fields = [
    [page.title || "", 12],
    [(page.keywords || []).join(" "), 10],
    [(page.tags || []).join(" "), 9],
    [page.description || "", 6],
    [page.body || "", 1],
  ];

  const fieldStemSets = fields.map(([value, weight]) => [new Set(stemmedFieldTokens(value)), weight]);

  let matchedDistinctTerms = 0;
  const baseScore = queryTerms.reduce((total, queryTerm) => {
    const queryStems = equivalentTerms(queryTerm).map(stem);
    let termMatchedAnyField = false;

    const termScore = fieldStemSets.reduce((fieldTotal, [stemSet, weight]) => {
      const matched = queryStems.some((queryStem) => stemSet.has(queryStem));
      if (matched) termMatchedAnyField = true;
      return fieldTotal + (matched ? weight : 0);
    }, 0);

    if (termMatchedAnyField) matchedDistinctTerms += 1;
    return total + termScore;
  }, 0);

  if (baseScore === 0) return 0;

  let bonus = 0;
  if (queryTerms.length > 1 && matchedDistinctTerms > 1) {
    bonus += (matchedDistinctTerms - 1) * 4;
    const phrase = queryTerms.join(" ").replace(/-/g, " ");
    const normTitle = normalize(page.title || "").replace(/-/g, " ").replace(/\s+/g, " ");
    const normMeta = normalize(
      `${page.description || ""} ${(page.keywords || []).join(" ")} ${(page.tags || []).join(" ")}`
    )
      .replace(/-/g, " ")
      .replace(/\s+/g, " ");

    if (normTitle.includes(phrase)) bonus += 8;
    else if (normMeta.includes(phrase)) bonus += 5;
  }

  return baseScore + bonus;
};

export const getMatchContext = (page, queryTerms) => {
  if (!queryTerms || !queryTerms.length) return [];
  const stemmedTerms = queryTerms.flatMap((term) => equivalentTerms(term).map(stem));
  const titleTerms = new Set(stemmedFieldTokens(page.title || ""));
  const keywordTerms = new Set(stemmedFieldTokens((page.keywords || []).join(" ")));
  const tagTerms = new Set(stemmedFieldTokens((page.tags || []).join(" ")));
  const matchedIn = [];
  if (stemmedTerms.some((t) => titleTerms.has(t))) matchedIn.push("title");
  if (stemmedTerms.some((t) => keywordTerms.has(t))) matchedIn.push("keywords");
  if (stemmedTerms.some((t) => tagTerms.has(t))) matchedIn.push("tags");
  return matchedIn;
};

export const similarity = (left, right) => {
  const len = Math.min(left.length, right.length);
  let total = 0;
  for (let i = 0; i < len; i += 1) {
    total += left[i] * right[i];
  }
  return total;
};

export const groupBySection = (ranked = []) => {
  const order = [];
  const groups = new Map();
  for (const page of ranked) {
    const key = page.section || "Site";
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key).push(page);
  }
  return order.map((section) => ({ section, pages: groups.get(section) }));
};

export const keywordMatchesForQuery = (pages = [], queryTerms = []) => {
  if (!queryTerms.length) return [];
  return pages
    .map((page) => ({ page, score: keywordScore(page, queryTerms) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || (b.page.date || "").localeCompare(a.page.date || ""))
    .map((result) => result.page);
};

const isRedundantWithDescription = (snippetText = "", description = "") => {
  if (!snippetText) return true;
  if (!description) return false;
  const normSnippet = normalize(snippetText).replace(/\s+/g, " ").trim();
  const normDesc = normalize(description).replace(/\s+/g, " ").trim();
  if (!normSnippet) return true;
  return normSnippet === normDesc || normDesc.includes(normSnippet);
};

const countMatchedQueryTerms = (page, queryTerms = []) => {
  if (!queryTerms.length) return 0;
  const allStems = new Set(
    stemmedFieldTokens(
      [
        page.title || "",
        (page.keywords || []).join(" "),
        (page.tags || []).join(" "),
        page.description || "",
        page.body || "",
      ].join(" ")
    )
  );
  let matched = 0;
  for (const queryTerm of queryTerms) {
    const stems = equivalentTerms(queryTerm).map(stem);
    if (stems.some((s) => allStems.has(s))) matched += 1;
  }
  return matched;
};

// Unified hybrid lexical + semantic ranker.
// Default thresholds are calibrated for Xenova/bge-small-en-v1.5 (CLS + query instruction prefix).
export const rankHybridResults = (pages = [], query = "", queryVector = null, options = {}) => {
  const queryTerms = terms(query);
  const baseThreshold = options.semanticThreshold ?? 0.58;
  const strictThreshold = options.strictSemanticThreshold ?? 0.63;
  const maxDropoff = options.maxSemanticDropoff ?? 0.1;
  const snippetThreshold = options.snippetThreshold ?? 0.56;
  const maxSemanticOnlyResults = options.maxSemanticOnlyResults ?? 6;

  const scored = pages.map((page) => {
    const lexScore = keywordScore(page, queryTerms);
    const matchedTermsCount = countMatchedQueryTerms(page, queryTerms);
    const termCoverage = queryTerms.length ? matchedTermsCount / queryTerms.length : 0;
    const matchedContexts = getMatchContext(page, queryTerms);
    const hasStrongMetadataHit =
      matchedContexts.includes("title") ||
      matchedContexts.includes("tags") ||
      (matchedContexts.includes("keywords") && lexScore >= 10);

    let bestSemanticScore = -1;
    let bestProseChunk = null;
    let bestProseScore = -1;

    const embeddings = page.embeddings || [];
    const chunks = page.chunks || [];

    if (queryVector && embeddings.length > 0) {
      for (let i = 0; i < embeddings.length; i += 1) {
        const score = similarity(queryVector, embeddings[i]);
        if (score > bestSemanticScore) {
          bestSemanticScore = score;
        }
        const chunk = chunks[i];
        const isMeta = chunk && typeof chunk === "object" ? Boolean(chunk.isMetadata || chunk.m) : false;
        if (!isMeta && score > bestProseScore) {
          bestProseScore = score;
          bestProseChunk = chunk;
        }
      }
    }

    return {
      page,
      lexScore,
      termCoverage,
      hasStrongMetadataHit,
      bestSemanticScore,
      bestProseScore,
      bestProseChunk,
    };
  });

  const anyStrongMetadataHit = scored.some((item) => item.hasStrongMetadataHit && item.termCoverage >= 0.5);
  const topSemanticScore = scored.reduce((max, item) => Math.max(max, item.bestSemanticScore), -1);
  const effectiveSemanticCutoff = Math.max(
    anyStrongMetadataHit ? strictThreshold : baseThreshold,
    topSemanticScore > 0 ? topSemanticScore - maxDropoff : baseThreshold
  );

  let semanticOnlyCount = 0;
  const candidates = [];

  // Sort semantic-only candidates first so maxSemanticOnlyResults keeps the strongest ones
  const sortedBySemantic = [...scored].sort((a, b) => b.bestSemanticScore - a.bestSemanticScore);
  const allowedSemanticOnly = new Set();
  for (const item of sortedBySemantic) {
    if (item.lexScore === 0 && item.bestSemanticScore >= effectiveSemanticCutoff) {
      if (semanticOnlyCount < maxSemanticOnlyResults) {
        allowedSemanticOnly.add(item.page.url || item.page.title);
        semanticOnlyCount += 1;
      }
    }
  }

  for (const item of scored) {
    const key = item.page.url || item.page.title;
    // On multi-word natural language queries (3+ terms), ignore incidental 1-word body-only matches
    // unless their semantic score also confirms topical relevance.
    const isIncidentalBodyNoise =
      Boolean(queryVector) &&
      queryTerms.length >= 3 &&
      !item.hasStrongMetadataHit &&
      item.lexScore <= 2 &&
      item.termCoverage < 0.5 &&
      item.bestSemanticScore < snippetThreshold;

    const qualifiesLexically = item.lexScore > 0 && !isIncidentalBodyNoise;
    const qualifiesSemantically = allowedSemanticOnly.has(key);

    if (!qualifiesLexically && !qualifiesSemantically) continue;

    // Normalize lexical score (typical body-only match = 1..2; strong title+keyword match = 22..45)
    const normalizedLex = Math.min(item.lexScore / 24, 1.5);
    const normalizedSem = item.bestSemanticScore > 0
      ? Math.max(0, (item.bestSemanticScore - 0.45) / 0.45)
      : 0;

    // Scale metadata bonus by query term coverage so matching 1 generic keyword out of 4 terms
    // doesn't leapfrog a page with 0.77 semantic similarity and high multi-term coverage.
    const metadataBonus = item.hasStrongMetadataHit ? 0.35 * Math.max(0.25, item.termCoverage) : 0;
    const hybridScore = normalizedLex * 0.6 + normalizedSem * 0.65 + metadataBonus;

    let semanticMatch = null;
    if (item.bestProseChunk && item.bestProseScore >= snippetThreshold) {
      const text = typeof item.bestProseChunk === "string"
        ? item.bestProseChunk
        : item.bestProseChunk.text || item.bestProseChunk.t || "";
      const heading = typeof item.bestProseChunk === "object"
        ? item.bestProseChunk.heading || item.bestProseChunk.h || ""
        : "";
      const anchor = typeof item.bestProseChunk === "object"
        ? item.bestProseChunk.anchor || item.bestProseChunk.a || ""
        : "";

      if (!isRedundantWithDescription(text, item.page.description)) {
        semanticMatch = {
          text,
          heading,
          anchor,
          score: item.bestProseScore,
        };
      }
    }

    const matchType = qualifiesSemantically
      ? "semantic"
      : item.bestSemanticScore >= snippetThreshold
        ? "hybrid"
        : "exact";

    candidates.push({
      page: {
        ...item.page,
        matchType,
        semanticMatch,
      },
      hybridScore,
      lexScore: item.lexScore,
      semanticScore: item.bestSemanticScore,
    });
  }

  return candidates
    .sort(
      (a, b) =>
        b.hybridScore - a.hybridScore ||
        b.semanticScore - a.semanticScore ||
        (b.page.date || "").localeCompare(a.page.date || "")
    )
    .map((item) => item.page);
};

export const normalizePageUrl = (url = "") => {
  if (!url) return "/";
  let path = String(url).trim();
  try {
    if (/^https?:\/\//i.test(path)) {
      path = new URL(path).pathname;
    }
  } catch {
    // keep raw string
  }
  path = path.split("#")[0].split("?")[0];
  path = path.replace(/\/index\.html$/i, "/");
  path = path.replace(/\/{2,}/g, "/");
  if (!path.startsWith("/")) path = `/${path}`;
  if (!path.endsWith("/")) path = `${path}/`;
  return path;
};

export const computeSiteTopSemanticScore = (pages = [], queryVector = null) => {
  if (!queryVector) return -1;
  let top = -1;
  for (const page of pages) {
    const embeddings = page.embeddings || [];
    for (let i = 0; i < embeddings.length; i += 1) {
      const score = similarity(queryVector, embeddings[i]);
      if (score > top) top = score;
    }
  }
  return top;
};

const tokenJaccardOverlap = (leftSet, rightSet) => {
  if (!leftSet.size || !rightSet.size) return 0;
  let intersection = 0;
  for (const token of leftSet) {
    if (rightSet.has(token)) intersection += 1;
  }
  const union = leftSet.size + rightSet.size - intersection;
  return union > 0 ? intersection / union : 0;
};

const scorePassageLexically = (heading = "", text = "", queryTerms = []) => {
  if (!queryTerms.length) {
    return { score: 0, matchedTerms: 0, matchedHeading: false };
  }
  const headingStems = new Set(stemmedFieldTokens(heading));
  const textStems = new Set(stemmedFieldTokens(text));

  let matchedTerms = 0;
  let matchedHeading = false;
  let baseScore = 0;

  for (const queryTerm of queryTerms) {
    const stems = equivalentTerms(queryTerm).map(stem);
    const inHeading = stems.some((s) => headingStems.has(s));
    const inText = stems.some((s) => textStems.has(s));
    if (inHeading) {
      baseScore += 8;
      matchedHeading = true;
    }
    if (inText) {
      baseScore += 4;
    }
    if (inHeading || inText) {
      matchedTerms += 1;
    }
  }

  if (baseScore === 0) {
    return { score: 0, matchedTerms: 0, matchedHeading: false, textMatched: false };
  }

  let textMatched = false;
  for (const queryTerm of queryTerms) {
    const stems = equivalentTerms(queryTerm).map(stem);
    if (stems.some((s) => textStems.has(s))) {
      textMatched = true;
      break;
    }
  }

  let bonus = 0;
  if (queryTerms.length > 1 && matchedTerms > 1) {
    bonus += (matchedTerms - 1) * 4;
    const phrase = queryTerms.join(" ").replace(/-/g, " ");
    const normHeading = normalize(heading).replace(/-/g, " ").replace(/\s+/g, " ");
    const normText = normalize(text).replace(/-/g, " ").replace(/\s+/g, " ");
    if (normHeading.includes(phrase)) bonus += 6;
    else if (normText.includes(phrase)) bonus += 4;
  }

  return {
    score: baseScore + bonus + (textMatched && matchedHeading ? 3 : 0),
    matchedTerms,
    matchedHeading,
    textMatched,
  };
};

// Ranks up to `maxPassages` distinct sections/passages on the page the visitor is currently viewing.
export const rankCurrentPagePassages = (page, query = "", queryVector = null, options = {}) => {
  if (!page) return [];
  const queryTerms = terms(query);
  if (!queryTerms.length && !queryVector) return [];

  const maxPassages = options.maxPassages ?? 8;
  const semanticThreshold = options.semanticThreshold ?? 0.56;
  const maxSiteDropoff = options.maxSiteDropoff ?? 0.16;
  const siteTopSemanticScore = options.siteTopSemanticScore ?? -1;

  const effectiveSemCutoff = Math.max(
    semanticThreshold,
    siteTopSemanticScore > 0 ? siteTopSemanticScore - maxSiteDropoff : semanticThreshold
  );

  const sourceChunks =
    page.chunks && page.chunks.length > 0
      ? page.chunks
      : page.livePassages || [];
  const embeddings = page.embeddings || [];
  const hasEmbeddings = Boolean(queryVector && page.chunks && embeddings.length === page.chunks.length);

  const candidates = [];

  for (let i = 0; i < sourceChunks.length; i += 1) {
    const chunk = sourceChunks[i];
    const isMeta = chunk && typeof chunk === "object" ? Boolean(chunk.isMetadata || chunk.m) : false;
    if (isMeta) continue;

    const text = typeof chunk === "string" ? chunk : chunk.text || chunk.t || "";
    const heading = typeof chunk === "object" ? chunk.heading || chunk.h || "" : "";
    const anchor = typeof chunk === "object" ? chunk.anchor || chunk.a || "" : "";
    if (!text.trim()) continue;

    const { score: lexScore, matchedTerms, matchedHeading } = scorePassageLexically(
      heading,
      text,
      queryTerms
    );
    const termCoverage = queryTerms.length ? matchedTerms / queryTerms.length : 0;
    const semScore = hasEmbeddings ? similarity(queryVector, embeddings[i]) : -1;

    const isIncidentalSingleWordNoise =
      hasEmbeddings &&
      queryTerms.length >= 3 &&
      !matchedHeading &&
      lexScore <= 4 &&
      termCoverage < 0.5 &&
      semScore < 0.53;

    const qualifiesLexically = lexScore > 0 && !isIncidentalSingleWordNoise;
    const qualifiesSemantically = hasEmbeddings && semScore >= effectiveSemCutoff;

    if (!qualifiesLexically && !qualifiesSemantically) continue;

    const normalizedLex = Math.min(lexScore / 16, 1.4);
    const normalizedSem = semScore > 0 ? Math.max(0, (semScore - 0.45) / 0.45) : 0;
    const combinedScore =
      normalizedLex * 0.6 +
      normalizedSem * 0.65 +
      (matchedHeading ? 0.2 : 0) +
      termCoverage * 0.15;

    candidates.push({
      heading,
      anchor,
      text,
      score: combinedScore,
      semScore,
      lexScore,
      matchType: lexScore === 0 ? "semantic" : semScore >= semanticThreshold ? "hybrid" : "exact",
      isOverview: false,
      tokenSet: new Set(stemmedFieldTokens(text)),
    });
  }

  candidates.sort((a, b) => b.score - a.score || b.semScore - a.semScore);

  const selected = [];
  for (const candidate of candidates) {
    const isOverlappingDuplicate = selected.some(
      (existing) =>
        existing.heading === candidate.heading &&
        tokenJaccardOverlap(existing.tokenSet, candidate.tokenSet) > 0.45
    );
    if (isOverlappingDuplicate) continue;
    selected.push(candidate);
    if (selected.length >= maxPassages) break;
  }

  if (selected.length > 0) {
    return selected.map(({ heading, anchor, text, score, matchType, isOverview }) => ({
      heading,
      anchor,
      text,
      score,
      matchType,
      isOverview,
    }));
  }

  // Fallback: if no specific prose passage matched, check page-level metadata (title/keywords/tags/description)
  const metaOnlyPage = {
    title: page.title,
    description: page.description,
    keywords: page.keywords,
    tags: page.tags,
    body: "",
  };
  const metaLexScore = keywordScore(metaOnlyPage, queryTerms);
  if (metaLexScore > 0) {
    const metaCoverage = queryTerms.length
      ? countMatchedQueryTerms(metaOnlyPage, queryTerms) / queryTerms.length
      : 0;
    let bestPageSem = -1;
    if (hasEmbeddings) {
      for (let i = 0; i < embeddings.length; i += 1) {
        const s = similarity(queryVector, embeddings[i]);
        if (s > bestPageSem) bestPageSem = s;
      }
    }
    const passesMultiTermSanity =
      !hasEmbeddings || queryTerms.length < 3 || metaCoverage >= 0.5 || bestPageSem >= 0.54;

    if (passesMultiTermSanity) {
      return [
        {
          heading: page.title,
          anchor: "",
          text: page.description || page.title,
          score: Math.min(metaLexScore / 20, 1),
          matchType: "exact",
          isOverview: true,
        },
      ];
    }
  }

  return [];
};

// Backwards-compatible chunk text helper for unit/integration tests
export const chunksFor = (page) => {
  const header = [
    page.title,
    (page.keywords || []).join(" "),
    page.description,
    (page.tags || []).join(" "),
  ]
    .filter(Boolean)
    .join("\n");
  const body = (page.body || "").trim();
  if (!body) return [header || ""];

  const targetSize = 520;
  const maxSize = 680;
  const paragraphs = body.split(/\n{2,}|\r?\n/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let current = header;

  for (const para of paragraphs) {
    if (para.length > maxSize) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let start = 0; start < para.length; start += targetSize) {
        chunks.push(para.slice(start, start + maxSize));
      }
      continue;
    }
    if (current && current.length + 1 + para.length <= maxSize) {
      current = `${current}\n${para}`;
    } else {
      if (current) chunks.push(current);
      current = para;
    }
  }

  if (current) chunks.push(current);
  return chunks.length ? chunks : [header];
};
