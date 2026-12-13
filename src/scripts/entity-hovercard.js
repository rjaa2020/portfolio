import { entities } from "../data/entities.js";

const ENTITY_BY_ID = new Map(entities.map((e) => [e.id, e]));
const NAME_TO_ENTITY = new Map();
const ALL_NAMES = [];

for (const entity of entities) {
  for (const name of entity.names) {
    NAME_TO_ENTITY.set(name, entity);
    ALL_NAMES.push(name);
  }
}

ALL_NAMES.sort((a, b) => b.length - a.length);

const ESCAPED_NAMES = ALL_NAMES.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const ENTITY_REGEX = new RegExp(`(${ESCAPED_NAMES.join("|")})`, "g");
const WORD_CHAR = /[A-Za-z0-9]/;

const SKIP_SELECTOR =
  "h1, h2, h3, h4, h5, h6, nav, button, input, textarea, select, code, pre, script, style, svg, .entity-trigger, .entity-hovercard, .search-popover, .tag-row";
const BLOCK_SELECTOR = "p, li, dd, .meta-line, .project-title, .activity-title, blockquote";

const ICON_SVGS = {
  shield: `<path d="M12 3l7 3v5c0 4.5-3 8.4-7 9.9-4-1.5-7-5.4-7-9.9V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 12l1.8 1.8 3.4-3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  aerospace: `<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 00-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>`,
  chip: `<rect x="6" y="6" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.8" fill="currentColor" opacity="0.25" stroke="currentColor" stroke-width="1.4"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
  auto: `<path d="M5 13l2-5h10l2 5M4 13h16v4a1 1 0 01-1 1h-1a1 1 0 01-1-1v-1H7v1a1 1 0 01-1 1H5a1 1 0 01-1-1v-4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="7.5" cy="14.5" r="1" fill="currentColor"/><circle cx="16.5" cy="14.5" r="1" fill="currentColor"/>`,
  college: `<path d="M12 4L2 9l10 5 10-5-10-5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M6 11.5v4.5c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5M21 9.5v5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
  brain: `<path d="M9.5 4.5a3.5 3.5 0 00-3.4 4.3A3.5 3.5 0 004.5 12a3.5 3.5 0 001.8 3.1A3 3 0 009 19.5c1.3 0 2.4-.7 3-1.8.6 1.1 1.7 1.8 3 1.8a3 3 0 002.7-4.4A3.5 3.5 0 0019.5 12a3.5 3.5 0 00-1.6-3.2 3.5 3.5 0 00-3.4-4.3c-1 0-2 .4-2.5 1.1-.5-.7-1.5-1.1-2.5-1.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6v11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>`,
  lab: `<path d="M9 3h6M10 3v5.5L5.2 17a2 2 0 001.7 3h10.2a2 2 0 001.7-3L14 8.5V3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 14.5h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.65"/>`,
  finance: `<path d="M3 10h18M5 10v7M9 10v7M15 10v7M19 10v7M3 20h18M12 3l9 4.5H3L12 3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  city: `<path d="M4 20V9l5-3v14M9 20V5l6-2v17M15 20v-8l5 2v6M2 20h20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  music: `<path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16.5" cy="16" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
  code: `<path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13.5 6l-3 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  game: `<rect x="3" y="7" width="18" height="10" rx="5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 10v4M6 12h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="15" cy="11" r="1" fill="currentColor"/><circle cx="17.2" cy="13" r="1" fill="currentColor"/>`,
};

function annotateEntities() {
  const main = document.querySelector("main");
  if (!main) return;

  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const textNodes = [];
  let current;
  while ((current = walker.nextNode())) {
    textNodes.push(current);
  }

  const seenPerBlock = new WeakMap();

  for (const node of textNodes) {
    const text = node.nodeValue;
    ENTITY_REGEX.lastIndex = 0;
    const matches = [];
    let m;

    while ((m = ENTITY_REGEX.exec(text)) !== null) {
      const start = m.index;
      const matched = m[0];
      const end = start + matched.length;
      const prevChar = start > 0 ? text[start - 1] : "";
      const nextChar = end < text.length ? text[end] : "";
      if (WORD_CHAR.test(prevChar) || WORD_CHAR.test(nextChar)) continue;

      const entity = NAME_TO_ENTITY.get(matched);
      if (!entity) continue;

      const block = node.parentElement?.closest(BLOCK_SELECTOR) || main;
      let seen = seenPerBlock.get(block);
      if (!seen) {
        seen = new Set();
        seenPerBlock.set(block, seen);
      }
      if (seen.has(entity.id)) continue;
      seen.add(entity.id);

      matches.push({ start, end, matched, entity });
    }

    if (!matches.length) continue;

    const insideLink = Boolean(node.parentElement?.closest("a"));
    const frag = document.createDocumentFragment();
    let cursor = 0;

    for (const item of matches) {
      if (item.start > cursor) {
        frag.appendChild(document.createTextNode(text.slice(cursor, item.start)));
      }
      const span = document.createElement("span");
      span.className = "entity-trigger";
      span.dataset.entity = item.entity.id;
      if (!insideLink) span.tabIndex = 0;
      span.textContent = item.matched;
      frag.appendChild(span);
      cursor = item.end;
    }

    if (cursor < text.length) {
      frag.appendChild(document.createTextNode(text.slice(cursor)));
    }

    node.parentNode?.replaceChild(frag, node);
  }
}

function getOrCreateCard() {
  let card = document.getElementById("entity-hovercard");
  if (card) return card;

  card = document.createElement("div");
  card.id = "entity-hovercard";
  card.className = "entity-hovercard";
  card.setAttribute("role", "tooltip");
  card.hidden = true;
  card.innerHTML = `
    <div class="entity-card-thumb" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="28" height="28"></svg>
    </div>
    <div class="entity-card-body">
      <div class="entity-card-title"></div>
      <div class="entity-card-sub"></div>
      <p class="entity-card-summary"></p>
    </div>
  `;
  document.body.appendChild(card);
  return card;
}

function setupHovercard() {
  annotateEntities();

  const card = getOrCreateCard();
  const thumb = card.querySelector(".entity-card-thumb");
  const svg = card.querySelector(".entity-card-thumb svg");
  const titleEl = card.querySelector(".entity-card-title");
  const subEl = card.querySelector(".entity-card-sub");
  const summaryEl = card.querySelector(".entity-card-summary");

  let activeTrigger = null;
  let showTimer = null;
  let hideTimer = null;

  const clearTimers = () => {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
  };

  const positionCard = (trigger) => {
    const rect = trigger.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const pad = 12;

    let left = rect.left + rect.width / 2 - cardRect.width / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - cardRect.width - pad));

    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < cardRect.height + 16 && rect.top > cardRect.height + 16;
    const top = placeAbove ? rect.top - cardRect.height - 10 : rect.bottom + 10;

    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    card.dataset.placement = placeAbove ? "top" : "bottom";
  };

  const showFor = (trigger) => {
    const entity = ENTITY_BY_ID.get(trigger.dataset.entity);
    if (!entity) return;

    activeTrigger = trigger;
    thumb.style.background = entity.bg;
    thumb.style.color = entity.accent;
    svg.innerHTML = ICON_SVGS[entity.icon] || ICON_SVGS.code;
    titleEl.textContent = entity.title;
    subEl.textContent = entity.subtitle;
    subEl.style.color = entity.accent;
    summaryEl.textContent = entity.summary;

    card.hidden = false;
    card.classList.add("is-visible");
    positionCard(trigger);
  };

  const hideCard = () => {
    activeTrigger = null;
    card.classList.remove("is-visible");
    card.hidden = true;
  };

  const scheduleShow = (trigger, immediate = false) => {
    clearTimers();
    if (immediate) {
      showFor(trigger);
      return;
    }
    showTimer = setTimeout(() => showFor(trigger), 130);
  };

  const scheduleHide = () => {
    clearTimers();
    hideTimer = setTimeout(hideCard, 120);
  };

  if (document.documentElement.dataset.entityHoverBound) return;
  document.documentElement.dataset.entityHoverBound = "1";

  document.addEventListener("pointerover", (e) => {
    const trigger = e.target instanceof Element ? e.target.closest(".entity-trigger") : null;
    if (trigger) {
      scheduleShow(trigger, activeTrigger !== null);
      return;
    }
    if (e.target instanceof Element && e.target.closest("#entity-hovercard")) {
      clearTimers();
    }
  });

  document.addEventListener("pointerout", (e) => {
    const trigger = e.target instanceof Element ? e.target.closest(".entity-trigger") : null;
    const inCard = e.target instanceof Element ? e.target.closest("#entity-hovercard") : null;
    if (!trigger && !inCard) return;

    const to = e.relatedTarget instanceof Element ? e.relatedTarget : null;
    if (to && (to.closest(".entity-trigger") === activeTrigger || to.closest("#entity-hovercard"))) {
      return;
    }
    scheduleHide();
  });

  document.addEventListener("focusin", (e) => {
    const trigger = e.target instanceof Element ? e.target.closest(".entity-trigger") : null;
    if (trigger) scheduleShow(trigger, true);
  });

  document.addEventListener("focusout", (e) => {
    if (e.target instanceof Element && e.target.closest(".entity-trigger")) {
      scheduleHide();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideCard();
  });

  window.addEventListener(
    "scroll",
    () => {
      if (activeTrigger) hideCard();
    },
    { passive: true }
  );
}

setupHovercard();
document.addEventListener("astro:page-load", setupHovercard);
