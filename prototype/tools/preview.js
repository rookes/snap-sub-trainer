// Print sample typos for a subtitle file, so rules can be written and tuned without video.
//
//   node prototype/tools/preview.js <file.srt> [--pack cantonese] [--n 30] [--seed 1]
//        [--target 1-5] [--kind sound] [--rule particle-convention] [--all] [--explain]
//   node prototype/tools/preview.js --list-rules [--pack cantonese]
//
// Each row shows the difficulty, the rule, the original line, the line with the typo and a
// note. --rule tries only the named rules (comma-separated). --all shows every line with a
// few candidates of each kind. --explain adds how each difficulty was worked out.
const fs = require("node:fs");
const SST = require("../load.js");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const usage = "Usage: node prototype/tools/preview.js <file.srt> [--pack cantonese] [--n 30] [--seed 1] [--target 3] [--kind sound] [--rule id] [--all] [--explain]\n" +
  "       node prototype/tools/preview.js --list-rules [--pack cantonese]";
const packId = flag("pack", "cantonese");
const pack = SST.packs[packId];
if (!pack) {
  console.log(`Pack "${packId}" is not available. Build its data first (see README).`);
  process.exit(1);
}

if (args.includes("--list-rules")) {
  console.log(`${pack.name}: ${pack.rules.length} rules, in the order they run\n`);
  for (const rule of pack.rules) console.log(`${rule.id.padEnd(22)} ${rule.kind.padEnd(9)} ${rule.about || ""}`);
  process.exit(0);
}

const file = args.find((a, i) => !a.startsWith("--") && !(args[i - 1] || "").startsWith("--"));
if (!file) {
  console.log(usage);
  process.exit(1);
}
let rules = null;
if (flag("rule")) {
  const ids = flag("rule").split(",");
  rules = pack.rules.filter((r) => ids.includes(r.id));
  const unknown = ids.filter((id) => !rules.some((r) => r.id === id));
  if (unknown.length) {
    console.log(`No rule called ${unknown.join(", ")} in ${pack.name}. Use --list-rules to see them.`);
    process.exit(1);
  }
}

const cues = SST.subtitles.parseSubtitles(fs.readFileSync(file, "utf8"));
const rng = SST.engine.random(Number(flag("seed", 1)));
const target = flag("target") ? Number(flag("target")) : null;
const kinds = flag("kind") ? flag("kind").split(",") : null;
const explain = args.includes("--explain");
const ctx = SST.engine.prepareFile(pack, cues);
const n = Math.min(Number(flag("n", 30)), cues.length);
const start = Math.floor(rng() * Math.max(1, cues.length - n));
const oneLine = (text) => text.replace(/\n/g, " / ");
const sign = (x) => (x >= 0 ? "+" : "") + (Math.round(x * 100) / 100);
const row = (line, edit) => {
  let out = `${edit.difficulty.toFixed(1)}  ${edit.rule.padEnd(20)} ${oneLine(line.text)}  →  ${oneLine(SST.edits.applyEdit(line.text, edit))}   (${SST.edits.describe(line.text, edit)}; ${edit.note})`;
  if (explain) out += "\n      difficulty: " + edit.difficultyParts.map((p) => `${sign(p.amount)} ${p.why}`).join(", ") + `  [weight ${Math.round(edit.weight * 100) / 100}]`;
  return out;
};

const started = Date.now();
const tally = {};
for (const cue of cues.slice(start, start + n)) {
  const all = SST.engine.candidates(pack, cue, ctx, rng, { rules });
  if (args.includes("--all")) {
    console.log(`\n${oneLine(cue.text)}   [${all.length} candidates]`);
    for (const kind of pack.kinds.map((k) => k.id)) {
      const some = all.filter((e) => e.kind === kind).sort((a, b) => b.weight - a.weight).slice(0, 3);
      for (const edit of some) console.log("   " + row(cue, edit));
    }
    continue;
  }
  const edit = SST.engine.pick(all, { kinds, target, rng });
  if (!edit) continue;
  tally[edit.rule] = (tally[edit.rule] || 0) + 1;
  console.log(row(cue, edit));
}
console.log(`\n${n} lines in ${Date.now() - started} ms. Rules used: ${JSON.stringify(tally)}`);
