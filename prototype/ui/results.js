// Scoring events, the results screen and the JSON export.
"use strict";

// ---- Score, results and export ----------------------------------------------------------

function record(event, line) {
  const points = scoreEvent(event);
  state.events.push({ ...event, points, clip: state.clipIndex, file: clip().file, line: line ? line.index : null, at: Math.round(player.time() * 100) / 100 });
  $("score").textContent = state.events.reduce((s, e) => s + e.points, 0);
  return points;
}

// Only the clips that started, and only the lines that actually played.
function playedClips() {
  return state.session.clips.filter((c) => c.started).map((c, n) => ({
    clip: c, number: state.session.clips.indexOf(c) + 1,
    lines: c.lines.filter((l) => l.start <= c.reached && (l.edit || (l.attempts && l.attempts.length))),
  }));
}

function showResults() {
  if (["playing", "stopped", "between"].includes(state.mode)) closeClip(false);
  state.mode = "done";
  player.pause();
  const s = summarize(state.events);
  const pct = (x) => (x == null ? "–" : Math.round(x * 100) + "%");
  $("stats").innerHTML = [
    ["Score", s.score], ["Caught", s.caught], ["Missed", s.missed], ["Wrong spots", s.wrongSpots],
    ["False alarms", s.falseAlarms], ["Idle stops", s.idleStops],
    ["Avg. reaction", s.averageReaction == null ? "–" : s.averageReaction.toFixed(2) + " s"], ["Fix accuracy", pct(s.fixAccuracy)],
  ].map(([k, v]) => `<div class="stat"><span class="muted">${k}</span><b>${v}</b></div>`).join("");
  const rows = (obj) => Object.entries(obj).map(([k, v]) => `<tr><td>${escape(k)}</td><td>${v.caught}</td><td>${v.missed}</td></tr>`).join("");
  $("breakdown").innerHTML = `<table><tr><th>Kind</th><th>Caught</th><th>Missed</th></tr>${rows(s.byKind)}</table>
    <table style="margin-top:12px"><tr><th>Difficulty</th><th>Caught</th><th>Missed</th></tr>${rows(s.byDifficulty)}</table>`;
  $("clipReports").innerHTML = playedClips().map(({ clip: c, number, lines }) => {
    const played = Math.min(c.reached, c.end);
    const head = `<b>Clip ${number}</b> <span class="muted">${escape(c.file)}, ${time(c.start)}–${time(played)}${c.skipped ? " (skipped)" : ""}</span>`;
    const body = lines.length ? `<table><tr><th>Time</th><th>Outcome</th><th>Shown</th><th>Original</th><th>You typed</th><th>Typo</th></tr>${lines.map((l) => {
      const outcome = l.edit ? (l.outcome || "missed") : "false-alarm";
      const fix = l.fixed === true ? " + fix" : l.fixed === false ? " (fix wrong)" : "";
      const typed = (l.attempts || []).filter((a) => a.text !== l.shown).map((a) => escape(a.text)).join("<br>");
      const typo = l.edit ? `${l.edit.kind}, ${l.edit.difficulty}<br><span class="muted">${escape(describe(l.original, l.edit))}</span>` : "<span class='muted'>none</span>";
      return `<tr><td>${time(l.start)}</td><td class="${outcome}">${outcome.replace("-", " ")}${fix}</td><td>${escape(l.shown)}</td><td>${escape(l.original)}</td><td>${typed}</td><td>${typo}</td></tr>`;
    }).join("")}</table>` : `<div class="muted">No typos or edits in the part that played.</div>`;
    return `<div class="panel scroll">${head}${body}</div>`;
  }).join("") || `<div class="panel muted">No clips were played.</div>`;
  show("results");
  SST.fx.play("results", { el: $("stats").querySelector(".stat b") });
}

function exportResults() {
  const clips = playedClips().map(({ clip: c, number, lines }) => ({
    number, file: c.file, start: c.start, end: c.end, playedTo: Math.min(c.reached, c.end), skipped: c.skipped,
    lines: lines.map((l) => ({
      line: l.index, start: l.start, end: l.end, original: l.original, shown: l.shown,
      typo: l.edit ? { kind: l.edit.kind, difficulty: l.edit.difficulty, note: l.edit.note, start: l.edit.start, end: l.edit.end, replacement: l.edit.replacement } : null,
      outcome: l.edit ? l.outcome || "missed" : "false-alarm", reaction: l.reaction ?? null, fixed: l.fixed ?? null, attempts: l.attempts || [],
    })),
  }));
  const data = { app: "snap-sub-trainer prototype", date: new Date().toISOString(), seed: state.session.seed, settings: state.settings, summary: summarize(state.events), events: state.events, clips };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = `session-${state.session.seed}.results.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
