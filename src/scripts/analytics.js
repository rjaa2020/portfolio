// Lightweight, privacy-conscious page-view and click tracking.
// Sends events to a Cloudflare Worker (`POST /collect`) backed by
// Cloudflare D1 (SQLite). Geolocation (request.cf) and User-Agent are
// resolved server-side at the edge so no third-party IP lookups or
// client-side credentials are required.

const ANALYTICS_ENDPOINT =
  import.meta.env?.PUBLIC_ANALYTICS_URL ||
  "https://portfolio-analytics.rahjain2002.workers.dev/collect";

function getSessionId() {
  try {
    const key = "pv_session_id";
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    // sessionStorage unavailable (privacy mode, etc.) — fall back to a
    // per-call random id rather than losing the event entirely.
    return crypto.randomUUID();
  }
}

function sendEvent(payload) {
  fetch(ANALYTICS_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {
    // Fail silently — analytics should never break the site or surface
    // errors to visitors.
  });
}

function trackClick(fields) {
  sendEvent({
    type: "click",
    session_id: getSessionId(),
    path: window.location.pathname,
    ...fields,
  });
}

// Tracks clicks on hyperlinks and images specifically (not every click),
// via event delegation so it covers elements added after initial load.
function setupClickTracking() {
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    const img = event.target.closest("img");

    if (img) {
      trackClick({
        target_type: "image",
        href: link ? link.getAttribute("href") : null,
        src: img.currentSrc || img.src || null,
        alt: img.getAttribute("alt") || null,
        link_text: null,
      });
    } else if (link) {
      trackClick({
        target_type: "link",
        href: link.getAttribute("href"),
        src: null,
        alt: null,
        link_text: (link.textContent || "").trim().slice(0, 200) || null,
      });
    }
  });
}

function trackPageView() {
  sendEvent({
    type: "page_view",
    path: window.location.pathname,
    referrer: document.referrer || null,
    session_id: getSessionId(),
  });
}

trackPageView();
document.addEventListener("astro:page-load", trackPageView);
setupClickTracking();
