// Phone play and the installable app: layout in both orientations, touch gestures, the app
// manifest, working offline, and an automated accessibility check.
const { test, expect, devices } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { sample, open, useTestClock, advance } = require("./helpers");

async function startSession(page) {
  await page.setInputFiles("#files", sample);
  await useTestClock(page);
  await page.evaluate(() => startSession({ ...readSettings(), pack: "generic", clips: 2, minSeconds: 12, maxSeconds: 12,
    typoRate: 0.5, target: null, kinds: null, seed: 11, allowJump: true, autoNext: false }));
  await page.waitForFunction(() => state.mode === "playing");
}

// Nothing may stick out sideways, and the whole video must be on screen.
async function expectFits(page) {
  const box = await page.evaluate(() => ({ scroll: document.scrollingElement.scrollWidth, width: innerWidth, height: innerHeight,
    stage: $("play").hidden ? null : $("stage").getBoundingClientRect().toJSON() }));
  expect(box.scroll).toBeLessThanOrEqual(box.width);
  if (box.stage) {
    expect(box.stage.right).toBeLessThanOrEqual(box.width + 1);
    expect(box.stage.bottom).toBeLessThanOrEqual(box.height + 1);
  }
}

// A sideways swipe, as raw touch events.
async function swipe(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const point = (p) => [{ x: p.x, y: p.y }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
  for (let i = 1; i <= 5; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point({ x: from.x + ((to.x - from.x) * i) / 5, y: from.y + ((to.y - from.y) * i) / 5 }) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test.describe("on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "phone only");

  test("fits the screen in portrait and landscape", async ({ page }) => {
    const errors = await open(page);
    await expectFits(page);
    await startSession(page);
    await expectFits(page);
    const { width, height } = page.viewportSize();
    await page.setViewportSize({ width: height, height: width });
    await expect(page.locator("body")).toHaveClass(/sideLayout/); // set before the next frame is drawn
    await expectFits(page);
    // In landscape the video fills the height, beside the controls.
    const stage = await page.locator("#stage").boundingBox();
    expect(stage.height).toBeGreaterThan(width * 0.95);
    await expect(page.locator("#playPause")).toBeInViewport();
    expect(errors).toEqual([]);
  });

  test("tap the video to stop and resume; swipe to move between lines", async ({ page }) => {
    const errors = await open(page);
    await startSession(page);
    await advance(page, "clip().lines.indexOf(state.shown) >= 1 && player.time() > state.shown.start + 0.3");
    const stage = await page.locator("#stage").boundingBox();
    const top = { x: stage.x + stage.width / 2, y: stage.y + stage.height * 0.25 };
    await page.touchscreen.tap(top.x, top.y);
    expect(await page.evaluate(() => state.mode)).toBe("stopped");
    const at = await page.evaluate(() => state.stop.line.index);
    await swipe(page, { x: top.x + 100, y: top.y }, { x: top.x - 100, y: top.y });
    await advance(page, "!state.jumping", 20);
    expect(await page.evaluate(() => state.stop.line.index)).toBe(at + 1);
    await swipe(page, { x: top.x - 100, y: top.y }, { x: top.x + 100, y: top.y });
    await advance(page, "!state.jumping", 20);
    expect(await page.evaluate(() => state.stop.line.index)).toBe(at);
    await page.touchscreen.tap(top.x, top.y);
    expect(await page.evaluate(() => state.mode)).toBe("playing");
    // Labels name buttons, not keys.
    await expect(page.locator("#playPause")).toHaveAttribute("aria-label", "Stop");
    await expect(page.locator("#keys")).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test("the app can be installed: its manifest and icons are valid", async ({ page, request }) => {
  await open(page);
  const href = await page.getAttribute('link[rel="manifest"]', "href");
  const manifest = await (await request.get(href)).json();
  expect(manifest).toMatchObject({ name: "Snap Sub Trainer", display: "standalone", start_url: "./" });
  const sizes = manifest.icons.map((i) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
});

test("the app works offline once it has been opened", async ({ page, context }) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // the page is now served by the offline cache
  await context.setOffline(true);
  await page.reload();
  expect(await page.evaluate(() => Object.keys(SST.packs))).toContain("generic");
  expect(await page.evaluate(() => typeof Mediabunny)).toBe("object");
  await page.setInputFiles("#files", sample);
  await expect(page.locator("#start")).toBeEnabled();
  await context.setOffline(false);
});

for (const colorScheme of ["light", "dark"]) {
  test(`no accessibility problems on any screen (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    const scan = async (screen) => [screen, (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)];
    expect(await scan("setup")).toEqual(["setup", []]);
    await startSession(page);
    await advance(page, "state.shown && state.shown.edit");
    await page.evaluate(() => stop());
    expect(await scan("stopped")).toEqual(["stopped", []]);
    // After a catch, with the theme's stroke and seal drawn.
    await page.evaluate(() => { sub.textContent = state.shown.original; submitEdit(); });
    await page.waitForTimeout(500);
    expect(await scan("caught")).toEqual(["caught", []]);
    await page.evaluate(() => showResults());
    await page.waitForTimeout(500);
    expect(await scan("results")).toEqual(["results", []]);
  });
}
