// Strict particle forms written in their looser spelling (噉 → 咁, 喇 → 啦), from the
// CantoCaptions style rules.
SST.rules.add("cantonese", (R) => {
  // [strict character, loose spelling] for every strict form in the data's contrast sets.
  const pairs = (ctx) => (ctx.data.contrasts || []).flatMap(([strict, loose]) =>
    Array.from(strict).filter((ch) => ch !== loose).map((ch) => [ch, loose]));
  return {
    id: "spelling-contrast",
    kind: "spelling",
    about: "Writes a strict particle form in its looser spelling, such as 噉 → 咁.",
    where: R.eachChar({ is: { in: (ctx) => pairs(ctx).map(([ch]) => ch) } }),
    change: R.replace(pairs, (from) => `strict ${from} written loosely`),
    difficulty: [R.base(4), R.ifShownIsWord(0.5, -0.3), R.ifRare(-0.7)],
  };
});
