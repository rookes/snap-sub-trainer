// Tests for the Cantonese demo pack. They use a tiny slice of its data, so they run without
// building the full dictionary. The last test uses the full data when it has been built.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const SST = require("../load.js");

const fixture = require("./fixtures/cantonese-mini.json");
const pack = SST.cantonese.makePack(fixture);
const ctx = SST.engine.prepareFile(pack, []);
const line = (text) => ({ text, start: 0, end: 3 });
const candidates = (text) => SST.engine.candidates(pack, line(text), ctx, SST.engine.random(1));

test("splits Jyutping syllables like the proofreader does", () => {
  assert.deepEqual(SST.cantonese.split("gwong2"), ["gw", "ong", "2"]);
  assert.deepEqual(SST.cantonese.split("ngo5"), ["ng", "o", "5"]);
  assert.deepEqual(SST.cantonese.split("m4"), ["", "m", "4"]);
  assert.deepEqual(SST.cantonese.split("ng4"), ["", "ng", "4"]);
});

test("sound distances match cantocaptions-proofread's syllable_cost", () => {
  // Expected values were produced by src/ccp/sound.py with the same confusions table.
  const expected = {
    "lou6 lou5": 0.0875, "zou6 zou2": 0.1, "nei5 lei4": 0.185, "gwong2 gong2": 0.105,
    "sik6 sat6": 0.14, "do1 lo1": 0.21, "hai6 hai2": 0.1, "ngo5 o5": 0.035, "aam1 am1": 0.12,
    "sik6 sing6": 0.16, "jat1 jat1": 0, "m4 ng4": 0.06, "heoi3 heoi5": 0.25, "gon2 gong2": 0.12,
    "sik6 sek6": 0.14, "baak3 baat3": 0.12, "lou5 zou2": 0.4375,
  };
  for (const [pair, cost] of Object.entries(expected)) {
    const [a, b] = pair.split(" ");
    assert.equal(pack.soundCost(a, b), cost, pair);
  }
});

test("every suggestion is a valid edit with a difficulty from 1 to 5", () => {
  for (const text of ["我一路做嘢", "少少咋", "佢嚟咗喇", "你食咗飯未呀？"]) {
    const all = candidates(text);
    assert.ok(all.length > 0, text);
    for (const e of all) {
      assert.ok(SST.edits.isValid(text, e), `${text}: ${JSON.stringify(e)}`);
      assert.ok(e.difficulty >= 1 && e.difficulty <= 5);
      assert.ok(pack.kinds.some((k) => k.id === e.kind));
    }
  }
});

test("一路做 can be misheard as 一老祖, rated as a close sound-alike", () => {
  const found = candidates("我一路做嘢").find((e) => e.kind === "sound" && SST.edits.applyEdit("我一路做嘢", e) === "我一老祖嘢");
  assert.ok(found, "expected 路做 → 老祖");
  assert.deepEqual([found.start, found.end, found.replacement], [2, 4, "老祖"]);
  assert.ok(found.difficulty >= 3, `difficulty ${found.difficulty}`);
});

test("㗎 can be added before 咋 to make 㗎咋", () => {
  assert.ok(candidates("少少咋").some((e) => e.kind === "insert" && e.replacement === "㗎" && e.start === 2));
});

test("final particles can be dropped, and are likelier to be dropped than other characters", () => {
  const omits = candidates("佢嚟咗喇").filter((e) => e.kind === "omit");
  const particle = omits.find((e) => e.start === 3);
  const other = omits.find((e) => e.start === 0);
  assert.ok(particle && other);
  assert.ok(particle.weight > other.weight);
  assert.ok(particle.difficulty > other.difficulty);
});

test("common mix-ups are offered as spelling slips", () => {
  assert.ok(candidates("係咪呀").some((e) => e.kind === "spelling" && e.replacement === "系"));
});

test("insertions never split a dictionary word", () => {
  for (const e of candidates("我一路做嘢").filter((e) => e.kind === "insert")) {
    const c = Array.from("我一路做嘢");
    assert.ok(!fixture.words.some((w) => w.startsWith(c[e.start - 1] + c[e.start] + " ")), JSON.stringify(e));
  }
});

const built = path.join(__dirname, "../packs/cantonese/data.js");
test("with the full data, every sample line gets a typo", { skip: !fs.existsSync(built) && "Cantonese data not built" }, () => {
  const full = SST.packs.cantonese;
  const cues = SST.subtitles.parseSubtitles(fs.readFileSync(path.join(__dirname, "../sample/sample.srt"), "utf8"));
  const fileCtx = SST.engine.prepareFile(full, cues);
  const rng = SST.engine.random(5);
  const kinds = new Set();
  for (const cue of cues) {
    const edit = SST.engine.plantTypo(full, cue, fileCtx, { rng });
    assert.ok(edit && SST.edits.isValid(cue.text, edit), cue.text);
    kinds.add(edit.kind);
  }
  assert.equal(kinds.size, 4, `kinds seen: ${[...kinds]}`);
});
