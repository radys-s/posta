// Pošta content script. It runs before Gmail paints.
"use strict";

// 1. The stylesheets. They are links, not manifest CSS, so a rewritten omarchy.css
//    (a new Omarchy theme) applies on the next Gmail load without reloading the extension.
for (const file of ["gmail.css", "omarchy.css"]) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = chrome.runtime.getURL(file);
  link.setAttribute("blocking", "render");
  document.documentElement.append(link);
}

// The first screen after Gmail loads plays a long entrance (gmail.css, data-gt-launch).
// The attribute leaves a while after the loading screen does, so later screens get the
// short entrances; the last mails land after about 5s, the last rings at about 7.5s.
const LAUNCH_MS = 9000;
// data-gt-loading holds the animations while Gmail's loading screen covers the page.
document.documentElement.setAttribute("data-gt-launch", "");
document.documentElement.setAttribute("data-gt-loading", "");
let launchTimer = 0;
function endLaunch() {
  const loading = document.getElementById("loading");
  if (launchTimer || (loading && loading.style.display !== "none") || !document.querySelector("[role=main]")) return;
  document.documentElement.removeAttribute("data-gt-loading");
  launchTimer = setTimeout(() => document.documentElement.removeAttribute("data-gt-launch"), LAUNCH_MS);
}

// 2. What gmail.css cannot know, written into attributes it draws:
//    - data-gt-tone: the palette color of the place you are in (on <html>), of each folder
//      and tab, and of each sender's avatar;
//    - data-gt-initials: a sender's initials;
//    - data-gt-group: the date group that starts at a message row;
//    - --gt-mask: a folder's icon, so gmail.css can paint it in the folder's color.

// Each place keeps one color from the theme's palette. Labels get one by their name.
const TONES = {
  inbox: "accent",
  starred: "yellow",
  snoozed: "cyan",
  imp: "orange",
  sent: "blue",
  scheduled: "magenta",
  drafts: "brown",
  all: "muted",
  spam: "red",
  trash: "muted",
  "category/purchases": "green",
  "category/social": "magenta",
  "category/updates": "blue",
  "category/forums": "brown",
  "category/promotions": "orange",
};
const PALETTE = ["red", "orange", "yellow", "green", "cyan", "blue", "magenta", "brown"];

// A stable number per text, so one sender or label keeps one color.
function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

// A label's color comes from its name. When a label higher in the folder list already has
// that color, it takes the next free one, so labels differ while the palette lasts.
// `labels` holds the colors given so far, in folder-list order.
function tone(place, labels) {
  if (Object.hasOwn(TONES, place)) return TONES[place];
  if (!place.startsWith("label/")) return "accent";
  if (!labels.has(place)) {
    const taken = new Set(labels.values());
    let i = hash(place);
    for (let n = 1; n < PALETTE.length && taken.has(PALETTE[i % PALETTE.length]); n++) i++;
    labels.set(place, PALETTE[i % PALETTE.length]);
  }
  return labels.get(place);
}

// "#inbox/FMfcg…" (a conversation in the inbox) -> "inbox"; "#label/Ozn%C3%A1men%C3%AD" stays
// whole. The "?compose=new" Gmail appends while a compose window is open is not the place.
function placeOf(hash) {
  const parts = hash.replace(/^#/, "").split("?")[0].split("/");
  return parts[0] === "label" || parts[0] === "category" ? parts.slice(0, 2).join("/") : parts[0] || "inbox";
}

// Inbox tabs keep the #inbox address; a tab is the category folder of the same name
// ("Promoakce"), and the first tab, which has none, is the inbox itself.
function currentPlace(folders) {
  const place = placeOf(location.hash);
  const tab = place === "inbox" && document.querySelector(".aKh [role=tab][aria-selected=true]");
  return tab ? tabPlace(tab, folders) : place;
}

function tabPlace(tab, folders) {
  return folders.get(tab.querySelector(".aKz")?.textContent.trim()) ?? "inbox";
}

// "Jan Novák" -> "JN", "Alza.cz" -> "A".
function initials(name) {
  const letters = name.split(/\s+/).map((word) => word.match(/[\p{L}\p{N}]/u)?.[0]).filter(Boolean);
  if (!letters.length) return null;
  return (letters[0] + (letters.length > 1 ? letters.at(-1) : "")).toUpperCase();
}

function setAttr(el, name, value) {
  if (value == null) el.removeAttribute(name);
  else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

function paint(el, person) {
  const email = person?.getAttribute("email");
  setAttr(el, "data-gt-initials", person && initials(person.getAttribute("name") || email));
  setAttr(el, "data-gt-tone", email ? PALETTE[hash(email) % PALETTE.length] : null);
}

// The person a row is about: its first correspondent other than you ("já" in Czech).
function correspondent(row) {
  const people = [...row.querySelectorAll("td.yX [email]")];
  return people.find((p) => !/^(já|me)$/i.test(p.getAttribute("name") ?? "")) ?? people[0];
}

// Date groups, with weeks starting on Monday as in Czech calendars.
const DAY = 86_400_000;
function group(date, today) {
  const days = Math.round((today - date) / DAY);
  if (days < 0) return "Nadcházející"; // scheduled mail
  if (days === 0) return "Dnes";
  if (days === 1) return "Včera";
  const weekday = (today.getDay() + 6) % 7; // Monday = 0
  if (days <= weekday) return "Tento týden";
  const weeks = Math.floor((days - weekday - 1) / 7) + 1;
  if (weeks === 1) return "Minulý týden";
  if (weeks === 2) return "Před dvěma týdny";
  if (weeks === 3) return "Před třemi týdny";
  const month = (d) => d.getFullYear() * 12 + d.getMonth();
  if (month(date) === month(today)) return "Dříve tento měsíc";
  if (month(date) === month(today) - 1) return "Minulý měsíc";
  return "Starší";
}

// Gmail's full date on a row is a title such as "po 7. 12. 2026 13:21".
const DATE = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/;

// 3. Messages that bring their own colors keep their design but move to the theme's side,
//    as Outlook and Apple Mail do it: in a dark theme every light surface (a background or
//    a border) turns as dark as the card, text that would vanish on it turns light, and
//    strong colors (buttons, banners) and pictures stay as the sender made them. Hues stay;
//    only lightness moves, in OKLab, where it matches what the eye sees.

// sRGB 0-255 -> OKLab [L, a, b], with Björn Ottosson's matrices.
function oklab(r, g, b) {
  const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

// A computed color, "rgb(28, 28, 30)" or "rgba(0, 0, 0, 0.5)", as [L, a, b, alpha].
function parseColor(text) {
  const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(text);
  return m ? [...oklab(+m[1], +m[2], +m[3]), m[4] === undefined ? 1 : +m[4]] : null;
}

// A surface in a dark theme. Near-white becomes the card itself, other light colors a dark
// shade of their hue (at most a quiet tint), and dark or strong colors stay (null).
// Backgrounds and borders share it, so a border that matched its background still does.
function darkSurface([L, a, b], card) {
  const chroma = Math.hypot(a, b);
  if (L < 0.6 || (chroma > 0.09 && L < 0.86)) return null;
  if (L > 0.97 && chroma < 0.02) return card;
  const k = Math.min(0.9, 0.06 / chroma);
  return [card[0] + ((1 - L) / 0.4) * (0.42 - card[0]), a * k, b * k];
}

// Text on a dark surface turns light, keeping its hue; black becomes the theme's text.
// null keeps it: it reads already, or the surface under it is a picture.
function darkText([L, a, b], surfaceL, textL) {
  if (surfaceL == null || surfaceL >= 0.5 || L >= 0.62) return null;
  return [0.62 + ((0.62 - L) / 0.62) * (textL - 0.62), a, b];
}

// A message someone wrote (in Gmail, Outlook, on a phone) rather than designed (a
// newsletter, a receipt) takes the theme's type, as plain messages do. Only a designed one
// has a layout table or a colored block or picture behind its text; highlighted words and
// light grays do not count. A layout table is 400px wide, or most of a narrower pane (room).
function designs({ el, bg, picture }, room = Infinity) {
  if (el.tagName === "TABLE") return el.offsetWidth >= Math.min(400, room * 0.8);
  const block = picture || (bg && bg[3] >= 0.3 && !(bg[0] > 0.95 && Math.hypot(bg[1], bg[2]) < 0.02));
  return !!block && el.offsetWidth >= 160 && el.offsetHeight >= 32;
}

// Body-text sizes in written mail (Gmail's 13px, Outlook's 11 and 12pt) become the theme's
// 14px; headings and small print keep theirs. null keeps the size.
function proseSize(px) {
  return px >= 12.5 && px <= 17.5 && px !== 14 ? 14 : null;
}

const sameColor = (x, y) => typeof x === "object" && typeof y === "object" && !!x && !!y && x.every((v, i) => Math.abs(v - y[i]) < 0.002);
const GMAIL_LINK = oklab(17, 85, 204); // Gmail's link blue in a message, #15c
const ACCENT = "accent";
const solid = (color) => (color && color[3] > 0 ? color.slice(0, 3) : null);
const cssColor = ([L, a, b], alpha = 1) => `oklab(${L.toFixed(3)} ${a.toFixed(3)} ${b.toFixed(3)} / ${alpha})`;
const SIDES = ["top", "right", "bottom", "left"];

// What each adapted element ended up with: its original text color, the text color it
// shows now, and the surface under it (null over a picture). Children read their parent's.
const adapted = new WeakMap();
const walked = new WeakMap(); // body -> how many elements it had when last adapted

function adapt(body) {
  const room = body.clientWidth;
  if (!room) return; // not laid out yet: nothing to measure
  // decorate() runs on every change anywhere in Gmail; an unchanged message costs one count.
  const all = body.getElementsByTagName("*");
  if (walked.get(body) === all.length) return;
  walked.set(body, all.length);
  const els = [...all].filter((el) => !adapted.has(el) && !(el instanceof SVGElement));
  if (!els.length) return;
  const dark = getComputedStyle(document.documentElement).getPropertyValue("--gt-dark").trim() === "1";
  const bg = (el) => el && solid(parseColor(getComputedStyle(el).backgroundColor));
  const card = bg(body.closest("[role=listitem]")) ?? bg(document.body) ?? (dark ? [0.22, 0, 0] : [1, 0, 0]);
  const base = solid(parseColor(getComputedStyle(body).color));
  const textL = base?.[0] ?? (dark ? 0.97 : 0.2);
  // A light theme only lets white melt into the card; the message was made for light.
  const surface = (color) => (dark ? darkSurface(color, card) : color[0] > 0.97 && Math.hypot(color[1], color[2]) < 0.02 ? card : null);
  const first = !adapted.has(body);
  if (first) adapted.set(body, { color: base, text: base, under: card });

  // All reads first, then all writes, so the page computes styles once.
  const reads = els.map((el) => {
    const cs = getComputedStyle(el);
    const borders = SIDES.map((side) => (cs.getPropertyValue(`border-${side}-style`) !== "none" && parseFloat(cs.getPropertyValue(`border-${side}-width`)) > 0 ? parseColor(cs.getPropertyValue(`border-${side}-color`)) : null));
    const size = /mono|courier|consolas|menlo/i.test(cs.fontFamily) ? null : parseFloat(cs.fontSize); // code keeps its size
    return { el, bg: parseColor(cs.backgroundColor), picture: cs.backgroundImage !== "none", color: parseColor(cs.color), borders, size };
  });
  // gmail.css sets written mail in the theme's type; its links all become the theme's.
  if (first) setAttr(body, "data-gt-written", reads.some((read) => designs(read, room)) ? null : "");
  const prose = body.hasAttribute("data-gt-written");
  for (const { el, bg, picture, color, borders, size } of reads) {
    const fixed = prose && proseSize(size);
    if (fixed) el.style.setProperty("font-size", `${fixed}px`, "important");
    const parent = adapted.get(el.parentElement) ?? adapted.get(body);
    let under = parent.under;
    let kept = picture; // the sender's own block, which keeps its border too
    if (picture) under = null;
    else if (bg && bg[3] >= 0.3) {
      const shade = surface(bg);
      kept = !shade;
      if (shade) el.style.setProperty("background-color", shade === card && parent.under === card ? "transparent" : cssColor(shade, bg[3]), "important");
      under = shade ?? bg.slice(0, 3);
    }
    const rgb = color?.slice(0, 3) ?? null;
    let text = rgb;
    if (rgb) {
      const inherited = sameColor(rgb, parent.color); // most likely inherits its parent's color
      if (inherited && parent.text === ACCENT) text = ACCENT;
      else if ((prose && el.closest("a[href]")) || (el.tagName === "A" && sameColor(rgb, GMAIL_LINK))) {
        // A link the sender left uncolored is the theme's link, and so is every link in
        // written mail, where the blue is only the mail program's.
        text = ACCENT;
        el.style.setProperty("color", "var(--gt-accent)", "important");
      } else {
        text = (dark && darkText(rgb, under?.[0], textL)) || rgb;
        // A child that inherited its color would follow its parent's new one; pin it too.
        const follows = inherited && !sameColor(parent.text, parent.color);
        if (!sameColor(text, rgb) || follows) el.style.setProperty("color", cssColor(text, color[3]), "important");
      }
    }
    if (!kept) borders.forEach((line, i) => {
      const shade = line && line[3] > 0 && surface(line);
      if (shade) el.style.setProperty(`border-${SIDES[i]}-color`, cssColor(shade, line[3]), "important");
    });
    adapted.set(el, { color: rgb, text, under });
  }
}

// A message wider than the pane is zoomed down to fit, as phones do, not cut off. Below
// half size it scrolls instead.
function fit(body) {
  body.style.removeProperty("zoom");
  const room = body.clientWidth;
  if (room && body.scrollWidth > room + 2) body.style.setProperty("zoom", Math.max(0.5, room / body.scrollWidth).toFixed(3));
}
const fitted = new WeakMap(); // body -> the pane width it was fitted to
const resized = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (!target.isConnected) { resized.unobserve(target); continue; } // a closed conversation
    const body = target.querySelector(":scope > .a3s");
    if (body && fitted.get(body) !== target.clientWidth) { fitted.set(body, target.clientWidth); fit(body); }
  }
});
function fitOnce(body) {
  if (fitted.has(body) || !body.parentElement) return;
  fitted.set(body, body.parentElement.clientWidth);
  fit(body);
  resized.observe(body.parentElement);
  // Pictures without a size widen the message as they arrive; refit once a frame.
  let queuedFit = false;
  body.addEventListener("load", () => {
    if (queuedFit) return;
    queuedFit = true;
    requestAnimationFrame(() => { queuedFit = false; fit(body); });
  }, true);
}

function decorate() {
  endLaunch();
  const folders = new Map(); // folder name -> place
  const labels = new Map(); // label place -> tone
  for (const item of document.querySelectorAll(".aim .TO")) {
    const link = item.querySelector("a[href*='#']");
    if (link) {
      const href = link.getAttribute("href");
      const place = placeOf(href.slice(href.indexOf("#")));
      folders.set(link.textContent.trim(), place);
      setAttr(item, "data-gt-tone", tone(place, labels));
    }
    // Gmail draws folder icons as dark images; gmail.css repaints them through this mask.
    // It hides the image by size, so the URL stays readable when Gmail swaps the icon.
    const icon = item.querySelector(".qj");
    const url = icon && getComputedStyle(icon).backgroundImage;
    if (url?.startsWith("url(") && icon.style.getPropertyValue("--gt-mask") !== url) icon.style.setProperty("--gt-mask", url);
  }
  // The folder column ripples in top to bottom (gmail.css, launch). Its folders,
  // categories, "More" toggle, labels heading and labels sit under separate parents, where
  // sibling-index() would restart, so each gets its place in the whole column.
  const started = performance.now();
  const shown = !launchTimer ? null : (el, key) => age(el, key, started); // entrances wait for the loading screen
  document.querySelectorAll(".aim, .n6, .aAw").forEach((el, i) => {
    if (el.style.getPropertyValue("--gt-i") !== String(i + 1)) el.style.setProperty("--gt-i", i + 1);
    shown?.(el, el.querySelector("a[href*='#']")?.getAttribute("href") ?? el.classList[0]);
  });
  for (const tab of document.querySelectorAll(".aKh [role=tab]")) {
    setAttr(tab, "data-gt-tone", tone(tabPlace(tab, folders), labels));
    shown?.(tab, `tab ${tab.querySelector(".aKz")?.textContent.trim()}`);
  }
  setAttr(document.documentElement, "data-gt-tone", tone(currentPlace(folders), labels));

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const list of document.querySelectorAll("table.F > tbody")) {
    let previous = null;
    for (const row of list.querySelectorAll(":scope > tr.zA")) {
      const m = DATE.exec(row.querySelector("td.xW [title]")?.getAttribute("title") ?? "");
      const label = m ? group(new Date(+m[3], m[2] - 1, +m[1]), today) : null;
      setAttr(row, "data-gt-group", label !== previous ? label : null);
      previous = label;
      const avatar = row.querySelector(":scope > td.PF");
      if (avatar) {
        paint(avatar, correspondent(row));
        shown?.(avatar, row);
      }
    }
  }
  // Gmail's gray silhouettes for senders without a photo become their initials.
  for (const img of document.querySelectorAll(".aCi img.ajn")) {
    const holder = img.closest(".aCi");
    const sender = /\/default-user|\/profile_mask/.test(img.src) ? img.closest(".ads")?.querySelector("[email]") : null;
    paint(holder, sender ?? null);
  }
  for (const body of document.querySelectorAll(".a3s")) {
    adapt(body);
    fitOnce(body);
  }
}

// Gmail builds its folders and tabs again about 2.5s after the first screen, and swaps a
// row's avatar cell for a new one a few times, and each new element would play its
// entrance again. So each learns how long ago the thing it shows first appeared
// (--gt-age), and gmail.css starts its entrance that far in.
const born = new Map(); // a folder's link or a tab's name -> when it first showed
const bornIn = new WeakMap(); // a message row -> when its avatar first showed
const aged = new WeakSet();
function age(el, key, now) {
  if (aged.has(el)) return;
  aged.add(el);
  const first = typeof key === "string" ? born : bornIn;
  if (first.has(key)) el.style.setProperty("--gt-age", `${Math.round(now - first.get(key))}ms`);
  else first.set(key, now);
}

// Gmail re-renders rows and messages freely, so decorate after every change, once a frame.
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; decorate(); });
}
new MutationObserver(schedule).observe(document.documentElement, {
  childList: true,
  subtree: true,
  // Also a sender's photo replacing the placeholder, and a tab chosen without a re-render.
  attributes: true,
  attributeFilter: ["src", "aria-selected"],
});
addEventListener("hashchange", schedule);
