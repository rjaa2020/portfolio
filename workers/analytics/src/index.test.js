// @vitest-environment node
import { describe, it, expect } from "vitest";
import worker from "./index.js";
import { normalizeDays } from "./queries.js";

function createMockDb() {
  const calls = [];
  const geoRows = new Map();
  const uaRows = new Map();
  let nextGeoId = 1;
  let nextUaId = 1;

  return {
    calls,
    async batch(stmts) {
      return Promise.all(stmts.map((s) => s.all()));
    },
    prepare(sql) {
      return {
        bind(...params) {
          return {
            async all() {
              calls.push({ op: "all", sql, params });
              if (sql.includes("FROM session_views sv")) {
                return {
                  results: [
                    {
                      session_id: "sess-123",
                      view_type: "prod",
                      started_at: "2026-12-25T10:00:00.000Z",
                      last_activity_at: "2026-12-25T10:01:30.000Z",
                      duration_seconds: 90,
                      page_views: 2,
                      clicks: 1,
                      location: "Seattle, US",
                      entry_path: "/",
                      referrer: null,
                    },
                  ],
                };
              }
              if (sql.includes("AS avg_session_seconds")) {
                return {
                  results: [
                    {
                      page_views: 2,
                      sessions: 1,
                      clicks: 1,
                      avg_pages_per_session: 2,
                      avg_session_seconds: 90,
                    },
                  ],
                };
              }
              if (sql.includes("GROUP BY date_key")) {
                return {
                  results: [{ date_key: "2026-12-25", page_views: 2, sessions: 1 }],
                };
              }
              if (sql.includes("GROUP BY path")) {
                return { results: [{ path: "/", page_views: 2, sessions: 1 }] };
              }
              if (sql.includes("GROUP BY source")) {
                return { results: [{ source: "Direct", sessions: 1 }] };
              }
              if (sql.includes("GROUP BY location")) {
                return { results: [{ location: "Seattle, US", sessions: 1 }] };
              }
              if (sql.includes("GROUP BY view_type")) {
                return { results: [{ view_type: "prod", sessions: 1, page_views: 2 }] };
              }
              return { results: [] };
            },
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

  it("normalizes days parameter and serves GET /sessions and GET /dashboard", async () => {
    expect(normalizeDays(undefined)).toBeNull();
    expect(normalizeDays("all")).toBeNull();
    expect(normalizeDays("7")).toBe(7);
    expect(normalizeDays(-3)).toBeNull();

    const env = { DB: createMockDb(), READ_API_KEY: "secret-token" };

    const unauth = await worker.fetch(makeRequest("/sessions", { method: "GET" }), env);
    expect(unauth.status).toBe(401);

    const authHeaders = new Headers({
      Origin: "https://rahulj.fyi",
      Authorization: "Bearer secret-token",
    });

    const sessionsRes = await worker.fetch(
      new Request("https://portfolio-analytics.rahjain2002.workers.dev/sessions?days=7&viewType=prod", {
        method: "GET",
        headers: authHeaders,
      }),
      env
    );
    expect(sessionsRes.status).toBe(200);
    const sessions = await sessionsRes.json();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].session_id).toBe("sess-123");

    const dashRes = await worker.fetch(
      new Request("https://portfolio-analytics.rahjain2002.workers.dev/dashboard?days=30", {
        method: "GET",
        headers: authHeaders,
      }),
      env
    );
    expect(dashRes.status).toBe(200);
    const dash = await dashRes.json();
    expect(dash.metrics.page_views).toBe(2);
    expect(dash.trend[0]).toEqual({
      date: "Dec 25",
      date_key: "2026-12-25",
      page_views: 2,
      sessions: 1,
    });
    expect(dash.siteTypes[0].view_type).toBe("prod");
  });

  it("serves the dashboard HTML UI on GET /", async () => {
    const env = { DB: createMockDb() };
    const res = await worker.fetch(makeRequest("/", { method: "GET" }), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    const html = await res.text();
    expect(html).toContain("Portfolio Analytics");
  });
});
