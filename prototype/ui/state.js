// Shared state and small helpers used by every screen.
"use strict";

const $ = (id) => document.getElementById(id);
const { chars, applyEdit, judgeEdit, describe } = SST.edits;
const { scoreEvent, summarize } = SST.scoring;

// Effects and sounds come from the theme (themes/ink/fx.js), which replaces these once it loads.
// Without a theme, events simply do nothing.
SST.fx = SST.fx || { play() {}, clear() {}, refresh() {} };

const GRACE = 1.0; // seconds after a line ends during which it can still be caught
const LEAD_IN = 1.0; // seconds of video shown before each clip's first line

const state = {
  tracks: [], // { name, cues, video }
  session: null, clipIndex: 0, events: [], settings: null, urls: new Map(),
  mode: "idle", // loading | playing | stopped | between | closed | done
  stop: null, // while stopped: { line, at, acted, locked, navigated }
  jumping: null, // the line a jump is heading to, while the seek finishes
  shown: null, // the line on screen
};


// ---- Helpers ------------------------------------------------------------------------------

// Phones and tablets have no keyboard to mention, so hints name the on-screen buttons instead.
const touchOnly = matchMedia("(hover: none) and (pointer: coarse)").matches;
const hint = (withKeys, withTouch) => (touchOnly ? withTouch : withKeys);

function show(id) {
  for (const s of ["setup", "play", "results"]) $(s).hidden = s !== id;
  document.body.classList.toggle("playing", id === "play");
  $("appearance").hidden = id === "results";
  $("previewStage").hidden = id === "play";
}
function feedback(text, tone = "") { $("toast").textContent = text; $("toast").className = "toast " + tone; }
function escape(text) { return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
function time(s) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`; }
function updateControls() {
  const m = state.mode;
  const st = state.stop;
  $("playPause").hidden = !(m === "playing" || m === "stopped");
  $("playPause").textContent = m === "playing" ? hint("Stop (Space)", "Stop") : hint("Resume (Space)", "Resume");
  $("submit").textContent = hint("Submit (Enter)", "Submit");
  $("submit").hidden = !(m === "stopped" && st.line && !st.locked);
  $("next").hidden = m !== "between";
}
const editingText = () => document.activeElement === sub && sub.isContentEditable;
