// Brush strokes for the Ink theme. Each stroke is a tapered, slightly curved path that
// perfect-freehand (MIT) turns into a filled shape; an SVG noise filter roughens its edges
// like a dry brush. A seed makes each stroke different but repeatable.
import { getStroke } from "../../vendor/perfect-freehand.mjs";

const SVG = "http://www.w3.org/2000/svg";

// A small seeded random number generator (mulberry32).
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// perfect-freehand gives outline points; this joins them into a smooth SVG path.
function pathOf(points) {
  if (!points.length) return "";
  const d = points.reduce((acc, [x0, y0], i, arr) => {
    const [x1, y1] = arr[(i + 1) % arr.length];
    acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    return acc;
  }, ["M", ...points[0], "Q"]);
  d.push("Z");
  return d.map((n) => (typeof n === "number" ? n.toFixed(1) : n)).join(" ");
}

// The shapes. Each returns points [x, y, pressure] across a w × h box.
const SHAPES = {
  // A broad sweep behind a line of text, rising a little to the right.
  sweep(w, h, rnd) {
    const rise = h * (0.08 + rnd() * 0.1), sag = h * (rnd() * 0.12 - 0.04);
    return Array.from({ length: 24 }, (_, i) => {
      const t = i / 23;
      const p = Math.min(1, 0.55 + Math.sin(Math.PI * Math.min(1, t * 1.3)) * 0.5) * (0.9 + rnd() * 0.1);
      return [t * w, h / 2 - rise * t + sag * Math.sin(Math.PI * t) + (rnd() - 0.5) * h * 0.03, p];
    });
  },
  // A thinner stroke under the text that ends with an upward flick.
  flick(w, h, rnd) {
    const base = h * 0.92;
    return Array.from({ length: 24 }, (_, i) => {
      const t = i / 23;
      const lift = t > 0.82 ? ((t - 0.82) / 0.18) ** 2 * h * 0.45 : 0;
      return [t * w, base - lift - Math.sin(Math.PI * t) * h * 0.05 + (rnd() - 0.5) * 2, t < 0.85 ? 0.8 : 0.4];
    });
  },
  // A short, dry dab for mistakes, falling slightly to the right.
  dab(w, h, rnd) {
    return Array.from({ length: 12 }, (_, i) => {
      const t = i / 11;
      return [t * w, h * 0.4 + t * h * 0.2 + (rnd() - 0.5) * 2, 0.8];
    });
  },
};

const STYLE = {
  // size is a share of the box height; start and end tapers are shares of its width.
  sweep: { size: 1.0, thinning: 0.55, start: 0.03, end: 0.35 },
  flick: { size: 0.28, thinning: 0.7, start: 0.02, end: 0.2 },
  dab: { size: 0.7, thinning: 0.4, start: 0.05, end: 0.45 },
};

let filters = 0;
// A gradient for `sheen`: the stroke's color with a pale band that slides across it (SVG's own
// animation, so it needs no script while it runs).
function shine(svg, color, w) {
  const id = `ink-s${++filters}`;
  svg.insertAdjacentHTML("afterbegin", `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${-w * 0.25}" x2="${w * 0.25}" y1="0" y2="0">` +
    `<stop offset="0" stop-color="${color}"/><stop offset=".42" stop-color="${color}"/><stop offset=".5" stop-color="var(--ink-gold-shine, #fff)"/>` +
    `<stop offset=".58" stop-color="${color}"/><stop offset="1" stop-color="${color}"/>` +
    `<animateTransform attributeName="gradientTransform" type="translate" values="${-w * 0.3} 0; ${w * 1.3} 0; ${w * 1.3} 0" keyTimes="0; .45; 1" dur="2.8s" repeatCount="indefinite"/>` +
    `</linearGradient></defs>`);
  return id;
}
// Make the noise filter that gives a stroke its brushed edge. `dry` adds streaks of
// paper showing through, like a brush running out of ink.
function filterFor(svg, seed, dry) {
  const id = `ink-f${++filters}`;
  const f = document.createElementNS(SVG, "filter");
  f.id = id;
  f.setAttribute("x", "-10%"); f.setAttribute("y", "-30%");
  f.setAttribute("width", "120%"); f.setAttribute("height", "160%");
  f.innerHTML =
    `<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="${seed}" result="n"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
    (dry
      ? `<feTurbulence type="fractalNoise" baseFrequency="0.004 0.3" numOctaves="2" seed="${seed + 7}" result="s"/>` +
        `<feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  16 0 0 0 -8.6" result="holes"/>` +
        `<feComposite in="d" in2="holes" operator="out"/>`
      : "");
  svg.append(f);
  return id;
}

// Draw a stroke of the given shape into a new <svg> covering box {x, y, w, h} of `parent`, behind
// the parent's text. `reveal` is "sweep" (drawn along its length), "fade" (no movement) or "none".
// `sheen` sends a soft band of light along the stroke every few seconds.
// Returns the svg element and its reveal animation.
export function stroke(parent, { shape = "sweep", x = 0, y = 0, w, h, seed = 1, color = "var(--ink-seal)", dry = false, reveal = "sweep", opacity = 1, delay = 0, duration, sheen = false }) {
  const rnd = random(seed);
  const style = STYLE[shape];
  const pad = h * 0.6;
  const svg = document.createElementNS(SVG, "svg");
  svg.classList.add("ink-stroke");
  svg.setAttribute("width", w + pad * 2);
  svg.setAttribute("height", h + pad * 2);
  svg.setAttribute("viewBox", `${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`);
  Object.assign(svg.style, { left: `${x - pad}px`, top: `${y - pad}px` });
  const outline = getStroke(SHAPES[shape](w, h, rnd), {
    size: h * style.size, thinning: style.thinning, smoothing: 0.6, streamline: 0.3, simulatePressure: false,
    start: { taper: w * style.start }, end: { taper: w * style.end },
  });
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", pathOf(outline));
  path.setAttribute("fill", sheen ? `url(#${shine(svg, color, w)})` : color);
  path.setAttribute("opacity", opacity);
  path.setAttribute("filter", `url(#${filterFor(svg, seed, dry)})`);
  svg.append(path);
  parent.style.isolation = "isolate";
  parent.append(svg);
  let animation = null;
  const ms = duration || parseFloat(getComputedStyle(parent).getPropertyValue("--t-stroke")) || 350;
  if (reveal === "sweep" || reveal === true) {
    animation = svg.animate(
      [{ clipPath: "inset(-50% 100% -50% -5%)" }, { clipPath: "inset(-50% -5% -50% -5%)" }],
      { duration: ms, delay, easing: "cubic-bezier(.3,.6,.2,1)", fill: "both" },
    );
  } else if (reveal === "fade") {
    animation = svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms / 2, delay, fill: "both" });
  }
  return { svg, animation };
}

// The seal that shows the points, pressed on like a stamp (or faded in, with `still`).
export function seal(parent, text, { delay = 220, still = false } = {}) {
  const el = document.createElement("span");
  el.className = "ink-seal";
  el.textContent = text;
  parent.append(el);
  const ms = parseFloat(getComputedStyle(parent).getPropertyValue("--t-stamp")) || 180;
  const animation = still
    ? el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, delay, fill: "both" })
    : el.animate(
      [{ transform: "rotate(-4deg) scale(1.6)", opacity: 0 }, { transform: "rotate(-4deg) scale(.94)", opacity: 1, offset: 0.7 }, { transform: "rotate(-4deg) scale(1)", opacity: 1 }],
      { duration: ms, delay, easing: "ease-out", fill: "both" },
    );
  return { el, animation };
}
