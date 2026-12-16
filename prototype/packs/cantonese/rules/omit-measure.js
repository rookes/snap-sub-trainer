SST.rules.add("cantonese", (R) => ({
  id: "omit-measure",
  kind: "omit",
  about: "Drops a measure word after a number or pointer (呢個人 → 呢人).",
  where: R.eachChar({ is: { tag: "measure", han: true }, after: { tag: "counter" }, before: { han: true } }),
  when: R.minSpoken(2),
  change: R.drop(),
  weight: 0.6,
  difficulty: 2.5,
}));
