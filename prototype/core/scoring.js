// Scoring. Every point value lives in SCORING so it is easy to tune.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  const SCORING = {
    catchPerDifficulty: 50, // a catch earns this many points per difficulty level
    speedBonus: 50, // extra points for an instant catch, shrinking to 0 as the line ends
    fix: 50, // typing the correct fix
    wrongSpot: -30, // an edit that misses the typo in a line that has one
    falseAlarm: -20, // an edit to a line that has no typo
    idleStop: -10, // pausing, then resuming without making an edit
    missPerEase: -20, // a missed typo costs this times (6 - difficulty)
  };

  // Points for one event. Events are:
  //   { type: "catch", difficulty, reaction, window }  reaction and window in seconds
  //   { type: "fix", correct }
  //   { type: "wrong-spot" } | { type: "false-alarm" } | { type: "idle-stop" }
  //   { type: "miss", difficulty }
  function scoreEvent(event, rules = SCORING) {
    switch (event.type) {
      case "catch": {
        const speed = Math.max(0, 1 - event.reaction / Math.max(event.window, 0.1));
        return Math.round(rules.catchPerDifficulty * event.difficulty + rules.speedBonus * speed);
      }
      case "fix":
        return event.correct ? rules.fix : 0;
      case "wrong-spot":
        return rules.wrongSpot;
      case "false-alarm":
        return rules.falseAlarm;
      case "idle-stop":
        return rules.idleStop;
      case "miss":
        return Math.round(rules.missPerEase * (6 - event.difficulty));
      default:
        return 0;
    }
  }

  // Totals for the results screen. Each event may carry `kind` and `difficulty`.
  function summarize(events, rules = SCORING) {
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
    return {
      score: events.reduce((sum, e) => sum + scoreEvent(e, rules), 0),
      caught: catches.length,
      missed: count("miss"),
      wrongSpots: count("wrong-spot"),
      falseAlarms: count("false-alarm"),
      idleStops: count("idle-stop"),
      averageReaction: catches.length ? catches.reduce((s, e) => s + e.reaction, 0) / catches.length : null,
      fixAccuracy: fixes.length ? fixes.filter((e) => e.correct).length / fixes.length : null,
      byKind,
      byDifficulty,
    };
  }

  SST.scoring = { SCORING, scoreEvent, summarize };
})(globalThis);
