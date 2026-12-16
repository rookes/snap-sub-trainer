// Any character written as a common character with the same main sound.
SST.rules.add("cantonese", (R) => ({
  id: "spelling-homophone",
  kind: "spelling",
  about: "Writes a character as a common one that sounds the same.",
  where: R.eachChar({ is: { han: true } }),
  change: R.sameSound({ minFreq: 20, top: 4 }),
  weight: 0.4,
  difficulty: [R.base(3.5), R.ifShownIsWord(0.5, -0.3), R.ifRare(-0.7)],
}));
