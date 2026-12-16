// Any letter replaced by a random letter used elsewhere in the same subtitles.
SST.rules.add("generic", (R) => ({
  id: "swap",
  kind: "swap",
  about: "Replaces a letter with a random one from the loaded subtitles, so it stays in the same script.",
  where: R.eachChar({ is: { letter: true } }),
  change: R.randomFromCorpus(),
  difficulty: 1.5,
}));
