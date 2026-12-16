// The theme's effects: brush strokes, the seal and sounds for game events, and the Effects and
// volume settings that turn them down or off.
const { test, expect } = require("@playwright/test");
const { sample, open, useTestClock, advance } = require("./helpers");

// Start a subtitles-only session and stop on the first line with a typo.
async function stopOnTypo(page) {
  const errors = await open(page);
  await page.setInputFiles("#files", sample);
  await expect(page.locator("#start")).toBeEnabled();
  await useTestClock(page);
  await page.evaluate(() => startSession({ ...readSettings(), pack: "generic", clips: 1, minSeconds: 12, maxSeconds: 12,
    typoRate: 0.5, target: null, kinds: null, seed: 11, allowJump: true, autoNext: false }));
  await page.waitForFunction(() => state.mode === "playing" && SST.fx.events);
  await advance(page, "state.shown && state.shown.edit");
  await page.evaluate(() => stop());
  return errors;
}

const fixLine = (page) => page.evaluate(() => { sub.textContent = state.shown.original; submitEdit(); });
const lastEvents = (page, n) => page.evaluate((n) => SST.fx.log.slice(-n), n);
const strokes = (page) => page.locator("#stage .subtitle > .ink-stroke");

test("a catch draws a stroke and a seal, and plays sounds", async ({ page }) => {
  const errors = await stopOnTypo(page);
  await fixLine(page);
  expect(await lastEvents(page, 2)).toEqual([
    { event: "catch", effects: "full", sounds: ["swish", "catch"] },
    { event: "fix", effects: "full", sounds: ["fix"] },
  ]);
  await expect(strokes(page)).toHaveCount(2); // the sweep and the fix's flick
  await expect(page.locator("#stage .subtitle")).toHaveClass(/inked/);
  const points = await page.evaluate(() => state.events.find((e) => e.type === "catch").points);
  await expect(page.locator("#stage .ink-seal")).toHaveText(`+${points}`);
  // The strip marks the caught line with a brush mark drawn by the theme.
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--mark-caught"))).toContain("data:image/svg+xml");

  // Resuming clears the strokes.
  await page.evaluate(() => resume());
  await advance(page, "!document.querySelector('#stage .ink-stroke')", 5);
  await expect(page.locator("#stage .subtitle")).not.toHaveClass(/inked/);
  expect(errors).toEqual([]);
});

test("a wrong spot gets a dab that fades away", async ({ page }) => {
  const errors = await stopOnTypo(page);
  const z = await page.evaluate(() => SST.edits.hitZone(state.shown.edit, Array.from(state.shown.shown).length));
  const wrong = z.from > 0 ? 0 : z.to;
  await page.evaluate((i) => { selectChar(i); submitEdit(); }, wrong);
  expect((await lastEvents(page, 1))[0]).toEqual({ event: "wrong-spot", effects: "full", sounds: ["wrong"] });
  await expect(strokes(page)).toHaveCount(1);
  await expect(strokes(page)).toHaveCount(0, { timeout: 3000 });
  expect(errors).toEqual([]);
});

test("Effects Off draws nothing; volume 0 is silent; both are remembered", async ({ page }) => {
  await open(page);
  await page.selectOption("#effects", "off");
  await page.locator("#volume").fill("0");
  await page.reload();
  await expect(page.locator("#effects")).toHaveValue("off");
  await expect(page.locator("#volume")).toHaveValue("0");
  await expect(page.locator(".intro h1 > .ink-stroke")).toHaveCount(0);

  const errors = await stopOnTypo(page);
  await fixLine(page);
  expect(await lastEvents(page, 2)).toEqual([
    { event: "catch", effects: "off", sounds: [] },
    { event: "fix", effects: "off", sounds: [] },
  ]);
  await expect(page.locator("#stage .ink-stroke, #stage .ink-seal")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the device's reduced-motion setting keeps strokes but stills them", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = await stopOnTypo(page);
  await fixLine(page);
  expect((await lastEvents(page, 2))[0].effects).toBe("reduced");
  await expect(strokes(page)).toHaveCount(2);
  // Nothing moves: the only animations are fades.
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => {
    const frames = a.effect.getKeyframes();
    return frames.some((f) => f.transform || f.clipPath);
  }).length);
  expect(moving).toBe(0);
  expect(errors).toEqual([]);
});
