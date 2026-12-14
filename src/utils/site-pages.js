import { getCollection } from "astro:content";
import { searchablePages } from "../data/search-pages.js";
import {
  experiences,
  projects,
  academicEntries,
  musicEntries,
  researchEntries,
  publications,
  resolveVariant,
} from "../data/career.js";
import { origins, originCategories } from "../data/origins.js";
import {
  discoverAllSitePages,
  buildCareerSearchSections,
} from "./search-content.js";
import { getBase } from "./url.js";

export async function getSiteSearchData(baseUrl = import.meta.env.BASE_URL) {
  const base = getBase(baseUrl);
  const rawAstroFiles = import.meta.glob("/src/pages/**/*.astro", {
    query: "?raw",
    import: "default",
    eager: true,
  });

  const sitePages = discoverAllSitePages(
    rawAstroFiles,
    searchablePages,
    { experiences, origins },
    base
  );

  const posts = await getCollection("writing", ({ data }) => !data.draft);

  const careerSectionsByPath = buildCareerSearchSections({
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

  return { base, sitePages, posts, careerSectionsByPath };
}
