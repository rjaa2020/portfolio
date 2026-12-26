// @vitest-environment node
import { describe, it, expect } from "vitest";
import worker from "./index.js";

function createMockDb() {
  const calls = [];
  const geoRows = new Map();
  const uaRows = new Map();
  let nextGeoId = 1;
  let nextUaId = 1;

  return {
    calls,
    prepare(sql) {
      return {
        bind(...params) {
          return {
            async run() {
              calls.push({ op: "run", sql, params });
              if (sql.startsWith("INSERT OR IGNORE INTO geo")) {
                const key = params.map((v) => v ?? "").join("|");
                if (!geoRows.has(key)) geoRows.set(key, nextGeoId++);
              } else if (sql.startsWith("INSERT OR IGNORE INTO user_agents")) {
                const key = params[0];
                if (!uaRows.has(key)) uaRows.set(key, nextUaId++);
              }
              return { success: true };
            },
            async first() {
              calls.push({ op: "first", sql, params });
              if (sql.startsWith("SELECT id FROM geo")) {
                const key = params.map((v) => v ?? "").join("|");
                return { id: geoRows.get(key) ?? null };
              }
              if (sql.startsWith("SELECT id FROM user_agents")) {
                return { id: uaRows.get(params[0]) ?? null };
              }
              return null;
            },
          };
        },
      };
    },
  };
}

function makeRequest(path, { method = "POST", origin = "https://rahulj.fyi", body, userAgent, cf } = {}) {
  const headers = new Headers();
  if (origin) headers.set("Origin", origin);
  if (userAgent) headers.set("User-Agent", userAgent);
  if (body !== undefined) headers.set("Content-Type", "application/json");

  const req = new Request(`https://portfolio-analytics.rahjain2002.workers.dev${path}`, {
    method,
    headers,
    body: typeof body === "string" ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (cf) {
    Object.defineProperty(req, "cf", { value: cf });
  }
  return req;
}

describe("portfolio-analytics worker", () => {
  it("handles OPTIONS preflight for allowed origins", async () => {
    const env = { DB: createMockDb(), ALLOWED_ORIGINS: "https://rahulj.fyi,http://localhost:4321" };
    const res = await worker.fetch(makeRequest("/collect", { method: "OPTIONS" }), env);

    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://rahulj.fyi");
    expect(res.headers.get("Access-Control-Allow-Methods")).toContain("POST");
  });

  it("rejects disallowed origins on OPTIONS and POST", async () => {
    const env = { DB: createMockDb(), ALLOWED_ORIGINS: "https://rahulj.fyi" };

    const preflight = await worker.fetch(
      makeRequest("/collect", { method: "OPTIONS", origin: "https://evil.example" }),
      env
    );
    expect(preflight.status).toBe(403);

    const post = await worker.fetch(
      makeRequest("/collect", {
        origin: "https://evil.example",
        body: { type: "page_view", path: "/", session_id: "s1" },
      }),
      env
    );
    expect(post.status).toBe(403);
  });

  it("returns 404 for unknown routes and 405 for non-POST methods", async () => {
    const env = { DB: createMockDb() };

    const notFound = await worker.fetch(makeRequest("/other"), env);
    expect(notFound.status).toBe(404);

    const methodNotAllowed = await worker.fetch(makeRequest("/collect", { method: "GET" }), env);
    expect(methodNotAllowed.status).toBe(405);
  });

  it("returns 400 for invalid JSON or missing required fields", async () => {
    const env = { DB: createMockDb() };

    const badJson = await worker.fetch(makeRequest("/collect", { body: "{bad" }), env);
    expect(badJson.status).toBe(400);

    const missingFields = await worker.fetch(
      makeRequest("/collect", { body: { type: "page_view", path: "/" } }),
      env
    );
    expect(missingFields.status).toBe(400);

    const badClick = await worker.fetch(
      makeRequest("/collect", { body: { type: "click", path: "/", session_id: "s1", target_type: "button" } }),
      env
    );
    expect(badClick.status).toBe(400);
  });

  it("records page_view with server-side geo and user-agent deduplication", async () => {
    const db = createMockDb();
    const env = { DB: db };

    const res = await worker.fetch(
      makeRequest("/collect", {
        userAgent: "Mozilla/5.0 TestBrowser",
        cf: { city: "Seattle", region: "Washington", country: "US" },
        body: {
          type: "page_view",
          path: "/experience/",
          referrer: "https://google.com",
          session_id: "sess-123",
        },
      }),
      env
    );

    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://rahulj.fyi");

    const pageViewInsert = db.calls.find((c) => c.sql.startsWith("INSERT INTO page_views"));
    expect(pageViewInsert).toBeDefined();
    expect(pageViewInsert.params).toEqual(["/experience/", "https://google.com", "sess-123", 1, 1]);
  });

  it("records click events and caps link_text at 200 characters", async () => {
    const db = createMockDb();
    const env = { DB: db };
    const longText = "a".repeat(250);

    const res = await worker.fetch(
      makeRequest("/collect", {
        body: {
          type: "click",
          session_id: "sess-456",
          path: "/",
          target_type: "link",
          href: "https://github.com/rjaa2020",
          src: null,
          alt: null,
          link_text: longText,
        },
      }),
      env
    );

    expect(res.status).toBe(204);
    const clickInsert = db.calls.find((c) => c.sql.startsWith("INSERT INTO clicks"));
    expect(clickInsert).toBeDefined();
    expect(clickInsert.params[0]).toBe("sess-456");
    expect(clickInsert.params[2]).toBe("link");
    expect(clickInsert.params[6]).toHaveLength(200);
  });
});
