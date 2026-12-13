import { describe, it, expect } from "vitest";
import {
  terms,
  stem,
  highlightExact,
  keywordScore,
  getMatchContext,
  chunksFor,
  rankHybridResults,
  normalizePageUrl,
  computeSiteTopSemanticScore,
  rankCurrentPagePassages,
} from "./search.js";
import {
  extractSectionsFromAstro,
  extractSectionsFromMarkdown,
  buildPageChunks,
  quantizeUnitVectorsToBase64,
  decodeBase64UnitVectors,
} from "./search-content.js";

describe("Search Integration Tests", () => {
  describe("End-to-end search workflow", () => {
    it("should find results for 'machine learning' query", () => {
      const query = "machine learning";
      const queryTerms = terms(query);

      expect(queryTerms).toContain("machine");
      expect(queryTerms).toContain("learning");

      const page = {
        title: "Machine Learning Engineering",
        description: "Build machine learning systems",
        keywords: ["machine-learning", "ai", "deep-learning"],
        tags: ["python", "tensorflow"],
        body: "This course covers machine learning fundamentals",
      };

      const score = keywordScore(page, queryTerms);
      expect(score).toBeGreaterThan(0);

      const context = getMatchContext(page, queryTerms);
      expect(context.length).toBeGreaterThan(0);
    });

    it("should correctly rank multiple results by relevance", () => {
      const queryTerms = terms("data analytics");

      const page1 = {
        title: "Data Analytics Platform",
        description: "Analytics dashboard",
        keywords: ["data", "analytics", "visualization"],
        tags: [],
        body: "Advanced analytics",
      };

      const page2 = {
        title: "General Blog",
        description: "A blog about various topics",
        keywords: [],
        tags: [],
        body: "I discussed data analytics in this post about analytics tools",
      };

      const score1 = keywordScore(page1, queryTerms);
      const score2 = keywordScore(page2, queryTerms);

      expect(score1).toBeGreaterThan(score2);
    });

    it("should handle typos and stemming correctly", () => {
      const query = "engineering";
      const queryTerms = terms(query);
      const stemmedTerms = queryTerms.map(stem);

      const page = {
        title: "Engineers at Work",
        description: "Professional engineers",
        keywords: ["engineer", "engineering"],
        tags: [],
        body: "Learn about engineers",
      };

      const score = keywordScore(page, stemmedTerms);
      expect(score).toBeGreaterThan(0);
    });

    it("should highlight matching terms in results", () => {
      const query = "python programming";
      const highlighted = highlightExact("Python is great for programming", query);

      expect(highlighted).toContain("<mark>Python</mark>");
      expect(highlighted).toContain("<mark>programming</mark>");
    });

    it("should not highlight partial word matches", () => {
      const query = "engineer";
      const highlighted = highlightExact("This is engineering work", query);

      expect(highlighted).not.toContain("<mark>engineer");
    });

    it("should handle special characters in search query", () => {
      const query = "data-science & AI";
      const queryTerms = terms(query);

      expect(queryTerms).toContain("data-science");
      expect(queryTerms).toContain("ai");
    });
  });

  describe("Content chunking for semantic search", () => {
    it("should create chunks for long documents", () => {
      const page = {
        title: "Long Article",
        description: "A comprehensive guide",
        keywords: ["guide", "reference"],
        tags: ["tutorial"],
        body: "A".repeat(5000),
      };

      const chunks = chunksFor(page);
      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach((chunk) => {
        expect(chunk.length).toBeGreaterThan(0);
      });
    });

    it("should include metadata in chunks", () => {
      const page = {
        title: "Quick Reference",
        description: "Essential information",
        keywords: ["api", "documentation"],
        tags: ["tech"],
        body: "Details about the API",
      };

      const chunks = chunksFor(page);
      expect(chunks[0]).toContain("Quick Reference");
      expect(chunks[0]).toContain("Essential information");
      expect(chunks[0]).toContain("api");
    });

    it("should handle empty body text", () => {
      const page = {
        title: "Title Only",
        description: "",
        keywords: [],
        tags: [],
        body: "",
      };

      const chunks = chunksFor(page);
      expect(chunks.length).toBe(1);
      expect(chunks[0]).toContain("Title Only");
    });
  });

  describe("End-to-end build-to-browser hybrid search pipeline", () => {
    it("should extract sections, quantize embeddings, decode, and rank hybrid results with section anchors", () => {
      const dims = 8;
      const researchAstro = `---
import Layout from "../layouts/Layout.astro";
---
<Layout title="AI & Decision Making Research — Rahul Jain">
  <div class="subsection" id="hexxed">
    <h2 class="subsection-title">Senior Thesis &amp; Hexxed</h2>
    <p class="blurb">Players occasionally jumped from a low-reward strategy straight to a high-reward one with no gradual ramp.</p>
  </div>
</Layout>`;
      const essayMd = `---
title: "AI Thought Partners"
---
## The Problem

![Flowchart](./ash-wiley.png)
<span class="img-caption">Stages of insight</span>

Without the **struggle of the search**, cognitive restructuring never happens.`;

      const researchSections = extractSectionsFromAstro(researchAstro);
      const essaySections = extractSectionsFromMarkdown(essayMd);

      const researchPage = {
        title: "AI & Decision Making Research",
        description: "Research on reinforcement learning and human cognition.",
        keywords: ["Hexxed", "reinforcement learning"],
        tags: [],
        url: "/portfolio/research/",
        section: "Research",
      };
      const essayPage = {
        title: "AI Thought Partners",
        description: "AI thought partners and cognitive struggle.",
        keywords: ["productive-struggle", "insight"],
        tags: ["productive-struggle", "insight"],
        url: "/portfolio/writing/ai-thought-partners/",
        section: "Writing",
      };
      const musicPage = {
        title: "Music",
        description: "Jazz tenor saxophone and performance.",
        keywords: ["saxophone", "jazz"],
        tags: [],
        url: "/portfolio/music/",
        section: "Music",
      };

      const researchChunks = buildPageChunks(researchPage, researchSections);
      const essayChunks = buildPageChunks(essayPage, essaySections);
      const musicChunks = buildPageChunks(musicPage, []);

      // Simulate normalized 8-dim vectors along topic axes [insight, rl, music, ...]
      const normalizeVec = (arr) => {
        const norm = Math.sqrt(arr.reduce((s, v) => s + v * v, 0));
        return arr.map((v) => v / norm);
      };

      const researchVecs = researchChunks.map((_, idx) =>
        normalizeVec(idx === 0 ? [0.6, 0.8, 0, 0, 0, 0, 0, 0] : [0.85, 0.52, 0, 0, 0, 0, 0, 0])
      );
      const essayVecs = essayChunks.map((_, idx) =>
        normalizeVec(idx === 0 ? [0.7, 0.2, 0, 0.6, 0, 0, 0, 0] : [0.92, 0.2, 0, 0.3, 0, 0, 0, 0])
      );
      const musicVecs = musicChunks.map(() => normalizeVec([0.05, 0.05, 0.99, 0, 0, 0, 0, 0]));

      const hydrate = (page, chunks, vecs) => {
        const b64 = quantizeUnitVectorsToBase64(vecs, dims);
        return {
          ...page,
          chunks: chunks.map((c) => ({ t: c.text, h: c.heading, a: c.anchor, m: c.isMetadata ? 1 : 0 })),
          embeddings: decodeBase64UnitVectors(b64, chunks.length, dims),
        };
      };

      const corpus = [
        hydrate(researchPage, researchChunks, researchVecs),
        hydrate(essayPage, essayChunks, essayVecs),
        hydrate(musicPage, musicChunks, musicVecs),
      ];

      // Conceptual query with zero exact keyword overlap: "sudden mental breakthroughs"
      const queryVec = normalizeVec([0.95, 0.28, 0, 0.1, 0, 0, 0, 0]);
      const ranked = rankHybridResults(corpus, "sudden mental breakthroughs", queryVec);

      expect(ranked.map((p) => p.url)).toEqual([
        "/portfolio/writing/ai-thought-partners/",
        "/portfolio/research/",
      ]);
      expect(ranked[0].semanticMatch?.anchor).toBe("#the-problem");
      expect(ranked[0].semanticMatch?.text).not.toContain("ash-wiley.png");
      expect(ranked[1].semanticMatch?.anchor).toBe("#hexxed");

      // When the visitor is currently viewing /portfolio/research/, "On this page" pins the #hexxed passage
      // and filters /portfolio/research/ out of the lower site-wide list so it isn't duplicated.
      const activeUrl = normalizePageUrl("/portfolio/research");
      const activePage = corpus.find((p) => normalizePageUrl(p.url) === activeUrl);
      const siteTop = computeSiteTopSemanticScore(corpus, queryVec);
      const onThisPageHits = rankCurrentPagePassages(activePage, "sudden mental breakthroughs", queryVec, {
        siteTopSemanticScore: siteTop,
      });
      const otherPages = ranked.filter((p) => normalizePageUrl(p.url) !== activeUrl);

      expect(onThisPageHits.length).toBe(1);
      expect(onThisPageHits[0].heading).toBe("Senior Thesis & Hexxed");
      expect(onThisPageHits[0].anchor).toBe("#hexxed");
      expect(otherPages.map((p) => p.url)).toEqual(["/portfolio/writing/ai-thought-partners/"]);
    });
  });

  describe("Search result relevance scenarios", () => {
    it("should prioritize title matches over description", () => {
      const queryTerms = terms("strategic");
      const stemmedTerms = queryTerms.map(stem);

      const page1 = {
        title: "Strategic Planning",
        description: "General content",
        keywords: [],
        tags: [],
        body: "",
      };

      const page2 = {
        title: "General Article",
        description: "Discusses strategic approach to problems",
        keywords: [],
        tags: [],
        body: "",
      };

      expect(keywordScore(page1, stemmedTerms)).toBeGreaterThan(
        keywordScore(page2, stemmedTerms)
      );
    });

    it("should consider keyword field importance", () => {
      const queryTerms = terms("consulting");

      const page1 = {
        title: "Experience",
        description: "Background",
        keywords: ["consulting", "strategy", "business"],
        tags: [],
        body: "",
      };

      const page2 = {
        title: "Blog",
        description: "General content",
        keywords: [],
        tags: [],
        body: "I did some consulting work on a project",
      };

      expect(keywordScore(page1, queryTerms)).toBeGreaterThan(
        keywordScore(page2, queryTerms)
      );
    });

    it("should match across multiple query terms", () => {
      const queryTerms = ["data", "science"];

      const page = {
        title: "Data Science Guide",
        description: "Learn data science",
        keywords: ["machine learning"],
        tags: ["analytics"],
        body: "",
      };

      const score = keywordScore(page, queryTerms);
      expect(score).toBeGreaterThan(0);
    });
  });

  describe("Stop word filtering", () => {
    it("should filter common stop words", () => {
      const queryTerms = terms("the quick brown fox");

      expect(queryTerms).not.toContain("the");
      expect(queryTerms).toContain("quick");
      expect(queryTerms).toContain("brown");
      expect(queryTerms).toContain("fox");
    });

    it("should extract meaningful terms from natural language", () => {
      const query = "what is machine learning?";
      const queryTerms = terms(query);

      expect(queryTerms).not.toContain("what");
      expect(queryTerms).not.toContain("is");
      expect(queryTerms).toContain("machine");
      expect(queryTerms).toContain("learning");
    });
  });
});
