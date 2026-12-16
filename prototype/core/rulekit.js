// The rule kit: small building blocks for writing typo rules. Rule files receive it as `R`.
// Every helper returns a plain function, so a rule can mix helpers with its own code.
//
// Character tests ("specs") describe which characters a helper should accept:
//   "啦喇嘞"              any of these characters
//   ["啦", "喇"]           the same, as a list
//   { tag: "verb" }        characters the lexicon tags as verbs
//   { in: ctx => "…" }     a list worked out from the pack's data
//   { han: true }          Chinese characters;  { letter: true } letters and digits
//   { not: spec }          anything the inner spec rejects
//   (ch, i, line) => bool  your own test
// Object specs can combine keys; every key must pass. Where there is no character (a neighbor
// before the start or after the end of the line), every spec fails.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});
  const { chars } = SST.edits;
  const { isLetter, isHan } = SST.parse;

  // Lists given as functions of ctx are worked out once per pack.
  const cache = new WeakMap();
  function resolve(list, ctx) {
    if (typeof list !== "function") return list;
    const key = ctx.lexicon || ctx;
    if (!cache.has(key)) cache.set(key, new Map());
    const store = cache.get(key);
    if (!store.has(list)) store.set(list, list(ctx));
    return store.get(list);
  }
  const asSet = (list) => new Set(typeof list === "string" ? chars(list) : list);

  // Turn a spec into a test of the character at position i. A test always fails where there is
  // no character (before the start or after the end of the line).
  function compile(spec, ctx) {
    const test = compileInner(spec, ctx);
    return (line, i) => i >= 0 && i < line.chars.length && test(line, i);
  }
  function compileInner(spec, ctx) {
    if (spec == null) return () => true;
    if (typeof spec === "function") return (line, i) => !!spec(line.chars[i], i, line);
    if (typeof spec === "string" || Array.isArray(spec)) {
      const set = asSet(spec);
      return (line, i) => set.has(line.chars[i]);
    }
    const tests = [];
    if (spec.in != null) {
      const set = asSet(resolve(spec.in, ctx));
      tests.push((line, i) => set.has(line.chars[i]));
    }
    if (spec.tag) tests.push((line, i) => line.lexicon.hasTag(line.chars[i], spec.tag));
    if (spec.han) tests.push((line, i) => isHan(line.chars[i]));
    if (spec.letter) tests.push((line, i) => isLetter(line.chars[i]));
    if (spec.not != null) {
      const inner = compileInner(spec.not, ctx);
      tests.push((line, i) => !inner(line, i));
    }
    return (line, i) => tests.every((t) => t(line, i));
  }

  const target = (line, start, end) => ({
    start, end, text: line.chars.slice(start, end).join(""),
    before: line.chars[start - 1], after: line.chars[end],
  });

  // ---- Where: the places a rule applies ---------------------------------------------------

  // Each character that passes `is`. Options: at ("clause-end" or "clause-start"), and
  // after / before, which test the neighboring characters.
  function eachChar({ is, at, after, before } = {}) {
    return (line, ctx) => {
      const ok = compile(is, ctx), prev = after == null ? null : compile(after, ctx), next = before == null ? null : compile(before, ctx);
      const out = [];
      for (let i = 0; i < line.chars.length; i++) {
        if (!ok(line, i)) continue;
        if (at === "clause-end" && !line.clauseEndsAt(i + 1)) continue;
        if (at === "clause-start" && !line.clauseStartsAt(i)) continue;
        if (prev && !prev(line, i - 1)) continue;
        if (next && !next(line, i + 1)) continue;
        out.push(target(line, i, i + 1));
      }
      return out;
    };
  }

  // Each gap between characters (and at both ends) where something could be added.
  // Options: after (the character before the gap), before (the one after it), at "clause-end".
  function gaps({ after, before, at } = {}) {
    return (line, ctx) => {
      const prev = compile(after, ctx), next = compile(before, ctx);
      const out = [];
      for (let i = 0; i <= line.chars.length; i++) {
        if (after != null && !prev(line, i - 1)) continue;
        if (before != null && !next(line, i)) continue;
        if (at === "clause-end" && !line.clauseEndsAt(i)) continue;
        out.push(target(line, i, i));
      }
      return out;
    };
  }

  // Every place a listed text appears, overlaps included.
  function text(list) {
    return (line, ctx) => {
      const out = [];
      for (const word of new Set(resolve(list, ctx))) {
        const length = chars(word).length;
        for (let at = line.text.indexOf(word); at >= 0; at = line.text.indexOf(word, at + 1)) {
          const start = chars(line.text.slice(0, at)).length;
          out.push(target(line, start, start + length));
        }
      }
      return out;
    };
  }

  // Every run of min..max characters in which each character passes `every`.
  function spans({ min = 1, max = 4, every } = {}) {
    return (line, ctx) => {
      const ok = compile(every, ctx);
      const out = [];
      for (let i = 0; i < line.chars.length; i++) {
        for (let n = 1; n <= max && i + n <= line.chars.length; n++) {
          if (!ok(line, i + n - 1)) break;
          if (n >= min) out.push(target(line, i, i + n));
        }
      }
      return out;
    };
  }

  // Each token (word) the parser found, optionally only those with a tag.
  function tokens({ tag } = {}) {
    return (line) => line.tokens.filter((t) => !tag || t.tags.has(tag)).map((t) => target(line, t.start, t.end));
  }

  // ---- When: extra conditions -------------------------------------------------------------

  // Never split a dictionary word: adding text between two characters that form a word is
  // refused (屈辱 must not become 屈過辱).
  const keepsWords = () => (t, line) => !line.lexicon.has((t.before || "") + (t.after || ""));

  // Only lines with at least n spoken characters (letters and digits).
  const minSpoken = (n) => (t, line) => line.spoken >= n;

  // ---- Change: what the rule does to a target ---------------------------------------------

  // Swap text for its partner in a list of [right, wrong] pairs.
  function replace(pairs, note = (from, to) => `${from} written as ${to}`) {
    return (t, line, ctx) => resolve(pairs, ctx).filter(([from, to]) => from === t.text && to !== t.text)
      .map(([from, to]) => ({ replacement: to, note: note(from, to) }));
  }

  // Swap text for another member of the same set: swapWithin("啦喇嘞", "㗎嘎").
  function swapWithin(...sets) {
    return (t, line, ctx) => {
      const all = sets.length === 1 && typeof sets[0] === "function" ? resolve(sets[0], ctx) : sets;
      const out = [];
      for (const set of all) {
        const members = typeof set === "string" ? chars(set) : set;
        if (!members.includes(t.text)) continue;
        for (const other of members) if (other !== t.text) out.push({ replacement: other, note: `${t.text} written as ${other}` });
      }
      return out;
    };
  }

  // Add text at a gap. `list` is the text to add (each character is one option, or give a
  // list of strings).
  function insert(list) {
    return (t, line, ctx) => {
      const items = resolve(list, ctx);
      return (typeof items === "string" ? chars(items) : items).map((x) => ({ replacement: x, note: `${x} added` }));
    };
  }

  const drop = () => (t) => [{ replacement: "", note: `${t.text} dropped` }];
  const double = () => (t) => [{ replacement: t.text + t.text, note: `${t.text} doubled` }];

  // Swap a character with the next one, when that is a different letter.
  const transpose = () => (t) => (isLetter(t.after) && t.after !== t.text
    ? [{ end: t.end + 1, replacement: t.after + t.text, note: "neighbors swapped" }] : []);

  // A character with the same main sound, among the commonest ones.
  function sameSound({ minFreq = 20, top = 4 } = {}) {
    return (t, line) => {
      const lex = line.lexicon;
      const main = lex.readingsOf(t.text)[0];
      return lex.sameSound(t.text).filter((o) => lex.freq(o) >= minFreq)
        .sort((a, b) => lex.freq(b) - lex.freq(a)).slice(0, top)
        .map((o) => ({ replacement: o, note: `same sound (${main})` }));
    };
  }

  // A dictionary word that sounds close to the target's syllables. maxDistance may depend on
  // the number of syllables: { 1: 0.2, 2: 0.25 }. Exact single-syllable matches are left to
  // spelling rules. Commoner words are likelier.
  function soundAlike({ maxDistance = 0.25, perSpan = 6, readings = 2 } = {}) {
    return (t, line) => {
      const lex = line.lexicon;
      const span = chars(t.text);
      const options = span.map((ch) => lex.readingsOf(ch).slice(0, readings));
      if (options.some((o) => !o.length)) return [];
      const n = span.length;
      const limit = typeof maxDistance === "number" ? maxDistance : maxDistance[n];
      if (limit == null) return [];
      const commonness = (text) => Math.min(...chars(text).map((c) => Math.log1p(lex.freq(c)) / Math.log1p(500)), 1);
      const found = lex.soundsLike(options, { maxDistance: limit, exclude: t.text })
        .filter((w) => !(n === 1 && w.distance === 0))
        .sort((a, b) => a.distance - b.distance || commonness(b.term) - commonness(a.term));
      const seen = new Set();
      const out = [];
      for (const w of found) {
        if (seen.has(w.term) || seen.size >= perSpan) continue;
        seen.add(w.term);
        out.push({
          replacement: w.term,
          note: `${t.text} (${options.map((o) => o[0]).join(" ")}) heard as ${w.term} (${w.syllables.join(" ")})`,
          features: { distance: Math.round(w.distance * 1000) / 1000, syllables: n },
          weight: 0.3 + commonness(w.term),
        });
      }
      return out;
    };
  }

  // A random letter from the loaded subtitles, so the swap stays in the same script.
  function randomFromCorpus({ tries = 5 } = {}) {
    return (t, line, ctx) => {
      const pool = (ctx.corpus && ctx.corpus.letters) || [];
      if (pool.length < 2) return [];
      const rng = ctx.rng || Math.random;
      let other = t.text;
      for (let k = 0; k < tries && other === t.text; k++) other = pool[Math.floor(rng() * pool.length)];
      return other === t.text ? [] : [{ replacement: other, note: "random character" }];
    };
  }

  // ---- Difficulty: parts that add up to a rating from 1 (obvious) to 5 (subtle) ----------

  const part = (why, fn) => Object.assign(fn, { why });
  const singleChar = (edit) => chars(edit.replacement).length === 1;

  // A starting point.
  const base = (n) => part("base", () => n);

  // An amount worked out from one of the edit's features, e.g. its sound distance.
  const byFeature = (name, fn) => part(name, (edit) => (edit.features && edit.features[name] != null ? fn(edit.features[name], edit) : null));

  // A single changed character that still makes a real word with a neighbor is harder to
  // notice (yes); one that makes no word is easier (no).
  const ifShownIsWord = (yes, no = 0) => (edit, line) => {
    if (!singleChar(edit)) return null;
    const c = line.chars;
    const shown = [...c.slice(0, edit.start), edit.replacement, ...c.slice(edit.end)];
    const i = edit.start;
    const word = line.lexicon.has((shown[i - 1] || "") + shown[i]) || line.lexicon.has(shown[i] + (shown[i + 1] || ""));
    return word ? { why: "still makes a word", amount: yes } : { why: "makes no word", amount: no };
  };

  // A rare character stands out.
  const ifRare = (amount, below = 5) => (edit, line) =>
    singleChar(edit) && line.lexicon.freq(edit.replacement) < below ? { why: "rare character", amount } : null;

  // Bigger changes are easier to see: `amount` for each character beyond the first.
  const perExtraChar = (amount) => part("bigger change", (edit) =>
    amount * Math.max(0, Math.max(chars(edit.replacement).length, edit.end - edit.start) - 1));

  SST.rulekit = {
    compile, resolve, isHan, isLetter,
    eachChar, gaps, text, spans, tokens,
    keepsWords, minSpoken,
    replace, swapWithin, insert, drop, double, transpose, sameSound, soundAlike, randomFromCorpus,
    base, byFeature, ifShownIsWord, ifRare, perExtraChar,
  };
})(globalThis);
