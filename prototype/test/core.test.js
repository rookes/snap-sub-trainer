// Tests for reading subtitles, edits, sessions and scoring.
const test = require("node:test");
const assert = require("node:assert/strict");
const SST = require("../load.js");

const { parseSubtitles, parseTime, pairFiles } = SST.subtitles;
const { applyEdit, hitZone, isHit, checkFix, isValid, describe } = SST.edits;

test("reads SRT with comma times, styling and multi-line text", () => {
  const srt = "﻿1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>你好</i>\r\n第二行\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,250\r\n{\\an8}拜拜\r\n";
  assert.deepEqual(parseSubtitles(srt), [
    { start: 1.5, end: 3, text: "你好\n第二行" },
    { start: 4, end: 5.25, text: "拜拜" },
  ]);
});

test("reads WebVTT with short times and cue settings", () => {
  const vtt = "WEBVTT\n\nintro\n00:01.000 --> 00:02.500 align:start\n喂\n\n00:00:03.000 --> 00:00:04.000\n得\n";
  assert.deepEqual(parseSubtitles(vtt), [
    { start: 1, end: 2.5, text: "喂" },
    { start: 3, end: 4, text: "得" },
  ]);
  assert.equal(parseTime("1:02:03.5"), 3723.5);
});

test("skips broken or empty lines", () => {
  assert.deepEqual(parseSubtitles("1\n00:00:05,000 --> 00:00:04,000\nbackwards\n\n2\n00:00:06,000 --> 00:00:07,000\n\n"), []);
});

test("suggests videos for subtitles: matching names first, then name order", () => {
  const files = ["ep10.mp4", "ep01.mp4", "EP01.yue.srt", "ep02.mkv", "zz.vtt", "aa.srt", "notes.txt"].map((name) => ({ name }));
  const { videos, pairs } = pairFiles(files);
  assert.deepEqual(videos.map((f) => f.name), ["ep01.mp4", "ep02.mkv", "ep10.mp4"]);
  assert.deepEqual(pairs.map((p) => [p.subtitle.name, p.video && p.video.name]), [
    ["aa.srt", "ep02.mkv"],
    ["EP01.yue.srt", "ep01.mp4"],
    ["zz.vtt", "ep10.mp4"],
  ]);
});

test("pairs a lone subtitle with a lone video whatever their names", () => {
  const { pairs } = pairFiles([{ name: "clip.mp4" }, { name: "my subs.srt" }]);
  assert.equal(pairs[0].video.name, "clip.mp4");
});

test("keeps earlier pairings when more files are added", () => {
  const files = [{ name: "second.vtt" }, { name: "different.srt" }, { name: "my video.mp4" }, { name: "other.mkv" }];
  const kept = new Map([["different.srt", "my video.mp4"], ["second.vtt", ""]]);
  assert.deepEqual(pairFiles(files, kept).pairs.map((p) => [p.subtitle.name, p.video && p.video.name]), [
    ["different.srt", "my video.mp4"],
    ["second.vtt", null],
  ]);
  const onlyOne = new Map([["different.srt", "my video.mp4"]]);
  assert.equal(pairFiles(files, onlyOne).pairs.find((p) => p.subtitle.name === "second.vtt").video.name, "other.mkv");
});

test("leaves extra subtitles without a video", () => {
  const { pairs } = pairFiles([{ name: "a.srt" }, { name: "b.srt" }, { name: "v.mp4" }]);
  assert.deepEqual(pairs.map((p) => p.video && p.video.name), ["v.mp4", null]);
});

test("applies swaps, insertions and omissions, counting rare characters as one", () => {
  const text = "𠻹一路做";
  assert.equal(applyEdit(text, { start: 2, end: 4, replacement: "老祖" }), "𠻹一老祖");
  assert.equal(applyEdit(text, { start: 1, end: 1, replacement: "㗎" }), "𠻹㗎一路做");
  assert.equal(applyEdit(text, { start: 0, end: 1, replacement: "" }), "一路做");
});

test("hit zones cover new characters, or both sides of a gap", () => {
  assert.deepEqual(hitZone({ start: 2, end: 4, replacement: "老祖" }, 4), { from: 2, to: 4 });
  assert.deepEqual(hitZone({ start: 2, end: 2, replacement: "㗎" }, 5), { from: 2, to: 3 });
  assert.deepEqual(hitZone({ start: 2, end: 3, replacement: "" }, 3), { from: 1, to: 3 });
  assert.deepEqual(hitZone({ start: 0, end: 1, replacement: "" }, 3), { from: 0, to: 1 });
  const drop = { start: 2, end: 3, replacement: "" };
  const shown = applyEdit("少少咋", drop);
  assert.equal(isHit(drop, shown, 1), true);
  assert.equal(isHit(drop, shown, 0), false);
});

test("checks fixes and rejects edits that change nothing", () => {
  assert.equal(checkFix("你好 嗎", " 你好  嗎 "), true);
  assert.equal(checkFix("你好嗎", "你好呀"), false);
  assert.equal(isValid("abc", { start: 1, end: 2, replacement: "b" }), false);
  assert.equal(isValid("abc", { start: 2, end: 5, replacement: "" }), false);
  assert.equal(isValid("a", { start: 0, end: 1, replacement: "" }), false);
  assert.equal(describe("少少咋", { start: 2, end: 2, replacement: "㗎" }), "+㗎 before 咋");
});

test("random numbers repeat for the same seed", () => {
  const a = SST.engine.random(42);
  const b = SST.engine.random(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

test("tighten keeps only the characters that change", () => {
  assert.deepEqual(SST.engine.tighten("一路做", { start: 0, end: 3, replacement: "一老祖" }), { start: 1, end: 3, replacement: "老祖" });
  assert.deepEqual(SST.engine.tighten("ab", { start: 0, end: 1, replacement: "aa" }), { start: 1, end: 1, replacement: "a" });
});

test("the generic pack suggests valid edits of every kind with ratings from 1 to 5", () => {
  const pack = SST.packs.generic;
  const cues = parseSubtitles("1\n00:00:01,000 --> 00:00:03,000\nhello there\n\n2\n00:00:04,000 --> 00:00:06,000\ngood night\n");
  const ctx = SST.engine.prepareFile(pack, cues);
  const all = SST.engine.candidates(pack, cues[0], ctx, SST.engine.random(1));
  assert.deepEqual(new Set(all.map((e) => e.kind)), new Set(["swap", "omit", "double", "transpose"]));
  for (const e of all) {
    assert.ok(isValid(cues[0].text, e));
    assert.ok(e.difficulty >= 1 && e.difficulty <= 5);
  }
});

test("picking respects the chosen kinds and leans toward the target difficulty", () => {
  const cands = [
    { kind: "a", difficulty: 1, weight: 1 },
    { kind: "a", difficulty: 5, weight: 1 },
    { kind: "b", difficulty: 5, weight: 1 },
  ];
  const rng = SST.engine.random(3);
  for (let i = 0; i < 20; i++) assert.equal(SST.engine.pick(cands, { kinds: ["b"], rng }).kind, "b");
  let hard = 0;
  for (let i = 0; i < 200; i++) if (SST.engine.pick(cands, { kinds: ["a"], target: 5, rng }).difficulty === 5) hard++;
  assert.ok(hard > 190, `expected mostly hard picks, got ${hard}/200`);
});

test("sessions stay inside the file, repeat with a seed, and follow the typo rate", () => {
  const cues = Array.from({ length: 60 }, (_, i) => ({ start: i * 3, end: i * 3 + 2.5, text: "line number " + i }));
  const files = [{ name: "ep01", cues }];
  const opts = { clips: 4, minSeconds: 20, maxSeconds: 20, typoRate: 0.5, seed: 9 };
  const s = SST.session.buildSession(files, SST.packs.generic, opts);
  assert.equal(s.clips.length, 4);
  for (const clip of s.clips) {
    assert.ok(clip.start >= 0 && clip.end <= cues[59].end);
    assert.ok(clip.end - clip.start >= 20);
    for (const line of clip.lines) assert.equal(line.shown, line.edit ? applyEdit(line.original, line.edit) : line.original);
  }
  assert.deepEqual(SST.session.buildSession(files, SST.packs.generic, opts), s);
  const none = SST.session.buildSession(files, SST.packs.generic, { ...opts, typoRate: 0 });
  assert.ok(none.clips.every((c) => c.lines.every((l) => l.edit === null)));
  const every = SST.session.buildSession(files, SST.packs.generic, { ...opts, typoRate: 1 });
  assert.ok(every.clips.every((c) => c.lines.every((l) => l.edit !== null)));
});

test("a clip near the end of a file grows backwards to full length", () => {
  const cues = Array.from({ length: 10 }, (_, i) => ({ start: i * 3, end: i * 3 + 2, text: "x" }));
  const clip = SST.session.pickClip(cues, 10, () => 0.99);
  assert.equal(clip.to, 9);
  assert.ok(cues[clip.to].end - cues[clip.from].start >= 10);
});

test("scoring follows each rule", () => {
  const { scoreEvent, summarize } = SST.scoring;
  assert.equal(scoreEvent({ type: "catch", difficulty: 3, reaction: 0, window: 2 }), 200);
  assert.equal(scoreEvent({ type: "catch", difficulty: 3, reaction: 1, window: 2 }), 175);
  assert.equal(scoreEvent({ type: "catch", difficulty: 3, reaction: 5, window: 2 }), 150);
  assert.equal(scoreEvent({ type: "fix", correct: true }), 50);
  assert.equal(scoreEvent({ type: "fix", correct: false }), 0);
  assert.equal(scoreEvent({ type: "wrong-spot" }), -30);
  assert.equal(scoreEvent({ type: "false-alarm" }), -20);
  assert.equal(scoreEvent({ type: "idle-stop" }), -10);
  assert.equal(scoreEvent({ type: "miss", difficulty: 1 }), -100);
  assert.equal(scoreEvent({ type: "miss", difficulty: 5 }), -20);

  const summary = summarize([
    { type: "catch", kind: "sound", difficulty: 4, reaction: 1, window: 2 },
    { type: "fix", correct: true },
    { type: "miss", kind: "omit", difficulty: 2 },
    { type: "false-alarm" },
    { type: "idle-stop" },
  ]);
  assert.equal(summary.score, 225 + 50 - 80 - 20 - 10);
  assert.equal(summary.falseAlarms, 1);
  assert.equal(summary.idleStops, 1);
  assert.equal(summary.caught, 1);
  assert.equal(summary.missed, 1);
  assert.equal(summary.fixAccuracy, 1);
  assert.deepEqual(summary.byKind, { sound: { caught: 1, missed: 0 }, omit: { caught: 0, missed: 1 } });
});

test("clip lengths vary within the chosen range", () => {
  const cues = Array.from({ length: 400 }, (_, i) => ({ start: i * 3, end: i * 3 + 2.5, text: "line " + i }));
  const s = SST.session.buildSession([{ name: "ep", cues }], SST.packs.generic, { clips: 12, minSeconds: 15, maxSeconds: 90, typoRate: 0, seed: 2 });
  const lengths = s.clips.map((c) => c.end - c.start);
  for (const len of lengths) assert.ok(len >= 15 && len <= 90 + 3, `length ${len}`);
  assert.ok(Math.max(...lengths) - Math.min(...lengths) > 20, "expected varied lengths");
});

test("finding the changed part of a line", () => {
  const { changedRange } = SST.edits;
  assert.equal(changedRange("一老祖", "一老祖"), null);
  assert.deepEqual(changedRange("我一老祖嘢", "我一路做嘢"), { from: 2, to: 4 });
  assert.deepEqual(changedRange("少少咋", "少少㗎咋"), { from: 2, to: 2 });
  assert.deepEqual(changedRange("佢嚟咗喇", "佢嚟喇"), { from: 2, to: 3 });
});

test("judging in-place edits", () => {
  const { judgeEdit, applyEdit } = SST.edits;
  const make = (original, edit) => ({ original, shown: applyEdit(original, edit), edit });
  const sound = make("我一路做嘢", { start: 2, end: 4, replacement: "老祖" }); // shown 我一老祖嘢
  assert.deepEqual(judgeEdit(sound, "我一路做嘢"), { result: "catch", fixed: true });
  assert.deepEqual(judgeEdit(sound, "我一路祖嘢"), { result: "catch", fixed: false });
  assert.deepEqual(judgeEdit(sound, "我一老祖嘢", { from: 3, to: 4 }), { result: "catch", fixed: null });
  assert.deepEqual(judgeEdit(sound, "我二老祖嘢"), { result: "wrong-spot", fixed: null });
  assert.deepEqual(judgeEdit(sound, "我一老祖嘢", { from: 0, to: 1 }), { result: "wrong-spot", fixed: null });
  assert.deepEqual(judgeEdit(sound, "我一老祖嘢", { from: 0, to: 5 }), { result: "wrong-spot", fixed: null }, "selecting everything is too broad");
  assert.deepEqual(judgeEdit(sound, "我一老祖嘢"), { result: "none", fixed: null });

  const dropped = make("佢嚟咗喇", { start: 3, end: 4, replacement: "" }); // shown 佢嚟咗
  assert.deepEqual(judgeEdit(dropped, "佢嚟咗喇"), { result: "catch", fixed: true });
  assert.deepEqual(judgeEdit(dropped, "佢嚟咗", { from: 2, to: 3 }), { result: "catch", fixed: null });

  const added = make("少少咋", { start: 2, end: 2, replacement: "㗎" }); // shown 少少㗎咋
  assert.deepEqual(judgeEdit(added, "少少咋"), { result: "catch", fixed: true });

  const clean = { original: "好呀", shown: "好呀", edit: null };
  assert.deepEqual(judgeEdit(clean, "好啊"), { result: "false-alarm", fixed: null });
  assert.deepEqual(judgeEdit(clean, "好呀", { from: 0, to: 1 }), { result: "false-alarm", fixed: null });
});
