import { getCollection } from "astro:content";
import { searchablePages } from "../data/search-pages.js";
import { EMBEDDING_CONFIG } from "../utils/search.js";
import {
  discoverSitePages,
  extractSectionsFromAstro,
  extractSectionsFromMarkdown,
  buildPageChunks,
  quantizeUnitVectorsToBase64,
} from "../utils/search-content.js";

let embedderPromise = null;
const chunkEmbeddingCache = new Map();

async function getEmbedder() {
  if (!embedderPromise) {
    embedderPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      if (typeof process !== "undefined" && process.env?.TRANSFORMERS_CACHE_DIR) {
        env.cacheDir = process.env.TRANSFORMERS_CACHE_DIR;
      }
      return pipeline("feature-extraction", EMBEDDING_CONFIG.model, {
        dtype: EMBEDDING_CONFIG.dtype,
      });
    })();
  }
  return embedderPromise;
}

async function embedPassageText(embedder, embedText) {
  const cached = chunkEmbeddingCache.get(embedText);
  if (cached) return cached;

  const output = await embedder(embedText, {
    pooling: EMBEDDING_CONFIG.pooling,
    normalize: EMBEDDING_CONFIG.normalize,
  });
  const vector = new Float32Array(output.data);
  chunkEmbeddingCache.set(embedText, vector);
  return vector;
}

export async function GET() {
  const base = import.meta.env.BASE_URL.endsWith("/")
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;

  const rawAstroFiles = import.meta.glob("/src/pages/**/*.astro", {
    query: "?raw",
    import: "default",
    eager: true,
  });

  const discoveredSitePages = discoverSitePages(rawAstroFiles, searchablePages, base);
  const posts = await getCollection("writing", ({ data }) => !data.draft);

  const rawEntries = [
    ...discoveredSitePages.map((page) => {
      const sections = extractSectionsFromAstro(page.rawSource);
      return {
        title: page.title,
        description: page.description,
        keywords: page.keywords,
        tags: page.tags,
        date: page.date,
        url: page.url,
        section: page.section,
        sections,
      };
    }),
    ...posts.map((post) => {
      const sections = extractSectionsFromMarkdown(post.body);
      return {
        title: post.data.title,
        description: post.data.description,
        keywords: post.data.tags ?? [],
        tags: post.data.tags ?? [],
        date: post.data.pubDate.toISOString(),
        url: `${base}writing/${post.slug}/`,
        section: "Writing",
        sections,
      };
    }),
  ];

  const embedder = await getEmbedder();
  const indexedPages = [];

  for (const entry of rawEntries) {
    const chunks = buildPageChunks(entry, entry.sections);
    const vectors = [];

    for (const chunk of chunks) {
      vectors.push(await embedPassageText(embedder, chunk.embedText));
    }

    indexedPages.push({
      title: entry.title,
      description: entry.description,
      tags: entry.tags,
      date: entry.date,
      url: entry.url,
      section: entry.section,
      chunks: chunks.map((chunk) => ({
        t: chunk.text,
        h: chunk.heading,
        a: chunk.anchor,
        m: chunk.isMetadata ? 1 : 0,
      })),
      vectors: quantizeUnitVectorsToBase64(vectors, EMBEDDING_CONFIG.dims),
    });
  }

  const payload = {
    model: EMBEDDING_CONFIG.model,
    dims: EMBEDDING_CONFIG.dims,
    pages: indexedPages,
  };

  return new Response(JSON.stringify(payload), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
