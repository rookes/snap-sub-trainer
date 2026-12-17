// Shared state and small helpers used by every screen.
"use strict";

const $ = (id) => document.getElementById(id);
const { chars, applyEdit, judgeEdit, describe } = SST.edits;
const { summarize } = SST.stats;

// Effects and sounds come from the theme (themes/ink/fx.js), which replaces these once it loads.
// Without a theme, events simply do nothing.
SST.fx = SST.fx || { play() {}, clear() {}, refresh() {} };

const GRACE = 1.0; // seconds after a line ends during which it can still be caught
const LEAD_IN = 1.0; // seconds of video shown before each clip's first line

// Difficulty levels, which players see as fruits of matching colors, easiest first. The theme
// supplies the colors; each fruit is a small drawing filled with its level's color.
const LEVELS = [
  { name: "Mango", note: "Easiest: clear typos that stand out." },
  { name: "Persimmon", note: "Easy: typos most readers spot." },
  { name: "Lychee", note: "Medium: some typos need a careful read." },
  { name: "Cherry", note: "Hard: many typos look and sound almost right." },
  { name: "Plum", note: "Hardest: subtle typos even careful readers miss." },
];
const DEFAULT_LEVEL = 3;
const levelOf = (level) => LEVELS[Math.round(level) - 1] || LEVELS[DEFAULT_LEVEL - 1];
const levelName = (level) => levelOf(level).name;

// Fruit drawings on a 32 × 32 grid: the fruit in its level's color, with a leaf and a shine.
const LEAF = "#6f8f3a", STEM = "#7a5a3a";
const FRUITS = [
  // Mango: a tilted, kidney-shaped fruit.
  `<path d="M7.5 22.5C4.5 16 9 8.5 17 7.5c6.5-.8 10 4 8.8 9.5C24.5 24 17.5 28 12.5 27c-2.3-.4-3.9-2.2-5-4.5z" fill="var(--level)"/>
   <path d="M20.5 7.8c1.6-3 4.8-3.6 7.3-2.4-1.8 2.4-4.3 3.3-7.3 2.4z" fill="${LEAF}"/>`,
  // Persimmon: squat and round, with a four-leaf cap.
  `<ellipse cx="16" cy="19" rx="11.5" ry="9" fill="var(--level)"/>
   <path d="M16 11.5l-5.5-2.2 3 3.4-4.3 1.6 5.2.3-.8 3.3 2.4-2.6 2.4 2.6-.8-3.3 5.2-.3-4.3-1.6 3-3.4z" fill="${LEAF}"/>
   <path d="M16 11V7.5" stroke="${STEM}" stroke-width="1.8" stroke-linecap="round"/>`,
  // Lychee: round and bumpy.
  `<circle cx="16" cy="18.5" r="10" fill="var(--level)"/>
   <g fill="var(--level-deep)" opacity=".45"><circle cx="11" cy="15" r="1.3"/><circle cx="16" cy="13" r="1.3"/><circle cx="21" cy="15.5" r="1.3"/><circle cx="13" cy="20" r="1.3"/><circle cx="18.5" cy="20.5" r="1.3"/><circle cx="23" cy="21" r="1.3"/><circle cx="9.5" cy="21" r="1.3"/><circle cx="15.5" cy="25" r="1.3"/><circle cx="20.5" cy="25.5" r="1.3"/></g>
   <path d="M16 8.5c0-2.5 1.5-4.5 4-5" stroke="${STEM}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  // Cherry: a pair on joined stems.
  `<path d="M10.5 18c1.5-6 4.5-10.5 9-13.5M21.5 19c-.5-6-1-10.5-2-14.5" stroke="${STEM}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
   <circle cx="10" cy="22.5" r="6" fill="var(--level)"/><circle cx="22" cy="23.5" r="6" fill="var(--level)"/>
   <path d="M19.5 4.5c2.5-1.8 6-1.4 8 .6-2.8 1.6-5.6 1.4-8-.6z" fill="${LEAF}"/>`,
  // Plum: round, with a soft crease.
  `<circle cx="16" cy="18.5" r="10.5" fill="var(--level)"/>
   <path d="M15 8.5c-3 4.5-3.2 14 .5 20" stroke="var(--level-deep)" stroke-width="1.4" fill="none" opacity=".5"/>
   <path d="M15.5 8.5c.2-2 1-3.5 2.5-4.5" stroke="${STEM}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
   <path d="M17.5 6.5c2-2.4 5.5-2.8 8-1.3-2.4 2-5.3 2.5-8 1.3z" fill="${LEAF}"/>`,
];
const fruit = (level) => `<svg class="fruit" viewBox="0 0 32 32" aria-hidden="true">${FRUITS[Math.round(level) - 1]}<ellipse cx="11.5" cy="15" rx="2.6" ry="1.6" fill="#fff" opacity=".35" transform="rotate(-30 11.5 15)"/></svg>`;
// A catch this much harder than the session's level is a rare find.
const rareFind = (difficulty, level) => difficulty >= Math.min((level || DEFAULT_LEVEL) + 1, 4.8);

const state = {
  tracks: [], // { name, cues, video, youtube }
  session: null, clipIndex: 0, events: [], settings: null, urls: new Map(),
  mode: "idle", // loading | playing | stopped | between | closed | done
  stop: null, // while stopped: { line, at, acted, locked, navigated }
  jumping: null, // the line a jump is heading to, while the seek finishes
  shown: null, // the line on screen
  timer: { spent: 0, since: null }, // milliseconds spent playing this session
};

// Time spent playing: counted while a clip plays or is stopped, not while loading or between
// clips. Every moment is also credited to one line: the line stopped on, or else the last line
// to start before the current time (so a gap after a line counts with that line). The lines'
// times therefore add up to the total.
function sectionNow() {
  const c = state.session && state.session.clips[state.clipIndex];
  if (!c || !c.lines.length) return null;
  if (state.mode === "stopped" && state.stop && state.stop.line) return state.stop.line;
  const t = player.time();
  let at = c.lines[0];
  for (const l of c.lines) if (l.start <= t) at = l;
  return at;
}
function credit() {
  const t = state.timer;
  if (t.since == null) return;
  const now = performance.now(), ms = now - t.since;
  t.since = now;
  t.spent += ms;
  const line = sectionNow();
  if (line) line.time = (line.time || 0) + ms;
}
function timing(on) {
  credit();
  state.timer.since = on ? performance.now() : null;
}

// ---- Helpers ------------------------------------------------------------------------------

// Phones and tablets have no keyboard to mention, so hints name the on-screen buttons instead.
const touchOnly = matchMedia("(hover: none) and (pointer: coarse)").matches;
const hint = (withKeys, withTouch) => (touchOnly ? withTouch : withKeys);

// Icons for the play controls, drawn with the text color. Each is an SVG path, filled or stroked.
const ICONS = {
  play: { fill: "M7 4.5v15l12.5-7.5z" },
  pause: { fill: "M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" },
  prev: { stroke: "M15 5l-7 7 7 7" },
  next: { stroke: "M9 5l7 7-7 7" },
  check: { stroke: "M4.5 12.5l5 5L19.5 7" },
  arrow: { stroke: "M4 12h15M13 6l6 6-6 6" },
  skip: { fill: "M5 5v14l9.5-7z", stroke: "M18 5v14" },
  close: { stroke: "M6 6l12 12M18 6L6 18" },
  fullscreen: { stroke: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" },
  keyboard: { stroke: "M3 6.5h18v11H3zM7 10.5h.01M11 10.5h.01M15 10.5h.01M8 14h8" },
};
function icon(name) {
  const i = ICONS[name];
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${i.fill ? `<path d="${i.fill}" fill="currentColor"/>` : ""}${i.stroke ? `<path d="${i.stroke}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}</svg>`;
}
function setIcon(button, name, label) {
  if (button.dataset.icon !== name || !button.firstChild) { button.dataset.icon = name; button.innerHTML = icon(name); }
  if (label) { button.setAttribute("aria-label", label); button.title = label; }
}

function show(id) {
  for (const s of ["setup", "play", "results"]) $(s).hidden = s !== id;
  document.body.classList.toggle("playing", id === "play");
  document.body.classList.remove("styleOpen");
  $("styleToggle").setAttribute("aria-expanded", "false");
  $("appearance").hidden = id === "results";
  $("previewStage").hidden = id === "play";
}
// Feedback is for screen readers: sighted players get strokes, marks and sounds instead.
function feedback(text) { $("toast").textContent = text; }
function escape(text) { return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
function time(s) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`; }

// A one-line tip on the player's first stop ever, then never again.
function firstTip() {
  try {
    if (localStorage.getItem("sst.tipSeen")) return;
    localStorage.setItem("sst.tipSeen", "1");
  } catch { /* storage unavailable: show it anyway */ }
  $("tip").textContent = hint("Click the typo, or type the fix, then press Enter.", "Tap the typo, or type the fix, then tap ✓.");
  $("tip").hidden = false;
}

function updateControls() {
  const m = state.mode;
  const st = state.stop;
  $("playPause").hidden = !(m === "playing" || m === "stopped");
  if (m === "playing") setIcon($("playPause"), "pause", hint("Stop (Space)", "Stop"));
  else setIcon($("playPause"), "play", hint("Resume (Space)", "Resume"));
  const editable = m === "stopped" && st.line && !st.locked;
  $("submit").hidden = !editable;
  $("next").hidden = m !== "between";
  // When there is nothing left to do on a stopped line, the Resume button invites a tap.
  $("playPause").classList.toggle("invite", m === "stopped" && !editable);
  $("next").classList.toggle("invite", m === "between");
}

// Progress: one short bar per clip, filled in as clips are played.
function updateDots() {
  const n = state.session.clips.length, at = state.clipIndex;
  $("clipDots").innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < at ? "done" : i === at ? "now" : ""}"></i>`).join("");
  $("clipDots").setAttribute("aria-label", `Clip ${at + 1} of ${n}`);
}

// Show the session's level color everywhere.
function useLevel(level) {
  document.documentElement.dataset.level = Math.round(level || DEFAULT_LEVEL);
  SST.fx.refresh();
}
const editingText = () => document.activeElement === sub && sub.isContentEditable;
