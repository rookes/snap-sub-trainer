// Common written mix-ups: a character swapped for one people reach for out of habit or
// input-method convenience.
SST.rules.add("cantonese", (R) => {
  // [correct, mistaken]. Most sound the same or nearly so.
  const MIXUPS = [
    ["係", "系"], ["係", "喺"], ["喺", "係"], ["咗", "左"], ["嘅", "既"], ["嚟", "黎"],
    ["冇", "無"], ["㗎", "架"], ["嘢", "野"], ["佢", "距"], ["哋", "地"], ["咩", "乜"],
    ["睇", "體"], ["諗", "念"], ["唔", "吾"], ["嘥", "徙"], ["啲", "D"], ["噉", "咁"],
    ["咁", "甘"], ["畀", "俾"], ["喐", "郁"], ["攞", "羅"], ["揾", "搵"], ["嗰", "果"],
    ["瞓", "訓"], ["嬲", "鳥"], ["嘈", "曹"], ["咪", "米"], ["咧", "列"], ["喇", "啦"],
    // Measured in CantoCaptions drafts: the commonest same-sound swaps.
    ["返", "翻"], ["晒", "曬"], ["豆", "竇"], ["飛", "菲"], ["沙", "莎"], ["裝", "贓"],
    ["服", "復"], ["生", "牲"], ["個", "過"], ["過", "個"], ["隻", "只"], ["只", "隻"],
  ];
  return {
    id: "spelling-mixup",
    kind: "spelling",
    about: "Swaps a character for a common written mix-up, such as 係 → 系 or 咗 → 左.",
    where: R.eachChar({ is: MIXUPS.map(([right]) => right) }),
    change: R.replace(MIXUPS),
    difficulty: [R.base(3), R.ifShownIsWord(0.5, -0.3), R.ifRare(-0.7)],
    examples: { "係咪呀": ["系咪呀", "喺咪呀"] },
  };
});
