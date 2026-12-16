// A short adverb added before a verb (去 → 都去).
SST.rules.add("cantonese", (R) => ({
  id: "insert-adverb",
  kind: "insert",
  about: "Adds a short adverb (都, 就, 先, 又, 仲) before a verb.",
  where: R.gaps({ after: { han: true, not: { tag: "short-adverb" } }, before: { tag: "verb", not: { tag: "awkward-verb" } } }),
  when: R.keepsWords(),
  change: R.insert((ctx) => [...ctx.lexicon.withTag("short-adverb")]),
  weight: 0.2,
  difficulty: 2.5,
}));
