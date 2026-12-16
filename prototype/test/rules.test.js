// Tests for the rules system: every pack's rules against their own examples, the helper
// kit, the parser and the lexicon, and the checks that catch badly written rules.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const SST = require("../load.js");

const fixture = require("./fixtures/cantonese-mini.json");
const R = SST.rulekit;
const packs = { cantonese: SST.cantonese.makePack(fixture), generic: SST.packs.generic };

test("every rule in every pack does what its examples say", () => {
  for (const pack of Object.values(packs)) {
    const ctx = SST.engine.prepareFile(pack, []);
    assert.ok(pack.rules.length > 0, pack.id);
    for (const rule of pack.rules) {
      assert.deepEqual(SST.rules.check(pack, rule, ctx), [], `${pack.id}/${rule.id}`);
      assert.ok(pack.kinds.some((k) => k.id === rule.kind), `${rule.id}: unknown kind ${rule.kind}`);
      assert.ok(rule.about, `${rule.id} needs an "about" sentence`);
    }
  }
});

test("index.html loads every rule file, so Node and the browser run the same rules", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  for (const pack of fs.readdirSync(path.join(__dirname, "../packs"))) {
    const dir = path.join(__dirname, "../packs", pack, "rules");
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) assert.ok(html.includes(`packs/${pack}/rules/${file}`), `${pack}/rules/${file} is not listed in index.html`);
  }
});

test("each edit records its rule and the parts of its difficulty", () => {
  const pack = packs.cantonese;
  const ctx = SST.engine.prepareFile(pack, []);
  const all = SST.engine.candidates(pack, { text: "我一路做嘢", start: 0, end: 3 }, ctx, SST.engine.random(1));
  for (const e of all) {
    assert.ok(pack.rules.some((r) => r.id === e.rule));
    const total = e.difficultyParts.reduce((s, p) => s + p.amount, 0);
    assert.equal(e.difficulty, Math.round(Math.min(5, Math.max(1, total)) * 10) / 10);
    for (const p of e.difficultyParts) assert.ok(p.why && typeof p.amount === "number");
  }
});

test("a new rule can be added to a pack in a few lines", () => {
  SST.rules.add("test-pack", (R) => ({
    id: "shout",
    kind: "case",
    about: "Writes a lowercase letter in capitals.",
    where: R.eachChar({ is: (ch) => /[a-z]/.test(ch), at: "clause-start" }),
    change: (t) => [{ replacement: t.text.toUpperCase(), note: "capitalized" }],
    difficulty: [R.base(2), (edit, line) => (line.chars.length > 10 ? 0.5 : 0)],
    examples: { "hi there": ["Hi there"] },
    never: ["HI"],
  }));
  const pack = SST.packs.make({ id: "test-pack", name: "Test", kinds: [{ id: "case", label: "Capitals" }] });
  const ctx = SST.engine.prepareFile(pack, []);
  assert.deepEqual(SST.rules.check(pack, pack.rules[0], ctx), []);
  // A long cue, so the line's reading speed adds nothing to the difficulty.
  const [edit] = SST.engine.candidates(pack, { text: "well, sure", start: 0, end: 30 }, ctx);
  assert.equal(SST.edits.applyEdit("well, sure", edit), "Well, sure");
  assert.equal(edit.rule, "shout");
  assert.equal(edit.difficulty, 2);
});

test("badly written rules fail early with a plain message", () => {
  const ok = { id: "x", kind: "k", where: R.eachChar(), change: R.drop() };
  assert.throws(() => SST.rules.add("bad", { ...ok, wehre: 1 }), /unknown field "wehre"/);
  assert.throws(() => SST.rules.add("bad", { ...ok, id: "" }), /needs an "id"/);
  assert.throws(() => SST.rules.add("bad", { ...ok, where: "everywhere" }), /"where" must be a function/);
  assert.throws(() => SST.rules.add("bad", { ...ok, difficulty: ["hard"] }), /"difficulty" part/);
  SST.rules.add("bad", ok);
  assert.throws(() => SST.rules.add("bad", ok), /same id/);
});

test("a rule whose examples are wrong is reported", () => {
  SST.rules.add("check-pack", { id: "drop", kind: "omit", where: R.eachChar({ is: "a" }), change: R.drop(),
    examples: { "cab": ["cb", "ab"] }, never: ["banana"] });
  const pack = SST.packs.make({ id: "check-pack", name: "Check", kinds: [{ id: "omit", label: "Omit" }] });
  const problems = SST.rules.check(pack, pack.rules[0], SST.engine.prepareFile(pack, []));
  assert.equal(problems.length, 2);
  assert.match(problems[0], /"cab" should be able to become "ab"/);
  assert.match(problems[1], /"banana" should be left alone/);
});

// ---- The kit -----------------------------------------------------------------------------

const lexicon = SST.lexicon.make({
  words: [["食飯", ["sik6 faan6"]], ["屈辱", ["wat1 juk6"]]],
  tags: { verb: "食屈走", particle: "啦喇" },
  readings: { 食: ["sik6"], 蝕: ["sik6"], 飯: ["faan6"] },
  freq: { 食: 468, 蝕: 30, 飯: 212 },
});
const view = (text) => SST.parse.readLine({ text }, { segment: SST.parse.longestMatch(lexicon) }, { lexicon });
const texts = (targets) => targets.map((t) => `${t.start}:${t.text}`);

test("eachChar finds characters by set, tag, position and neighbors", () => {
  const line = view("食飯啦，走啦");
  assert.deepEqual(texts(R.eachChar({ is: "啦" })(line, {})), ["2:啦", "5:啦"]);
  assert.deepEqual(texts(R.eachChar({ is: { tag: "verb" } })(line, {})), ["0:食", "4:走"]);
  assert.deepEqual(texts(R.eachChar({ is: { tag: "particle" }, at: "clause-end" })(line, {})), ["2:啦", "5:啦"]);
  assert.deepEqual(texts(R.eachChar({ is: { han: true, not: { tag: "particle" } }, after: { tag: "verb" } })(line, {})), ["1:飯"]);
  // A neighbor test fails where there is no character: nothing comes before position 0.
  assert.deepEqual(texts(R.eachChar({ after: { not: "x" } })(view("走"), {})), []);
});

test("gaps, text, spans and tokens", () => {
  const line = view("食飯走");
  assert.deepEqual(R.gaps({ after: { tag: "verb" } })(line, {}).map((t) => t.start), [1, 3]);
  assert.deepEqual(R.gaps({ at: "clause-end" })(view("走，食"), {}).map((t) => t.start), [1, 3]);
  assert.deepEqual(texts(R.text(["哈哈"])(view("哈哈哈"), {})), ["0:哈哈", "1:哈哈"]);
  assert.deepEqual(texts(R.spans({ max: 2, every: { not: "，" } })(view("ab，c"), {})), ["0:a", "0:ab", "1:b", "3:c"]);
  assert.deepEqual(texts(R.tokens({ tag: "verb" })(view("食飯，走"), {})), ["3:走"]);
});

test("keepsWords refuses to split a dictionary word", () => {
  // Both 屈 and 走 are verbs, but adding a word after 屈 would split 屈辱.
  const line = view("屈辱走");
  const gaps = R.gaps({ after: { tag: "verb" } })(line, {});
  assert.deepEqual(gaps.map((g) => g.start), [1, 3]);
  assert.deepEqual(gaps.filter((g) => R.keepsWords()(g, line)).map((g) => g.start), [3]);
});

test("change helpers", () => {
  const t = (text, extra = {}) => ({ start: 0, end: 1, text, ...extra });
  assert.deepEqual(R.replace([["係", "系"], ["係", "喺"]])(t("係"), null, {}).map((c) => c.replacement), ["系", "喺"]);
  assert.deepEqual(R.swapWithin("啦喇嘞")(t("喇"), null, {}).map((c) => c.replacement), ["啦", "嘞"]);
  assert.deepEqual(R.insert("咗緊")(t(""), null, {}).map((c) => c.replacement), ["咗", "緊"]);
  assert.deepEqual(R.transpose()(t("a", { after: "b" })), [{ end: 2, replacement: "ba", note: "neighbors swapped" }]);
  assert.deepEqual(R.transpose()(t("a", { after: "a" })), []);
  assert.deepEqual(R.sameSound({ minFreq: 20 })(t("食"), view("食")).map((c) => c.replacement), ["蝕"]);
});

test("difficulty parts explain themselves", () => {
  const line = view("食飯");
  assert.deepEqual(R.ifShownIsWord(0.5, -0.3)({ start: 0, end: 1, replacement: "食" }, line), { why: "still makes a word", amount: 0.5 });
  assert.equal(R.ifShownIsWord(0.5)({ start: 0, end: 2, replacement: "ab" }, line), null);
  assert.deepEqual(R.ifRare(-0.7)({ start: 0, end: 1, replacement: "蝕" }, line), null);
  assert.equal(R.perExtraChar(-0.3)({ start: 0, end: 1, replacement: "abc" }), -0.6);
  assert.equal(R.perExtraChar(-0.3).why, "bigger change");
});

// ---- Parser and lexicon -----------------------------------------------------------------

test("the default parser splits words with the browser's segmenter, in code points", () => {
  const line = SST.parse.readLine({ text: "𠮶個 ok, fine!" }, { language: "en" });
  assert.deepEqual(line.tokens.map((t) => [t.text, t.start, t.end]).filter(([t]) => /[a-z]/.test(t)), [["ok", 3, 5], ["fine", 7, 11]]);
  const fine = line.tokens.find((t) => t.text === "fine");
  assert.ok(fine.tags.has("clause-start") && fine.tags.has("clause-end"));
});

test("longest-match segmenting uses the lexicon and tags each word", () => {
  const line = view("食飯啦，ok");
  assert.deepEqual(line.tokens.map((t) => t.text), ["食飯", "啦", "，", "ok"]);
  assert.ok(line.tokens[1].tags.has("particle") && line.tokens[1].tags.has("clause-end"));
  assert.ok(line.tokens[2].tags.has("punctuation"));
  assert.equal(line.tokenAt(1).text, "食飯");
});

test("the lexicon answers word, tag, frequency and sound questions", () => {
  assert.ok(lexicon.has("食飯") && !lexicon.has("飯食"));
  assert.ok(lexicon.hasTag("食", "verb"));
  assert.deepEqual([...lexicon.withTag("particle")], ["啦", "喇"]);
  assert.equal(lexicon.freq("食飯"), 212);
  assert.deepEqual(lexicon.sameSound("食"), ["蝕"]);
  const full = packs.cantonese.lexicon;
  const near = full.soundsLike([["lou6"], ["zou6"]], { maxDistance: 0.25 });
  assert.ok(near.some((w) => w.term === "老祖"), JSON.stringify(near.slice(0, 5)));
  for (let i = 1; i < near.length; i++) assert.ok(near[i].distance >= near[i - 1].distance);
});

test("the corpus lists the letters used in the loaded subtitles", () => {
  const c = SST.parse.corpus([{ text: "ab, a!" }, { text: "c" }]);
  assert.deepEqual(c.letters, ["a", "b", "c"]);
  assert.equal(c.charCount.get("a"), 2);
});

test("the example rule in docs/writing-rules.md works as written", () => {
  const doc = fs.readFileSync(path.join(__dirname, "../../docs/writing-rules.md"), "utf8");
  const code = doc.match(/```js\r?\n([\s\S]*?)```/)[1].replace('SST.rules.add("cantonese"', 'SST.rules.add("guide-test"');
  new Function("SST", code)(SST);
  const pack = SST.packs.make({ id: "guide-test", name: "Guide", kinds: [{ id: "spelling", label: "Spelling" }], lexicon: packs.cantonese.lexicon });
  const ctx = SST.engine.prepareFile(pack, []);
  assert.equal(pack.rules.length, 1);
  assert.deepEqual(SST.rules.check(pack, pack.rules[0], ctx), []);
});
