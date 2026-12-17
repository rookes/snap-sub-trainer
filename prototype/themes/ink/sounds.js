// Sounds for the Ink theme, made in the browser with the Web Audio API, so there are no audio
// files to download or license. Each recipe is a few lines: an oscillator or a burst of noise,
// shaped by a filter and a quick fade.

let ctx = null;
let noise = null;

// Browsers start audio only after a tap or key press, so the first one wakes it up.
export function wake() {
  if (!ctx) {
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
    // One second of white noise, reused by every noisy sound.
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

// A gain node that rises fast to `peak` and fades out over `decay` seconds.
function envelope(out, at, peak, decay, attack = 0.004) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(out);
  return g;
}

function tone(out, { at, type = "sine", freq, to = freq, peak, decay }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, at + decay);
  o.connect(envelope(out, at, peak, decay));
  o.start(at);
  o.stop(at + decay + 0.05);
}

function hiss(out, { at, filter = "bandpass", freq, to = freq, q = 1, peak, decay, attack }) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, at);
  if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, at + decay);
  src.connect(f).connect(envelope(out, at, peak, decay, attack));
  src.start(at, Math.random() * 0.5);
  src.stop(at + decay + 0.05);
}

// The recipes. `level` (0 to 1) can raise or lower one sound, such as a catch's pitch by difficulty.
const RECIPES = {
  // A brush sweeping across paper.
  swish: (out, at) => hiss(out, { at, freq: 700, to: 2600, q: 0.8, peak: 0.18, decay: 0.28, attack: 0.08 }),
  // A wood block: higher for harder typos.
  catch: (out, at, level = 0.5) => {
    const f = 700 * 2 ** (level * 0.6);
    tone(out, { at, type: "triangle", freq: f, to: f * 0.92, peak: 0.5, decay: 0.12 });
    hiss(out, { at, freq: f * 2.5, q: 6, peak: 0.2, decay: 0.03 });
  },
  // Two soft notes, rising.
  fix: (out, at) => {
    tone(out, { at: at + 0.12, freq: 1318.5, peak: 0.16, decay: 0.5 });
    tone(out, { at: at + 0.22, freq: 1760, peak: 0.14, decay: 0.7 });
  },
  // A muted knock on wood.
  wrong: (out, at) => {
    tone(out, { at, freq: 190, to: 120, peak: 0.45, decay: 0.09 });
    hiss(out, { at, filter: "lowpass", freq: 900, peak: 0.15, decay: 0.05 });
  },
  // A soft, low thud.
  miss: (out, at) => tone(out, { at, freq: 95, to: 50, peak: 0.35, decay: 0.2 }),
  // A rare find: a quick run of four rising bell notes.
  rare: (out, at) => {
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      tone(out, { at: at + i * 0.07, freq: f, peak: 0.13, decay: 0.5 + i * 0.15 });
      tone(out, { at: at + i * 0.07, freq: f * 2.76, peak: 0.03, decay: 0.2 });
    });
  },
  // A small bell: a few partials that fade at different speeds.
  bell: (out, at) => {
    tone(out, { at, freq: 880, peak: 0.16, decay: 1.4 });
    tone(out, { at, freq: 880 * 2.76, peak: 0.06, decay: 0.6 });
    tone(out, { at, freq: 880 * 5.4, peak: 0.03, decay: 0.25 });
  },
};

export const names = Object.keys(RECIPES);

// Play a sound at `volume` (0 to 1). Returns false if it could not play.
export function play(name, { volume = 0.6, level } = {}) {
  if (!RECIPES[name] || volume <= 0 || !wake()) return false;
  const out = ctx.createGain();
  out.gain.value = volume;
  out.connect(ctx.destination);
  RECIPES[name](out, ctx.currentTime + 0.005, level);
  return true;
}
