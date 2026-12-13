import { describe, it, expect } from "vitest";
import {
  EMBEDDING_CONFIG,
  normalize,
  terms,
  expandTerms,
  stem,
  escapeHtml,
  highlightExact,
  highlightPassage,
  keywordScore,
  getMatchContext,
  similarity,
  chunksFor,
  rankHybridResults,
  normalizePageUrl,
  computeSiteTopSemanticScore,
  rankCurrentPagePassages,
} from "./search.js";
import {
  decodeHtmlEntities,
  slugifyHeading,
  astroFileToRoutePath,
  discoverSitePages,
  extractSectionsFromAstro,
  extractSectionsFromMarkdown,
  buildPageChunks,
  quantizeUnitVectorsToBase64,
  decodeBase64UnitVectors,
} from "./search-content.js";

describe("Search Utilities", () => {
  describe("EMBEDDING_CONFIG", () => {
    it("should configure Xenova/bge-small-en-v1.5 with CLS pooling and asymmetric query prefix", () => {
      expect(EMBEDDING_CONFIG.model).toBe("Xenova/bge-small-en-v1.5");
      expect(EMBEDDING_CONFIG.pooling).toBe("cls");
      expect(EMBEDDING_CONFIG.normalize).toBe(true);
      expect(EMBEDDING_CONFIG.dims).toBe(384);
      expect(EMBEDDING_CONFIG.queryPrefix).toContain("Represent this sentence");
    });
  });

  describe("normalize", () => {
    it("should lowercase text", () => {
      expect(normalize("HELLO WORLD")).toBe("hello world");
    });

    it("should remove special characters", () => {
      expect(normalize("Hello, World!")).toBe("hello  world ");
    });

    it("should remove punctuation but keep hyphens", () => {
      expect(normalize("data-engineering")).toBe("data-engineering");
    });

    it("should handle mixed content", () => {
      expect(normalize("Forward-Deploy'd Engineer (2024)")).toBe("forward-deploy d engineer  2024 ");
    });
  });

  describe("terms & expandTerms", () => {
    it("should split normalized text into terms", () => {
      expect(terms("hello world")).toEqual(["hello", "world"]);
    });

    it("should filter out stop words", () => {
      expect(terms("the quick brown fox")).toEqual(["quick", "brown", "fox"]);
    });

    it("should filter terms shorter than 2 chars", () => {
      expect(terms("a very good day")).toEqual(["very", "good", "day"]);
    });

    it("should handle empty strings", () => {
      expect(terms("")).toEqual([]);
    });

    it("should extract compound terms with hyphens", () => {
      expect(terms("data-engineering machine-learning")).toEqual(["data-engineering", "machine-learning"]);
    });

    it("should expand hyphenated compounds into sub-tokens", () => {
      expect(expandTerms(["machine-learning", "ai-in-education"])).toEqual([
        "machine-learning",
        "machine",
        "learning",
        "ai-in-education",
        "ai",
        "education",
      ]);
    });
  });

  describe("stem", () => {
    it("should remove plural 's'", () => {
      expect(stem("engineers")).toBe("engineer");
    });

    it("should handle 'ies' to 'y'", () => {
      expect(stem("strategies")).toBe("strategy");
    });

    it("should remove 'ing'", () => {
      expect(stem("engineering")).toBe("engineer");
    });

    it("should remove 'ed'", () => {
      expect(stem("deployed")).toBe("deploy");
    });

    it("should handle 'es' ending", () => {
      expect(stem("passes")).toBe("pass");
    });

    it("should not modify words without common endings", () => {
      expect(stem("data")).toBe("data");
    });
  });

  describe("escapeHtml", () => {
    it("should escape ampersands", () => {
      expect(escapeHtml("Tom & Jerry")).toBe("Tom &amp; Jerry");
    });

    it("should escape angle brackets", () => {
      expect(escapeHtml("<script>alert('xss')</script>")).toBe("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;");
    });

    it("should escape quotes", () => {
      expect(escapeHtml('He said "Hello"')).toBe("He said &quot;Hello&quot;");
    });

    it("should handle empty strings", () => {
      expect(escapeHtml("")).toBe("");
    });

    it("should escape mixed HTML", () => {
      expect(escapeHtml('<div data-id="123">Content & Code</div>')).toBe(
        "&lt;div data-id=&quot;123&quot;&gt;Content &amp; Code&lt;/div&gt;"
      );
    });
  });

  describe("highlightExact", () => {
    it("should highlight exact word matches with word boundaries", () => {
      const result = highlightExact("Learning machine learning", "learning");
      expect(result).toContain("<mark>Learning</mark>");
      expect(result).toContain("<mark>learning</mark>");
    });

    it("should not highlight partial matches", () => {
      const result = highlightExact("engineering", "engineer");
      expect(result).not.toContain("<mark>");
    });

    it("should escape HTML before highlighting", () => {
      const result = highlightExact("<script>analytics</script>", "analytics");
      expect(result).toContain("&lt;script&gt;");
      expect(result).toContain("<mark>analytics</mark>");
    });

    it("should handle multiple query terms", () => {
      const result = highlightExact("data science and machine learning", "data learning");
      expect((result.match(/<mark>/g) || []).length).toBe(2);
    });

    it("should return escaped text when no matches", () => {
      const result = highlightExact("hello world", "xyz");
      expect(result).toBe("hello world");
      expect(result).not.toContain("<mark>");
    });

    it("should highlight nonprofit when searching for ngo", () => {
      const result = highlightExact("A nonprofit founder", "ngo");
      expect(result).toContain("<mark>nonprofit</mark>");
    });
  });

  describe("highlightPassage", () => {
    it("should prefer exact yellow marks when query terms appear verbatim", () => {
      const result = highlightPassage("Built a HIPAA compliance engine.", "hipaa", "hybrid");
      expect(result).toContain("<mark>HIPAA</mark>");
      expect(result).not.toContain("semantic-highlight");
    });

    it("should highlight the leading sentence in soft semantic-highlight when no exact words match", () => {
      const result = highlightPassage(
        "Built a local-first PHI tokenization engine. Scales across 80 partner hospitals.",
        "healthcare privacy",
        "semantic"
      );
      expect(result).toContain('<mark class="semantic-highlight">Built a local-first PHI tokenization engine.</mark>');
      expect(result).toContain("Scales across 80 partner hospitals.");
    });
  });

  describe("keywordScore", () => {
    it("should score higher for title matches", () => {
      const page1 = {
        title: "Data Engineering",
        description: "Some description",
        keywords: [],
        tags: [],
        body: "",
      };
      const page2 = {
        title: "Other Page",
        description: "Data engineering platform",
        keywords: [],
        tags: [],
        body: "",
      };
      const queryTerms = terms("data engineering");
      expect(keywordScore(page1, queryTerms)).toBeGreaterThan(keywordScore(page2, queryTerms));
    });

    it("should score keyword matches", () => {
      const page = {
        title: "Experience",
        description: "My work",
        keywords: ["analytics", "data science", "consulting"],
        tags: [],
        body: "",
      };
      const queryTerms = terms("analytics");
      expect(keywordScore(page, queryTerms)).toBeGreaterThan(0);
    });

    it("should score hyphenated tag matches", () => {
      const page = {
        title: "Article",
        description: "Content",
        keywords: [],
        tags: ["machine-learning", "python"],
        body: "",
      };
      const queryTerms = terms("machine-learning");
      expect(keywordScore(page, queryTerms)).toBeGreaterThan(0);
    });

    it("should score space-separated queries against hyphenated tags", () => {
      const page = {
        title: "Article",
        description: "Content",
        keywords: [],
        tags: ["machine-learning", "critical-thinking"],
        body: "",
      };
      const queryTerms = terms("critical thinking");
      expect(keywordScore(page, queryTerms)).toBeGreaterThan(0);
    });

    it("should score body text lowest", () => {
      const page = {
        title: "Title",
        description: "Description",
        keywords: [],
        tags: [],
        body: "data engineering content here",
      };
      const queryTerms = terms("data");
      expect(keywordScore(page, queryTerms)).toBe(1);
    });

    it("should return 0 for no matches", () => {
      const page = {
        title: "Title",
        description: "Description",
        keywords: [],
        tags: [],
        body: "Content",
      };
      const queryTerms = terms("xyz");
      expect(keywordScore(page, queryTerms)).toBe(0);
    });

    it("should match nonprofit pages when searching for ngo", () => {
      const page = {
        title: "Don't Be Broke",
        description: "A financial literacy project",
        keywords: ["nonprofit co-founder"],
        tags: [],
        body: "",
      };
      expect(keywordScore(page, terms("ngo"))).toBeGreaterThan(0);
    });
  });

  describe("getMatchContext", () => {
    it("should identify title matches", () => {
      const page = {
        title: "Machine Learning",
        description: "Content",
        keywords: [],
        tags: [],
      };
      expect(getMatchContext(page, terms("machine"))).toContain("title");
    });

    it("should identify keyword matches", () => {
      const page = {
        title: "Experience",
        description: "Content",
        keywords: ["data science", "analytics"],
        tags: [],
      };
      expect(getMatchContext(page, terms("analytics"))).toContain("keywords");
    });

    it("should identify hyphenated tag matches from space-separated queries", () => {
      const page = {
        title: "Article",
        description: "Content",
        keywords: [],
        tags: ["python", "machine-learning"],
      };
      expect(getMatchContext(page, terms("machine learning"))).toContain("tags");
    });

    it("should return empty array for no matches", () => {
      const page = {
        title: "Article",
        description: "Content",
        keywords: [],
        tags: [],
      };
      expect(getMatchContext(page, terms("xyz"))).toEqual([]);
    });

    it("should identify multiple match locations", () => {
      const page = {
        title: "Analytics Platform",
        description: "Content",
        keywords: ["analytics"],
        tags: [],
      };
      const context = getMatchContext(page, terms("analytics"));
      expect(context).toContain("title");
      expect(context).toContain("keywords");
    });
  });

  describe("similarity", () => {
    it("should calculate dot product between vectors", () => {
      expect(similarity([1, 0, 0], [1, 0, 0])).toBe(1);
    });

    it("should return 0 for orthogonal vectors", () => {
      expect(similarity([1, 0, 0], [0, 1, 0])).toBe(0);
    });

    it("should handle partial overlap", () => {
      expect(similarity([1, 1, 0], [1, 1, 0])).toBe(2);
    });

    it("should handle negative values", () => {
      expect(similarity([1, -1, 0], [1, 1, 0])).toBe(0);
    });
  });

  describe("chunksFor", () => {
    it("should create chunks of content", () => {
      const page = {
        title: "Test",
        description: "A".repeat(100),
        keywords: [],
        tags: [],
        body: "B".repeat(3000),
      };
      const chunks = chunksFor(page);
      expect(chunks.length).toBeGreaterThan(1);
    });

    it("should handle empty content", () => {
      const page = {
        title: "Test",
        description: "",
        keywords: [],
        tags: [],
        body: "",
      };
      const chunks = chunksFor(page);
      expect(chunks.length).toBe(1);
    });

    it("should include keywords in chunks", () => {
      const page = {
        title: "Title",
        description: "Desc",
        keywords: ["keyword1", "keyword2"],
        tags: [],
        body: "Body",
      };
      const chunks = chunksFor(page);
      expect(chunks[0]).toContain("keyword");
    });
  });

  describe("Page auto-discovery & section extraction (search-content)", () => {
    it("should map .astro paths to clean routes and skip dynamic or swap files", () => {
      expect(astroFileToRoutePath("/src/pages/index.astro")).toBe("");
      expect(astroFileToRoutePath("./origins/index.astro")).toBe("origins/");
      expect(astroFileToRoutePath("/src/pages/experience/graphite-group.astro")).toBe("experience/graphite-group/");
      expect(astroFileToRoutePath("/src/pages/writing/[...slug].astro")).toBeNull();
      expect(astroFileToRoutePath("/src/pages/.index.astro.swp")).toBeNull();
      expect(astroFileToRoutePath("/src/pages/404.astro")).toBeNull();
    });

    it("should auto-discover unlisted static .astro pages and merge search-pages overrides", () => {
      const rawFiles = {
        "/src/pages/index.astro": `<Layout title="Rahul Jain"><p class="lede">Welcome</p></Layout>`,
        "/src/pages/projects/new-tool.astro": `<Layout title="New Tool — Rahul Jain"><p class="page-lede">An auto-discovered project page.</p></Layout>`,
        "/src/pages/hidden.astro": `<!-- search-ignore --><Layout title="Hidden"><p>Secret</p></Layout>`,
        "/src/pages/writing/[...slug].astro": `<Layout><Content /></Layout>`,
      };
      const overrides = [["Home", "", "Curated home description", ["portfolio"]]];

      const discovered = discoverSitePages(rawFiles, overrides, "/portfolio/");
      expect(discovered.map((p) => p.url)).toEqual([
        "/portfolio/",
        "/portfolio/projects/new-tool/",
      ]);
      expect(discovered[0].description).toBe("Curated home description");
      expect(discovered[1].title).toBe("New Tool");
      expect(discovered[1].description).toBe("An auto-discovered project page.");
      expect(discovered[1].section).toBe("Projects");
    });

    it("should extract clean sections and #id anchors from .astro markup", () => {
      const astroSource = `---
import Layout from "../layouts/Layout.astro";
---
<Layout title="Research — Rahul Jain">
  <nav><a href="#hexxed">Skip</a></nav>
  <div class="subsection" id="hexxed">
    <h2 class="subsection-title">Senior Thesis &amp; Hexxed</h2>
    <p class="blurb">Studied <strong>10,000+ players</strong> on an NP-hard Knapsack task.</p>
    <dl><dt>Sticky</dt><dd>Players persisted with early strategies.</dd></dl>
  </div>
</Layout>`;
      const sections = extractSectionsFromAstro(astroSource);
      expect(sections.length).toBe(1);
      expect(sections[0].heading).toBe("Senior Thesis & Hexxed");
      expect(sections[0].anchor).toBe("#hexxed");
      expect(sections[0].paragraphs[0]).toContain("Studied 10,000+ players");
      expect(sections[0].paragraphs[1]).toBe("Sticky: Players persisted with early strategies.");
    });

    it("should strip Markdown images, captions, and formatting while preserving heading slugs", () => {
      const md = `---
title: "AI Thought Partners"
---

## Sources I'm drawing from

![Diagram](./fig1.png)

<span class="img-caption">Figure 1 caption (Ash &amp; Wiley, 2006)</span>

**Core claim** is that [productive struggle](https://example.com) builds *deep* insight.`;

      const sections = extractSectionsFromMarkdown(md);
      expect(sections.length).toBe(1);
      expect(sections[0].heading).toBe("Sources I'm drawing from");
      expect(sections[0].anchor).toBe("#sources-im-drawing-from");
      expect(sections[0].paragraphs[0]).toBe(
        "Core claim is that productive struggle builds deep insight."
      );
      expect(sections[0].paragraphs.join(" ")).not.toContain("fig1.png");
      expect(sections[0].paragraphs.join(" ")).not.toContain("img-caption");
    });

    it("should build 512-token-safe chunks and separate metadata chunks from display prose", () => {
      const page = {
        title: "Research",
        description: "Research overview",
        keywords: ["reinforcement learning", "neuroscience"],
        tags: [],
      };
      const longSentence = "Sentence about biological working memory and heterogeneous synaptic learning rates. ";
      const sections = [
        {
          heading: "Allen Institute",
          anchor: "#allen-institute",
          paragraphs: [longSentence.repeat(14)],
        },
      ];

      const chunks = buildPageChunks(page, sections, { targetChars: 350, maxChars: 500 });
      expect(chunks[0].isMetadata).toBe(true);
      const proseChunks = chunks.filter((c) => !c.isMetadata);
      expect(proseChunks.length).toBeGreaterThan(1);
      for (const chunk of proseChunks) {
        expect(chunk.text.length).toBeLessThanOrEqual(500);
        expect(chunk.anchor).toBe("#allen-institute");
        expect(chunk.embedText).toContain("Research — Allen Institute:");
        expect(chunk.text).not.toContain("Research — Allen Institute:");
      }
    });

    it("should round-trip quantize and decode 384-dim unit vectors with >0.999 cosine similarity", () => {
      const dims = 384;
      const raw = new Float32Array(dims);
      let normSq = 0;
      for (let i = 0; i < dims; i += 1) {
        raw[i] = Math.sin(i * 0.37) * 0.2;
        normSq += raw[i] * raw[i];
      }
      const norm = Math.sqrt(normSq);
      for (let i = 0; i < dims; i += 1) raw[i] /= norm;

      const encoded = quantizeUnitVectorsToBase64([raw], dims);
      const [decoded] = decodeBase64UnitVectors(encoded, 1, dims);
      expect(decoded.length).toBe(dims);
      expect(similarity(raw, decoded)).toBeGreaterThan(0.9995);
    });

    it("should decode Html entities and slugify headings consistently", () => {
      expect(decodeHtmlEntities("P&amp;L &middot; 2024&ndash;2026 &rarr;")).toBe("P&L · 2024–2026 →");
      expect(slugifyHeading("Sources I'm drawing from")).toBe("sources-im-drawing-from");
    });
  });

  describe("rankHybridResults", () => {
    it("should rank a high-confidence semantic match above a weak 1-word body match", () => {
      const queryVec = [1, 0, 0];
      const weakBodyPage = {
        title: "General Essay",
        description: "Thoughts on writing",
        keywords: [],
        tags: [],
        body: "Mentions hospital once in passing",
        url: "/writing/general/",
        chunks: [{ t: "Mentions hospital once in passing", h: "", a: "", m: 0 }],
        embeddings: [[0.46, 0.88, 0]],
      };
      const strongSemanticPage = {
        title: "Shields Health Experience",
        description: "Production healthcare engineering",
        keywords: ["HIPAA", "PHI"],
        tags: [],
        body: "Reversible PHI redaction across 80 partner clinics",
        url: "/experience/",
        chunks: [
          {
            t: "Built a local-first PHI tokenization engine across ~80 partner clinics.",
            h: "Shields Health",
            a: "#experience",
            m: 0,
          },
        ],
        embeddings: [[0.78, 0.62, 0]],
      };

      const rankedTwoTerm = rankHybridResults([weakBodyPage, strongSemanticPage], "hospital privacy", queryVec);
      expect(rankedTwoTerm[0].url).toBe("/experience/");
      expect(rankedTwoTerm[0].semanticMatch?.anchor).toBe("#experience");
      expect(rankedTwoTerm[1].url).toBe("/writing/general/");
      expect(rankedTwoTerm[1].semanticMatch).toBeNull();

      // On 3+ word natural language queries, incidental 1-word body noise with low semantic score is pruned
      const rankedMultiTerm = rankHybridResults(
        [weakBodyPage, strongSemanticPage],
        "hospital patient privacy protection",
        queryVec
      );
      expect(rankedMultiTerm.map((p) => p.url)).toEqual(["/experience/"]);
    });
  });

  describe("Current-page passage prioritization (normalizePageUrl & rankCurrentPagePassages)", () => {
    it("should normalize URLs consistently across trailing slashes, index.html, and branch prefixes", () => {
      expect(normalizePageUrl("/portfolio/experience")).toBe("/portfolio/experience/");
      expect(normalizePageUrl("/portfolio/experience/")).toBe("/portfolio/experience/");
      expect(normalizePageUrl("/portfolio/experience/index.html#top")).toBe("/portfolio/experience/");
      expect(normalizePageUrl("https://rjaa2020.github.io/portfolio/dev/research")).toBe(
        "/portfolio/dev/research/"
      );
      expect(normalizePageUrl("")).toBe("/");
    });

    it("should return up to 3 distinct matching passages on the current page and deduplicate overlapping chunks", () => {
      const page = {
        title: "Experience",
        description: "Professional history",
        keywords: ["HIPAA", "ITAR"],
        tags: [],
        url: "/portfolio/experience/",
        chunks: [
          { t: "Experience metadata", h: "", a: "", m: 1 },
          {
            t: "Built a local-first PHI detection and tokenization engine across 80 hospitals.",
            h: "Shields Health Solutions",
            a: "#shields",
            m: 0,
          },
          {
            // Overlapping sentence window from same section (should be deduplicated)
            t: "Built a local-first PHI detection and tokenization engine across 80 hospitals for safe LLM inference.",
            h: "Shields Health Solutions",
            a: "#shields",
            m: 0,
          },
          {
            t: "Migrated 3M+ ITAR-compliant aerospace CAD records with strict referential integrity.",
            h: "Dassault Systèmes",
            a: "#dassault",
            m: 0,
          },
          {
            t: "Developed alternative credit-risk models using behavioral repayment pipelines.",
            h: "Level Goals",
            a: "#level-goals",
            m: 0,
          },
          {
            t: "Supported linear algebra and neural network dynamics office hours.",
            h: "Pomona College",
            a: "#pomona",
            m: 0,
          },
        ],
        embeddings: [
          [0.7, 0.7, 0],
          [0.92, 0.39, 0],
          [0.89, 0.45, 0],
          [0.78, 0.62, 0],
          [0.68, 0.73, 0],
          [0.2, 0.98, 0],
        ],
      };

      const hits = rankCurrentPagePassages(page, "regulated data compliance pipelines", [1, 0, 0], {
        siteTopSemanticScore: 0.92,
      });

      // Returns all non-overlapping matching passages (deduplicating only the overlapping Shields sentence window)
      expect(hits.length).toBe(3);
      expect(hits.map((h) => h.heading)).toEqual([
        "Shields Health Solutions",
        "Level Goals",
        "Dassault Systèmes",
      ]);
      expect(hits[0].anchor).toBe("#shields");
      expect(hits[0].isOverview).toBe(false);
    });

    it("should return all distinct matching passages under the same role/section heading for UI grouping", () => {
      const homePage = {
        title: "Home",
        description: "Rahul Jain portfolio",
        keywords: [],
        tags: [],
        url: "/portfolio/",
        chunks: [
          { t: "Home metadata", h: "", a: "", m: 1 },
          {
            t: "Reversible PHI gateway & P&L pipeline across 80 partner hospitals.",
            h: "Forward Deployed Engineer · Shields Health Solutions",
            a: "#experience",
            m: 0,
          },
          {
            t: "Enterprise delivery with Boeing, Lockheed Martin, NVIDIA, and Ford.",
            h: "Forward Deployed Software Engineer · Dassault Systèmes",
            a: "#experience",
            m: 0,
          },
          {
            // Distinct bullets from the same role entry (both returned so UI groups them under one Dassault header)
            t: "Validation & CI/CD plugins that cut a 2M-part SysML check from 6 hours to 5 minutes.",
            h: "Forward Deployed Software Engineer · Dassault Systèmes",
            a: "#experience",
            m: 0,
          },
        ],
        embeddings: [
          [0.7, 0.7, 0],
          [0.82, 0.57, 0],
          [0.84, 0.54, 0],
          [0.83, 0.55, 0],
        ],
      };

      const hits = rankCurrentPagePassages(homePage, "engineer", [1, 0, 0], {
        siteTopSemanticScore: 0.84,
      });

      const dassaultHits = hits.filter((h) => h.heading.includes("Dassault"));
      expect(dassaultHits.length).toBe(2);
      expect(hits.length).toBe(3);
    });

    it("should return empty array when query is completely unrelated to the current page", () => {
      const mitPage = {
        title: "MIT INSPIRE",
        description: "Teen financial literacy and Bitcoin research.",
        keywords: ["Bitcoin", "financial literacy"],
        tags: [],
        url: "/portfolio/origins/mit-inspire/",
        chunks: [
          { t: "MIT INSPIRE metadata", h: "", a: "", m: 1 },
          { t: "Bitcoin acceptance correlated with GDP per capita and PISA scores.", h: "MIT INSPIRE", a: "", m: 0 },
        ],
        embeddings: [
          [0.1, 0.99, 0],
          [0.15, 0.98, 0],
        ],
      };
      const musicPage = {
        url: "/portfolio/music/",
        embeddings: [[0.91, 0.41, 0]],
      };
      const queryVec = [1, 0, 0];
      const topScore = computeSiteTopSemanticScore([mitPage, musicPage], queryVec);

      const hits = rankCurrentPagePassages(mitPage, "tenor saxophone jazz combo", queryVec, {
        siteTopSemanticScore: topScore,
      });
      expect(hits).toEqual([]);
    });

    it("should support 0ms livePassages before search-index.json finishes loading and fallback to metadata", () => {
      const livePage = {
        title: "Research",
        description: "Reinforcement learning and human cognition.",
        keywords: ["Neuro-Nav Toolkit"],
        tags: [],
        url: "/portfolio/research/",
        livePassages: [
          {
            text: "Players occasionally jumped from a low-reward strategy straight to a high-reward one.",
            heading: "Senior Thesis & Hexxed",
            anchor: "#hexxed",
            isMetadata: false,
          },
        ],
      };

      const liveHits = rankCurrentPagePassages(livePage, "low-reward strategy", null);
      expect(liveHits.length).toBe(1);
      expect(liveHits[0].anchor).toBe("#hexxed");

      // Curated keyword match not present verbatim in livePassages
      const metaHits = rankCurrentPagePassages(livePage, "Neuro-Nav", null);
      expect(metaHits.length).toBe(1);
      expect(metaHits[0].isOverview).toBe(true);
    });
  });
});
