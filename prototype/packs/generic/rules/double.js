// Any letter typed twice.
SST.rules.add("generic", (R) => ({
  id: "double",
  kind: "double",
  about: "Types a letter twice.",
  where: R.eachChar({ is: { letter: true } }),
  change: R.double(),
  difficulty: 1.5,
  examples: { "cat": ["ccat", "caat", "catt"] },
}));
