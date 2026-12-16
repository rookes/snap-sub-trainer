// The typo engine: runs a language pack's rules over a line, rates every edit they suggest,
// and picks one at random, leaning toward the kinds and difficulty the player asked for.
//
// A language pack is a plain object (see SST.packs.make below):
//   id, name     how the pack is listed
//   language     the spoken language code (such as "yue"), or null
//   kinds        [{ id, label }]: the groups of typo it makes, shown as toggles
//   rules        its typo rules, in order (see core/rules.js)
//   lexicon      optional dictionary (see core/lexicon.js)
//   segment      optional (text) -> tokens; the default uses the browser's word segmenter
//   adjust       optional difficulty parts added to every rule's own
//   data         optional raw data the pack's rules read through ctx.data
//   prepare      optional (cues) -> object, merged into ctx once per subtitle file
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});
  const { chars, isValid, applyEdit } = SST.edits;
  const isLetter = SST.parse.isLetter;

  // A small seeded random number generator (mulberry32), so sessions can be replayed.
  function random(seed = Date.now()) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Pick one item, where each item's chance is proportional to its weight.
  function weightedPick(items, weightOf, rng) {
    const weights = items.map(weightOf);
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (!(total > 0)) return null;
    let roll = rng() * total;
    for (let i = 0; i < items.length; i++) {
      roll -= weights[i];
      if (roll < 0) return items[i];
    }
    return items[items.length - 1];
  }

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  // Characters per second, counting only letters and digits.
  function readingSpeed(line) {
    const n = chars(line.text).filter(isLetter).length;
    return n / Math.max(0.5, line.end - line.start);
  }

  // Work that is shared by every pack, done once per subtitle file. Rules receive the
  // result as `ctx`: the pack's lexicon and data, the file's corpus and reading speed.
  function prepareFile(pack, cues) {
    const speeds = cues.map(readingSpeed).sort((a, b) => a - b);
    const ctx = pack.prepare ? pack.prepare(cues) : {};
    ctx.pack = pack;
    ctx.lexicon = pack.lexicon || SST.lexicon.make();
    ctx.data = pack.data || {};
    ctx.corpus = SST.parse.corpus(cues);
    ctx.medianSpeed = speeds[Math.floor(speeds.length / 2)] || 1;
    return ctx;
  }

  // Lines that flash by faster than usual for this file are harder: up to +1 difficulty.
  function speedAdjustment(line, ctx) {
    const ratio = readingSpeed(line) / ctx.medianSpeed;
    return clamp((ratio - 1) / 0.5, 0, 1);
  }

  // Shrink an edit to the characters that actually change, so "一路 → 一露" becomes
  // "路 → 露" and the hit zone covers only what the player should click.
  function tighten(text, edit) {
    const c = chars(text);
    const was = c.slice(edit.start, edit.end);
    const now = chars(edit.replacement);
    let head = 0;
    while (head < was.length && head < now.length && was[head] === now[head]) head++;
    let tail = 0;
    while (tail < was.length - head && tail < now.length - head &&
      was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
    return {
      ...edit,
      start: edit.start + head,
      end: edit.end - tail,
      replacement: now.slice(head, now.length - tail).join(""),
    };
  }

  // Every valid candidate edit for a line, rated and without duplicates. When two rules make
  // the same change, the earlier rule wins. Pass { rules } to try only some rules.
  function candidates(pack, line, ctx, rng = Math.random, { rules = null } = {}) {
    const view = SST.parse.readLine(line, pack, ctx);
    const runCtx = { ...ctx, rng };
    const speed = speedAdjustment(line, ctx);
    const seen = new Set();
    const out = [];
    for (const rule of rules || pack.rules) {
      for (const raw of SST.rules.run(rule, view, runCtx)) {
        if (!isValid(line.text, raw)) continue;
        const edit = tighten(line.text, raw);
        const key = applyEdit(line.text, edit);
        if (seen.has(key)) continue; // two routes to the same shown line
        seen.add(key);
        const parts = SST.rules.rate(rule, pack, edit, view, runCtx);
        if (speed) parts.push({ why: "fast line", amount: speed });
        const total = parts.reduce((sum, p) => sum + p.amount, 0);
        edit.difficulty = Math.round(clamp(total, 1, 5) * 10) / 10;
        edit.difficultyParts = parts;
        edit.weight = edit.weight ?? 1;
        out.push(edit);
      }
    }
    return out;
  }

  // How well a difficulty fits the target: 1 on target, falling off on either side.
  const fit = (difficulty, target) =>
    target == null ? 1 : Math.exp(-((difficulty - target) ** 2) / (2 * 0.8 * 0.8));

  // Choose one edit. First a kind is chosen, so a kind with many candidates (such as dropping
  // any character) does not crowd out the rest. Then an edit of that kind is chosen.
  function pick(cands, { kinds = null, target = null, rng = Math.random } = {}) {
    const allowed = kinds ? cands.filter((c) => kinds.includes(c.kind)) : cands;
    const byKind = new Map();
    for (const c of allowed) {
      if (!byKind.has(c.kind)) byKind.set(c.kind, []);
      byKind.get(c.kind).push(c);
    }
    const groups = [...byKind.values()];
    // A kind whose best candidate is implausible or off-target is chosen less often.
    const group = weightedPick(groups, (g) => Math.max(...g.map((c) => Math.min(1, c.weight) * fit(c.difficulty, target))), rng);
    return group ? weightedPick(group, (c) => c.weight * fit(c.difficulty, target), rng) : null;
  }

  function plantTypo(pack, line, ctx, options = {}) {
    return pick(candidates(pack, line, ctx, options.rng), options);
  }

  // Build a pack from its parts. Its rules are the ones added for its id (SST.rules.add),
  // looked up when used, so rule files may load before or after the pack.
  function makePack(spec) {
    for (const key of ["id", "name", "kinds"]) if (!spec[key]) throw new Error(`A language pack needs "${key}".`);
    const pack = { language: null, adjust: [], ...spec };
    if (!("rules" in spec)) Object.defineProperty(pack, "rules", { get: () => SST.rules.forPack(pack.id), enumerable: true });
    return pack;
  }
  const packs = (SST.packs = SST.packs || {});
  Object.defineProperty(packs, "make", { value: makePack, enumerable: false });
  Object.defineProperty(packs, "define", { value: (spec) => (packs[spec.id] = makePack(spec)), enumerable: false });

  SST.engine = { random, weightedPick, isLetter, readingSpeed, prepareFile, tighten, candidates, pick, plantTypo, fit };
})(globalThis);
