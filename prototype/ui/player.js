// Players: a real video with an optional separate audio track, or a clock for subtitles alone.
"use strict";

// ---- Players: a real video, or a clock for subtitles without video --------------------

const video = $("video");

// A separate audio track played in step with the muted video, for browsers that cannot switch
// a video's audio track themselves. `offset` is the video time at which the audio starts.
const dub = { audio: new Audio(), active: false, offset: 0 };

function keepDubInStep(force = false) {
  if (!dub.active) return;
  const want = Math.max(0, video.currentTime - dub.offset);
  if (force || Math.abs(dub.audio.currentTime - want) > 0.15) dub.audio.currentTime = want;
}

const videoPlayer = {
  time: () => video.currentTime,
  play: () => {
    video.play().catch(() => {});
    if (dub.active) { keepDubInStep(true); dub.audio.play().catch(() => {}); }
  },
  pause: () => { video.pause(); dub.audio.pause(); },
  seek: (t) => new Promise((done) => {
    video.addEventListener("seeked", () => { keepDubInStep(true); done(); }, { once: true });
    video.currentTime = t;
  }),
};
// If the video stalls to load, hold the audio until it catches up.
video.addEventListener("waiting", () => dub.audio.pause());
video.addEventListener("playing", () => {
  if (dub.active && state.mode === "playing") { keepDubInStep(true); dub.audio.play().catch(() => {}); }
});

// The stretch of a file's audio a clip needs, with a little room around it.
const clipRange = (c) => ({ from: Math.max(0, c.start - LEAD_IN - 1), to: c.end + GRACE + 2 });

// Copy one audio track, for one stretch of time, into a small playable file. The track is
// copied as is when possible, and converted otherwise. Resolves to a URL, or null if the
// browser cannot play the track. Results are cached, so a clip can be prepared in advance.
const dubCache = new Map();
function clipDub(file, trackIndex, range) {
  const key = [file.name, trackIndex, range.from, range.to].join("|");
  if (!dubCache.has(key)) dubCache.set(key, copyAudio(file, trackIndex, range));
  return dubCache.get(key);
}

async function copyAudio(file, trackIndex, range) {
  if (!window.Mediabunny) return null;
  const MB = Mediabunny;
  const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS });
  try {
    const wanted = (await input.getAudioTracks())[trackIndex];
    if (!wanted) return null;
    for (const copy of [{}, false]) {
      const output = new MB.Output({ format: new MB.Mp4OutputFormat(), target: new MB.BufferTarget() });
      const conversion = await MB.Conversion.init({
        input, output, copy, showWarnings: false,
        video: { discard: true },
        audio: (t) => (t.id === wanted.id ? {} : { discard: true }),
        trim: { start: range.from, end: range.to },
      });
      if (!conversion.isValid) continue;
      await conversion.execute();
      const url = URL.createObjectURL(new Blob([output.target.buffer], { type: "audio/mp4" }));
      if (await canPlay(url)) return url;
      URL.revokeObjectURL(url);
    }
  } catch (e) {
    console.warn("Could not copy the audio track:", e);
  } finally {
    input.dispose();
  }
  return null;
}

function canPlay(url) {
  return new Promise((done) => {
    const probe = new Audio();
    probe.oncanplay = () => done(true);
    probe.onerror = () => done(false);
    setTimeout(() => done(false), 8000);
    probe.src = url;
  });
}

// Set up the audio for a clip: the video's own track, a track the browser switches to
// (Safari), or a copied track played alongside the muted video.
async function useAudio(track, c) {
  dub.active = false;
  dub.audio.pause();
  video.muted = false;
  const choice = audioChoice(track.video);
  if (!choice) return;
  const label = SST.audio.describeTrack(choice.tracks[choice.index], choice.index);
  const native = video.audioTracks;
  if (native && native.length === choice.tracks.length) {
    for (let i = 0; i < native.length; i++) native[i].enabled = i === choice.index;
    return;
  }
  feedback(`Preparing audio track ${label}…`, "info");
  const range = clipRange(c);
  const url = await clipDub(track.video, choice.index, range);
  if (!url) {
    feedback(`Audio track ${label} can't be played in this browser, so the video's own audio is used.`, "bad");
    return;
  }
  if (dub.audio.src !== url) dub.audio.src = url;
  dub.offset = range.from;
  dub.active = true;
  video.muted = true;
  feedback("");
}

// Start copying the next clip's audio while this one plays.
function prepareNextDub() {
  const n = state.session.clips[state.clipIndex + 1];
  const track = n && state.tracks.find((t) => t.name === n.file);
  const choice = track && audioChoice(track.video);
  if (choice && !(video.audioTracks && video.audioTracks.length === choice.tracks.length)) clipDub(track.video, choice.index, clipRange(n));
}
const clockPlayer = (() => {
  let base = 0, since = null;
  const time = () => (since == null ? base : base + (performance.now() - since) / 1000);
  return {
    time,
    play: () => { if (since == null) since = performance.now(); },
    pause: () => { base = time(); since = null; },
    seek: (t) => { base = t; if (since != null) since = performance.now(); return Promise.resolve(); },
  };
})();
let player = clockPlayer;
