// Recording events, the results screen and the JSON export.
"use strict";

// ---- Events, results and export ----------------------------------------------------------

function record(event, line) {
  state.events.push({ ...event, clip: state.clipIndex, file: clip().file, line: line ? line.index : null, at: Math.round(player.time() * 100) / 100 });
}

// Only the clips that started, and only the lines that actually played.
function playedClips() {
  return state.session.clips.filter((c) => c.started).map((c) => ({
    clip: c, number: state.session.clips.indexOf(c) + 1,
    played: c.lines.filter((l) => l.start <= c.reached),
    lines: c.lines.filter((l) => l.start <= c.reached && (l.edit || (l.attempts && l.attempts.length))),
  }));
}

// The session's stats: counts, percent caught and time per character read.
function sessionStats() {
  const clips = playedClips();
  const characters = clips.reduce((n, c) => n + c.played.reduce((m, l) => m + chars(l.original.replace(/\s/g, "")).length, 0), 0);
  return summarize(state.events, { seconds: state.timer.spent / 1000, characters });
}

// A line as it should read, with the typo's characters marked.
function markedLine(l) {
  if (!l.edit) return escape(l.original);
  const c = chars(l.original), e = l.edit;
  const at = Math.min(e.start, c.length), to = Math.max(e.end, at);
  // A dropped character has nothing to mark, so a small caret shows where it went.
  const mark = to > at ? `<mark>${escape(c.slice(at, to).join(""))}</mark>` : `<mark class="gap">‸</mark>`;
  return escape(c.slice(0, at).join("")) + mark + escape(c.slice(to).join(""));
}

function showResults() {
  commitPending();
  if (["playing", "stopped", "between"].includes(state.mode)) closeClip(false);
  timing(false);
  state.mode = "done";
  player.pause();
  const s = sessionStats();
  const clips = playedClips();

  // The big picture: percent caught on a stroke in the level's color, and the level's name.
  $("percent").textContent = s.percent == null ? "–" : Math.round(s.percent * 100) + "%";
  $("levelName").textContent = levelName(state.settings.target);
  // One mark per typo that played, in the order they came.
  const typos = clips.flatMap((c) => c.lines.filter((l) => l.edit));
  $("tally").innerHTML = typos.map((l) => `<i class="${l.outcome === "caught" ? "caught" : "missed"}${l.rare ? " rare" : ""}"></i>`).join("");
  $("tally").setAttribute("aria-label", `${s.caught} caught, ${s.missed} missed` + (s.rareFinds ? `, ${s.rareFinds} rare` : ""));
  $("times").textContent = time(s.seconds) + (s.perCharacter == null ? "" : ` · ${s.perCharacter.toFixed(2)} s per character`);

  // Every line that played, as it should read, with the time spent on it. A line's time runs
  // from when it appeared until the next line did, stops included, so the bars add up to the
  // whole session.
  const pack = SST.packs[state.settings.pack], lang = pack.language || "";
  const longest = Math.max(1, ...clips.flatMap((c) => c.played.map((l) => l.time || 0)));
  $("clipReports").innerHTML = clips.map(({ number, played }) => {
    const head = clips.length > 1 ? `<li class="clipHead muted small">Clip ${number}</li>` : "";
    return head + played.map((l) => {
      const outcome = l.edit ? l.outcome || "missed" : l.attempts && l.attempts.length ? "false-alarm" : "clean";
      const sign = { caught: "✓", missed: "✗", "false-alarm": "✗", clean: "" }[outcome];
      const label = outcome === "clean" ? "" : ` aria-label="${outcome.replace("-", " ")}"`;
      const ms = l.time || 0;
      return `<li class="${outcome}${l.rare ? " rare" : ""}"><span class="sign"${label}>${sign}</span><span class="text" lang="${lang}">${markedLine(l)}</span>` +
        `<span class="spent" title="Time on this line"><span class="track"><i style="width:${Math.round((ms / longest) * 100)}%"></i></span><span>${(ms / 1000).toFixed(1)} s</span></span></li>`;
    }).join("");
  }).join("");

  // Details: only what the summary above doesn't already show.
  const pct = (x) => (x == null ? "–" : Math.round(x * 100) + "%");
  // Counts of zero are left out, so only what happened is shown.
  $("stats").innerHTML = [
    ["Average reaction", s.averageReaction == null ? 0 : s.averageReaction.toFixed(1) + " s"],
    ["Correct fixes", s.fixAccuracy == null ? 0 : `${s.correctFixes} (${pct(s.fixAccuracy)})`],
    ["Wrong spots", s.wrongSpots], ["False alarms", s.falseAlarms], ["Stops with no edit", s.idleStops],
  ].filter(([, v]) => v).map(([k, v]) => `<span class="chip">${k} <b>${v}</b></span>`).join("");
  // Each typo: how hard it was (as a fruit), its kind, and the change.
  const kindName = (id) => (pack.kinds.find((k) => k.id === id) || { label: id }).label;
  $("typoList").innerHTML = typos.map((l) => {
    const e = l.edit, level = Math.max(1, Math.min(5, Math.round(e.difficulty)));
    const was = chars(l.shown).slice(e.start, e.start + chars(e.replacement).length).join(""), is = chars(l.original).slice(e.start, e.end).join("");
    // What the player typed, only when the fix was not quite right.
    const typed = l.fixed === false ? (l.attempts || []).filter((a) => a.text !== l.shown).map((a) => escape(a.text)).pop() : null;
    const change = !was ? `<b>${escape(is)}</b> <span class="muted small">was missing</span>`
      : !is ? `<s>${escape(was)}</s> <span class="muted small">was added</span>`
      : `<s>${escape(was)}</s> → <b>${escape(is)}</b>`;
    return `<li class="${l.outcome === "caught" ? "caught" : "missed"}">${fruit(level)}<span><b>${escape(kindName(e.kind))}</b> <span class="muted small">${levelName(level)}</span><br>` +
      `<span lang="${lang}">${change}</span>` +
      (typed ? ` <span class="muted small">you typed <span lang="${lang}">${typed}</span></span>` : "") + `</span></li>`;
  }).join("") || `<li class="muted">No typos played.</li>`;
  show("results");
  SST.fx.play("results", { el: $("percent"), percent: s.percent });
}

function exportResults() {
  const clips = playedClips().map(({ clip: c, number, lines }) => ({
    number, file: c.file, start: c.start, end: c.end, playedTo: Math.min(c.reached, c.end), skipped: c.skipped,
    lines: lines.map((l) => ({
      line: l.index, start: l.start, end: l.end, original: l.original, shown: l.shown,
      typo: l.edit ? { kind: l.edit.kind, difficulty: l.edit.difficulty, note: l.edit.note, start: l.edit.start, end: l.edit.end, replacement: l.edit.replacement } : null,
      outcome: l.edit ? l.outcome || "missed" : "false-alarm", rare: !!l.rare, reaction: l.reaction ?? null, fixed: l.fixed ?? null, attempts: l.attempts || [],
    })),
  }));
  const data = { app: "snap-sub-trainer prototype", date: new Date().toISOString(), seed: state.session.seed, level: { value: state.settings.target, name: levelName(state.settings.target) }, settings: state.settings, summary: sessionStats(), events: state.events, clips };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = `session-${state.session.seed}.results.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
