// Content discovery, clean section extraction, sentence-aware chunking,
// and scale-free Int8 vector quantization for build-time & runtime search.

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
  nbsp: " ",
  middot: "·",
  ndash: "–",
  mdash: "—",
  rarr: "→",
  larr: "←",
  hellip: "…",
  copy: "©",
};

const SECTION_LABELS = {
  "": "Home",
  experience: "Experience",
  research: "Research",
  academic: "Academic",
  music: "Music",
  origins: "Origins",
  writing: "Writing",
  contact: "Contact",
};

export const decodeHtmlEntities = (value = "") =>
  value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z0-9#]+);/gi, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);

export const slugifyHeading = (value = "") =>
  decodeHtmlEntities(value)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

export const normalizeRoutePath = (routePath = "") => {
  const trimmed = routePath.replace(/^\/+|\/+$/g, "");
  return trimmed ? `${trimmed}/` : "";
};

export const sectionLabelForPath = (routePath = "") => {
  const normalized = normalizeRoutePath(routePath);
  const topSegment = normalized.split("/")[0] || "";
  if (Object.prototype.hasOwnProperty.call(SECTION_LABELS, topSegment)) {
    return SECTION_LABELS[topSegment];
  }
  return topSegment.charAt(0).toUpperCase() + topSegment.slice(1);
};

export const astroFileToRoutePath = (filePath = "") => {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const pagesMarkerIndex = normalizedPath.lastIndexOf("pages/");
  const relative = (
    pagesMarkerIndex >= 0
      ? normalizedPath.slice(pagesMarkerIndex + "pages/".length)
      : normalizedPath
  ).replace(/^(?:\.\/|\/)+/, "");

  if (!relative.endsWith(".astro")) return null;

  const segments = relative.split("/");
  if (segments.some((segment) => segment.startsWith("_") || segment.startsWith(".") || segment.includes("[") || segment.includes("]"))) {
    return null;
  }

  const withoutExt = relative.slice(0, -".astro".length);
  if (withoutExt === "404" || withoutExt === "500") return null;
  if (withoutExt === "index") return "";
  if (withoutExt.endsWith("/index")) return `${withoutExt.slice(0, -"/index".length)}/`;
  return `${withoutExt}/`;
};

const cleanInlineHtml = (html = "") =>
  decodeHtmlEntities(
    html
      .replace(/<(?:Icon|Image)\b[^>]*\/?>/gi, " ")
      .replace(/<span\b[^>]*aria-hidden=["']true["'][^>]*>[\s\S]*?<\/span>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\{[^}]*\}/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();

export const extractAstroPageMeta = (rawAstroSource = "") => {
  const withoutFrontmatter = rawAstroSource.replace(/^---[\s\S]*?---/, "");

  const layoutOpenMatch = withoutFrontmatter.match(/<Layout\b([^>]*)>/);
  const layoutAttrs = layoutOpenMatch ? layoutOpenMatch[1] : "";
  const titleAttrMatch = layoutAttrs.match(/\btitle=["']([^"']+)["']/);
  const descAttrMatch = layoutAttrs.match(/\bdescription=["']([^"']+)["']/);

  let title = titleAttrMatch ? decodeHtmlEntities(titleAttrMatch[1]).trim() : "";
  title = title.replace(/\s+[—–-]\s+Rahul Jain$/i, "").trim();

  if (!title) {
    const h1Match = withoutFrontmatter.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) title = cleanInlineHtml(h1Match[1]);
  }

  let description = descAttrMatch ? decodeHtmlEntities(descAttrMatch[1]).trim() : "";
  if (!description) {
    const ledeMatch =
      withoutFrontmatter.match(/<p\b[^>]*class=["'][^"']*(?:page-lede|lede|tagline)[^"']*["'][^>]*>([\s\S]*?)<\/p>/i) ||
      withoutFrontmatter.match(/<div\b[^>]*class=["'][^"']*tagline[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
      withoutFrontmatter.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
    if (ledeMatch) description = cleanInlineHtml(ledeMatch[1]);
  }

  return {
    title: title || "Page",
    description: description || "",
  };
};

export const discoverSitePages = (rawAstroFilesMap = {}, searchablePagesOverrides = [], base = "/") => {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  const overridesByPath = new Map();
  const overrideOrder = new Map();

  searchablePagesOverrides.forEach(([title, routePath, description, keywords = []], index) => {
    const key = normalizeRoutePath(routePath);
    overridesByPath.set(key, { title, path: key, description, keywords });
    overrideOrder.set(key, index);
  });

  const discoveredByPath = new Map();

  for (const [filePath, rawSource] of Object.entries(rawAstroFilesMap)) {
    const routePath = astroFileToRoutePath(filePath);
    if (routePath === null) continue;
    if (typeof rawSource === "string" && rawSource.includes("search-ignore")) continue;

    const autoMeta = extractAstroPageMeta(rawSource);
    const override = overridesByPath.get(routePath);

    discoveredByPath.set(routePath, {
      title: override?.title || autoMeta.title,
      path: routePath,
      description: override?.description || autoMeta.description,
      keywords: override?.keywords ? [...override.keywords] : [],
      tags: [],
      date: "",
      url: normalizedBase + routePath,
      section: sectionLabelForPath(routePath),
      rawSource: typeof rawSource === "string" ? rawSource : "",
    });
  }

  // Include any explicit override entries even if rawAstroFilesMap wasn't supplied (e.g. unit tests)
  for (const [routePath, override] of overridesByPath.entries()) {
    if (!discoveredByPath.has(routePath)) {
      discoveredByPath.set(routePath, {
        title: override.title,
        path: routePath,
        description: override.description,
        keywords: [...override.keywords],
        tags: [],
        date: "",
        url: normalizedBase + routePath,
        section: sectionLabelForPath(routePath),
        rawSource: "",
      });
    }
  }

  return Array.from(discoveredByPath.values()).sort((left, right) => {
    const leftOrder = overrideOrder.has(left.path) ? overrideOrder.get(left.path) : Number.MAX_SAFE_INTEGER;
    const rightOrder = overrideOrder.has(right.path) ? overrideOrder.get(right.path) : Number.MAX_SAFE_INTEGER;
    if (leftOrder !== rightOrder) return leftOrder - rightOrder;
    return left.path.localeCompare(right.path);
  });
};

export const extractSectionsFromAstro = (rawAstroSource = "") => {
  if (!rawAstroSource) return [];

  let markup = rawAstroSource
    .replace(/^---[\s\S]*?---/, "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, " ")
    .replace(/<a\b[^>]*class=["'][^"']*back-link[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, " ")
    .replace(/<(?:span|div)\b[^>]*class=["'][^"']*sr-only[^"']*["'][^>]*>[\s\S]*?<\/(?:span|div)>/gi, " ")
    .replace(/<(?:span|div)\b[^>]*aria-hidden=["']true["'][^>]*>[\s\S]*?<\/(?:span|div)>/gi, " ")
    .replace(/<(?:Icon|Image)\b[^>]*\/?>/gi, " ");

  // Convert definition term + definition pairs into readable "Term: Definition" blocks
  markup = markup.replace(
    /<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi,
    (_, term, def) => `<p>${cleanInlineHtml(term)}: ${cleanInlineHtml(def)}</p>`
  );

  const tokenRegex =
    /<(span|div)\b[^>]*class=["'][^"']*(entry-role|entry-org|tagline|meta-line|abstract-label)[^"']*["'][^>]*>([\s\S]*?)<\/\1>|<h([1-3])\b([^>]*)>([\s\S]*?)<\/h\4>|<(p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\7>|<(section|div)\b([^>]*)>/gi;

  const sections = [];
  let sectionAnchor = "";
  let parentHeading = "";
  let currentSection = { heading: "", anchor: "", paragraphs: [] };
  let pendingEntryContext = "";

  const pushCurrentSectionIfNonEmpty = () => {
    if (currentSection.paragraphs.length > 0) {
      sections.push(currentSection);
    }
  };

  let match;
  while ((match = tokenRegex.exec(markup)) !== null) {
    const [
      ,
      ,
      specialClass,
      specialInner,
      headingLevel,
      headingAttrs,
      headingInner,
      blockTag,
      blockInner,
      containerTag,
      containerAttrs,
    ] = match;

    if (containerTag) {
      const tagLower = containerTag.toLowerCase();
      const idMatch = containerAttrs.match(/\bid=["']([^"']+)["']/i);
      const isSection = tagLower === "section";
      const isSubsection = /\bsubsection\b/i.test(containerAttrs) && !/\bsubsection-title\b/i.test(containerAttrs);
      const isEntryCard = /\b(?:entry|project-card|activity-card)\b/i.test(containerAttrs) && !/\b(?:entry|project|activity)-(?:head|role|org|date|title|desc|teaser)\b/i.test(containerAttrs);

      if (isSection) {
        pushCurrentSectionIfNonEmpty();
        sectionAnchor = idMatch ? `#${idMatch[1]}` : "";
        parentHeading = "";
        currentSection = {
          heading: "",
          anchor: sectionAnchor,
          paragraphs: [],
        };
        pendingEntryContext = "";
      } else if (isSubsection) {
        pushCurrentSectionIfNonEmpty();
        const subAnchor = idMatch ? `#${idMatch[1]}` : sectionAnchor;
        currentSection = {
          heading: "",
          anchor: subAnchor,
          paragraphs: [],
        };
        pendingEntryContext = "";
      } else if (isEntryCard) {
        pushCurrentSectionIfNonEmpty();
        currentSection = {
          heading: parentHeading,
          anchor: idMatch ? `#${idMatch[1]}` : currentSection.anchor,
          paragraphs: [],
          isEntryBlock: true,
        };
        pendingEntryContext = "";
      }
      continue;
    }

    if (headingLevel) {
      const headingText = cleanInlineHtml(headingInner);
      if (!headingText) continue;
      const headingIdMatch = (headingAttrs || "").match(/\bid=["']([^"']+)["']/i);
      const resolvedAnchor = headingIdMatch ? `#${headingIdMatch[1]}` : currentSection.anchor;
      parentHeading = headingText;

      if (currentSection.paragraphs.length > 0) {
        sections.push(currentSection);
        currentSection = {
          heading: headingText,
          anchor: resolvedAnchor,
          paragraphs: [],
        };
      } else {
        currentSection.heading = headingText;
        currentSection.anchor = resolvedAnchor;
      }
      pendingEntryContext = "";
      continue;
    }

    if (specialClass) {
      const text = cleanInlineHtml(specialInner).replace(/^[·•–—-]\s*/, "").trim();
      if (!text) continue;
      const cls = specialClass.toLowerCase();
      if (cls === "entry-role") {
        pendingEntryContext = text;
        if (!currentSection.heading || currentSection.isEntryBlock) {
          currentSection.heading = text;
        }
      } else if (cls === "entry-org") {
        pendingEntryContext = pendingEntryContext ? `${pendingEntryContext} · ${text}` : text;
        if (!currentSection.heading || currentSection.isEntryBlock) {
          currentSection.heading = pendingEntryContext;
        }
      } else if (cls === "meta-line") {
        // Keep location/GPA lines concise without repeating the entry heading
        if (!/^[A-Za-z\s]+,\s*[A-Z]{2}\b/.test(text) || /GPA/i.test(text)) {
          currentSection.paragraphs.push(text);
        }
      } else {
        currentSection.paragraphs.push(text);
      }
      continue;
    }

    if (blockTag) {
      const text = cleanInlineHtml(blockInner);
      if (!text || /^Full experience\b|^Read the abstract\b|^Read an excerpt\b/i.test(text)) continue;
      currentSection.paragraphs.push(text);
    }
  }

  pushCurrentSectionIfNonEmpty();
  return sections;
};

const cleanMarkdownParagraph = (raw = "") =>
  decodeHtmlEntities(
    raw
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/<span\b[^>]*class=["'][^"']*img-caption[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/(^|\s)_([^_]+)_(\s|$)/g, "$1$2$3")
      .replace(/^\s*>\s?/gm, "")
      .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
  )
    .replace(/\s+/g, " ")
    .trim();

export const extractSectionsFromMarkdown = (rawMarkdown = "") => {
  if (!rawMarkdown) return [];

  const withoutFrontmatter = rawMarkdown
    .replace(/^---[\s\S]*?---/, "")
    .replace(/```[\s\S]*?```/g, " ");

  const lines = withoutFrontmatter.split(/\r?\n/);
  const sections = [];
  let currentSection = { heading: "", anchor: "", paragraphs: [] };
  let buffer = [];

  const flushParagraphBuffer = () => {
    if (!buffer.length) return;
    const rawBlock = buffer.join("\n").trim();
    buffer = [];
    if (!rawBlock) return;
    const cleaned = cleanMarkdownParagraph(rawBlock);
    if (cleaned.length >= 12) {
      currentSection.paragraphs.push(cleaned);
    }
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,3})\s+(.+?)\s*$/);
    if (headingMatch) {
      flushParagraphBuffer();
      if (currentSection.paragraphs.length > 0) {
        sections.push(currentSection);
      }
      const headingText = cleanMarkdownParagraph(headingMatch[2]);
      currentSection = {
        heading: headingText,
        anchor: headingText ? `#${slugifyHeading(headingText)}` : "",
        paragraphs: [],
      };
      continue;
    }

    if (!line.trim()) {
      flushParagraphBuffer();
      continue;
    }

    // Flush between distinct list items so long bibliography lists split cleanly
    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line) && buffer.length > 0) {
      flushParagraphBuffer();
    }

    buffer.push(line);
  }

  flushParagraphBuffer();
  if (currentSection.paragraphs.length > 0) {
    sections.push(currentSection);
  }

  return sections;
};

export const splitIntoSentences = (text = "") => {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const parts = normalized.split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘(])/);
  return parts.map((part) => part.trim()).filter(Boolean);
};

export const buildPageChunks = (page, sections = [], options = {}) => {
  const targetChars = options.targetChars ?? 480;
  const maxChars = options.maxChars ?? 680;
  const chunks = [];

  const topicList = [...new Set([...(page.keywords || []), ...(page.tags || [])])].filter(Boolean);
  const metadataSummary = [
    page.title,
    page.description,
    topicList.length ? `Topics: ${topicList.slice(0, 45).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(". ");

  if (metadataSummary) {
    chunks.push({
      text: page.description || page.title,
      embedText: metadataSummary.slice(0, maxChars + 200),
      heading: "",
      anchor: "",
      isMetadata: true,
    });
  }

  const pushProseChunk = (text, heading, anchor) => {
    const cleanText = text.replace(/\s+/g, " ").trim();
    if (!cleanText) return;
    const prefix = heading && heading.toLowerCase() !== (page.title || "").toLowerCase()
      ? `${page.title} — ${heading}: `
      : `${page.title}: `;
    chunks.push({
      text: cleanText,
      embedText: `${prefix}${cleanText}`,
      heading: heading || "",
      anchor: anchor || "",
      isMetadata: false,
    });
  };

  for (const section of sections) {
    const heading = section.heading || "";
    const anchor = section.anchor || "";
    let current = "";

    for (const paragraph of section.paragraphs || []) {
      const cleanPara = paragraph.replace(/\s+/g, " ").trim();
      if (!cleanPara) continue;

      if (cleanPara.length > maxChars) {
        if (current) {
          pushProseChunk(current, heading, anchor);
          current = "";
        }
        const sentences = splitIntoSentences(cleanPara);
        let sentenceWindow = [];
        let windowLen = 0;

        for (const sentence of sentences) {
          if (sentence.length > maxChars) {
            if (sentenceWindow.length) {
              pushProseChunk(sentenceWindow.join(" "), heading, anchor);
              sentenceWindow = [];
              windowLen = 0;
            }
            for (let offset = 0; offset < sentence.length; offset += targetChars) {
              pushProseChunk(sentence.slice(offset, offset + maxChars), heading, anchor);
            }
            continue;
          }

          if (windowLen + sentence.length + 1 > maxChars && sentenceWindow.length > 0) {
            pushProseChunk(sentenceWindow.join(" "), heading, anchor);
            const overlap = sentenceWindow[sentenceWindow.length - 1];
            if (overlap && overlap.length + sentence.length + 1 <= maxChars) {
              sentenceWindow = [overlap, sentence];
              windowLen = overlap.length + 1 + sentence.length;
            } else {
              sentenceWindow = [sentence];
              windowLen = sentence.length;
            }
          } else {
            sentenceWindow.push(sentence);
            windowLen += (windowLen ? 1 : 0) + sentence.length;
          }
        }

        if (sentenceWindow.length) {
          pushProseChunk(sentenceWindow.join(" "), heading, anchor);
        }
        continue;
      }

      if (!current) {
        current = cleanPara;
      } else if (current.length + 1 + cleanPara.length <= targetChars) {
        current = `${current} ${cleanPara}`;
      } else {
        pushProseChunk(current, heading, anchor);
        current = cleanPara;
      }
    }

    if (current) {
      pushProseChunk(current, heading, anchor);
    }
  }

  return chunks;
};

export const extractPlainBodyFromSections = (sections = []) =>
  sections
    .flatMap((section) => [section.heading, ...(section.paragraphs || [])])
    .filter(Boolean)
    .join("\n");

const uint8ToBase64 = (bytes) => {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

const base64ToUint8 = (base64) => {
  if (typeof atob === "function") {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  const buf = Buffer.from(base64, "base64");
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
};

// Scale-free per-vector Int8 quantization: scales each unit vector to use the full
// [-127, 127] dynamic range, then L2-normalizes on decode (>0.9998 cosine fidelity).
export const quantizeUnitVectorsToBase64 = (vectors = [], dims = 384) => {
  const bytes = new Uint8Array(vectors.length * dims);
  const int8 = new Int8Array(bytes.buffer);

  for (let vIdx = 0; vIdx < vectors.length; vIdx += 1) {
    const vector = vectors[vIdx];
    let maxAbs = 0;
    for (let d = 0; d < dims; d += 1) {
      const abs = Math.abs(vector[d] || 0);
      if (abs > maxAbs) maxAbs = abs;
    }
    const scale = maxAbs > 0 ? 127 / maxAbs : 0;
    const baseOffset = vIdx * dims;
    for (let d = 0; d < dims; d += 1) {
      const quantized = Math.round((vector[d] || 0) * scale);
      int8[baseOffset + d] = quantized > 127 ? 127 : quantized < -127 ? -127 : quantized;
    }
  }

  return uint8ToBase64(bytes);
};

export const decodeBase64UnitVectors = (base64 = "", count = 0, dims = 384) => {
  if (!base64 || count <= 0) return [];
  const bytes = base64ToUint8(base64);
  const int8 = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vectors = new Array(count);

  for (let vIdx = 0; vIdx < count; vIdx += 1) {
    const out = new Float32Array(dims);
    const baseOffset = vIdx * dims;
    let normSq = 0;
    for (let d = 0; d < dims; d += 1) {
      const val = int8[baseOffset + d] || 0;
      out[d] = val;
      normSq += val * val;
    }
    const invNorm = normSq > 0 ? 1 / Math.sqrt(normSq) : 0;
    for (let d = 0; d < dims; d += 1) {
      out[d] *= invNorm;
    }
    vectors[vIdx] = out;
  }

  return vectors;
};

const stripRichText = (html = "") =>
  cleanInlineHtml(String(html).replace(/\{\{base\}\}/g, "/"));

const formatExperienceSections = (items = [], anchor = "") =>
  items.map((entry) => {
    const heading =
      entry.org && entry.org !== entry.role ? `${entry.role} · ${entry.org}` : entry.role;
    const paragraphs = (entry.resolved?.bullets ?? [])
      .map((b) => stripRichText(`${b.lead ? `${b.lead} ` : ""}${b.html}`))
      .filter(Boolean);
    return { heading, anchor, paragraphs };
  });

const formatProjectSections = (items = [], anchor = "") =>
  items.map((project) => ({
    heading: project.title,
    anchor,
    paragraphs: [stripRichText(project.resolved?.html ?? "")].filter(Boolean),
  }));

/**
 * Builds structured search sections for pages whose content is sourced from
 * `src/data/career.js` and `src/data/origins.js`.
 */
export const buildCareerSearchSections = ({
  experiences = [],
  projects = [],
  academicEntries = [],
  musicEntries = [],
  researchEntries = [],
  publications = [],
  origins = [],
  originCategories = [],
  resolveVariant,
}) => {
  const sectionsByPath = new Map();

  const homeExp = experiences
    .filter((e) => e.pages?.includes("home"))
    .map((e) => ({ ...e, resolved: resolveVariant(e, "home") }));
  const homeProj = projects.map((p) => ({ ...p, resolved: resolveVariant(p, "home") }));
  sectionsByPath.set("", [
    ...formatExperienceSections(homeExp, "#experience"),
    ...formatProjectSections(homeProj, "#projects"),
  ]);

  const expAll = experiences
    .filter((e) => e.pages?.includes("experience"))
    .map((e) => ({ ...e, resolved: resolveVariant(e, "experience") }));
  const expProj = projects.map((p) => ({ ...p, resolved: resolveVariant(p, "experience") }));
  sectionsByPath.set("experience/", [
    ...formatExperienceSections(expAll, ""),
    ...formatProjectSections(expProj, ""),
  ]);

  for (const entry of experiences) {
    if (!entry.slug || !entry.variants?.detail) continue;
    const d = entry.variants.detail;
    const sections = [];
    if (d.introHtml) {
      sections.push({
        heading: entry.org || entry.role,
        anchor: "",
        paragraphs: [stripRichText(d.introHtml)].filter(Boolean),
      });
    }
    for (const sub of d.subEntries ?? []) {
      sections.push({
        heading: stripRichText(sub.titleHtml),
        anchor: "",
        paragraphs: [stripRichText(sub.descHtml)].filter(Boolean),
      });
    }
    if ((d.bullets ?? []).length > 0 || d.closingHtml) {
      sections.push({
        heading: entry.role,
        anchor: "",
        paragraphs: [
          ...(d.bullets ?? []).map((b) => stripRichText(b)),
          ...(d.closingHtml ? [stripRichText(d.closingHtml)] : []),
        ].filter(Boolean),
      });
    }
    sectionsByPath.set(`experience/${entry.slug}/`, sections);
  }

  sectionsByPath.set(
    "academic/",
    academicEntries.map((item) => ({
      heading: item.org ? `${item.title} · ${item.org}` : item.title,
      anchor: "",
      paragraphs: [
        ...(item.metaLine && /GPA/i.test(item.metaLine) ? [item.metaLine] : []),
        ...(item.descHtml ? [stripRichText(item.descHtml)] : []),
      ].filter(Boolean),
    }))
  );

  sectionsByPath.set(
    "music/",
    musicEntries.map((item) => ({
      heading: item.title,
      anchor: "",
      paragraphs: [stripRichText(item.descHtml)].filter(Boolean),
    }))
  );

  const researchSections = researchEntries.map((item) => ({
    heading: item.title,
    anchor: item.anchor ? `#${item.anchor}` : "",
    paragraphs: [
      ...(item.blurbHtml ? [stripRichText(item.blurbHtml)] : []),
      ...(item.introHtml ? [stripRichText(item.introHtml)] : []),
      ...(item.findings ?? []).map((f) => `${f.term}: ${stripRichText(f.def)}`),
      ...(item.bodyParagraphs ?? []).map((p) => stripRichText(p)),
    ].filter(Boolean),
  }));
  if (publications.length > 0) {
    researchSections.push({
      heading: "Publications & Presentations",
      anchor: "",
      paragraphs: publications.map((p) => stripRichText(p)).filter(Boolean),
    });
  }
  sectionsByPath.set("research/", researchSections);

  sectionsByPath.set(
    "origins/",
    originCategories.map((cat) => ({
      heading: cat.title,
      anchor: "",
      paragraphs: origins
        .filter((o) => o.category === cat.id)
        .map((o) => `${o.title} (${o.date}): ${o.teaser}`),
    }))
  );

  for (const origin of origins) {
    const sections = [
      {
        heading: origin.title,
        anchor: "",
        paragraphs: (origin.paragraphs ?? []).map((p) => stripRichText(p)).filter(Boolean),
      },
    ];
    for (const abs of origin.abstracts ?? []) {
      sections.push({
        heading: abs.label,
        anchor: "",
        paragraphs: (abs.paragraphs ?? []).map((p) => stripRichText(p)).filter(Boolean),
      });
    }
    sectionsByPath.set(`origins/${origin.slug}/`, sections);
  }

  return sectionsByPath;
};

/**
 * Discovers static `.astro` pages AND dynamic `[slug]` pages derived from
 * `career.js` and `origins.js`, returning unified metadata for Layout & search-index.
 */
export const discoverAllSitePages = (
  rawAstroFilesMap = {},
  searchablePagesOverrides = [],
  { experiences = [], origins = [] } = {},
  base = "/"
) => {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  const staticPages = discoverSitePages(rawAstroFilesMap, searchablePagesOverrides, normalizedBase);
  const byPath = new Map(staticPages.map((p) => [p.path, p]));

  for (const entry of experiences) {
    if (!entry.slug || !entry.variants?.detail) continue;
    const routePath = `experience/${entry.slug}/`;
    const d = entry.variants.detail;
    const title = (d.pageTitle || entry.role).replace(/\s+[—–-]\s+Rahul Jain$/i, "").trim();
    byPath.set(routePath, {
      title,
      path: routePath,
      description: d.description || "",
      keywords: [...(entry.keywords ?? [])],
      tags: [...(entry.careerTags ?? [])],
      date: entry.date || "",
      url: normalizedBase + routePath,
      section: "Experience",
      rawSource: "",
    });
  }

  for (const origin of origins) {
    const routePath = `origins/${origin.slug}/`;
    byPath.set(routePath, {
      title: origin.title,
      path: routePath,
      description: origin.description || origin.teaser || "",
      keywords: [...(origin.keywords ?? [])],
      tags: [...(origin.careerTags ?? [])],
      date: origin.date || "",
      url: normalizedBase + routePath,
      section: "Origins",
      rawSource: "",
    });
  }

  return Array.from(byPath.values());
};
