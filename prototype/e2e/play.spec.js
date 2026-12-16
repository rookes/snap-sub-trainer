// The main play flow, on desktop and on an emulated Android phone: stopping, editing in place,
// scoring, moving between lines, skipping, and a report that covers only what was played.
const { test, expect } = require("@playwright/test");
const { sample, open, useTestClock, advance } = require("./helpers");

// Start a 3-clip, subtitles-only session with the generic pack and a fixed seed.
async function start(page) {
  const errors = await open(page);
  await page.setInputFiles("#files", sample);
  await expect(page.locator("#start")).toBeEnabled();
  await useTestClock(page);
  await page.evaluate(() => startSession({ ...readSettings(), pack: "generic", clips: 3, minSeconds: 12, maxSeconds: 12,
    typoRate: 0.5, target: null, kinds: null, seed: 11, allowJump: true, autoNext: false }));
  await page.waitForFunction(() => state.session && state.mode === "playing");
  return errors;
}

const events = (page) => page.evaluate(() => state.events.map((e) => e.type));
const zone = (page) => page.evaluate(() => SST.edits.hitZone(state.shown.edit, Array.from(state.shown.shown).length));

test("stopping, fixing, wrong spots and false alarms score as designed", async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const errors = await start(page);

  // Tapping a correct character while the clip plays stops it and selects that character.
  await advance(page, "state.mode === 'playing' && state.shown && state.shown.edit");
  const z = await zone(page);
  const wrong = z.from > 0 ? 0 : z.to;
  await press(`#sub [data-i="${wrong}"]`);
  expect(await page.evaluate(() => state.mode)).toBe("stopped");
  expect(await page.evaluate(() => selectedRange())).toEqual({ from: wrong, to: wrong + 1 });

  // Typing the original line and submitting is a catch plus a correct fix.
  const original = await page.evaluate(() => state.shown.original);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(original);
  await press("#submit");
  expect(await events(page)).toEqual(["catch", "fix"]);
  await expect(page.locator("#toast")).toContainText("Caught");
  await press("#playPause");

  // On the next typo line: an edit away from the typo is a wrong spot, and the line stays open.
  await advance(page, "state.mode === 'playing' && state.shown && state.shown.edit && !state.shown.outcome");
  await press("#playPause");
  const z2 = await zone(page);
  const len = await page.evaluate(() => Array.from(state.shown.shown).length);
  await page.click(`#sub [data-i="${z2.from >= 2 ? 0 : len - 1}"]`);
  await press("#submit");
  expect((await events(page)).at(-1)).toBe("wrong-spot");
  expect(await page.evaluate(() => state.stop.locked)).toBe(false);
  // Selecting the typo itself is then a catch.
  await page.click(`#sub [data-i="${z2.from}"]`);
  await press("#submit");
  expect((await events(page)).at(-1)).toBe("catch");
  await press("#playPause");

  // On a clean line, any edit is a false alarm.
  await advance(page, "state.mode === 'playing' && state.shown && !state.shown.edit && clip().lines.indexOf(state.shown) > 0 && player.time() > state.shown.start + 0.3");
  await press("#playPause");
  await page.click('#sub [data-i="0"]');
  await press("#submit");
  expect((await events(page)).at(-1)).toBe("false-alarm");
  expect(errors).toEqual([]);
});

test("line jumps, skipping and the report", async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const errors = await start(page);

  await advance(page, "state.mode === 'playing' && clip().lines.indexOf(state.shown) >= 1 && player.time() > state.shown.start + 0.3");
  await press("#playPause");
  const at = await page.evaluate(() => state.stop.line.index);
  await press("#prevLine");
  await advance(page, "state.mode === 'stopped' && !state.jumping", 20);
  expect(await page.evaluate(() => state.stop.line.index)).toBe(at - 1);

  // Three quick presses move three lines; typos jumped past count as missed.
  for (let i = 0; i < 3; i++) await press("#nextLine");
  await advance(page, "state.mode === 'stopped' && !state.jumping", 20);
  expect(await page.evaluate(() => state.stop.line.index)).toBe(at + 2);

  // Skip the rest of clip 1, confirm, play a little of clip 2, then end the session.
  await press("#playPause");
  await press("#skipClip");
  await advance(page, "state.mode === 'between' || (state.mode === 'playing' && state.clipIndex === 1)");
  if (await page.evaluate(() => state.mode === "between")) await press("#next");
  await advance(page, "state.mode === 'playing' && state.clipIndex === 1 && player.time() > clip().start + 3");
  await expect(page.locator("#clipLabel")).toContainText("2");
  await press("#quit");

  await expect(page.locator("#results")).toBeVisible();
  // Only clips that played appear, and only the part that played.
  const report = await page.evaluate(() => playedClips().map((p) => ({ clip: state.session.clips.indexOf(p.clip),
    last: Math.max(...p.lines.map((l) => l.start)), reached: p.clip.reached })));
  expect(report.map((r) => r.clip)).toEqual([0, 1]);
  for (const r of report) expect(r.last).toBeLessThanOrEqual(r.reached);
  expect(errors).toEqual([]);
});

test("desktop keys: Space stops, arrows move, Enter submits", async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, "phones have no physical keyboard");
  const errors = await start(page);
  await advance(page, "state.mode === 'playing' && clip().lines.indexOf(state.shown) >= 1 && player.time() > state.shown.start + 0.3");
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => state.mode)).toBe("stopped");
  const at = await page.evaluate(() => state.stop.line.index);
  await page.locator("body").focus();
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("ArrowLeft");
  await advance(page, "!state.jumping", 20);
  expect(await page.evaluate(() => state.stop.line.index)).toBe(at - 1);
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => state.mode)).toBe("playing");
  expect(errors).toEqual([]);
});
