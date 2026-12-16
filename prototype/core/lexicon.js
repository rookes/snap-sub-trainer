// A lexicon is a language pack's dictionary: the words it knows, how each is pronounced,
// how common each character is, and tags such as "verb" or "particle". Rules use it to ask
// questions like "is this a real word?" or "which words sound like this?".
//
// SST.lexicon.make(options) builds one. Every option is optional:
//   words      [[term, ["reading", ...]], ...]   readings are syllables joined by spaces
//   readings   { char: ["reading", ...] }         most common reading first
//   freq       { char: count }                    how often each character is used
//   tags       { tag: "chars" or [terms] }        e.g. { verb: "食做", particle: ["㗎喇"] }
//   soundCost  (a, b) -> 0..1                     how easily two syllables are confused
//   soundIndex { key(syllables), nearby(options) } groups words so sound searches stay fast:
//              key gives a word's group, nearby lists the groups worth searching
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});
  const { chars } = SST.edits;

  function make(options = {}) {
    const words = new Map(); // term -> [[syllable, ...], ...]
    for (const [term, readings] of options.words || []) words.set(term, readings.map((r) => r.split(" ")));
    const charReadings = options.readings || {};
    const charFreq = options.freq || {};

    const tagsByTerm = new Map();
    const termsByTag = new Map();
    function addTag(term, tag) {
      if (!tagsByTerm.has(term)) tagsByTerm.set(term, new Set());
      tagsByTerm.get(term).add(tag);
      if (!termsByTag.has(tag)) termsByTag.set(tag, new Set());
      termsByTag.get(tag).add(term);
    }
    for (const [tag, terms] of Object.entries(options.tags || {})) {
      for (const term of typeof terms === "string" ? chars(terms) : terms) addTag(term, tag);
    }

    // Built on first use: characters grouped by their main reading, and words by sound group.
    let byMainReading = null;
    let soundGroups = null;
    const NONE = new Set();

    // Sound search. Every syllable gets a number, and each word in a sound group keeps its
    // syllables as numbers. Each query syllable keeps a row of its confusion costs against
    // other syllables, filled in as they are needed, so comparing a word is a few lookups.
    // Recent searches are remembered. This keeps sound searches fast enough for phones.
    const recent = new Map(); // recent searches and their results
    const syllableIds = new Map();
    const syllableNames = [];
    const costRows = new Map();
    function indexSounds() {
      soundGroups = new Map();
      for (const [term, list] of words) {
        for (const syl of list) {
          const ids = Int32Array.from(syl, (s) => {
            if (!syllableIds.has(s)) { syllableIds.set(s, syllableNames.length); syllableNames.push(s); }
            return syllableIds.get(s);
          });
          const name = options.soundIndex.key(syl);
          if (!soundGroups.has(name)) soundGroups.set(name, []);
          soundGroups.get(name).push({ term, syllables: syl, ids, order: soundGroups.get(name).length });
        }
      }
      // Within each group, words that start with the same syllable sit together, so a search
      // can skip all of them at once when that first syllable is too far off.
      for (const [name, list] of soundGroups) {
        list.sort((a, b) => a.ids[0] - b.ids[0] || a.order - b.order);
        const runs = [];
        for (let i = 0; i < list.length; i++) {
          if (!i || list[i].ids[0] !== list[i - 1].ids[0]) runs.push({ first: list[i].ids[0], from: i, to: i + 1 });
          else runs[runs.length - 1].to = i + 1;
        }
        soundGroups.set(name, { words: list, runs });
      }
    }
    function costRow(syllable) {
      let row = costRows.get(syllable);
      if (!row) {
        row = { syllable, costs: new Float64Array(syllableNames.length).fill(-1) };
        costRows.set(syllable, row);
      }
      return row;
    }
    function cost(row, id) {
      let c = row.costs[id];
      if (c < 0) c = row.costs[id] = options.soundCost(row.syllable, syllableNames[id]);
      return c;
    }
    function search(syllableOptions, maxDistance) {
      if (!soundGroups) indexSounds();
      const n = syllableOptions.length;
      // For each position, the rows of that syllable's possible readings; the cheapest counts.
      const rows = syllableOptions.map((opts) => opts.map(costRow));
      const best = (k, id) => {
        let c = cost(rows[k][0], id);
        for (let r = 1; r < rows[k].length; r++) c = Math.min(c, cost(rows[k][r], id));
        return c;
      };
      const limit = maxDistance * n;
      const found = [];
      const names = options.soundIndex.nearby(syllableOptions);
      for (let searched = 0; searched < names.length; searched++) {
        const group = soundGroups.get(names[searched]);
        if (!group) continue;
        for (const run of group.runs) {
          const first = best(0, run.first);
          if (first > limit) continue;
          for (let w = run.from; w < run.to; w++) {
            const word = group.words[w];
            let total = first;
            for (let k = 1; k < n && total <= limit; k++) total += best(k, word.ids[k]);
            const distance = total / n;
            if (distance <= maxDistance) found.push({ term: word.term, syllables: word.syllables, distance, searched, order: word.order });
          }
        }
      }
      // Closest first; ties keep the order the groups were searched, then dictionary order.
      return found.sort((a, b) => a.distance - b.distance || a.searched - b.searched || a.order - b.order);
    }

    const lexicon = {
      has: (term) => words.has(term),
      // Every word with its readings, as [term, [[syllable, ...], ...]].
      words: () => words.entries(),
      tagsOf: (term) => tagsByTerm.get(term) || NONE,
      hasTag: (term, tag) => !!tagsByTerm.get(term)?.has(tag),
      withTag: (tag) => termsByTag.get(tag) || NONE,
      addTag,

      // A character's readings, most common first.
      readingsOf: (ch) => charReadings[ch] || [],

      // How common a text is: the count of its rarest character.
      freq(text) {
        const list = chars(text);
        return list.length ? Math.min(...list.map((c) => charFreq[c] || 0)) : 0;
      },

      // Other characters whose main reading matches this one's.
      sameSound(ch) {
        if (!byMainReading) {
          byMainReading = new Map();
          for (const [c, list] of Object.entries(charReadings)) {
            if (!list.length) continue;
            if (!byMainReading.has(list[0])) byMainReading.set(list[0], []);
            byMainReading.get(list[0]).push(c);
          }
        }
        const main = charReadings[ch] && charReadings[ch][0];
        return main ? (byMainReading.get(main) || []).filter((o) => o !== ch) : [];
      },

      // Words that sound like a run of syllables. `options` lists the possible readings of each
      // syllable, e.g. [["lou6"], ["zou6", "zou2"]]. Returns [{ term, syllables, distance }],
      // closest first, where distance is the average confusion cost per syllable.
      soundsLike(syllableOptions, { maxDistance = 0.25, exclude = null } = {}) {
        if (!options.soundCost || !options.soundIndex) return [];
        const key = JSON.stringify(syllableOptions) + "|" + maxDistance;
        let found = recent.get(key);
        if (!found) {
          found = search(syllableOptions, maxDistance);
          if (recent.size > 5000) recent.delete(recent.keys().next().value);
          recent.set(key, found);
        }
        return found.filter((w) => w.term !== exclude);
      },
    };
    return lexicon;
  }

  SST.lexicon = { make };
})(globalThis);
