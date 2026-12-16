// The Cantonese demo pack. It plants the kinds of mistakes real Cantonese subtitles contain:
// spelling slips, sound-alike mishearings, and plausible added or dropped words. Each kind of
// mistake is one rule in packs/cantonese/rules/; this file builds the dictionary they share.
//
// Its data (dictionary words, readings and sound-confusion costs) is built by
// prototype/tools/build_cantonese_data.py. Sound distances follow the cantocaptions-proofread
// rules: a syllable's initial, final and tone each cost something to confuse, and a
// mishearing usually keeps the tones.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  // ---- Word groups the rules share, added to the lexicon as tags --------------------------

  const TAGS = {
    "final-particle": "啦喇嘞囖咯囉嚛吖啊呀㗎嘎嘅啫唧咋吒喳喎啝呢哩咧咩嘛噃啩添吓嗎吧",
    aspect: "咗緊過晒", // aspect markers that follow a verb
    "short-adverb": "都就先又仲", // short adverbs that come before a verb
    "function-word": "嘅咗啲都就先又仲嘢", // small words that are easy to drop
    counter: "一二三四五六七八九十兩幾呢嗰每成半", // numbers and pointers before a measure word
    "awkward-verb": "係喺唔冇有要會可想應使得叫話", // sound wrong with a marker squeezed in
  };

  // ---- Sound distance (ported from cantocaptions-proofread src/ccp/sound.py) -------------

  const INITIALS = ["ng", "gw", "kw", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "w", "z", "c", "s", "j"];
  const VOWELS = ["aa", "a", "oe", "eo", "e", "i", "o", "u", "yu"];

  // "gwaa3" -> ["gw", "aa", "3"]. Syllabic m and ng keep an empty initial.
  function split(syl) {
    const tone = /\d$/.test(syl) ? syl.slice(-1) : "";
    const body = tone ? syl.slice(0, -1) : syl;
    if (body === "m" || body === "ng") return ["", body, tone];
    for (const ini of INITIALS) {
      if (body.startsWith(ini) && body.length > ini.length) return [ini, body.slice(ini.length), tone];
    }
    return ["", body, tone];
  }

  function nucleusCoda(final) {
    for (const v of VOWELS) if (final.startsWith(v)) return [v, final.slice(v.length)];
    return [final, ""];
  }

  function makeSoundCost(confusions) {
    const pairs = {};
    for (const part of ["initial", "final", "tone"]) {
      const table = new Map();
      for (const entry of confusions[part] || []) {
        for (let i = 0; i < entry.set.length; i++) {
          for (let j = i + 1; j < entry.set.length; j++) {
            const key = [entry.set[i], entry.set[j]].sort().join("|");
            table.set(key, Math.min(table.get(key) ?? 1, entry.cost));
          }
        }
      }
      pairs[part] = table;
    }
    const w = confusions.weights;
    const fb = confusions.fallback;

    function partCost(part, a, b) {
      if (a === b) return 0;
      const listed = pairs[part].get([a, b].sort().join("|"));
      if (listed !== undefined) return listed;
      if (part === "final") {
        const plain = (x) => x.replace("aa", "a");
        if (plain(a) === plain(b)) return fb.a_aa;
        const [na, ca] = nucleusCoda(a);
        const [nb, cb] = nucleusCoda(b);
        if (plain(na) === plain(nb)) {
          if ("ptk".includes(ca) && ca && "ptk".includes(cb) && cb) return fb.same_nucleus_stop;
          if (["m", "n", "ng"].includes(ca) && ["m", "n", "ng"].includes(cb)) return fb.same_nucleus_nasal;
          return fb.same_nucleus;
        }
      }
      return 1;
    }

    // Each syllable is split once, and each pair of parts is costed once. These caches stay
    // small (a few thousand syllables, a few hundred part pairs), even on a phone.
    const parts = new Map();
    const splitOnce = (syl) => {
      let p = parts.get(syl);
      if (!p) parts.set(syl, (p = split(syl)));
      return p;
    };
    const partCache = { initial: new Map(), final: new Map(), tone: new Map() };
    const cachedPartCost = (part, a, b) => {
      if (a === b) return 0;
      const key = a < b ? a + "|" + b : b + "|" + a;
      let c = partCache[part].get(key);
      if (c === undefined) partCache[part].set(key, (c = partCost(part, a, b)));
      return c;
    };
    // 0 means the same sound; 1 means unrelated.
    return function syllableCost(a, b) {
      if (a === b) return 0;
      const [ia, fa, ta] = splitOnce(a);
      const [ib, fb2, tb] = splitOnce(b);
      return Math.round((w.initial * cachedPartCost("initial", ia, ib) + w.final * cachedPartCost("final", fa, fb2)
        + w.tone * cachedPartCost("tone", ta, tb)) * 1e4) / 1e4;
    };
  }

  // ---- The pack ---------------------------------------------------------------------------

  const CLOSE_TONES = 0.4; // tone pairs this cheap are searched when looking for sound-alikes

  function makeLexicon(data, soundCost) {
    // Tones that are easily confused with each tone, including itself.
    const closeTones = {};
    for (const t of "123456") {
      closeTones[t] = [..."123456"].filter((u) => soundCost("si" + t, "si" + u) <= CLOSE_TONES * data.confusions.weights.tone);
    }
    const tags = { ...TAGS };
    const pos = data.pos || {};
    for (const [group, tag] of [["verbs", "verb"], ["adjectives", "adjective"], ["measures", "measure"], ["adverbs", "adverb"], ["particles", "particle"]]) {
      if (pos[group]) tags[tag] = pos[group];
    }
    const lexicon = SST.lexicon.make({
      words: data.words.map((line) => {
        const space = line.indexOf(" "); // each entry is "term reading|reading"
        return [line.slice(0, space), line.slice(space + 1).split("|")];
      }),
      readings: data.readings,
      freq: data.freq,
      tags,
      soundCost,
      // Words are grouped by syllable count and tone pattern, e.g. "2:56" for 老祖, because a
      // mishearing usually keeps the tones. A search looks at the patterns with close tones.
      soundIndex: {
        key: (syllables) => syllables.length + ":" + syllables.map((s) => s.slice(-1)).join(""),
        nearby(options) {
          let patterns = [""];
          for (const opts of options) {
            const tones = new Set(opts.flatMap((r) => closeTones[r.slice(-1)] || []));
            patterns = patterns.flatMap((p) => [...tones].map((t) => p + t)).slice(0, 81);
          }
          return patterns.map((p) => options.length + ":" + p);
        },
      },
    });
    // Word-level tags (verb, particle…) from the dictionary, when the data has them.
    for (const [tag, terms] of Object.entries(data.tags || {})) for (const term of terms) lexicon.addTag(term, tag);
    return lexicon;
  }

  function makePack(data) {
    const soundCost = makeSoundCost(data.confusions);
    const lexicon = makeLexicon(data, soundCost);
    return SST.packs.make({
      id: "cantonese",
      name: "Cantonese (demo)",
      language: "yue", // the spoken language, used to pick the audio track
      kinds: [
        { id: "spelling", label: "Spelling slips" },
        { id: "sound", label: "Sound-alikes" },
        { id: "insert", label: "Added words" },
        { id: "omit", label: "Dropped words" },
      ],
      lexicon,
      data,
      segment: SST.parse.longestMatch(lexicon),
      // Bigger changes are easier to see, whatever the rule.
      adjust: [SST.rulekit.perExtraChar(-0.3)],
      soundCost,
    });
  }

  SST.cantonese = { makePack, makeSoundCost, split, TAGS };
  const data = root.SST_DATA && root.SST_DATA.cantonese;
  if (data) SST.packs.cantonese = makePack(data);
})(globalThis);
