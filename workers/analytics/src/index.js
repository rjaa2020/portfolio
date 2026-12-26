import { renderDashboardHtml } from "./dashboard.js";
import { getDashboard, getSessions } from "./queries.js";

const DEFAULT_ALLOWED_ORIGINS = ["https://rahulj.fyi", "http://localhost:4321"];

function parseAllowedOrigins(env) {
  if (!env?.ALLOWED_ORIGINS) return DEFAULT_ALLOWED_ORIGINS;
  return env.ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isOriginAllowed(origin, allowedOrigins) {
  if (!origin) return true;
  return allowedOrigins.includes(origin);
}

function buildCorsHeaders(origin, allowedOrigins) {
  const headers = { Vary: "Origin" };
  if (origin && allowedOrigins.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
}

function cleanText(value, maxLen = 500) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

async function getOrCreateGeoId(db, cf) {
  const city = cleanText(cf?.city, 120);
  const region = cleanText(cf?.region, 120);
  const country = cleanText(cf?.country, 12);

  await db
    .prepare("INSERT OR IGNORE INTO geo (city, region, country) VALUES (?1, ?2, ?3)")
    .bind(city, region, country)
    .run();

  const row = await db
    .prepare(
      "SELECT id FROM geo WHERE COALESCE(city, '') = COALESCE(?1, '') AND COALESCE(region, '') = COALESCE(?2, '') AND COALESCE(country, '') = COALESCE(?3, '')"
    )
    .bind(city, region, country)
    .first();

  return row?.id ?? null;
}

async function getOrCreateUserAgentId(db, userAgentHeader) {
  const ua = cleanText(userAgentHeader, 512);
  if (!ua) return null;

  await db
    .prepare("INSERT OR IGNORE INTO user_agents (user_agent) VALUES (?1)")
    .bind(ua)
    .run();

  const row = await db
    .prepare("SELECT id FROM user_agents WHERE user_agent = ?1")
    .bind(ua)
    .first();

  return row?.id ?? null;
}

async function recordPageView(db, payload, request) {
  const path = cleanText(payload.path, 500);
  const sessionId = cleanText(payload.session_id, 128);
  if (!path || !sessionId) {
    return { ok: false, error: "Missing required fields: path, session_id" };
  }

  const referrer = cleanText(payload.referrer, 1000);
  const [geoId, userAgentId] = await Promise.all([
    getOrCreateGeoId(db, request.cf),
    getOrCreateUserAgentId(db, request.headers.get("user-agent")),
  ]);

  await db
    .prepare(
      "INSERT INTO page_views (path, referrer, session_id, geo_id, user_agent_id) VALUES (?1, ?2, ?3, ?4, ?5)"
    )
    .bind(path, referrer, sessionId, geoId, userAgentId)
    .run();

  return { ok: true };
}

async function recordClick(db, payload) {
  const path = cleanText(payload.path, 500);
  const sessionId = cleanText(payload.session_id, 128);
  const targetType = payload.target_type;

  if (!path || !sessionId || (targetType !== "link" && targetType !== "image")) {
    return {
      ok: false,
      error: "Missing or invalid required fields: path, session_id, target_type",
    };
  }

  const href = cleanText(payload.href, 1000);
  const src = cleanText(payload.src, 1000);
  const alt = cleanText(payload.alt, 500);
  const linkText = cleanText(payload.link_text, 200);

  await db
    .prepare(
      "INSERT INTO clicks (session_id, path, target_type, href, src, alt, link_text) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
    )
    .bind(sessionId, path, targetType, href, src, alt, linkText)
    .run();

  return { ok: true };
}

function isAuthorizedRead(request, env) {
  if (!env?.READ_API_KEY) return true;
  const auth = request.headers.get("Authorization") || "";
  return auth === `Bearer ${env.READ_API_KEY}`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigins = parseAllowedOrigins(env);
    const corsHeaders = buildCorsHeaders(origin, allowedOrigins);

    if (request.method === "OPTIONS") {
      if (!isOriginAllowed(origin, allowedOrigins)) {
        return jsonResponse(403, { error: "Origin not allowed" }, corsHeaders);
      }
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === "/" && request.method === "GET") {
      return new Response(renderDashboardHtml(), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    if (url.pathname === "/sessions" || url.pathname === "/dashboard") {
      if (request.method !== "GET") {
        return jsonResponse(405, { error: "Method not allowed" }, corsHeaders);
      }
      if (!isAuthorizedRead(request, env)) {
        return jsonResponse(401, { error: "Unauthorized" }, corsHeaders);
      }

      try {
        if (url.pathname === "/sessions") {
          const data = await getSessions(env.DB, {
            days: url.searchParams.get("days"),
            viewType: url.searchParams.get("viewType"),
            query: url.searchParams.get("query"),
            date: url.searchParams.get("date"),
            location: url.searchParams.get("location"),
          });
          return jsonResponse(200, data, corsHeaders);
        }

        const data = await getDashboard(env.DB, {
          days: url.searchParams.get("days"),
          viewType: url.searchParams.get("viewType"),
        });
        return jsonResponse(200, data, corsHeaders);
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "analytics_query_error",
            path: url.pathname,
            message: err instanceof Error ? err.message : String(err),
          })
        );
        return jsonResponse(500, { error: "Internal error" }, corsHeaders);
      }
    }

    if (url.pathname !== "/collect") {
      return jsonResponse(404, { error: "Not found" }, corsHeaders);
    }

    if (request.method !== "POST") {
      return jsonResponse(405, { error: "Method not allowed" }, corsHeaders);
    }

    if (!isOriginAllowed(origin, allowedOrigins)) {
      return jsonResponse(403, { error: "Origin not allowed" }, corsHeaders);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse(400, { error: "Invalid JSON body" }, corsHeaders);
    }

    if (!payload || typeof payload !== "object") {
      return jsonResponse(400, { error: "Invalid payload" }, corsHeaders);
    }

    try {
      let result;
      if (payload.type === "page_view") {
        result = await recordPageView(env.DB, payload, request);
      } else if (payload.type === "click") {
        result = await recordClick(env.DB, payload);
      } else {
        return jsonResponse(400, { error: "Unsupported event type" }, corsHeaders);
      }

      if (!result.ok) {
        return jsonResponse(400, { error: result.error }, corsHeaders);
      }

      return new Response(null, { status: 204, headers: corsHeaders });
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "analytics_ingest_error",
          type: payload.type,
          message: err instanceof Error ? err.message : String(err),
        })
      );
      return jsonResponse(500, { error: "Internal error" }, corsHeaders);
    }
  },
};
