// Subtitle appearance (font, size, color, style and placement) and the effects settings,
// remembered on this device.
"use strict";

// ---- Subtitle appearance ----------------------------------------------------------------

const FONTS = {
  sans: 'system-ui, "Noto Sans HK", "Microsoft JhengHei", "PingFang HK", sans-serif',
  serif: '"Noto Serif HK", "PMingLiU", "MingLiU", "Songti TC", serif',
  rounded: '"Yuanti TC", "Microsoft JhengHei UI", "Arial Rounded MT Bold", sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", "Consolas", monospace',
};
const OUTLINE = "-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 2px 0 #000, 2px 0 0 #000, 0 -2px 0 #000, -2px 0 0 #000";
const DEFAULT_LOOK = { font: "sans", customFont: "", size: 3.4, color: "#ffffff", style: "box", opacity: 0.6, position: "bottom", offset: 6 };
const LOOK_FIELDS = { font: "apFont", customFont: "apCustomFont", size: "apSize", color: "apColor", style: "apStyle", opacity: "apOpacity", position: "apPosition", offset: "apOffset" };

function loadLook() {
  try { return { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem("sst.look") || "{}") }; } catch { return { ...DEFAULT_LOOK }; }
}

function applyLook(look) {
  const root = document.documentElement.style;
  root.setProperty("--sub-font", look.customFont.trim() ? `"${look.customFont.trim()}", ${FONTS[look.font]}` : FONTS[look.font]);
  root.setProperty("--sub-size", look.size);
  root.setProperty("--sub-color", look.color);
  root.setProperty("--sub-bg", look.style === "box" ? `rgba(0, 0, 0, ${look.opacity})` : "transparent");
  root.setProperty("--sub-shadow", look.style === "outline" ? OUTLINE : look.style === "shadow" ? "0 2px 6px rgba(0, 0, 0, .95)" : "none");
  root.setProperty("--sub-top", look.position === "top" ? look.offset + "%" : "auto");
  root.setProperty("--sub-bottom", look.position === "bottom" ? look.offset + "%" : "auto");
  $("apOpacity").disabled = look.style !== "box";
}

function setLookControls(look) {
  for (const [key, id] of Object.entries(LOOK_FIELDS)) $(id).value = look[key];
  applyLook(look);
}

function readLook() {
  const look = {};
  for (const [key, id] of Object.entries(LOOK_FIELDS)) look[key] = typeof DEFAULT_LOOK[key] === "number" ? Number($(id).value) : $(id).value;
  try { localStorage.setItem("sst.look", JSON.stringify(look)); } catch { /* storage unavailable: still applies for this visit */ }
  applyLook(look);
}

// ---- Effects and sound ------------------------------------------------------------------

// The theme reads these from SST.prefs: effects "full", "reduced" or "off", and volume 0 to 1.
const DEFAULT_PREFS = { effects: "full", volume: 0.6 };

function loadPrefs() {
  try { SST.prefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem("sst.prefs") || "{}") }; } catch { SST.prefs = { ...DEFAULT_PREFS }; }
  $("effects").value = SST.prefs.effects;
  document.documentElement.dataset.effects = SST.prefs.effects;
  $("volume").value = Math.round(SST.prefs.volume * 100);
}

function readPrefs() {
  SST.prefs = { effects: $("effects").value, volume: Number($("volume").value) / 100 };
  try { localStorage.setItem("sst.prefs", JSON.stringify(SST.prefs)); } catch { /* storage unavailable */ }
  document.documentElement.dataset.effects = SST.prefs.effects;
  SST.fx.refresh();
}
