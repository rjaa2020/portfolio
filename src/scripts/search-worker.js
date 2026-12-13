import { EMBEDDING_CONFIG } from "../utils/search.js";

let embedderPromise = null;

async function getEmbedder() {
  if (!embedderPromise) {
    embedderPromise = (async () => {
      const { pipeline } = await import("@huggingface/transformers");
      return pipeline("feature-extraction", EMBEDDING_CONFIG.model, {
        dtype: EMBEDDING_CONFIG.dtype,
      });
    })().catch((err) => {
      embedderPromise = null;
      throw err;
    });
  }
  return embedderPromise;
}

self.addEventListener("message", async (event) => {
  const { type, id, query } = event.data || {};

  if (type === "warmup") {
    try {
      await getEmbedder();
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({ type: "error", id: null, message: String(error?.message || error) });
    }
    return;
  }

  if (type === "embed") {
    try {
      const embedder = await getEmbedder();
      const formattedQuery = `${EMBEDDING_CONFIG.queryPrefix}${(query || "").trim()}`;
      const output = await embedder(formattedQuery, {
        pooling: EMBEDDING_CONFIG.pooling,
        normalize: EMBEDDING_CONFIG.normalize,
      });
      const vector = new Float32Array(output.data);
      self.postMessage({ type: "result", id, buffer: vector.buffer }, [vector.buffer]);
    } catch (error) {
      self.postMessage({ type: "error", id, message: String(error?.message || error) });
    }
  }
});
