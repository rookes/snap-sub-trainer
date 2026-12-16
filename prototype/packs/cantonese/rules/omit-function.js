SST.rules.add("cantonese", (R) => ({
  id: "omit-function",
  kind: "omit",
  about: "Drops a small function word such as 嘅, 啲 or 都.",
  where: R.eachChar({ is: { tag: "function-word" } }),
  when: R.minSpoken(2),
  change: R.drop(),
  weight: 0.8,
  difficulty: 3,
}));
