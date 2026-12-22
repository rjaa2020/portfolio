import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const read = (relPath) => fs.readFileSync(path.resolve(ROOT_DIR, relPath), "utf8");

const layoutSource = read("src/layouts/Layout.astro");
const globalCss = read("src/styles/global.css");

describe("Portfolio Theme & Feedback Requirements", () => {
  it("keeps the Inked Light theme only, with no dark mode or theme toggle", () => {
    expect(layoutSource).not.toContain('id="theme-toggle"');
    expect(layoutSource).not.toContain("setupThemeToggle");
    expect(layoutSource).not.toContain("portfolio-theme-mode");

    expect(globalCss).toMatch(/:root\s*\{[^}]*color-scheme:\s*light;/s);
    expect(globalCss).not.toContain('html[data-mode="dark"]');
    expect(globalCss).not.toContain('html[data-theme="inked"]');
  });

  it("keeps all typography sans-serif (no Cormorant, Newsreader, or Papyrus)", () => {
    expect(layoutSource).toContain("Plus+Jakarta+Sans");
    expect(layoutSource).toContain("JetBrains+Mono");
    expect(layoutSource).not.toMatch(/Cormorant|Newsreader|Papyrus/i);

    expect(globalCss).not.toMatch(/Cormorant|Newsreader|Papyrus/i);
    expect(globalCss).toMatch(/--sans:\s*"Plus Jakarta Sans"/);
  });

  it("keeps topbar fixed and header-row uncluttered so semantic search is not cut off", () => {
    expect(layoutSource).not.toContain('class="header-actions"');
    expect(globalCss).toMatch(/\.topbar\s*\{[^}]*position:\s*fixed;/s);
    expect(globalCss).not.toMatch(/\.topbar,\s*\n?main,/);
  });

  it("allows text blocks to span the full column width without narrower max-width caps", () => {
    const extractRule = (selector) => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = globalCss.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "m"));
      return match ? match[1] : "";
    };

    for (const selector of [".lede", ".page-lede", ".pull-quote", ".post-thesis", ".post-body"]) {
      expect(extractRule(selector)).not.toContain("max-width");
    }
  });

  it("preserves performance guardrails and uses only original CSS/SVG motifs", () => {
    expect(globalCss).not.toContain("feDisplacementMap");
    expect(globalCss).not.toContain("mix-blend-mode");

    expect(globalCss).toContain("pointer-events: none;");
    expect(globalCss).toContain("contain: strict;");
    expect(globalCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.ambient-motes\s*\{\s*display:\s*none;/s);

    const gameTerms = /hollow\s*knight|silksong|cult\s*of\s*the\s*lamb|don't\s*starve|disco\s*elysium/i;
    expect(layoutSource).not.toMatch(gameTerms);
    expect(globalCss).not.toMatch(gameTerms);
  });

  it("uses first-person phrasing for all personal photo captions/alt text", () => {
    const photoFiles = [
      "src/pages/index.astro",
      "src/pages/academic.astro",
      "src/pages/music.astro",
      "src/pages/research.astro",
    ];

    for (const file of photoFiles) {
      const src = read(file);
      const imageTags = src.match(/<Image\b[^>]*>/g) ?? [];
      expect(imageTags.length).toBeGreaterThan(0);

      for (const tag of imageTags) {
        const altMatch = tag.match(/\balt="([^"]*)"/);
        expect(altMatch).not.toBeNull();
        const alt = altMatch[1];
        expect(alt).not.toContain("Rahul Jain");
        expect(alt).toMatch(/\b(Me|My)\b/);
      }
    }
  });
});
