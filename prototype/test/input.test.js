// The Cantonese keypad's fallback input method: a Jyutping lookup in the pack's dictionary,
// used when TypeDuck cannot load.
const test = require("node:test");
const assert = require("node:assert/strict");
const SST = require("../load.js");

const fixture = require("./fixtures/cantonese-mini.json");
const pack = SST.cantonese.makePack(fixture);
const lookup = () => SST.cantonese.makeInput(pack.lexicon).dictionaryLookup();
const type = async (engine, keys) => { let r; for (const k of keys) r = await engine.press(k); return r; };

test("typing a reading offers its characters, with or without the tone", async () => {
  const [term, readings] = pack.lexicon.words().next().value;
  const reading = readings[0].join("");
  for (const keys of [reading, reading.replace(/\d/g, "")]) {
    const r = await type(lookup(), keys);
    assert.equal(r.preedit, keys);
    assert.ok(r.candidates.includes(term), `${keys} should offer ${term}`);
  }
});

test("picking, Space, Backspace and reset", async () => {
  const [term, readings] = pack.lexicon.words().next().value;
  const engine = lookup();
  let r = await type(engine, readings[0].join(""));
  const first = r.candidates[0];
  r = await engine.pick(r.candidates.indexOf(term));
  assert.deepEqual([r.commit, r.preedit, r.candidates], [term, "", []]);
  r = await type(engine, readings[0].join(""));
  r = await engine.press("Space");
  assert.equal(r.commit, first);
  r = await type(engine, "ab");
  r = await engine.press("Backspace");
  assert.equal(r.preedit, "a");
  r = await engine.reset();
  assert.equal(r.preedit, "");
});

test("the pack loaded in the page offers the keypad", () => {
  assert.equal(SST.packs.cantonese.input.label, "Jyutping");
  assert.equal(SST.packs.generic.input, undefined);
});

test("candidates page forward and back, and picking uses the page shown", async () => {
  // A made-up dictionary with 70 words read "si1", enough for three pages of 30.
  const terms = Array.from({ length: 70 }, (_, i) => String.fromCodePoint(0x4e00 + i));
  const lexicon = { *words() { for (const t of terms) yield [t, [["si1"]]]; }, freq: () => 1 };
  const engine = SST.cantonese.makeInput(lexicon).dictionaryLookup();
  let r = await type(engine, "si1");
  assert.deepEqual([r.candidates.length, r.more, r.less], [30, true, false]);
  const first = r.candidates[0];
  r = await engine.page(false);
  assert.deepEqual([r.more, r.less], [true, true]);
  const second = r.candidates[0];
  assert.notEqual(second, first);
  r = await engine.page(false);
  assert.deepEqual([r.candidates.length, r.more, r.less], [10, false, true]);
  r = await engine.page(false); // no page after the last
  assert.equal(r.candidates.length, 10);
  r = await engine.page(true);
  assert.equal(r.candidates[0], second);
  r = await engine.pick(0);
  assert.equal(r.commit, second);
  r = await engine.page(true); // nothing typed: no pages either way
  assert.deepEqual([r.candidates, r.more, r.less], [[], false, false]);
});
