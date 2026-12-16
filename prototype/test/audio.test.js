// Tests for choosing an audio track. Most cases are ported from cantocaptions-ai's
// tests/test_audio_track_select.py, so both tools agree on the same files.
const test = require("node:test");
const assert = require("node:assert/strict");
const SST = require("../load.js");

const { selectAudioTrack, describeTrack } = SST.audio;
const track = (language, name) => ({ language, name });

test("prefers an explicit Cantonese language tag", () => {
  assert.equal(selectAudioTrack([track("eng"), track("yue"), track("jpn")], "yue"), 1);
});

test("prefers a Cantonese title even without a language tag", () => {
  assert.equal(selectAudioTrack([track("und", "Japanese"), track("und", "Cantonese Dub")], "yue"), 1);
});

test("falls back to the first Chinese track when there is no Cantonese one", () => {
  assert.equal(selectAudioTrack([track("eng"), track("jpn"), track("zh"), track("cmn")], "yue"), 2);
});

test("recognizes Chinese language variants and titles", () => {
  assert.equal(selectAudioTrack([track("eng"), track("zh-HK")], "yue"), 1);
  assert.equal(selectAudioTrack([track("eng"), track("und", "國語")], "yue"), 1);
  assert.equal(selectAudioTrack([track("eng"), track("chi")], "yue"), 1);
});

test("Cantonese beats other Chinese tracks even when it comes later", () => {
  assert.equal(selectAudioTrack([track("cmn"), track("eng"), track("yue")], "yue"), 2);
});

test("uses the first track when there is no Chinese audio", () => {
  assert.equal(selectAudioTrack([track("eng"), track("jpn"), track("kor")], "yue"), 0);
});

test("Mandarin prefers an explicit Mandarin track, then any Chinese one", () => {
  assert.equal(selectAudioTrack([track("yue"), track("eng"), track("cmn")], "zh"), 2);
  assert.equal(selectAudioTrack([track("eng"), track("yue")], "zh"), 1);
});

test("other languages match three-letter codes", () => {
  const tracks = [track("chi"), track("jpn"), track("eng")];
  assert.equal(selectAudioTrack(tracks, "en"), 2);
  assert.equal(selectAudioTrack(tracks, "ja"), 1);
  assert.equal(selectAudioTrack([track("eng"), track("ger")], "de"), 1);
});

test("other languages match the language name in the title", () => {
  assert.equal(selectAudioTrack([track("und", "Commentary"), track("und", "English 5.1")], "en"), 1);
});

test("with no match, the first track is used", () => {
  assert.equal(selectAudioTrack([track("yue"), track("jpn")], "en"), 0);
  assert.equal(selectAudioTrack([], "yue"), 0);
});

test("missing tags do not break the choice", () => {
  assert.equal(selectAudioTrack([{}, { name: null, language: undefined }, track("YUE")], "yue"), 2);
});

test("labels tracks for the track menu", () => {
  assert.equal(describeTrack({ language: "yue", name: "粵語", codec: "aac" }, 1), "2: 粵語 (yue, aac)");
  assert.equal(describeTrack({ language: "jpn", name: null, codec: "opus" }, 0), "1: Japanese (jpn, opus)");
  assert.equal(describeTrack({ language: "und", name: null, codec: null }, 2), "3: Untitled");
});
