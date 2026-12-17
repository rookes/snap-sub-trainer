// The setup screen: files, pairing, audio tracks and session settings.
"use strict";

// ---- Setup ------------------------------------------------------------------------------

function fillPacks() {
  const languages = $("audioLanguage");
  languages.add(new Option("Same as the language pack", "pack"));
  languages.add(new Option("Each video's default track", ""));
  for (const [code, name] of Object.entries(SST.audio.LANGUAGES)) languages.add(new Option(name, code));
  const select = $("pack");
  for (const pack of Object.values(SST.packs)) select.add(new Option(pack.name, pack.id));
  if (SST.packs.cantonese) select.value = "cantonese";
  else $("packNote").textContent = "The Cantonese pack needs its data built first (see README).";
  fillKinds();
}

function fillKinds() {
  const pack = SST.packs[$("pack").value];
  $("kinds").innerHTML = pack.kinds.map((k) => `<label><input type="checkbox" value="${k.id}" checked> ${k.label}</label>`).join("");
}

// Files picked so far, by name. Each pick or drop adds to the list instead of replacing it.
const picked = new Map();
const parsed = new Map(); // subtitle file name -> its lines
const chosenVideo = new Map(); // subtitle file name -> video file name ("" for none)

const audioInfo = new Map(); // video file name -> { status, tracks }
const chosenAudio = new Map(); // video file name -> track index the player chose

async function addFiles(fileList) {
  for (const f of fileList) {
    picked.set(f.name, f);
    if (/\.(srt|vtt)$/i.test(f.name)) parsed.set(f.name, SST.subtitles.parseSubtitles(await f.text()));
    else if (!audioInfo.has(f.name)) {
      audioInfo.set(f.name, { status: "reading", tracks: [] });
      readAudioTracks(f).then((info) => { audioInfo.set(f.name, info); updateTracks(); });
    }
  }
  updateTracks();
}

// List a video's audio tracks with their language tags and titles.
async function readAudioTracks(file) {
  if (!window.Mediabunny) return { status: "unavailable", tracks: [] };
  const input = new Mediabunny.Input({ source: new Mediabunny.BlobSource(file), formats: Mediabunny.ALL_FORMATS });
  try {
    const tracks = [];
    for (const t of await input.getAudioTracks()) {
      tracks.push({ language: await t.getLanguageCode(), name: await t.getName(), codec: await t.getCodec() });
    }
    return { status: "ok", tracks };
  } catch (e) {
    return { status: "error", tracks: [], message: e.message };
  } finally {
    input.dispose();
  }
}

// The language whose audio track to prefer, or "" to keep each video's default track.
function audioLanguage() {
  const choice = $("audioLanguage").value;
  return choice === "pack" ? SST.packs[$("pack").value].language || "" : choice;
}

// Which audio track to play for a video: { index, tracks, auto }, or null for the video's
// own default audio (one track only, tracks unknown, or no language preference).
function audioChoice(videoFile) {
  const info = videoFile && audioInfo.get(videoFile.name);
  if (!info || info.status !== "ok" || info.tracks.length < 2) return null;
  if (chosenAudio.has(videoFile.name)) return { index: chosenAudio.get(videoFile.name), tracks: info.tracks, auto: false };
  const language = audioLanguage();
  return language ? { index: SST.audio.selectAudioTrack(info.tracks, language), tracks: info.tracks, auto: true } : null;
}

// The audio part of a file-list row.
function audioMenu(videoFile) {
  if (!videoFile) return "";
  const info = audioInfo.get(videoFile.name) || { status: "reading", tracks: [] };
  const note = {
    reading: "reading audio tracks…",
    unavailable: "default audio (the track reader did not load)",
    error: "default audio (could not read its tracks)",
  }[info.status];
  if (note) return ` · <span class="muted">${note}</span>`;
  if (info.tracks.length < 2) return ` · <span class="muted">${info.tracks.length ? "one audio track" : "no audio"}</span>`;
  const choice = audioChoice(videoFile);
  const options = info.tracks.map((t, i) => `<option value="${i}"${choice && choice.index === i ? " selected" : ""}>${escape(SST.audio.describeTrack(t, i))}${choice && choice.auto && choice.index === i ? " (auto)" : ""}</option>`);
  if (!choice) options.unshift(`<option value="" selected>Video's default track</option>`);
  return ` · audio <select data-audio="${escape(videoFile.name)}" style="width:auto">${options.join("")}</select>`;
}

// Pair each subtitle with a video: the player's choice if they made one, else the suggestion.
// A suggested video is kept from then on, so adding more files never reshuffles it.
function updateTracks() {
  const { videos, pairs } = SST.subtitles.pairFiles([...picked.values()], chosenVideo);
  state.tracks = pairs.map(({ subtitle, video }) => {
    if (video) chosenVideo.set(subtitle.name, video.name);
    return { name: subtitle.name, cues: parsed.get(subtitle.name) || [], video };
  });
  $("fileList").innerHTML = state.tracks.map((t) => {
    const options = [`<option value="">No video (blank screen)</option>`,
      ...videos.map((v) => `<option value="${escape(v.name)}"${t.video === v ? " selected" : ""}>${escape(v.name)}</option>`)];
    return `<li>${escape(t.name)}: ${t.cues.length ? t.cues.length + " lines" : "no readable lines"}
      <label style="display:inline">with <select data-sub="${escape(t.name)}" style="width:auto">${options.join("")}</select></label>${audioMenu(t.video)}</li>`;
  }).join("") || (videos.length ? "<li>Now add a subtitle file.</li>" : "<li>No files yet.</li>");
  state.tracks = state.tracks.filter((t) => t.cues.length);
  $("clearFiles").hidden = !picked.size;
  $("start").disabled = !state.tracks.length;
  $("startBar").hidden = !picked.size;
}

function clearFiles() {
  picked.clear();
  chosenAudio.clear();
  parsed.clear();
  chosenVideo.clear();
  updateTracks();
}

function readSettings() {
  const kinds = [...document.querySelectorAll("#kinds input:checked")].map((i) => i.value);
  const minSeconds = Math.max(5, Number($("minSeconds").value) || 20);
  return {
    pack: $("pack").value,
    clips: Math.max(1, Number($("clips").value) || 5),
    minSeconds,
    maxSeconds: Math.max(minSeconds, Number($("maxSeconds").value) || 60),
    typoRate: Math.min(1, Math.max(0, (Number($("typoRate").value) || 0) / 100)),
    target: chosenLevel(),
    kinds: kinds.length ? kinds : null,
    seed: $("seed").value.trim() ? Number($("seed").value) >>> 0 : undefined,
    audioLanguage: $("audioLanguage").value,
    allowJump: $("allowJump").checked,
    autoNext: $("autoNext").checked,
  };
}

function startSession(settings) {
  state.settings = settings;
  $("startNote").textContent = "Planting typos…";
  // Let the note paint before the engine runs; large files can take a moment.
  setTimeout(() => {
    state.session = SST.session.buildSession(state.tracks, SST.packs[settings.pack], settings);
    keypad.usePack(SST.packs[settings.pack]);
    for (const clip of state.session.clips) Object.assign(clip, { started: false, reached: 0, skipped: false });
    state.events = [];
    state.clipIndex = 0;
    state.timer = { spent: 0, since: null };
    $("startNote").textContent = "";
    $("sampleNote").textContent = "";
    $("seed").placeholder = `last: ${state.session.seed}`;
    for (const id of ["prevLine", "nextLine", "strip"]) $(id).hidden = !settings.allowJump;
    $("tip").hidden = true;
    useLevel(settings.target);
    show("play");
    $("appearance").open = false;
    loadClip();
  }, 30);
}

// ---- Level ------------------------------------------------------------------------------

// Five swatches, one per level, named by color. The choice is remembered on this device.
function fillLevels() {
  let saved = DEFAULT_LEVEL;
  try { saved = Number(localStorage.getItem("sst.level")) || DEFAULT_LEVEL; } catch { /* storage unavailable */ }
  $("levelPicks").innerHTML = LEVELS.map((l, i) =>
    `<label class="level" data-level="${i + 1}"><input type="radio" name="level" value="${i + 1}"${i + 1 === saved ? " checked" : ""}>${fruit(i + 1)}<span>${l.name}</span></label>`).join("");
  useLevel(saved);
}

function chosenLevel() {
  const checked = document.querySelector('input[name="level"]:checked');
  return checked ? Number(checked.value) : DEFAULT_LEVEL;
}

function pickLevel() {
  try { localStorage.setItem("sst.level", chosenLevel()); } catch { /* storage unavailable */ }
  useLevel(chosenLevel());
  // A one-line note on what the chosen level means, shown once the player changes it.
  $("levelNote").textContent = levelOf(chosenLevel()).note;
  $("levelNote").hidden = false;
}

// ---- Samples ----------------------------------------------------------------------------

// Sample cards: one tap plays a short game, with no files or settings needed.
let samples = [];
async function fillSamples() {
  try {
    samples = await (await fetch("sample/samples.json")).json();
  } catch {
    return;
  }
  $("samples").innerHTML = samples.map((s, i) => `<button class="sample" role="listitem" data-sample="${i}" aria-label="Play ${escape(s.english)}">
      <img src="https://i.ytimg.com/vi/${escape(s.youtube)}/mqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">
      <span class="title" lang="yue">${escape(s.title)}</span><span class="muted small">${escape(s.english)}</span>
    </button>`).join("");
}

async function playSample(index) {
  const s = samples[index];
  if (!s || !SST.packs[s.pack]) return;
  $("sampleNote").textContent = "Loading…";
  try {
    const cues = SST.subtitles.parseSubtitles(await (await fetch("sample/" + s.subtitles)).text());
    await youtube.loadApi();
    state.tracks = [{ name: s.title, cues, video: null, youtube: s.youtube }];
  } catch {
    $("sampleNote").textContent = "The samples need an internet connection.";
    return;
  }
  // A short game: two clips, with every kind of typo the pack has.
  startSession({ ...readSettings(), pack: s.pack, clips: 2, minSeconds: 25, maxSeconds: 40, kinds: null });
}

// A YouTube video that refuses to play: back to the setup screen, with a short note.
function videoFailed(code) {
  timing(false);
  state.mode = "idle";
  player.pause();
  show("setup");
  $("sampleNote").textContent = code === 101 || code === 150
    ? "This video can only be watched on YouTube itself. Try another."
    : "This video could not be played. Try another.";
}
