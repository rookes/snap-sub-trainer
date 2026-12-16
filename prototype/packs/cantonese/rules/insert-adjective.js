// 啲 added after an adjective at the end of a clause (早 → 早啲).
SST.rules.add("cantonese", (R) => ({
  id: "insert-adjective",
  kind: "insert",
  about: "Adds 啲 after an adjective at the end of a clause.",
  where: R.gaps({ after: { tag: "adjective" }, at: "clause-end" }),
  change: R.insert("啲"),
  weight: 0.5,
  difficulty: 2.5,
}));
