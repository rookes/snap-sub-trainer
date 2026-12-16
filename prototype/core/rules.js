// Typo rules. A rule describes one kind of mistake: where in a line it can happen, when it
// is allowed, what it changes, how often it is chosen and how hard the result is to spot.
// Language packs are mostly a list of rules. See docs/writing-rules.md for a guide.
//
// A rule is a plain object (or a function that receives the helper kit and returns one):
//   id          short name, unique within the pack, e.g. "particle-convention"
//   kind        the player-facing group it belongs to, e.g. "spelling"
//   about       one sentence for people reading the pack
//   where       (line, ctx) -> targets: the places it applies, as { start, end, text }
//   when        optional (target, line, ctx) -> true or false
//   change      (target, line, ctx) -> [{ replacement, note, weight, features }]
//   weight      optional number or (target, change, line, ctx) -> number; default 1
//   difficulty  a number, or a list of parts: numbers or (edit, line, ctx) -> amount
//   note        optional (target, change, line) -> text, shown in results
//   examples    optional { "line": ["what it may become", ...] }, checked by the tests
//   never       optional ["line", ...] it must leave alone, or { "line": ["never this", ...] }
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  const FIELDS = ["id", "kind", "about", "where", "when", "change", "weight", "difficulty", "note", "examples", "never"];
  const registry = new Map(); // pack id -> rules, in the order they were added

  function fail(packId, rule, message) {
    const name = rule && typeof rule.id === "string" ? `Rule "${rule.id}"` : "A rule";
    throw new Error(`${name} in pack "${packId}": ${message}`);
  }

  // Add a rule to a pack. Rules added earlier win when two rules make the same change.
  function add(packId, spec) {
    const rule = typeof spec === "function" ? spec(SST.rulekit) : spec;
    if (!rule || typeof rule !== "object") fail(packId, null, "must be an object, or a function that returns one.");
    for (const key of Object.keys(rule)) {
      if (!FIELDS.includes(key)) fail(packId, rule, `unknown field "${key}". Rule fields are: ${FIELDS.join(", ")}.`);
    }
    if (typeof rule.id !== "string" || !rule.id) fail(packId, rule, `needs an "id", such as "particle-swap".`);
    if (typeof rule.kind !== "string" || !rule.kind) fail(packId, rule, `needs a "kind", such as "spelling".`);
    for (const key of ["where", "change"]) {
      if (typeof rule[key] !== "function") fail(packId, rule, `"${key}" must be a function, or a helper such as R.chars() or R.replace().`);
    }
    if (rule.when != null && typeof rule.when !== "function") fail(packId, rule, `"when" must be a function, such as R.keepsWords().`);
    if (rule.weight != null && typeof rule.weight !== "number" && typeof rule.weight !== "function") fail(packId, rule, `"weight" must be a number or a function.`);
    const parts = rule.difficulty == null ? [2.5] : [].concat(rule.difficulty);
    for (const part of parts) {
      if (typeof part !== "number" && typeof part !== "function") fail(packId, rule, `each "difficulty" part must be a number or a function, such as R.base(3).`);
    }
    if (!registry.has(packId)) registry.set(packId, []);
    const list = registry.get(packId);
    if (list.some((r) => r.id === rule.id)) fail(packId, rule, "has the same id as another rule in this pack.");
    const ready = { ...rule, difficulty: parts.map((p) => (typeof p === "number" ? SST.rulekit.base(p) : p)) };
    list.push(ready);
    return ready;
  }

  const forPack = (packId) => registry.get(packId) || [];

  // Every raw edit one rule suggests for a line.
  function run(rule, line, ctx) {
    const out = [];
    for (const target of rule.where(line, ctx) || []) {
      if (rule.when && !rule.when(target, line, ctx)) continue;
      for (const change of rule.change(target, line, ctx) || []) {
        if (change.replacement == null) continue;
        const ruleWeight = typeof rule.weight === "function" ? rule.weight(target, change, line, ctx) : rule.weight ?? 1;
        out.push({
          start: change.start ?? target.start,
          end: change.end ?? target.end,
          replacement: change.replacement,
          kind: rule.kind,
          rule: rule.id,
          note: rule.note ? rule.note(target, change, line) : change.note || `${target.text || "(gap)"} → ${change.replacement || "(nothing)"}`,
          weight: (change.weight ?? 1) * ruleWeight,
          features: change.features || {},
        });
      }
    }
    return out;
  }

  // The difficulty parts for an edit: the rule's own, then the pack's shared adjustments.
  // Each part gives an amount and a reason, so results can explain every rating.
  function rate(rule, pack, edit, line, ctx) {
    const parts = [];
    for (const part of [...rule.difficulty, ...(pack.adjust || [])]) {
      const value = part(edit, line, ctx);
      if (value == null) continue;
      const amount = typeof value === "number" ? value : value.amount;
      if (amount) parts.push({ why: (typeof value === "object" && value.why) || part.why || "rule", amount });
    }
    return parts;
  }

  // Check a rule against its own examples. Returns a list of problems, empty when all is well.
  function check(pack, rule, ctx) {
    const problems = [];
    const shownFor = (text) => {
      const line = { text, start: 0, end: 3 };
      return SST.engine.candidates(pack, line, ctx, SST.engine.random(1), { rules: [rule] }).map((e) => SST.edits.applyEdit(text, e));
    };
    for (const [input, outputs] of Object.entries(rule.examples || {})) {
      const shown = shownFor(input);
      for (const out of [].concat(outputs)) {
        if (!shown.includes(out)) problems.push(`"${input}" should be able to become "${out}", but the rule offered: ${shown.slice(0, 8).join(" / ") || "nothing"}`);
      }
    }
    const never = rule.never || [];
    const pairs = Array.isArray(never) ? never.map((input) => [input, null]) : Object.entries(never);
    for (const [input, banned] of pairs) {
      const shown = shownFor(input);
      if (banned == null && shown.length) problems.push(`"${input}" should be left alone, but the rule offered: ${shown.slice(0, 8).join(" / ")}`);
      for (const out of banned ? [].concat(banned) : []) if (shown.includes(out)) problems.push(`"${input}" must never become "${out}"`);
    }
    return problems;
  }

  SST.rules = { add, forPack, run, rate, check, FIELDS };
})(globalThis);
