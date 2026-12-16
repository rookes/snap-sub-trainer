SST.rules.add("cantonese", (R) => ({
  id: "omit-aspect",
  kind: "omit",
  about: "Drops an aspect marker after a verb (食咗 → 食).",
  where: R.eachChar({ is: { tag: "aspect" }, after: { tag: "verb" } }),
  when: R.minSpoken(2),
  change: R.drop(),
  difficulty: 3,
}));
