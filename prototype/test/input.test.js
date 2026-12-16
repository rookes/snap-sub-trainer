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
