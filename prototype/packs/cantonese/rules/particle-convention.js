// A sentence-final particle swapped for another from its confusion set (啦/喇, 㗎/嘅).
SST.rules.add("cantonese", (R) => ({
  id: "particle-convention",
  kind: "spelling",
  about: "Mixes up particles that sound alike but follow different conventions, such as 啦 and 喇.",
  // Only particles at the end of a clause; the sets come from the pack data (particles.toml).
  where: R.eachChar({ is: { in: (ctx) => Object.values(ctx.data.particleSets || {}).join("") }, at: "clause-end" }),
  change: R.swapWithin((ctx) => Object.values(ctx.data.particleSets || {})),
  weight: 0.5,
  difficulty: [R.base(3.5), R.ifShownIsWord(0.5, -0.3), R.ifRare(-0.7)],
  examples: { "佢嚟咗喇": ["佢嚟咗啦", "佢嚟咗嘞"] },
  never: ["喇叭"],
}));
