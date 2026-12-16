// Building a session: random clips from the player's files, with typos planted in some lines.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});
  const { random, prepareFile, plantTypo } = SST.engine;
  const { applyEdit } = SST.edits;

  // Pick a run of whole lines lasting about `seconds`, starting at a random line.
  function pickClip(cues, seconds, rng) {
    const first = Math.floor(rng() * cues.length);
    let last = first;
    while (last + 1 < cues.length && cues[last].end - cues[first].start < seconds) last++;
    // Near the end of the file, grow the clip backwards instead.
    let start = first;
    while (start > 0 && cues[last].end - cues[start].start < seconds) start--;
    return { from: start, to: last };
  }

  const overlaps = (a, b) => a.file === b.file && a.from <= b.to && b.from <= a.to;

  // files: [{ name, cues }]. Returns { seed, clips: [{ file, start, end, lines }] }, where
  // each line has its original text, the text to show, and the planted edit (or null).
  // Each clip's length is drawn at random between minSeconds and maxSeconds.
  function buildSession(files, pack, opts = {}) {
    const { clips = 5, typoRate = 0.25, target = null, kinds = null } = opts;
    const minSeconds = opts.minSeconds ?? 20;
    const maxSeconds = Math.max(minSeconds, opts.maxSeconds ?? 60);
    const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    const rng = random(seed);
    const usable = files.filter((f) => f.cues.length > 0);
    if (!usable.length) return { seed, clips: [] };
    const contexts = new Map(usable.map((f) => [f, prepareFile(pack, f.cues)]));

    const chosen = [];
    for (let i = 0; i < clips; i++) {
      // Try a few times to avoid repeating a stretch already chosen.
      let clip;
      for (let attempt = 0; attempt < 10; attempt++) {
        const file = usable[Math.floor(rng() * usable.length)];
        const seconds = minSeconds + rng() * (maxSeconds - minSeconds);
        clip = { file, ...pickClip(file.cues, seconds, rng) };
        if (!chosen.some((c) => overlaps(c, clip))) break;
      }
      chosen.push(clip);
    }

    return {
      seed,
      clips: chosen.map((clip) => {
        const ctx = contexts.get(clip.file);
        const lines = clip.file.cues.slice(clip.from, clip.to + 1).map((cue, k) => {
          const line = { ...cue, index: clip.from + k };
          const edit = rng() < typoRate ? plantTypo(pack, line, ctx, { kinds, target, rng }) : null;
          return { ...line, original: cue.text, shown: edit ? applyEdit(cue.text, edit) : cue.text, edit };
        });
        return { file: clip.file.name, start: lines[0].start, end: lines[lines.length - 1].end, lines };
      }),
    };
  }

  SST.session = { pickClip, buildSession };
})(globalThis);
