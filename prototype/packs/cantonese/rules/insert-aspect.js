// An aspect marker added after a verb (食 → 食咗).
SST.rules.add("cantonese", (R) => ({
  id: "insert-aspect",
  kind: "insert",
  about: "Adds an aspect marker (咗, 緊, 過, 晒) after a verb.",
  where: R.gaps({ after: { tag: "verb", not: { tag: "awkward-verb" } }, before: { not: { tag: "aspect" } } }),
  when: R.keepsWords(),
  change: R.insert((ctx) => [...ctx.lexicon.withTag("aspect")]),
  weight: 0.3,
  difficulty: 3,
}));
