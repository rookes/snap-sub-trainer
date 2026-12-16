// Words with a CantoCaptions standard spelling written the non-standard way (冇錯 → 無錯).
SST.rules.add("cantonese", (R) => ({
  id: "spelling-variant",
  kind: "spelling",
  about: "Writes a word in a non-standard spelling, such as 而家 → 宜家.",
  where: R.text((ctx) => (ctx.data.variants || []).map(([standard]) => standard)),
  change: R.replace((ctx) => ctx.data.variants || [], () => "non-standard spelling"),
  difficulty: [R.base(3.5), R.ifShownIsWord(0.5, -0.3), R.ifRare(-0.7)],
  examples: { "而家去": ["宜家去"] },
}));
