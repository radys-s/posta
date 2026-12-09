// The parts of theme.js that need no page: pnpm test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// theme.js is a content script; give it just enough of a page to load.
const theme = vm.createContext({
  chrome: { runtime: { getURL: (file) => file } },
  document: { createElement: () => ({ setAttribute() {} }), documentElement: { append() {}, setAttribute() {} } },
  MutationObserver: class { observe() {} },
  ResizeObserver: class { observe() {} },
  addEventListener() {},
});
vm.runInContext(readFileSync(new URL("theme.js", import.meta.url), "utf8"), theme);
const { placeOf, group, initials, tone, parseColor, darkSurface, darkText, designs, proseSize, age } = theme;

test("the place is the folder, not the open conversation or a compose window", () => {
  assert.equal(placeOf("#inbox/FMfcgzQXJWDsKmVbQ"), "inbox");
  assert.equal(placeOf("#sent?compose=new"), "sent");
  assert.equal(placeOf("#label/Ozn%C3%A1men%C3%AD/FMfcgzQ?compose=new"), "label/Ozn%C3%A1men%C3%AD");
  assert.equal(placeOf(""), "inbox");
});

test("date groups follow Czech weeks and keep scheduled mail apart", () => {
  const wednesday = new Date(2026, 11, 9);
  const on = (month, day, today = wednesday) => group(new Date(2026, month, day), today);
  assert.equal(on(11, 10), "Nadcházející");
  assert.equal(on(11, 9), "Dnes");
  assert.equal(on(11, 8), "Včera");
  assert.equal(on(11, 7), "Tento týden"); // Monday
  assert.equal(on(11, 6), "Minulý týden"); // the Sunday before
  assert.equal(on(10, 30), "Minulý týden");
  assert.equal(on(10, 29), "Před dvěma týdny");
  assert.equal(on(10, 22), "Před třemi týdny");
  assert.equal(on(10, 15), "Minulý měsíc");
  assert.equal(on(9, 1), "Starší");
  assert.equal(on(11, 1, new Date(2026, 11, 30)), "Dříve tento měsíc");
  assert.equal(on(11, 10, new Date(2027, 0, 5)), "Minulý měsíc"); // across the new year
});

test("places keep their color and labels do not share one", () => {
  const labels = new Map();
  // Both names hash to orange; the label lower in the folder list moves on.
  const notices = tone("label/Ozn%C3%A1men%C3%AD", labels);
  const security = tone("label/Zabezpe%C4%8Den%C3%AD", labels);
  assert.notEqual(notices, security);
  assert.equal(tone("label/Ozn%C3%A1men%C3%AD", labels), notices);
  assert.equal(tone("sent", labels), "blue");
  assert.equal(tone("search", labels), "accent");
  assert.equal(tone("constructor", labels), "accent");
});

test("initials come from the first and last word", () => {
  assert.equal(initials("Jan Novák"), "JN");
  assert.equal(initials("Alza.cz"), "A");
  assert.equal(initials("  "), null);
});

// The colors of a dark theme: the card #1c1c1e and its text #f5f5f7.
const card = parseColor("rgb(28, 28, 30)").slice(0, 3);
const textL = parseColor("rgb(245, 245, 247)")[0];
const lab = (rgb) => parseColor(`rgb(${rgb})`).slice(0, 3);

test("computed colors parse to OKLab, and only the rgb() forms Chrome computes", () => {
  const [L, a, b, alpha] = parseColor("rgb(255, 255, 255)");
  assert.ok(Math.abs(L - 1) < 1e-3 && Math.abs(a) < 1e-3 && Math.abs(b) < 1e-3 && alpha === 1);
  assert.deepEqual(Array.from(parseColor("rgba(0, 0, 0, 0)"), (v) => Math.abs(v)), [0, 0, 0, 0]); // Array.from: the vm has its own Array
  assert.equal(parseColor("oklch(0.5 0.1 20)"), null);
});

test("in a dark theme a white surface becomes the card and light ones a shade just above it", () => {
  assert.equal(darkSurface(lab("255, 255, 255"), card), card);
  const [L] = darkSurface(lab("242, 242, 242"), card);
  assert.ok(L > card[0] && L < card[0] + 0.05, `light gray went to L ${L}`);
});

test("buttons, banners and dark surfaces keep their color", () => {
  assert.equal(darkSurface(lab("67, 160, 71"), card), null); // a green button
  assert.equal(darkSurface(lab("10, 37, 64"), card), null); // a navy header
});

test("a pastel turns into a quiet dark tint of the same hue", () => {
  const light = lab("255, 243, 205"); // an alert's yellow
  const [, a, b] = darkSurface(light, card);
  assert.ok(Math.hypot(a, b) <= 0.06 + 1e-9);
  assert.ok(Math.sign(a) === Math.sign(light[1]) && Math.sign(b) === Math.sign(light[2]));
});

test("only a layout table or a colored block marks a message as designed", () => {
  const el = (tagName, offsetWidth, offsetHeight = 20) => ({ tagName, offsetWidth, offsetHeight });
  assert.equal(designs({ el: el("TABLE", 600), bg: null, picture: false }), true); // a newsletter's frame
  assert.equal(designs({ el: el("TABLE", 320), bg: null, picture: false }), false); // a signature
  assert.equal(designs({ el: el("A", 200, 44), bg: parseColor("rgb(16, 163, 127)"), picture: false }), true); // a button
  assert.equal(designs({ el: el("SPAN", 80, 18), bg: parseColor("rgb(255, 255, 0)"), picture: false }), false); // a highlight
  assert.equal(designs({ el: el("PRE", 500, 120), bg: parseColor("rgb(246, 248, 250)"), picture: false }), false); // a code block's gray
  assert.equal(designs({ el: el("DIV", 560, 200), bg: null, picture: true }), true); // a hero picture
  // In a 329px pane (half the screen) a fluid newsletter frame is under 400px wide.
  assert.equal(designs({ el: el("TABLE", 290), bg: null, picture: false }, 329), true);
  assert.equal(designs({ el: el("TABLE", 120), bg: null, picture: false }, 329), false); // still a signature
});

test("written mail's body sizes become 14px, headings and small print stay", () => {
  assert.equal(proseSize(13), 14); // Gmail
  assert.equal(proseSize(16), 14); // Outlook's 12pt
  assert.equal(proseSize(14), null);
  assert.equal(proseSize(12), null);
  assert.equal(proseSize(24), null);
  assert.equal(proseSize(null), null); // code keeps its size
});

test("dark text turns light on a dark surface and stays elsewhere", () => {
  assert.ok(Math.abs(darkText(lab("0, 0, 0"), card[0], textL)[0] - textL) < 1e-9); // black -> the theme's text
  const [gray] = darkText(lab("85, 85, 85"), card[0], textL);
  assert.ok(gray > 0.7 && gray < textL, `#555 went to L ${gray}`);
  assert.equal(darkText(lab("0, 0, 0"), 0.8, textL), null); // on a kept light button
  assert.equal(darkText(lab("0, 0, 0"), null, textL), null); // over a picture
  assert.equal(darkText(lab("255, 255, 255"), card[0], textL), null); // white reads already
});

test("a rebuilt folder row or avatar starts its entrance where the first one was", () => {
  const row = () => ({ style: { props: {}, setProperty(name, value) { this.props[name] = value; } } });
  const [first, rebuilt, other] = [row(), row(), row()];
  age(first, "#inbox", 1000);
  age(first, "#inbox", 1500); // seen again a frame later: still the first
  age(rebuilt, "#inbox", 3500);
  age(other, "#sent", 3500);
  assert.deepEqual(first.style.props, {});
  assert.deepEqual(rebuilt.style.props, { "--gt-age": "2500ms" });
  assert.deepEqual(other.style.props, {}); // a folder that shows for the first time ripples in
  // A row's avatar cell, which Gmail swaps for a new element: the row is the key.
  const [messageRow, cell, swapped] = [{}, row(), row()];
  age(cell, messageRow, 2000);
  age(swapped, messageRow, 4700);
  assert.deepEqual(cell.style.props, {});
  assert.deepEqual(swapped.style.props, { "--gt-age": "2700ms" });
});

test("gmail.css keeps pseudo-elements out of :is() and :where()", () => {
  // Those lists are forgiving: Chrome drops a ::placeholder or ::before inside them without
  // a word, and the rule silently misses. Write the pseudo-element as its own selector.
  const css = readFileSync(new URL("gmail.css", import.meta.url), "utf8");
  const bad = [...css.matchAll(/:(?:is|where)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)]
    .filter((m) => m[1].includes("::"))
    .map((m) => `line ${css.slice(0, m.index).split("\n").length}: ${m[0]}`);
  assert.deepEqual(bad, []);
});
