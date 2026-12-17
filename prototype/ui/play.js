// Playing clips: stopping, editing in place, judging edits and jumping between lines.
"use strict";

// ---- Clips ------------------------------------------------------------------------------

const clip = () => state.session.clips[state.clipIndex];
// What a line shows now: the original once its typo has been caught.
const textOf = (line) => (line.outcome === "caught" ? line.original : line.shown);

async function loadClip() {
  const c = clip();
  const track = state.tracks.find((t) => t.name === c.file);
  c.started = true;
  updateDots();
  state.mode = "loading";
  state.stop = null;
  feedback("");
  renderLine(null);
  if (player === youtube.player && !track.youtube) player.pause();
  if (track.youtube) {
    dub.active = false;
    dub.audio.pause();
    video.pause();
    $("youtubeBox").hidden = false;
    try {
      await youtube.load(track.youtube, Math.max(0, c.start - LEAD_IN));
    } catch {
      feedback("YouTube could not be reached.");
      $("blank").hidden = false;
      $("youtubeBox").hidden = true;
      return endClip();
    }
    player = youtube.player;
  } else if (track.video) {
    if (!state.urls.has(track.name)) state.urls.set(track.name, URL.createObjectURL(track.video));
    const url = state.urls.get(track.name);
    if (video.src !== url) {
      video.src = url;
      await new Promise((done) => video.addEventListener("loadedmetadata", done, { once: true }));
    }
    player = videoPlayer;
    await useAudio(track, c);
  } else {
    dub.active = false;
    dub.audio.pause();
    clockPlayer.pause();
    player = clockPlayer;
  }
  video.hidden = !track.video;
  $("youtubeBox").hidden = !track.youtube;
  $("blank").hidden = !!(track.video || track.youtube);
  await player.seek(Math.max(0, c.start - LEAD_IN));
  play();
  prepareNextDub();
  // Browsers may refuse to start a YouTube video without a tap. If so, wait for one on ▶.
  if (track.youtube) {
    setTimeout(() => {
      if (state.mode === "playing" && player === youtube.player && !player.playing()) {
        stop();
        state.stop.acted = true;
      }
    }, 2500);
  }
}

function play() {
  timing(true);
  state.mode = "playing";
  state.stop = null;
  setEditing(false);
  state.shown = undefined; // redraw the line without highlights
  $("answer").hidden = true;
  updateControls();
  player.play();
  requestAnimationFrame(tick);
}

function tick() {
  if (state.mode !== "playing") return;
  credit();
  const t = player.time();
  if (player === videoPlayer) keepDubInStep();
  const c = clip();
  // If a video started before the clip (YouTube can lose a seek made before it first plays),
  // move it to the clip's start. Tried at most once a second.
  if (t < c.start - LEAD_IN - 1 && state.jumping == null && !(performance.now() - (c.reseekAt || 0) < 1000)) {
    c.reseekAt = performance.now();
    player.seek(Math.max(0, c.start - LEAD_IN));
  }
  progress(t);
  renderLine(c.lines.find((l) => t >= l.start && t < l.end) || null);
  updateStrip();
  if (t >= c.end + GRACE + 0.2) return endClip();
  requestAnimationFrame(tick);
}

// Note how far the clip has played. A typo counts as missed once playback has passed its
// line by more than the grace period, whether by playing or by jumping ahead.
function progress(t) {
  const c = clip();
  c.reached = Math.max(c.reached, t);
  for (const line of c.lines) {
    if (line.edit && !line.outcome && c.reached > line.end + GRACE) missLine(line);
  }
}

function missLine(line) {
  line.outcome = "missed";
  record({ type: "miss", kind: line.edit.kind, difficulty: line.edit.difficulty }, line);
  SST.fx.play("miss");
  feedback("Missed a typo.");
}

function endClip() {
  timing(false);
  player.pause();
  state.mode = "between";
  renderLine(null);
  updateControls();
  updateStrip();
  const last = state.clipIndex === state.session.clips.length - 1;
  setIcon($("next"), "arrow", (last ? "See results" : "Next clip") + hint(" (Enter)", ""));
  feedback("Clip finished.");
  SST.fx.play("clip-end");
  if (state.settings.autoNext) setTimeout(() => { if (state.mode === "between") nextClip(); }, 1500);
}

// Close the current clip early. Typos that were on screen or already passed count as missed;
// lines that never played are left out of the results.
function closeClip(skipped) {
  const c = clip();
  if (state.mode === "stopped" && !state.stop.acted) record({ type: "idle-stop" }, state.stop.line);
  timing(false);
  player.pause();
  c.skipped = skipped && c.reached < c.end;
  for (const line of c.lines) if (line.edit && !line.outcome && line.start <= c.reached) missLine(line);
}

function nextClip() {
  state.mode = "closed"; // the finished clip needs no more checks
  if (++state.clipIndex < state.session.clips.length) loadClip();
  else showResults();
}

function skipClip() {
  if (!["playing", "stopped", "between"].includes(state.mode)) return;
  commitPending();
  closeClip(true);
  nextClip();
}

// ---- Stopping and editing in place --------------------------------------------------------

const sub = $("sub");

function renderLine(line, { force = false, answer = null } = {}) {
  if (state.shown === line && !force) return;
  state.shown = line;
  SST.fx.clear(sub);
  sub.textContent = "";
  if (!line) return;
  chars(textOf(line)).forEach((ch, i) => {
    if (ch === "\n") return sub.append("\n");
    const span = document.createElement("span");
    span.className = "ch" + (answer && i >= answer.from && i < answer.to ? " hit" : "");
    span.dataset.i = i;
    span.textContent = ch;
    sub.append(span);
  });
}

function setEditing(on) {
  if (on) {
    try { sub.contentEditable = "plaintext-only"; } catch { sub.contentEditable = "true"; }
  } else {
    sub.contentEditable = "false";
    sub.blur();
  }
  $("stage").classList.toggle("editing", on);
  keypad.editing(on);
  $("stage").classList.toggle("locked", !!(state.stop && state.stop.locked));
}

// The line to check when stopping at time t: the one on screen, or one that just went.
function lineAt(t) {
  const lines = clip().lines;
  return lines.find((l) => t >= l.start && t < l.end) || [...lines].reverse().find((l) => t >= l.end && t - l.end < GRACE) || null;
}

function stop(clickedIndex = null) {
  if (state.mode !== "playing") return;
  credit();
  player.pause();
  const t = player.time();
  const line = clickedIndex != null ? state.shown : lineAt(t);
  state.mode = "stopped";
  state.stop = { line, at: t, acted: false, locked: false, navigated: false };
  focusLine(line);
  if (clickedIndex != null) selectChar(clickedIndex);
}

// Show a line paused and ready to edit.
function focusLine(line) {
  credit(); // time so far belongs to the line that was on screen
  const st = state.stop;
  st.line = line;
  st.locked = !line || line.outcome === "caught";
  renderLine(line, { force: true });
  setEditing(!!line && !st.locked);
  updateControls();
  updateStrip();
  if (!line) feedback("No line on screen.");
  else if (st.locked) feedback("This line is already fixed.");
  else { feedback("Stopped. Find the typo."); firstTip(); }
}

function selectChar(index) {
  const span = sub.querySelector(`[data-i="${index}"]`);
  if (!span) return;
  sub.focus();
  const range = document.createRange();
  range.selectNodeContents(span);
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// The selected characters in the line, as { from, to } positions, or null.
function selectedRange() {
  const sel = getSelection();
  if (!sel.rangeCount || !sub.contains(sel.anchorNode)) return null;
  const r = sel.getRangeAt(0);
  const offset = (node, at) => {
    const upTo = document.createRange();
    upTo.selectNodeContents(sub);
    upTo.setEnd(node, at);
    return chars(upTo.toString()).length;
  };
  return { from: offset(r.startContainer, r.startOffset), to: offset(r.endContainer, r.endOffset) };
}

function submitEdit() {
  const st = state.stop;
  if (state.mode !== "stopped" || !st.line || st.locked) return;
  const line = st.line;
  const edited = sub.textContent;
  if (line.outcome === "missed") {
    st.locked = true;
    renderLine(line, { force: true, answer: line.edit && { from: line.edit.start, to: line.edit.start + chars(line.edit.replacement).length } });
    setEditing(false);
    feedback("Too late: this typo was already missed.");
    SST.fx.play("false-alarm", { el: sub });
    updateControls();
    return showAnswer(line);
  }
  const selected = selectedRange();
  const verdict = judgeEdit({ original: line.original, shown: textOf(line), edit: line.outcome ? null : line.edit }, edited, selected);
  if (verdict.result === "none") {
    // Nothing chosen or changed yet: nudge the line instead of explaining.
    SST.fx.play("nudge", { el: sub });
    return feedback("Choose or change part of the line first.");
  }
  (line.attempts ||= []).push({ text: edited, result: verdict.result });
  st.acted = true;
  if (verdict.result === "catch") {
    // No speed bonus for a line reached by jumping back to it.
    const window = line.end - line.start + GRACE;
    line.outcome = "caught";
    line.reaction = st.navigated || line.replayed ? window : Math.max(0, st.at - line.start);
    line.fixed = verdict.fixed;
    if (verdict.fixed !== null) line.typed = edited;
    const rare = rareFind(line.edit.difficulty, state.settings.target);
    line.rare = rare;
    record({ type: "catch", kind: line.edit.kind, difficulty: line.edit.difficulty, reaction: line.reaction, window, rare }, line);
    let message = rare ? "Rare find!" : "Caught!";
    if (verdict.fixed !== null) {
      record({ type: "fix", correct: verdict.fixed }, line);
      message += verdict.fixed ? " Correct fix." : " The fix wasn't quite right.";
    }
    st.locked = true;
    renderLine(line, { force: true, answer: { from: line.edit.start, to: line.edit.end } });
    setEditing(false);
    SST.fx.play("catch", { el: sub, difficulty: line.edit.difficulty, level: state.settings.target || DEFAULT_LEVEL, rare });
    if (verdict.fixed !== null) SST.fx.play("fix", { el: sub, from: line.edit.start, to: line.edit.end, correct: verdict.fixed });
    feedback(message);
    showAnswer(line);
  } else if (verdict.result === "wrong-spot") {
    record({ type: "wrong-spot" }, line);
    const spot = selected && selected.to > selected.from ? selected : firstDifference(textOf(line), edited);
    renderLine(line, { force: true });
    sub.focus();
    SST.fx.play("wrong-spot", { el: sub, ...spot });
    feedback("That part was right. Try again.");
  } else {
    record({ type: "false-alarm" }, line);
    st.locked = true;
    renderLine(line, { force: true });
    setEditing(false);
    SST.fx.play("false-alarm", { el: sub });
    feedback("This line was already correct.");
  }
  updateControls();
  updateStrip();
}

// Where two versions of a line first differ, as a one-character range.
function firstDifference(a, b) {
  const x = chars(a), y = chars(b);
  let i = 0;
  while (i < x.length - 1 && x[i] === y[i]) i++;
  return { from: i, to: i + 1 };
}

function showAnswer(line) {
  $("answer").hidden = false;
  // Just the change, small: what was shown, struck through, and what it should be.
  const e = line.edit, was = chars(line.shown).slice(e.start, e.start + chars(e.replacement).length).join(""), is = chars(line.original).slice(e.start, e.end).join("");
  $("answer").innerHTML = `<s>${escape(was) || "&nbsp;"}</s> → <b>${escape(is) || "∅"}</b>`;
}

// Esc: undo edits; if there were none, leave the line so Space resumes.
function undoEdits() {
  const line = state.stop && state.stop.line;
  if (!line) return;
  if (sub.textContent !== textOf(line)) {
    renderLine(line, { force: true });
    sub.focus();
  } else {
    sub.blur();
  }
}

// Leaving a line that was changed but not submitted (by playing on, jumping, skipping or
// quitting) submits the change, as if the player had pressed Enter.
function commitPending() {
  const st = state.stop;
  if (state.mode !== "stopped" || !st || !st.line || st.locked) return;
  if (sub.textContent !== textOf(st.line)) submitEdit();
}

function resume() {
  if (state.mode !== "stopped") return;
  commitPending();
  if (!state.stop.acted) record({ type: "idle-stop" }, state.stop.line);
  $("tip").hidden = true;
  feedback("");
  play();
}

// ---- Jumping between lines ----------------------------------------------------------------

function currentIndex() {
  const lines = clip().lines;
  if (state.jumping != null) return state.jumping; // a jump still under way, so key presses add up
  if (state.mode === "stopped" && state.stop.line) return lines.indexOf(state.stop.line);
  const t = player.time();
  const on = lines.findIndex((l) => t >= l.start && t < l.end);
  if (on >= 0) return on;
  const after = lines.findIndex((l) => l.start > t);
  return after < 0 ? lines.length - 0.5 : after - 0.5; // between two lines
}

async function jumpTo(index) {
  if (!state.settings.allowJump || !["playing", "stopped", "between"].includes(state.mode)) return;
  const lines = clip().lines;
  const line = lines[Math.max(0, Math.min(lines.length - 1, index))];
  if (state.mode === "between") state.stop = { acted: true };
  commitPending();
  credit();
  const wasPlaying = state.mode === "playing";
  // Lines played before and now seen again earn no speed bonus.
  for (const l of lines) if (l.start >= line.start && l.start < clip().reached) l.replayed = true;
  state.jumping = lines.indexOf(line);
  await player.seek(line.start + 0.02);
  if (state.jumping !== lines.indexOf(line)) return; // a later jump replaced this one
  state.jumping = null;
  progress(line.start + 0.02);
  if (wasPlaying) {
    state.shown = undefined;
    return;
  }
  state.mode = "stopped";
  state.stop.navigated = true;
  focusLine(line);
}

const prevLine = () => jumpTo(Math.ceil(currentIndex()) - 1);
const nextLine = () => jumpTo(Math.floor(currentIndex()) + 1);

function updateStrip() {
  if (!state.settings.allowJump || !state.session) return;
  const c = clip();
  const cur = state.mode === "stopped" && state.stop.line ? state.stop.line : state.shown;
  const html = c.lines.map((l, i) => {
    const cls = [l === cur ? "current" : "", l.start > c.reached ? "unreached" : "", l.outcome || ""].join(" ");
    return `<button class="${cls}" data-line="${i}" aria-label="Line ${i + 1}${l.outcome ? ", " + l.outcome : ""}"></button>`;
  }).join("");
  if ($("strip").innerHTML !== html) $("strip").innerHTML = html;
}
