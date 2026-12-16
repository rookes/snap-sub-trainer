// Edits: the one shape every typo takes.
//
// An edit replaces the characters from `start` up to (not including) `end` in the original
// line with `replacement`. Positions count whole characters, so rare characters such as 𠻹
// count as one. Inserting uses start === end; dropping uses an empty replacement.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  const chars = (text) => Array.from(text);

  function applyEdit(text, edit) {
    const c = chars(text);
    return c.slice(0, edit.start).join("") + edit.replacement + c.slice(edit.end).join("");
  }

  // The characters of the shown line that count as a correct click: the new characters, or
  // for a dropped character, the characters on either side of the gap.
  function hitZone(edit, shownLength) {
    const added = chars(edit.replacement).length;
    if (added > 0) return { from: edit.start, to: edit.start + added };
    return { from: Math.max(0, edit.start - 1), to: Math.min(shownLength, edit.start + 1) };
  }

  function isHit(edit, shown, index) {
    const zone = hitZone(edit, chars(shown).length);
    return index >= zone.from && index < zone.to;
  }

  // A fix is right when it matches the original line, ignoring spacing differences.
  const normalize = (text) => text.replace(/\s+/g, " ").trim();
  const checkFix = (original, typed) => normalize(original) === normalize(typed);

  // A short "before → after" label, such as "路做 → 老祖" or "+㗎 before 咋".
  function describe(text, edit) {
    const c = chars(text);
    const was = c.slice(edit.start, edit.end).join("");
    if (!was) return `+${edit.replacement} before ${c[edit.start] || "the end"}`;
    if (!edit.replacement) return `−${was}`;
    return `${was} → ${edit.replacement}`;
  }

  // Basic checks every generated edit must pass.
  function isValid(text, edit) {
    const n = chars(text).length;
    return (
      Number.isInteger(edit.start) && Number.isInteger(edit.end) &&
      edit.start >= 0 && edit.end >= edit.start && edit.end <= n &&
      typeof edit.replacement === "string" &&
      applyEdit(text, edit) !== text && applyEdit(text, edit).trim() !== ""
    );
  }

  // The part of `before` that differs from `after`, as { from, to } character positions in
  // `before`, or null when they are the same. A pure insertion gives from === to.
  function changedRange(before, after) {
    const a = chars(before);
    const b = chars(after);
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head++;
    if (head === a.length && head === b.length) return null;
    let tail = 0;
    while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    return { from: head, to: a.length - tail };
  }

  // Judge a finished in-place edit of a shown line.
  //   line:   { original, shown, edit }  edit is null when the line has no unresolved typo
  //   edited: the line's text when the player pressed Enter
  //   marked: { from, to } the characters selected, used when nothing was typed
  // Returns { result, fixed }, where result is "catch", "wrong-spot", "false-alarm" or "none"
  // (nothing marked or changed), and fixed says whether the original was restored (null when
  // nothing was typed).
  function judgeEdit(line, edited, marked = null) {
    const typed = edited !== line.shown;
    let range = typed ? changedRange(line.shown, edited) : marked && marked.to > marked.from ? marked : null;
    if (!range) return { result: "none", fixed: null };
    const length = chars(line.shown).length;
    if (range.from === range.to) range = { from: Math.max(0, range.from - 1), to: Math.min(length, range.to + 1) };
    if (!line.edit) return { result: "false-alarm", fixed: null };
    const fixed = typed ? checkFix(line.original, edited) : null;
    if (fixed) return { result: "catch", fixed };
    // Otherwise the change must overlap the typo and be about as small as it is, so that
    // selecting or retyping the whole line does not count.
    const zone = hitZone(line.edit, length);
    const overlaps = range.from < zone.to && zone.from < range.to;
    const tight = range.to - range.from <= Math.max(3, zone.to - zone.from + 2);
    return overlaps && tight ? { result: "catch", fixed } : { result: "wrong-spot", fixed: null };
  }

  SST.edits = { chars, applyEdit, hitZone, isHit, checkFix, describe, isValid, changedRange, judgeEdit };
})(globalThis);
