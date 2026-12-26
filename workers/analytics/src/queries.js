const VALID_VIEW_TYPES = new Set(["all", "localhost", "dev", "retell", "prod"]);

const VIEW_TYPE_SQL = `CASE
  WHEN lower(COALESCE(pv.referrer, '')) LIKE '%localhost%' THEN 'localhost'
  WHEN pv.path = '/portfolio/dev' OR pv.path LIKE '/portfolio/dev/%' THEN 'dev'
  WHEN pv.path = '/portfolio/retell' OR pv.path LIKE '/portfolio/retell/%' THEN 'retell'
  ELSE 'prod'
END`;

const LOCATION_SQL = `CASE
  WHEN COALESCE(g.city, '') != '' AND COALESCE(g.country, '') != '' THEN g.city || ', ' || g.country
  WHEN COALESCE(g.city, '') != '' THEN g.city
  WHEN COALESCE(g.country, '') != '' THEN g.country
  ELSE 'Unknown'
END`;

const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  timeZone: "UTC",
});

export function normalizeDays(raw) {
  if (raw === null || raw === undefined || raw === "" || raw === "all") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

export function normalizeViewType(raw) {
  if (typeof raw === "string" && VALID_VIEW_TYPES.has(raw)) return raw;
  return "all";
}

function formatMonthDay(dateKey) {
  const parsed = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return MONTH_FORMATTER.format(parsed);
}

function buildDaysClause(days, alias = "pv") {
  if (days === null) return { sql: "1=1", params: [] };
  return {
    sql: `${alias}.created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)`,
    params: [`-${days} days`],
  };
}

export async function getSessions(db, rawParams = {}) {
  const days = normalizeDays(rawParams.days);
  const viewType = normalizeViewType(rawParams.viewType);
  const query = typeof rawParams.query === "string" ? rawParams.query.trim() : "";
  const date = typeof rawParams.date === "string" ? rawParams.date.trim() : "";
  const location = typeof rawParams.location === "string" ? rawParams.location.trim() : "";

  const daysFilter = buildDaysClause(days, "pv");
  const likePattern = `%${query.toLowerCase()}%`;

  const sql = `WITH filtered_views AS (
    SELECT pv.*, ${VIEW_TYPE_SQL} AS view_type
    FROM page_views pv
    WHERE ${daysFilter.sql}
  ), ranked_views AS (
    SELECT fv.*,
      ROW_NUMBER() OVER (PARTITION BY fv.session_id ORDER BY fv.created_at ASC, fv.id ASC) AS event_order
    FROM filtered_views fv
  ), session_views AS (
    SELECT
      session_id,
      MIN(created_at) AS started_at,
      MAX(created_at) AS last_activity_at,
      COUNT(*) AS page_views,
      MAX(CASE WHEN event_order = 1 THEN path END) AS entry_path,
      MAX(CASE WHEN event_order = 1 THEN referrer END) AS referrer,
      MAX(view_type) AS view_type,
      MAX(geo_id) AS geo_id
    FROM ranked_views
    WHERE (? = 'all' OR view_type = ?)
    GROUP BY session_id
  ), session_clicks AS (
    SELECT c.session_id, COUNT(*) AS clicks
    FROM clicks c
    GROUP BY c.session_id
  )
  SELECT
    sv.session_id,
    sv.view_type,
    sv.started_at,
    sv.last_activity_at,
    CAST(ROUND((julianday(sv.last_activity_at) - julianday(sv.started_at)) * 86400.0) AS INTEGER) AS duration_seconds,
    sv.page_views,
    COALESCE(sc.clicks, 0) AS clicks,
    ${LOCATION_SQL} AS location,
    sv.entry_path,
    sv.referrer
  FROM session_views sv
  LEFT JOIN session_clicks sc ON sc.session_id = sv.session_id
  LEFT JOIN geo g ON g.id = sv.geo_id
  WHERE (? = '' OR lower(sv.session_id) LIKE ? OR lower(sv.entry_path) LIKE ? OR lower(COALESCE(g.city, '')) LIKE ?)
    AND (? = '' OR date(sv.started_at) = ?)
    AND (? = '' OR (${LOCATION_SQL}) = ?)
  ORDER BY sv.last_activity_at DESC
  LIMIT 250`;

  const params = [
    ...daysFilter.params,
    viewType,
    viewType,
    query,
    likePattern,
    likePattern,
    likePattern,
    date,
    date,
    location,
    location,
  ];

  const { results } = await db.prepare(sql).bind(...params).all();
  return results ?? [];
}

export async function getDashboard(db, rawParams = {}) {
  const days = normalizeDays(rawParams.days);
  const viewType = normalizeViewType(rawParams.viewType);
  const daysFilter = buildDaysClause(days, "pv");

  const baseCte = `WITH filtered_views AS (
    SELECT pv.*, ${VIEW_TYPE_SQL} AS view_type
    FROM page_views pv
    WHERE ${daysFilter.sql}
  ), selected_views AS (
    SELECT * FROM filtered_views
    WHERE (? = 'all' OR view_type = ?)
  )`;

  const baseParams = [...daysFilter.params, viewType, viewType];

  const metricsStmt = db
    .prepare(
      `${baseCte},
      sessions AS (
        SELECT session_id, MIN(created_at) AS started_at, MAX(created_at) AS ended_at, COUNT(*) AS page_views
        FROM selected_views
        GROUP BY session_id
      ),
      session_clicks AS (
        SELECT c.session_id, COUNT(*) AS clicks
        FROM clicks c
        JOIN sessions s ON s.session_id = c.session_id
        GROUP BY c.session_id
      )
      SELECT
        (SELECT COUNT(*) FROM selected_views) AS page_views,
        (SELECT COUNT(*) FROM sessions) AS sessions,
        COALESCE((SELECT SUM(clicks) FROM session_clicks), 0) AS clicks,
        COALESCE((SELECT ROUND(AVG(page_views), 1) FROM sessions), 0) AS avg_pages_per_session,
        COALESCE((SELECT ROUND(AVG((julianday(ended_at) - julianday(started_at)) * 86400.0), 1) FROM sessions), 0) AS avg_session_seconds`
    )
    .bind(...baseParams);

  const trendStmt = db
    .prepare(
      `${baseCte}
      SELECT date(created_at) AS date_key, COUNT(*) AS page_views, COUNT(DISTINCT session_id) AS sessions
      FROM selected_views
      GROUP BY date_key
      ORDER BY date_key ASC`
    )
    .bind(...baseParams);

  const pagesStmt = db
    .prepare(
      `${baseCte}
      SELECT path, COUNT(*) AS page_views, COUNT(DISTINCT session_id) AS sessions
      FROM selected_views
      GROUP BY path
      ORDER BY page_views DESC
      LIMIT 8`
    )
    .bind(...baseParams);

  const sourcesStmt = db
    .prepare(
      `${baseCte}
      SELECT COALESCE(NULLIF(referrer, ''), 'Direct') AS source, COUNT(DISTINCT session_id) AS sessions
      FROM selected_views
      GROUP BY source
      ORDER BY sessions DESC
      LIMIT 6`
    )
    .bind(...baseParams);

  const locationsStmt = db
    .prepare(
      `${baseCte}
      SELECT ${LOCATION_SQL} AS location, COUNT(DISTINCT sv.session_id) AS sessions
      FROM selected_views sv
      LEFT JOIN geo g ON g.id = sv.geo_id
      GROUP BY location
      ORDER BY sessions DESC
      LIMIT 6`
    )
    .bind(...baseParams);

  const siteTypesStmt = db
    .prepare(
      `WITH filtered_views AS (
        SELECT pv.*, ${VIEW_TYPE_SQL} AS view_type
        FROM page_views pv
        WHERE ${daysFilter.sql}
      )
      SELECT view_type, COUNT(DISTINCT session_id) AS sessions, COUNT(*) AS page_views
      FROM filtered_views
      GROUP BY view_type
      ORDER BY sessions DESC`
    )
    .bind(...daysFilter.params);

  const [metricsRes, trendRes, pagesRes, sourcesRes, locationsRes, siteTypesRes] =
    await db.batch([metricsStmt, trendStmt, pagesStmt, sourcesStmt, locationsStmt, siteTypesStmt]);

  const metrics = metricsRes.results?.[0] ?? {
    page_views: 0,
    sessions: 0,
    clicks: 0,
    avg_pages_per_session: 0,
    avg_session_seconds: 0,
  };

  const trend = (trendRes.results ?? []).map((row) => ({
    date: formatMonthDay(row.date_key),
    date_key: row.date_key,
    page_views: row.page_views,
    sessions: row.sessions,
  }));

  return {
    metrics,
    trend,
    pages: pagesRes.results ?? [],
    sources: sourcesRes.results ?? [],
    locations: locationsRes.results ?? [],
    siteTypes: siteTypesRes.results ?? [],
  };
}
