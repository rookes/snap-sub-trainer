// Session stats. There are no points: the results show plain counts, the share of typos caught,
// and the time taken.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  // Totals for the results screen, from the session's events:
  //   { type: "catch", kind, difficulty, reaction, window, rare }   reaction and window in seconds
  //   { type: "fix", correct }
  //   { type: "wrong-spot" } | { type: "false-alarm" } | { type: "idle-stop" }
  //   { type: "miss", kind, difficulty }
  // `seconds` is the time spent playing and `characters` the characters in the lines that played.
  function summarize(events, { seconds = 0, characters = 0 } = {}) {
    const count = (type) => events.filter((e) => e.type === type).length;
    const catches = events.filter((e) => e.type === "catch");
    const fixes = events.filter((e) => e.type === "fix");
    const byKind = {};
    const byDifficulty = {};
    for (const e of events) {
      if (e.type !== "catch" && e.type !== "miss") continue;
      const field = e.type === "catch" ? "caught" : "missed";
      (byKind[e.kind] ||= { caught: 0, missed: 0 })[field]++;
      (byDifficulty[Math.round(e.difficulty)] ||= { caught: 0, missed: 0 })[field]++;
    }
    const caught = catches.length, missed = count("miss");
    return {
      caught,
      missed,
      percent: caught + missed ? caught / (caught + missed) : null,
      rareFinds: catches.filter((e) => e.rare).length,
      seconds,
      perCharacter: characters ? seconds / characters : null,
      characters,
      wrongSpots: count("wrong-spot"),
      falseAlarms: count("false-alarm"),
      idleStops: count("idle-stop"),
      correctFixes: fixes.filter((e) => e.correct).length,
      fixAccuracy: fixes.length ? fixes.filter((e) => e.correct).length / fixes.length : null,
      averageReaction: caught ? catches.reduce((s, e) => s + e.reaction, 0) / caught : null,
      byKind,
      byDifficulty,
    };
  }

  SST.stats = { summarize };
})(globalThis);
