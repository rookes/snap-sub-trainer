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
  await expect(page.locator("#stage .ink-seal")).toHaveText("✓");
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
  await page.click("#more summary");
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

test("a typo well above the level is a rare find, with its own stroke and sound", async ({ page }) => {
  const errors = await stopOnTypo(page);
  // Play at Mango (level 1) and make this typo a hard one.
  await page.evaluate(() => { state.settings.target = 1; useLevel(1); state.shown.edit.difficulty = 3.5; });
  await fixLine(page);
  expect((await lastEvents(page, 2))[0]).toEqual({ event: "catch", effects: "full", sounds: ["swish", "rare"] });
  expect(await page.evaluate(() => state.events.find((e) => e.type === "catch").rare)).toBe(true);
  await expect(page.locator("#stage .ink-spot.rare .ink-seal")).toHaveText("★");
  await expect(strokes(page)).toHaveCount(4); // sweep, cross-stroke, spatter and the fix's flick
  // The sweep takes the next level's color (Persimmon), crossed by the level's own (Mango).
  const fills = await page.evaluate(() => [...document.querySelectorAll("#stage .ink-stroke path")].slice(0, 2).map((p) => getComputedStyle(p).fill));
  expect(fills).toEqual([await color(page, "var(--ink-level-2)"), await color(page, "var(--ink-level-1)")]);
  expect(errors).toEqual([]);
});

// A CSS color as the browser computes it.
const color = (page, css) => page.evaluate((css) => { const d = document.createElement("i"); d.style.color = css; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }, css);

test("at Plum, the hardest level, a rare find is gold with a passing shine", async ({ page }) => {
  const errors = await stopOnTypo(page);
  await page.evaluate(() => { state.settings.target = 5; useLevel(5); state.shown.edit.difficulty = 5; });
  await fixLine(page);
  expect(await page.evaluate(() => state.events.find((e) => e.type === "catch").rare)).toBe(true);
  const sweep = page.locator("#stage .subtitle > .ink-stroke").first();
  expect(await sweep.locator("path").getAttribute("fill")).toMatch(/^url\(#/);
  await expect(sweep.locator("linearGradient animateTransform")).toHaveCount(1);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("#stage .ink-spot.rare .ink-seal")).backgroundColor)).toBe(await color(page, "var(--ink-gold)"));
  expect(errors).toEqual([]);
});

test("strokes follow the line when it changes size, such as in fullscreen", async ({ page }) => {
  const errors = await stopOnTypo(page);
  await fixLine(page);
  await page.waitForTimeout(600); // let the strokes finish drawing
  const box = () => page.evaluate(() => {
    const s = document.querySelector("#stage .subtitle > .ink-stroke").getBoundingClientRect(), t = document.querySelector("#sub .ch.hit").getBoundingClientRect();
    return { stroke: s.width, text: t.width, sounds: SST.fx.log.length };
  });
  const before = await box();
  await page.evaluate(() => { $("stage").style.setProperty("--sub-size", "6"); });
  await expect.poll(async () => (await box()).stroke).toBeGreaterThan(before.stroke * 1.3);
  const after = await box();
  expect(after.stroke / after.text).toBeCloseTo(before.stroke / before.text, 0);
  await expect(strokes(page)).toHaveCount(2); // redrawn, not added to
  expect(after.sounds).toBe(before.sounds); // and quietly
  expect(errors).toEqual([]);
});
