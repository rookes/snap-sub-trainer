// Dropped words. The omit rules are listed from most to least plausible: when two of them
// would drop the same character, the first one wins.
SST.rules.add("cantonese", (R) => ({
  id: "omit-particle",
  kind: "omit",
  about: "Drops a sentence-final particle.",
  where: R.eachChar({ is: { tag: "final-particle" }, at: "clause-end" }),
  when: R.minSpoken(2),
  change: R.drop(),
  difficulty: 3.5,
  examples: { "佢嚟咗喇": ["佢嚟咗"] },
  never: ["喇"],
}));
