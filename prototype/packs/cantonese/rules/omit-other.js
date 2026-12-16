SST.rules.add("cantonese", (R) => ({
  id: "omit-other",
  kind: "omit",
  about: "Drops any other character. This is rarely chosen and fairly easy to spot.",
  where: R.eachChar({ is: { han: true } }),
  when: R.minSpoken(2),
  change: R.drop(),
  weight: 0.1,
  difficulty: 1.5,
}));
