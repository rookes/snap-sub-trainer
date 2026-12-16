// The Ink theme's effects: what to draw and play for each game event. The screens call
// SST.fx.play(event, details) and know nothing about strokes or sounds; this file decides.
//
// Details used by the events:
//   el        the subtitle text element (its parent is the layer strokes are drawn in)
//   from, to  a range of characters in it, as rendered <span data-i> positions
//   points    points to show in the seal; difficulty 1–5 sets the pitch of the catch sound
//   correct   for "fix": whether the fix was right
import { stroke, seal } from "./strokes.js";
import * as sounds from "./sounds.js";

const SST = (globalThis.SST ||= {});
const log = []; // the last few events, for tests and debugging
let seeds = Math.floor(Math.random() * 1e6);

// The player's settings (from the setup screen): effects "full", "reduced" or "off", and volume.
// The device's reduced-motion setting turns "full" into "reduced".
function settings() {
  const prefs = SST.prefs || {};
  let effects = prefs.effects || "full";
  if (effects === "full" && matchMedia("(prefers-reduced-motion: reduce)").matches) effects = "reduced";
  return { effects, volume: prefs.volume ?? 0.6, reveal: effects === "full" ? "sweep" : "fade", still: effects !== "full" };
}

// Where a target (an element, or a Range of text) sits inside `layer`, in pixels.
function boxIn(layer, target) {
  const r = target.getBoundingClientRect(), l = layer.getBoundingClientRect();
  return { x: r.left - l.left, y: r.top - l.top, w: r.width, h: r.height };
}

// The characters from..to of a rendered line, as a Range. An empty range (such as a dropped
// character) widens to the character next to it.
function charsOf(el, from, to) {
  const spans = [...el.querySelectorAll("[data-i]")];
  if (!spans.length) return null;
  let a = spans.find((s) => Number(s.dataset.i) >= from) || spans[spans.length - 1];
  let b = [...spans].reverse().find((s) => Number(s.dataset.i) < Math.max(to, from + 1)) || a;
  if (Number(b.dataset.i) < Number(a.dataset.i)) b = a;
  const range = document.createRange();
  range.setStartBefore(a);
  range.setEndAfter(b);
  return range;
}

function em(el) { return parseFloat(getComputedStyle(el).fontSize) || 16; }

function shake(el) {
  return el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(0)" }], { duration: 150 });
}

// A grey dab under part of a line, which fades away after a moment.
function dab(layer, box, size, fx, seed) {
  const { svg } = stroke(layer, { shape: "dab", x: box.x - size * 0.15, y: box.y + box.h * 0.86, w: Math.max(box.w, size) + size * 0.3, h: box.h * 0.3, seed, color: "var(--ink-miss-video)", opacity: 0.9, reveal: fx.reveal });
  svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 900, fill: "forwards" }).finished.then(() => svg.remove(), () => {});
}

const EVENTS = {
  catch({ el, points, difficulty = 3, seed = ++seeds }, fx) {
    sound("swish", fx);
    sound("catch", fx, { level: (difficulty - 1) / 4 });
    if (fx.effects === "off") return;
    const layer = el.parentElement, size = em(el);
    layer.classList.add("inked");
    const box = boxIn(layer, el);
    stroke(layer, { shape: "sweep", x: box.x - size * 0.3, y: box.y + box.h * 0.08, w: box.w + size * 0.6, h: box.h * 0.84, seed, reveal: fx.reveal });
    if (points == null) return;
    // The seal sits at the top right of the line, kept inside the layer.
    const spot = document.createElement("span");
    spot.className = "ink-spot";
    spot.setAttribute("aria-hidden", "true"); // the feedback line already says the points
    const font = Math.max(12, size * 0.42);
    const width = font * 2.6, height = font * 2.4;
    Object.assign(spot.style, { position: "absolute", fontSize: `${font}px`, top: `${box.y - height * 0.85}px`,
      left: `${Math.min(box.x + box.w - width * 0.15, layer.clientWidth - width)}px` });
    layer.append(spot);
    seal(spot, `+${points}`, { still: fx.still });
  },
  fix({ el, from, to, correct, seed = ++seeds }, fx) {
    if (!correct) return;
    sound("fix", fx);
    if (fx.effects === "off") return;
    const range = charsOf(el, from, to);
    if (!range) return;
    const layer = el.parentElement, size = em(el), box = boxIn(layer, range);
    stroke(layer, { shape: "flick", x: box.x - size * 0.1, y: box.y + box.h * 0.6, w: box.w + size * 0.2, h: box.h * 0.45, seed, color: "var(--ink-on-video)", reveal: fx.reveal, delay: 150, duration: 250 });
  },
  "wrong-spot"({ el, from, to, seed = ++seeds }, fx) {
    sound("wrong", fx);
    if (fx.effects === "off") return;
    const range = from == null ? null : charsOf(el, from, to);
    const layer = el.parentElement;
    dab(layer, boxIn(layer, range || el), em(el), fx, seed);
    if (!fx.still) shake(el);
  },
  "false-alarm"({ el, seed = ++seeds }, fx) {
    sound("wrong", fx);
    if (fx.effects === "off") return;
    const layer = el.parentElement, size = em(el), box = boxIn(layer, el);
    // A short dab under the middle of the line: nothing here needed fixing.
    dab(layer, { x: box.x + box.w / 2 - size, y: box.y, w: size * 2, h: box.h }, size, fx, seed);
    if (!fx.still) shake(el);
  },
  miss(_, fx) { sound("miss", fx); },
  "clip-end"(_, fx) { sound("bell", fx); },
  // A stroke behind the final score.
  results({ el, seed = ++seeds }, fx) {
    if (fx.effects === "off" || !el) return;
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = boxIn(el, range);
    const size = em(el);
    stroke(el, { shape: "sweep", x: box.x - size * 0.3, y: box.y + box.h * 0.35, w: box.w + size * 1.6, h: box.h * 0.55, seed, opacity: 0.85, reveal: fx.reveal });
  },
  // A sound on its own, such as to try the volume setting.
  sound({ name = "catch" }, fx) { sound(name, fx); },
};

function sound(name, fx, options = {}) {
  if (sounds.play(name, { volume: fx.volume, ...options })) fx.sounds.push(name);
}

function play(event, details = {}) {
  const handler = EVENTS[event];
  if (!handler) return;
  const fx = { ...settings(), sounds: [] };
  try {
    handler(details, fx);
  } catch (e) {
    console.warn(`Effect "${event}" failed:`, e); // effects must never stop the game
  }
  log.push({ event, effects: fx.effects, sounds: fx.sounds });
  if (log.length > 50) log.shift();
}

// Remove the strokes and seals drawn for a line, before it is drawn again.
function clear(el) {
  const layer = el && el.parentElement;
  if (!layer) return;
  for (const n of layer.querySelectorAll(":scope > .ink-stroke, :scope > .ink-spot")) n.remove();
  layer.classList.remove("inked");
}

// Decorations that follow the settings: a stroke behind the app's title, and brush marks for
// caught and missed lines in the line strip (used as CSS backgrounds).
function refresh() {
  const fx = settings();
  const root = document.documentElement;
  for (const old of document.querySelectorAll(".intro h1 > .ink-stroke")) old.remove();
  root.style.removeProperty("--mark-caught");
  root.style.removeProperty("--mark-missed");
  if (fx.effects === "off") return;
  const title = document.querySelector(".intro h1");
  if (title && title.offsetWidth) {
    const r = title.getBoundingClientRect();
    stroke(title, { shape: "sweep", x: 0, y: r.height * 0.2, w: r.width, h: r.height * 0.7, seed: 3, opacity: 0.9, reveal: "none" });
  }
  const css = getComputedStyle(root);
  root.style.setProperty("--mark-caught", mark("sweep", css.getPropertyValue("--ink-seal"), 0.45));
  root.style.setProperty("--mark-missed", mark("flick", css.getPropertyValue("--ink-miss"), 0.9));
}

// A stroke as an image, for CSS backgrounds.
function mark(shape, color, opacity) {
  const holder = document.createElement("div");
  holder.style.cssText = "position:absolute;visibility:hidden";
  document.body.append(holder);
  const { svg } = stroke(holder, { shape, w: 60, h: shape === "flick" ? 26 : 30, seed: 11, color: color.trim(), opacity, reveal: "none" });
  svg.removeAttribute("style");
  svg.removeAttribute("class");
  const text = new XMLSerializer().serializeToString(svg);
  holder.remove();
  return `url("data:image/svg+xml,${encodeURIComponent(text)}")`;
}

addEventListener("pointerdown", sounds.wake, { once: true, capture: true });
addEventListener("keydown", sounds.wake, { once: true, capture: true });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refresh);
SST.fx = { play, clear, refresh, log, events: Object.keys(EVENTS), sounds: sounds.names };
if (document.readyState === "loading") addEventListener("DOMContentLoaded", refresh);
else refresh();
