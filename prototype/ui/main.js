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
$("nextLine").addEventListener("click", nextLine);
$("strip").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-line]");
  if (b) jumpTo(Number(b.dataset.line));
});
$("again").addEventListener("click", () => startSession({ ...state.settings, seed: undefined }));
$("setupAgain").addEventListener("click", () => { show("setup"); $("appearance").open = true; });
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
function toggleFullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen();
  $("play").requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {});
}

// A short sample video and subtitles that ship with the app, to try it without your own files.
$("trySample").addEventListener("click", async () => {
  try {
    const get = async (name, type) => new File([await (await fetch("sample/" + name)).blob()], name, { type });
    await addFiles([await get("sample.mp4", "video/mp4"), await get("sample.srt", "text/plain")]);
  } catch {
    $("startNote").textContent = "The sample could not be loaded. Check your connection.";
  }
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

// On small screens, the subtitle style panel starts closed to keep the setup short.
if (matchMedia("(max-width: 600px)").matches) $("appearance").open = false;

setLookControls(loadLook());
loadPrefs();
fillPacks();
