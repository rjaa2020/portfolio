export function renderDashboardHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Portfolio Analytics — Cloudflare D1</title>
  <style>
    :root {
      --bg: #0f1115;
      --card: #171a21;
      --border: #262b36;
      --text: #e6e8ee;
      --muted: #8b93a7;
      --accent: #f48120;
      --accent-soft: rgba(244, 129, 32, 0.14);
      --blue: #58a6ff;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      line-height: 1.45;
      padding: 24px;
    }
    .wrap { max-width: 1200px; margin: 0 auto; }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 20px;
    }
    h1 { font-size: 20px; margin: 0; display: flex; align-items: center; gap: 10px; }
    .badge {
      font-size: 11px;
      font-family: var(--mono);
      background: var(--accent-soft);
      color: var(--accent);
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid rgba(244, 129, 32, 0.35);
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    select, input, button {
      background: var(--card);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 11px;
      font-size: 13px;
      font-family: inherit;
    }
    button { cursor: pointer; }
    button:hover { border-color: var(--accent); }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
    }
    .kpi-label { font-size: 12px; color: var(--muted); margin-bottom: 4px; }
    .kpi-val { font-size: 24px; font-weight: 600; font-family: var(--mono); }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .card h2 {
      font-size: 13px;
      font-weight: 600;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin: 0 0 12px 0;
    }
    .trend-bars {
      display: flex;
      align-items: flex-end;
      gap: 6px;
      height: 120px;
      padding-top: 8px;
      overflow-x: auto;
    }
    .bar-col {
      flex: 1;
      min-width: 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      height: 100%;
      justify-content: flex-end;
    }
    .bar {
      width: 100%;
      max-width: 28px;
      background: var(--accent);
      border-radius: 4px 4px 0 0;
      min-height: 2px;
      transition: opacity 0.15s;
    }
    .bar-label { font-size: 10px; color: var(--muted); white-space: nowrap; }
    .list-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 0;
      border-bottom: 1px solid rgba(255,255,255,0.04);
      font-size: 13px;
      gap: 10px;
    }
    .list-row:last-child { border-bottom: none; }
    .list-key {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--mono);
      font-size: 12px;
    }
    .list-val { color: var(--muted); font-family: var(--mono); font-size: 12px; white-space: nowrap; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 500; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    td.mono { font-family: var(--mono); font-size: 12px; }
    .empty { color: var(--muted); font-size: 13px; padding: 12px 0; }
    .status { font-size: 12px; color: var(--muted); }
    .clickable { cursor: pointer; }
    .clickable:hover { color: var(--accent); }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>Portfolio Analytics <span class="badge">Cloudflare D1</span></h1>
      <div class="controls">
        <select id="days">
          <option value="7">Last 7 days</option>
          <option value="30" selected>Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="all">All time</option>
        </select>
        <select id="viewType">
          <option value="all">All views</option>
          <option value="prod">prod</option>
          <option value="dev">dev</option>
          <option value="retell">retell</option>
          <option value="localhost">localhost</option>
        </select>
        <input id="query" type="search" placeholder="Search path, city, session…" />
        <input id="date" type="date" title="Filter by UTC date" />
        <button id="refresh" type="button">Refresh</button>
      </div>
    </header>

    <section class="kpis" id="kpis">
      <div class="card"><div class="kpi-label">Page Views</div><div class="kpi-val" id="m-pv">—</div></div>
      <div class="card"><div class="kpi-label">Sessions</div><div class="kpi-val" id="m-sess">—</div></div>
      <div class="card"><div class="kpi-label">Clicks</div><div class="kpi-val" id="m-clicks">—</div></div>
      <div class="card"><div class="kpi-label">Avg Pages / Session</div><div class="kpi-val" id="m-avg-pages">—</div></div>
      <div class="card"><div class="kpi-label">Avg Session Duration</div><div class="kpi-val" id="m-avg-sec">—</div></div>
    </section>

    <div class="card" style="margin-bottom: 16px;">
      <h2>Daily Trend (UTC)</h2>
      <div id="trend" class="trend-bars"></div>
    </div>

    <div class="grid-2">
      <div class="card"><h2>Top Pages</h2><div id="pages"></div></div>
      <div class="card"><h2>Sources</h2><div id="sources"></div></div>
      <div class="card"><h2>Locations</h2><div id="locations"></div></div>
      <div class="card"><h2>Site Types</h2><div id="siteTypes"></div></div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h2 style="margin:0;">Recent Sessions</h2>
        <span class="status" id="status">Loading…</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Started (UTC)</th>
              <th>Type</th>
              <th>Entry Path</th>
              <th>Location</th>
              <th>Views</th>
              <th>Clicks</th>
              <th>Duration</th>
              <th>Referrer</th>
              <th>Session ID</th>
            </tr>
          </thead>
          <tbody id="sessions-body"></tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    const els = {
      days: document.getElementById("days"),
      viewType: document.getElementById("viewType"),
      query: document.getElementById("query"),
      date: document.getElementById("date"),
      refresh: document.getElementById("refresh"),
      status: document.getElementById("status"),
    };

    let selectedLocation = "";

    function esc(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function fmtDuration(sec) {
      const s = Number(sec) || 0;
      if (s < 60) return s + "s";
      const m = Math.floor(s / 60);
      const rem = Math.round(s % 60);
      return m + "m " + rem + "s";
    }

    async function apiGet(path) {
      const token = localStorage.getItem("analytics_read_key");
      const headers = token ? { Authorization: "Bearer " + token } : {};
      let res = await fetch(path, { headers });
      if (res.status === 401) {
        const entered = prompt("Enter READ_API_KEY:");
        if (entered) {
          localStorage.setItem("analytics_read_key", entered);
          res = await fetch(path, { headers: { Authorization: "Bearer " + entered } });
        }
      }
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }

    function renderList(id, rows, keyField, valFormatter, onClickKey) {
      const el = document.getElementById(id);
      if (!rows || !rows.length) {
        el.innerHTML = '<div class="empty">No data yet</div>';
        return;
      }
      el.innerHTML = rows
        .map((r) => {
          const k = r[keyField];
          const cls = onClickKey ? "list-row clickable" : "list-row";
          const dataAttr = onClickKey ? ' data-filter-key="' + esc(k) + '"' : "";
          return '<div class="' + cls + '"' + dataAttr + '><span class="list-key">' + esc(k) + '</span><span class="list-val">' + esc(valFormatter(r)) + '</span></div>';
        })
        .join("");

      if (onClickKey) {
        el.querySelectorAll("[data-filter-key]").forEach((node) => {
          node.addEventListener("click", () => {
            onClickKey(node.getAttribute("data-filter-key"));
          });
        });
      }
    }

    function renderTrend(trend) {
      const el = document.getElementById("trend");
      if (!trend || !trend.length) {
        el.innerHTML = '<div class="empty">No page views in this window</div>';
        return;
      }
      const maxViews = Math.max(...trend.map((t) => t.page_views), 1);
      el.innerHTML = trend
        .map((t) => {
          const pct = Math.max(4, Math.round((t.page_views / maxViews) * 100));
          return '<div class="bar-col" title="' + esc(t.date_key) + ': ' + t.page_views + ' views, ' + t.sessions + ' sessions"><div class="bar" style="height:' + pct + '%"></div><div class="bar-label">' + esc(t.date) + '</div></div>';
        })
        .join("");
    }

    async function load() {
      els.status.textContent = "Loading…";
      const days = els.days.value;
      const viewType = els.viewType.value;

      const dashQs = new URLSearchParams({ days, viewType });
      const sessQs = new URLSearchParams({ days, viewType });
      if (els.query.value.trim()) sessQs.set("query", els.query.value.trim());
      if (els.date.value) sessQs.set("date", els.date.value);
      if (selectedLocation) sessQs.set("location", selectedLocation);

      try {
        const [dash, sessions] = await Promise.all([
          apiGet("/dashboard?" + dashQs),
          apiGet("/sessions?" + sessQs),
        ]);

        const m = dash.metrics || {};
        document.getElementById("m-pv").textContent = m.page_views ?? 0;
        document.getElementById("m-sess").textContent = m.sessions ?? 0;
        document.getElementById("m-clicks").textContent = m.clicks ?? 0;
        document.getElementById("m-avg-pages").textContent = m.avg_pages_per_session ?? 0;
        document.getElementById("m-avg-sec").textContent = fmtDuration(m.avg_session_seconds ?? 0);

        renderTrend(dash.trend);
        renderList("pages", dash.pages, "path", (r) => r.page_views + " views · " + r.sessions + " sess");
        renderList("sources", dash.sources, "source", (r) => r.sessions + " sess");
        renderList("locations", dash.locations, "location", (r) => r.sessions + " sess", (loc) => {
          selectedLocation = selectedLocation === loc ? "" : loc;
          load();
        });
        renderList("siteTypes", dash.siteTypes, "view_type", (r) => r.sessions + " sess · " + r.page_views + " views");

        const tbody = document.getElementById("sessions-body");
        if (!sessions.length) {
          tbody.innerHTML = '<tr><td colspan="9" class="empty">No matching sessions</td></tr>';
        } else {
          tbody.innerHTML = sessions
            .map((s) => '<tr>'
              + '<td class="mono">' + esc(s.started_at.replace("T", " ").slice(0, 19)) + '</td>'
              + '<td class="mono">' + esc(s.view_type) + '</td>'
              + '<td class="mono">' + esc(s.entry_path) + '</td>'
              + '<td>' + esc(s.location) + '</td>'
              + '<td class="mono">' + esc(s.page_views) + '</td>'
              + '<td class="mono">' + esc(s.clicks) + '</td>'
              + '<td class="mono">' + esc(fmtDuration(s.duration_seconds)) + '</td>'
              + '<td class="mono">' + esc(s.referrer || "Direct") + '</td>'
              + '<td class="mono">' + esc(s.session_id.slice(0, 8)) + '…</td>'
              + '</tr>')
            .join("");
        }
        els.status.textContent = sessions.length + " session(s)" + (selectedLocation ? " · location: " + selectedLocation : "");
      } catch (err) {
        els.status.textContent = "Error: " + err.message;
      }
    }

    els.days.addEventListener("change", load);
    els.viewType.addEventListener("change", load);
    els.date.addEventListener("change", load);
    els.refresh.addEventListener("click", load);
    els.query.addEventListener("keydown", (e) => { if (e.key === "Enter") load(); });

    load();
  </script>
</body>
</html>`;
}
