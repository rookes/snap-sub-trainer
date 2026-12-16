// Mishearings: one to four syllables replaced by a dictionary word that sounds close
// (一路做 → 一老祖). Closer sounds are harder to notice.
SST.rules.add("cantonese", (R) => ({
  id: "sound-alike",
  kind: "sound",
  about: "Replaces one to four syllables with a real word that sounds close, usually keeping the tones.",
  where: R.spans({ min: 1, max: 4, every: (ch, i, line) => R.isHan(ch) && line.lexicon.readingsOf(ch).length > 0 }),
  // How far apart a sound-alike may be, as an average cost per syllable (0 = same sound).
  change: R.soundAlike({ maxDistance: { 1: 0.2, 2: 0.25, 3: 0.25, 4: 0.25 }, perSpan: 6 }),
  // 2.2 for the most distant allowed sound, up to 4 for a perfect homophone word.
  difficulty: R.byFeature("distance", (d) => 2.2 + 1.8 * (1 - d / 0.25)),
  examples: { "我一路做嘢": ["我一老祖嘢"] },
}));
