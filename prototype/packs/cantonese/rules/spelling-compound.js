// Particle compounds written loosely (吖嘛 → 呀嘛).
SST.rules.add("cantonese", (R) => {
  const pairs = (ctx) => (ctx.data.compounds || []).flatMap(([standard, loose]) => loose.map((l) => [standard, l]));
  return {
    id: "spelling-compound",
    kind: "spelling",
    about: "Writes a particle compound loosely, such as 吖嘛 → 呀嘛.",
    where: R.text((ctx) => (ctx.data.compounds || []).map(([standard]) => standard)),
    change: R.replace(pairs, () => "loose compound spelling"),
    weight: 0.5,
    difficulty: [R.base(3.5), R.ifShownIsWord(0.5, -0.3), R.ifRare(-0.7)],
  };
});
