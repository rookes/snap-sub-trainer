// The on-screen Jyutping keypad: typing a reading offers characters, picking one fixes the
// typo, and the system keyboard stays away while the keypad is open.
const { test, expect } = require("@playwright/test");
const { sample, open, useTestClock, advance } = require("./helpers");

test("fixing a typo with the Jyutping keypad", async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const errors = await open(page);
  await page.setInputFiles("#files", sample);
  await useTestClock(page);
  await page.evaluate(() => startSession({ ...readSettings(), pack: "cantonese", clips: 1, minSeconds: 12, maxSeconds: 12,
    typoRate: 0.5, target: null, kinds: null, seed: 3, allowJump: true, autoNext: false }));
  await page.waitForFunction(() => state.session && state.mode === "playing");

  // Make the clip's first line a known typo: 你 shown as 妳.
  await page.evaluate(() => {
    for (const line of clip().lines) { line.edit = null; line.shown = line.original; }
    const line = clip().lines.find((l) => l.original.includes("你"));
    const at = Array.from(line.original).indexOf("你");
    line.edit = { start: at, end: at + 1, replacement: "妳", kind: "spelling", difficulty: 2, note: "test" };
    line.shown = SST.edits.applyEdit(line.original, line.edit);
    window.__at = at;
  });
  await advance(page, "state.shown && state.shown.edit");
  const at = await page.evaluate(() => __at);
  await press(`#sub [data-i="${at}"]`);
  expect(await page.evaluate(() => state.mode)).toBe("stopped");

  // Phones open the keypad by themselves; desktops offer a button.
  if (!touch) await page.click("#keypadToggle");
  await expect(page.locator("#keypad")).toBeVisible();
  expect(await page.evaluate(() => sub.inputMode)).toBe("none");
  await expect(page.locator("#keypad .preedit")).not.toHaveText("Loading…", { timeout: 20000 });

  // TypeDuck is vendored, so it should be the engine in use, not the fallback lookup.
  expect(await page.evaluate(() => keypad.engineName)).toBe("TypeDuck");
  for (const k of "nei5") await press(`#keypad [data-key="${k}"]`);
  const pick = page.locator("#keypad .cand", { hasText: /^你$/ });
  await expect(pick).toBeVisible();
  await press("#keypad .cand >> text=你");
  await expect(page.locator("#sub")).toHaveText(await page.evaluate(() => state.stop.line.original));
  // Focus never left the subtitle, so the system keyboard had no reason to appear.
  expect(await page.evaluate(() => document.activeElement === sub)).toBe(true);

  await press('#keypad [data-key="Enter"]');
  expect(await page.evaluate(() => state.events.map((e) => e.type))).toEqual(["catch", "fix"]);
  expect(await page.evaluate(() => state.events[1].correct)).toBe(true);
  await expect(page.locator("#keypad")).toBeHidden();
  expect(errors).toEqual([]);
});

test("the keypad pages through candidates both ways", async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const errors = await open(page);
  await page.setInputFiles("#files", sample);
  await useTestClock(page);
  await page.evaluate(() => startSession({ ...readSettings(), pack: "cantonese", clips: 1, minSeconds: 12, maxSeconds: 12,
    typoRate: 0.5, target: null, kinds: null, seed: 3, allowJump: true, autoNext: false }));
  await page.waitForFunction(() => state.session && state.mode === "playing");
  await advance(page, "state.shown");
  await page.evaluate(() => stop());
  if (!touch) await page.click("#keypadToggle");
  await expect(page.locator("#keypad .preedit")).not.toHaveText("Loading…", { timeout: 20000 });

  // "si" has many readings, so there is more than one page.
  for (const k of "si") await press(`#keypad [data-key="${k}"]`);
  const first = () => page.locator("#keypad .cand[data-pick]").first().textContent();
  await expect(page.locator("#keypad .cand.more")).toBeVisible();
  await expect(page.locator("#keypad .cand.less")).toHaveCount(0);
  const page1 = await first();
  await press("#keypad .cand.more");
  await expect(page.locator("#keypad .cand.less")).toBeVisible();
  await expect.poll(first).not.toBe(page1);
  await press("#keypad .cand.less");
  await expect.poll(first).toBe(page1);
  await expect(page.locator("#keypad .cand.less")).toHaveCount(0);
  expect(errors).toEqual([]);
});
