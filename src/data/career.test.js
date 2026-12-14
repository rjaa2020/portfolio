import { describe, it, expect } from "vitest";
import {
  CAREER_TABS,
  experiences,
  projects,
  academicEntries,
  musicEntries,
  researchEntries,
  publications,
  resolveVariant,
  getExperiences,
  getProjects,
  getExperienceBySlug,
} from "./career.js";
import { origins, originCategories, getOriginBySlug } from "./origins.js";
import { profile } from "./profile.js";
import {
  buildCareerSearchSections,
  discoverAllSitePages,
} from "../utils/search-content.js";

const VALID_TAB_IDS = new Set(CAREER_TABS.filter((t) => t.id !== "all").map((t) => t.id));

describe("Career & Origins Single Source of Truth", () => {
  it("defines valid profile metadata", () => {
    expect(profile.name).toBeTruthy();
    expect(profile.email).toContain("@");
    expect(profile.links.linkedin).toMatch(/^https:\/\//);
    expect(profile.links.github).toMatch(/^https:\/\//);
  });

  it("validates all experience entries have canonical headers, valid tags, and variants", () => {
    const ids = new Set();
    const slugs = new Set();

    for (const entry of experiences) {
      expect(entry.id).toBeTruthy();
      expect(ids.has(entry.id)).toBe(false);
      ids.add(entry.id);

      expect(entry.role).toBeTruthy();
      expect(entry.org).toBeTruthy();
      expect(entry.date).toBeTruthy();
      expect(entry.location).toBeTruthy();
      expect(entry.icon).toBeTruthy();
      expect(Array.isArray(entry.careerTags)).toBe(true);
      expect(entry.careerTags.length).toBeGreaterThan(0);

      for (const tag of entry.careerTags) {
        expect(VALID_TAB_IDS.has(tag)).toBe(true);
      }

      if (entry.slug) {
        expect(slugs.has(entry.slug)).toBe(false);
        slugs.add(entry.slug);
        expect(getExperienceBySlug(entry.slug)?.id).toBe(entry.id);
        expect(entry.variants?.detail).toBeTruthy();
      }

      for (const level of ["home", "resume", "experience", "detail"]) {
        const resolved = resolveVariant(entry, level);
        expect(resolved).toBeTruthy();
        const hasContent =
          (resolved.bullets && resolved.bullets.length > 0) ||
          Boolean(resolved.introHtml);
        expect(hasContent).toBe(true);
      }
    }
  });

  it("keeps Keck canonical header aligned with ML Research Assistant", () => {
    const keck = experiences.find((e) => e.id === "keck");
    expect(keck).toBeTruthy();
    expect(keck.role).toBe("ML Research Assistant");
    expect(keck.date).toBe("Dec 2021 – Aug 2023");
    expect(resolveVariant(keck, "experience").showMetaNote).toBe(true);
  });

  it("validates all side projects have canonical headers and variants", () => {
    for (const project of projects) {
      expect(project.id).toBeTruthy();
      expect(project.title).toBeTruthy();
      expect(project.date).toBeTruthy();
      expect(Array.isArray(project.tags)).toBe(true);
      for (const level of ["home", "resume", "experience"]) {
        const resolved = resolveVariant(project, level);
        expect(resolved.html).toBeTruthy();
      }
    }
  });

  it("filters experiences and projects by page and career tag", () => {
    const home = getExperiences({ page: "home", detailLevel: "home" });
    expect(home.map((e) => e.id)).toEqual(["shields", "dassault", "keck"]);

    const fdeOnly = getExperiences({ page: "experience", tag: "fde" });
    expect(fdeOnly.map((e) => e.id)).toEqual(["shields", "dassault"]);

    const aiProjects = getProjects({ tag: "ai-ml", detailLevel: "resume" });
    expect(aiProjects.length).toBe(3);
  });

  it("validates academic, music, and research entries", () => {
    expect(academicEntries.length).toBe(5);
    expect(musicEntries.length).toBe(4);
    expect(researchEntries.length).toBe(4);
    expect(publications.length).toBe(4);
  });

  it("validates all origins entries and categories", () => {
    const categoryIds = new Set(originCategories.map((c) => c.id));
    const slugs = new Set();

    for (const origin of origins) {
      expect(origin.id).toBeTruthy();
      expect(origin.slug).toBeTruthy();
      expect(slugs.has(origin.slug)).toBe(false);
      slugs.add(origin.slug);
      expect(categoryIds.has(origin.category)).toBe(true);
      expect(origin.title).toBeTruthy();
      expect(origin.date).toBeTruthy();
      expect(origin.teaser).toBeTruthy();
      expect(origin.paragraphs.length).toBeGreaterThan(0);
      expect(getOriginBySlug(origin.slug)?.id).toBe(origin.id);
    }
  });

  it("builds non-empty search sections and dynamic detail pages", () => {
    const sections = buildCareerSearchSections({
      experiences,
      projects,
      academicEntries,
      musicEntries,
      researchEntries,
      publications,
      origins,
      originCategories,
      resolveVariant,
    });

    expect(sections.get("")?.length).toBeGreaterThan(0);
    expect(sections.get("experience/")?.length).toBeGreaterThan(0);
    expect(sections.get("experience/graphite-group/")?.length).toBeGreaterThan(0);
    expect(sections.get("experience/rlcie-bd-manager/")?.length).toBeGreaterThan(0);
    expect(sections.get("origins/")?.length).toBe(originCategories.length);
    expect(sections.get("origins/foundry10/")?.length).toBeGreaterThan(0);

    const pages = discoverAllSitePages({}, [], { experiences, origins }, "/portfolio/");
    const paths = new Set(pages.map((p) => p.path));
    expect(paths.has("experience/graphite-group/")).toBe(true);
    expect(paths.has("experience/rlcie-bd-manager/")).toBe(true);
    expect(paths.has("origins/foundry10/")).toBe(true);
  });
});
