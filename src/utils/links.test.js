import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  experiences,
  projects,
  academicEntries,
  musicEntries,
  researchEntries,
  publications,
} from "../data/career.js";
import { origins } from "../data/origins.js";
import { profile } from "../data/profile.js";
import { astroFileToRoutePath } from "./search-content.js";

const ROOT_DIR = process.cwd();
const DIST_DIR = path.resolve(ROOT_DIR, "dist");
const PAGES_DIR = path.resolve(ROOT_DIR, "src/pages");
const PUBLIC_DIR = path.resolve(ROOT_DIR, "public");
const WRITING_DIR = path.resolve(ROOT_DIR, "src/content/writing");
const rawBase = process.env.SITE_BASE ?? "/";
const SITE_BASE = rawBase === "/" ? "" : rawBase.replace(/\/+$/, "");

function walkFiles(dir, ext) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, ext));
    } else if (entry.isFile() && (!ext || entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function extractIds(html) {
  const ids = new Set();
  const idRegex = /\bid=["']([^"']+)["']/gi;
  let m;
  while ((m = idRegex.exec(html)) !== null) {
    ids.add(m[1]);
  }
  return ids;
}

function extractLinks(html) {
  const links = [];
  const attrRegex = /\b(?:href|src)=["']([^"']+)["']/gi;
  let m;
  while ((m = attrRegex.exec(html)) !== null) {
    links.push(m[1]);
  }
  return links;
}

function collectKnownSourceRoutes() {
  const routes = new Set();

  for (const file of walkFiles(PAGES_DIR, ".astro")) {
    const route = astroFileToRoutePath(file);
    if (route !== null) routes.add(route);
  }
  for (const entry of experiences) {
    if (entry.slug && entry.variants?.detail) {
      routes.add(`experience/${entry.slug}/`);
    }
  }
  for (const origin of origins) {
    routes.add(`origins/${origin.slug}/`);
  }
  if (fs.existsSync(WRITING_DIR)) {
    for (const entry of fs.readdirSync(WRITING_DIR, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        routes.add(`writing/${entry.name}/`);
      }
    }
  }

  return routes;
}

function resolveDistTarget(fromFile, rawTarget) {
  const clean = rawTarget.split("?")[0];
  const [pathname, hash] = clean.split("#");

  let targetFile;
  if (!pathname) {
    targetFile = fromFile;
  } else {
    let relPath = pathname;
    if (SITE_BASE && relPath.startsWith(`${SITE_BASE}/`)) {
      relPath = relPath.slice(SITE_BASE.length);
    } else if (SITE_BASE && relPath === SITE_BASE) {
      relPath = "/";
    }

    if (relPath.startsWith("/")) {
      const candidate = path.join(DIST_DIR, relPath.slice(1));
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        targetFile = candidate;
      } else {
        targetFile = path.join(candidate, "index.html");
      }
    } else {
      const baseDir = path.dirname(fromFile);
      const candidate = path.resolve(baseDir, relPath);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        targetFile = candidate;
      } else {
        targetFile = path.join(candidate, "index.html");
      }
    }
  }

  return { targetFile, hash: hash || "" };
}

describe("Link Integrity Across Site & Data", () => {
  it("validates all external URLs in SSOT data files are well-formed", () => {
    const urls = [
      profile.links.email,
      profile.links.linkedin,
      profile.links.github,
      profile.links.instagram,
      ...experiences.map((e) => e.orgUrl).filter(Boolean),
      ...projects.map((p) => p.url).filter(Boolean),
      ...academicEntries.flatMap((a) => [a.url, a.orgUrl]).filter(Boolean),
      ...musicEntries.map((m) => m.url).filter(Boolean),
      ...origins.map((o) => o.externalUrl).filter(Boolean),
    ];

    for (const url of urls) {
      expect(url).toMatch(/^(https:\/\/|mailto:)/);
      expect(url).not.toContain("undefined");
      expect(url).not.toContain("example.com");
    }
  });

  it("verifies all internal {{base}} links and detailPaths in SSOT data resolve to known routes or public files", () => {
    const knownRoutes = collectKnownSourceRoutes();
    const broken = [];

    for (const entry of experiences) {
      if (entry.detailPath && !knownRoutes.has(entry.detailPath)) {
        broken.push(`experiences[${entry.id}].detailPath: ${entry.detailPath}`);
      }
    }

    const htmlStrings = [
      ...researchEntries.flatMap((r) => [
        r.blurbHtml,
        r.introHtml,
        r.linkHref ? `href="${r.linkHref}"` : "",
        r.pdfHref ? `href="${r.pdfHref}"` : "",
        ...(r.bodyParagraphs ?? []),
      ]),
      ...publications,
      ...origins.flatMap((o) => [
        ...(o.paragraphs ?? []),
        ...(o.abstracts ?? []).flatMap((a) => a.paragraphs ?? []),
      ]),
    ].filter(Boolean);

    const baseLinkRegex = /href=["']\{\{base\}\}([^"'#]+)(?:#[^"']*)?["']/g;
    for (const html of htmlStrings) {
      let m;
      while ((m = baseLinkRegex.exec(html)) !== null) {
        const target = m[1];
        const publicFile = path.join(PUBLIC_DIR, target);
        if (!knownRoutes.has(target) && !fs.existsSync(publicFile)) {
          broken.push(`Missing target for {{base}}${target}`);
        }
      }
    }

    expect(broken).toEqual([]);
  });

  it("verifies every internal link, asset, and #anchor in dist/ resolves (when dist/ is built)", () => {
    const htmlFiles = walkFiles(DIST_DIR, ".html");
    if (htmlFiles.length === 0) {
      // Fresh checkout / CI test-only run before `astro build`; source-level checks above still ran.
      return;
    }

    const idsByFile = new Map();
    for (const file of htmlFiles) {
      idsByFile.set(file, extractIds(fs.readFileSync(file, "utf8")));
    }

    const broken = [];

    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const links = extractLinks(html);

      for (const raw of links) {
        if (
          !raw ||
          raw.startsWith("http://") ||
          raw.startsWith("https://") ||
          raw.startsWith("mailto:") ||
          raw.startsWith("tel:") ||
          raw.startsWith("data:") ||
          raw.startsWith("javascript:")
        ) {
          if (raw.startsWith("http://") && !raw.startsWith("http://localhost")) {
            broken.push(`${path.relative(DIST_DIR, file)}: insecure http:// link ${raw}`);
          }
          continue;
        }

        const { targetFile, hash } = resolveDistTarget(file, raw);
        if (!fs.existsSync(targetFile)) {
          broken.push(
            `${path.relative(DIST_DIR, file)}: missing target for "${raw}" -> ${path.relative(DIST_DIR, targetFile)}`
          );
          continue;
        }

        if (hash && targetFile.endsWith(".html")) {
          const targetIds = idsByFile.get(targetFile);
          if (!targetIds || !targetIds.has(hash)) {
            broken.push(
              `${path.relative(DIST_DIR, file)}: missing anchor #${hash} in ${path.relative(DIST_DIR, targetFile)}`
            );
          }
        }
      }
    }

    expect(broken).toEqual([]);
  });
});
