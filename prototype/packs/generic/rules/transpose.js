// Two neighboring letters typed in the wrong order.
SST.rules.add("generic", (R) => ({
  id: "transpose",
  kind: "transpose",
  about: "Swaps two neighboring letters.",
  where: R.eachChar({ is: { letter: true } }),
  change: R.transpose(),
  difficulty: 2,
  examples: { "form": ["from", "fomr"] },
  never: { "book": ["book"] },
}));
