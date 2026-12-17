// Connects buttons, keys and clicks to the app, then shows the setup screen.
"use strict";

// ---- Wiring -------------------------------------------------------------------------------

$("pack").addEventListener("change", () => { fillKinds(); updateTracks(); });
$("files").addEventListener("change", (e) => {
  addFiles(e.target.files);
  e.target.value = ""; // so the same file can be picked again
});
$("clearFiles").addEventListener("click", clearFiles);
$("fileList").addEventListener("change", (e) => {
  if (e.target.dataset.sub) chosenVideo.set(e.target.dataset.sub, e.target.value);
  else if (e.target.dataset.audio) {
    if (e.target.value === "") chosenAudio.delete(e.target.dataset.audio);
    else chosenAudio.set(e.target.dataset.audio, Number(e.target.value));
  } else return;
  updateTracks();
});
$("audioLanguage").addEventListener("change", updateTracks);
$("dropZone").addEventListener("dragover", (e) => e.preventDefault());
$("dropZone").addEventListener("drop", (e) => {
  e.preventDefault();
  addFiles(e.dataTransfer.files);
});
$("start").addEventListener("click", () => startSession(readSettings()));
$("playPause").addEventListener("click", () => (state.mode === "playing" ? stop() : resume()));
$("submit").addEventListener("click", submitEdit);
$("next").addEventListener("click", () => state.mode === "between" && nextClip());
$("skipClip").addEventListener("click", skipClip);
$("quit").addEventListener("click", showResults);
$("prevLine").addEventListener("click", prevLine);
$("fullscreen").addEventListener("click", toggleFullscreen);

// Side layout: the video fills the height and the controls sit beside it. Used on short
// landscape screens (phones turned sideways) and in fullscreen on a wide screen.
const shortLandscape = matchMedia("(orientation: landscape) and (max-height: 600px)");
function updateLayout() {
  const wide = innerWidth > innerHeight;
  document.body.classList.toggle("sideLayout", shortLandscape.matches || (!!document.fullscreenElement && wide));
}
shortLandscape.addEventListener("change", updateLayout);
document.addEventListener("fullscreenchange", updateLayout);
addEventListener("resize", updateLayout);
updateLayout();
$("nextLine").addEventListener("click", nextLine);
$("strip").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-line]");
  if (b) jumpTo(Number(b.dataset.line));
});
$("again").addEventListener("click", () => startSession({ ...state.settings, seed: undefined }));
$("setupAgain").addEventListener("click", () => show("setup"));
$("export").addEventListener("click", exportResults);
for (const id of Object.values(LOOK_FIELDS)) $(id).addEventListener("input", readLook);
$("effects").addEventListener("change", readPrefs);
$("volume").addEventListener("input", readPrefs);
$("volume").addEventListener("change", () => SST.fx.play("sound", { name: "catch" })); // a sample at the new volume
$("apReset").addEventListener("click", () => {
  setLookControls(DEFAULT_LOOK);
  readLook();
});

// Clicking the subtitle while it plays stops the video and highlights that character.
// While stopped, a click on an unedited line highlights the clicked character.
sub.addEventListener("mousedown", (e) => {
  const ch = e.target.closest(".ch");
  if (state.mode === "playing") {
    e.preventDefault();
    stop(ch ? Number(ch.dataset.i) : null);
  }
});
sub.addEventListener("click", (e) => {
  const ch = e.target.closest(".ch");
  if (state.mode !== "stopped" || !ch || state.stop.locked || !state.stop.line) return;
  if (sub.textContent === textOf(state.stop.line) && getSelection().isCollapsed) selectChar(Number(ch.dataset.i));
});
sub.addEventListener("keydown", (e) => {
  if (e.isComposing || e.keyCode === 229) return; // still choosing characters in an input method
  if (e.key === "Enter") { e.preventDefault(); submitEdit(); }
  else if (e.key === "Escape") { e.preventDefault(); undoEdits(); }
});
sub.addEventListener("paste", (e) => {
  // Paste as plain text on one line, whatever the browser's editing support.
  e.preventDefault();
  document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s*\n\s*/g, " "));
});
document.addEventListener("keydown", (e) => {
  if ($("play").hidden || editingText() || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.code === "Space") {
    e.preventDefault();
    if (state.mode === "playing") stop();
    else if (state.mode === "stopped") resume();
  } else if (e.key === "Enter" && state.mode === "between") {
    e.preventDefault();
    nextClip();
  } else if (e.key === "Enter" && state.mode === "stopped") {
    e.preventDefault();
    submitEdit();
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    prevLine();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    nextLine();
  }
});

// Touch: tap the video to stop or resume; swipe sideways on it to move between lines.
// Taps on the subtitle itself are handled above, like clicks.
let press = null;
$("stage").addEventListener("pointerdown", (e) => {
  press = e.target.closest("#sub") ? null : { x: e.clientX, y: e.clientY };
});
$("stage").addEventListener("pointerup", (e) => {
  if (!press) return;
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  press = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
    if (state.settings && state.settings.allowJump) dx < 0 ? nextLine() : prevLine();
  } else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
    if (state.mode === "playing") stop();
    else if (state.mode === "stopped") resume();
  }
});

// Fullscreen play. Phones also turn to landscape where the browser allows it.
// The whole page goes fullscreen, not just the play screen, so the results and setup screens
// still scroll if the player finishes or quits while in fullscreen.
function toggleFullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen();
  document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {});
}

// Sample cards and the level swatches.
$("samples").addEventListener("click", (e) => {
  const card = e.target.closest("[data-sample]");
  if (card) playSample(Number(card.dataset.sample));
});
$("levels").addEventListener("change", pickLevel);

// The subtitle style panel opens over the play screen from the Aa button.
$("styleToggle").addEventListener("click", () => {
  const open = document.body.classList.toggle("styleOpen");
  $("styleToggle").setAttribute("aria-expanded", String(open));
  if (open) $("appearance").open = true;
});

// The installable app: an offline cache of the app's own files (never the player's videos),
// and an Install button when the browser offers one.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Offline cache not available:", e.message));
}
let installPrompt = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  $("install").hidden = false;
});
$("install").addEventListener("click", async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $("install").hidden = true;
});

// Buttons that are icons get their pictures here.
for (const b of document.querySelectorAll("button[data-icon]")) setIcon(b, b.dataset.icon);
$("appearance").open = false;

setLookControls(loadLook());
loadPrefs();
fillLevels();
fillSamples();
fillPacks();
