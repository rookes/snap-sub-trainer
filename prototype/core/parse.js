// Reading a subtitle line before rules look at it. A line is split into tokens (words,
// punctuation and other runs), each tagged from the pack's lexicon, and wrapped in a small
// "line view" with helpers that rules share. Positions always count characters (code points).
//
// Also builds the corpus: statistics about all the subtitles the player loaded.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});
  const { chars } = SST.edits;

  const isLetter = (ch) => !!ch && /[\p{L}\p{N}]/u.test(ch);
  const isHan = (ch) => !!ch && /\p{Script=Han}/u.test(ch);
  const isSpace = (ch) => /\s/u.test(ch);

  // The default way to split a line into words: the browser's own word segmenter, which
  // knows many languages. Returns [{ text, start, end }] with code-point positions.
  function segmentWords(text, language) {
    const out = [];
    const Segmenter = root.Intl && Intl.Segmenter;
    if (!Segmenter) return runs(chars(text));
    let at = 0;
    for (const part of new Segmenter(language || undefined, { granularity: "word" }).segment(text)) {
      const length = chars(part.segment).length;
      if (!isSpace(part.segment)) out.push({ text: part.segment, start: at, end: at + length });
      at += length;
    }
    return out;
  }

  // A simple fallback: runs of letters are tokens, and every other character stands alone.
  function runs(c) {
    const out = [];
    for (let i = 0; i < c.length; ) {
      if (isSpace(c[i])) { i++; continue; }
      let j = i + 1;
      if (isLetter(c[i]) && !isHan(c[i])) while (j < c.length && isLetter(c[j]) && !isHan(c[j])) j++;
      out.push({ text: c.slice(i, j).join(""), start: i, end: j });
      i = j;
    }
    return out;
  }

  // Dictionary longest-match: at each Han character, take the longest dictionary word that
  // starts there (up to `longest` characters). Other text is split into simple runs. Packs for
  // languages written without spaces can use this as their segmenter.
  function longestMatch(lexicon, longest = 4) {
    return function segment(text) {
      const c = chars(text);
      const out = [];
      for (let i = 0; i < c.length; ) {
        if (!isHan(c[i])) {
          let j = i;
          while (j < c.length && !isHan(c[j])) j++;
          for (const t of runs(c.slice(i, j))) out.push({ ...t, start: t.start + i, end: t.end + i });
          i = j;
          continue;
        }
        let n = Math.min(longest, c.length - i);
        while (n > 1 && !lexicon.has(c.slice(i, i + n).join(""))) n--;
        out.push({ text: c.slice(i, i + n).join(""), start: i, end: i + n });
        i += n;
      }
      return out;
    };
  }

  // Wrap a cue for the rules: its characters, tagged tokens and shared helpers.
  function readLine(cue, pack = {}, ctx = {}) {
    const text = cue.text;
    const c = chars(text);
    const lexicon = ctx.lexicon || pack.lexicon || SST.lexicon.make();
    const segment = pack.segment || ((t) => segmentWords(t, pack.language));
    const tokens = segment(text).map((t) => ({ ...t, tags: new Set(lexicon.tagsOf(t.text)) }));
    const tokenAt = new Array(c.length).fill(null);
    for (const t of tokens) for (let i = t.start; i < t.end; i++) tokenAt[i] = t;

    const view = {
      cue, text, chars: c, tokens, lexicon,
      tokenAt: (i) => tokenAt[i] || null,
      isLetter: (i) => isLetter(c[i]),
      isHan: (i) => isHan(c[i]),
      // A clause ends at the gap before position i when nothing spoken follows it there:
      // punctuation, a space, a line break or the end of the line.
      clauseEndsAt: (i) => i >= c.length || !isLetter(c[i]),
      clauseStartsAt: (i) => i <= 0 || !isLetter(c[i - 1]),
      // How many spoken characters (letters and digits) the line holds.
      spoken: c.filter(isLetter).length,
    };
    for (const t of tokens) {
      if (!isLetter(c[t.start])) t.tags.add("punctuation");
      if (view.clauseStartsAt(t.start)) t.tags.add("clause-start");
      if (view.clauseEndsAt(t.end)) t.tags.add("clause-end");
    }
    return view;
  }

  // Statistics about every subtitle the player loaded, for rules that adapt to the material.
  function corpus(cues) {
    const charCount = new Map();
    for (const cue of cues) {
      for (const ch of chars(cue.text)) if (isLetter(ch)) charCount.set(ch, (charCount.get(ch) || 0) + 1);
    }
    return { letters: [...charCount.keys()], charCount };
  }

  SST.parse = { readLine, segmentWords, longestMatch, corpus, isLetter, isHan };
})(globalThis);
