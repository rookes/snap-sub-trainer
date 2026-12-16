// Any letter left out.
SST.rules.add("generic", (R) => ({
  id: "omit",
  kind: "omit",
  about: "Drops a letter.",
  where: R.eachChar({ is: { letter: true } }),
  change: R.drop(),
  difficulty: 2,
  examples: { "hello": ["helo", "ello"] },
  never: ["…!?"],
}));
