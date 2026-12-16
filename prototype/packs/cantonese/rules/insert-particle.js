// A particle added to make a real particle compound: 咋 → 㗎咋, or 㗎 → 㗎喇.
SST.rules.add("cantonese", (R) => {
  // Two-particle compounds a speaker might say, plus the dictionary's own particle compounds.
  const COMPOUNDS = [
    "㗎咋", "㗎喇", "㗎啦", "㗎嘛", "㗎咩", "㗎喎", "吖嘛", "啦嘛", "咋嘛", "啫嘛", "嘅啫",
    "嘅咩", "囉喎", "喇喎", "咋喎", "添㗎", "咗喇", "先啦", "嘅嘛",
  ];
  const compounds = (ctx) => [...new Set([...COMPOUNDS, ...(ctx.data.particleTerms || [])
    .filter((t) => Array.from(t).every((c) => ctx.lexicon.hasTag(c, "final-particle")))])].map((t) => Array.from(t));
  return {
    id: "insert-particle",
    kind: "insert",
    about: "Adds a particle that forms a real compound with its neighbor, such as 㗎 before 咋.",
    // Custom code: each particle at the end of a clause can gain a partner before or after it.
    where: (line) => line.chars.map((ch, i) => ({ start: i, end: i, text: "", at: i }))
      .filter(({ at }) => line.clauseEndsAt(at + 1)),
    change: ({ at }, line, ctx) => {
      const c = line.chars;
      const out = [];
      for (const [a, b] of R.resolve(compounds, ctx)) {
        if (c[at] === b && c[at - 1] !== a) out.push({ start: at, end: at, replacement: a, note: `${a} added to make ${a}${b}` });
        if (c[at] === a && c[at + 1] !== b) out.push({ start: at + 1, end: at + 1, replacement: b, note: `${b} added to make ${a}${b}`, weight: 0.6 });
      }
      return out;
    },
    difficulty: 3.5,
    examples: { "少少咋": ["少少㗎咋"] },
  };
});
