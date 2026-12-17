// Screenshots of each screen on a phone and a desktop, saved to prototype/shots/ for review.
// Run with `npm run shots`.
const { test, devices } = require("@playwright/test");
const path = require("node:path");
const { sample, open, useTestClock, advance } = require("./helpers");

const out = (name) => path.join(__dirname, "..", "shots", name + ".png");
// Only the screen settings: the browser itself comes from the project.
const screen = ({ viewport, deviceScaleFactor, isMobile, hasTouch, userAgent }) => ({ viewport, deviceScaleFactor, isMobile, hasTouch, userAgent });
const sizes = {
  phone: screen(devices["Pixel 7"]),
  "phone-dark": { ...screen(devices["Pixel 7"]), colorScheme: "dark" },
  landscape: screen(devices["Pixel 7 landscape"]),
  desktop: { viewport: { width: 1280, height: 800 } },
};

for (const [size, options] of Object.entries(sizes)) {
  test.describe(size, () => {
    test.use(options);
    test(`screens (${size})`, async ({ page }) => {
      await open(page);
      await page.setInputFiles("#files", sample);
      await page.screenshot({ path: out(`${size}-1-setup`), fullPage: size !== "landscape" });
      await useTestClock(page);
      await page.evaluate(() => startSession({ ...readSettings(), pack: "generic", clips: 2, minSeconds: 12, maxSeconds: 12, typoRate: 0.5, target: null, kinds: null, seed: 11, allowJump: true, autoNext: false }));
      await page.waitForFunction(() => state.mode === "playing");
      await advance(page, "state.shown && state.shown.edit");
      await page.screenshot({ path: out(`${size}-2-playing`) });
      await page.evaluate(() => stop(2));
      await page.screenshot({ path: out(`${size}-3-editing`) });
      await page.evaluate(() => { sub.textContent = state.shown.original; submitEdit(); });
      await page.waitForTimeout(500); // let the brush stroke finish
      await page.screenshot({ path: out(`${size}-4-caught`) });
      // Play on a while, so the results have several lines, then open the details.
      await page.evaluate(() => resume());
      await advance(page, "state.mode !== 'playing' || player.time() > clip().start + 10", 200);
      await page.evaluate(() => showResults());
      await page.click("#details summary");
      await page.waitForTimeout(500);
      await page.screenshot({ path: out(`${size}-5-results`), fullPage: size !== "landscape" });
    });

    test(`sample and rare find (${size})`, async ({ page }) => {
      await open(page);
      await page.evaluate(() => { $("seed").value = "1"; }); // the same typos every time
      await page.locator(".sample").first().click();
      await page.waitForFunction(() => state.mode === "playing" && window.__yt);
      await page.evaluate(() => { window.__advance = (dt) => __yt.advance(dt); });
      await advance(page, "state.shown && state.shown.edit");
      // On desktop, show Plum (the top level), where a rare find is gold with a passing shine.
      if (size === "desktop") await page.evaluate(() => { state.settings.target = 5; useLevel(5); });
      await page.evaluate(() => { stop(); state.shown.edit.difficulty = 5; sub.textContent = state.shown.original; submitEdit(); });
      await page.waitForTimeout(size === "desktop" ? 1500 : 600); // mid-shine on desktop
      await page.screenshot({ path: out(`${size}-4b-rare`) });
      await page.evaluate(() => showResults());
      await page.waitForTimeout(600);
      await page.screenshot({ path: out(`${size}-5b-sample-results`), fullPage: size !== "landscape" });
    });

    test(`keypad (${size})`, async ({ page }) => {
      await open(page);
      await page.setInputFiles("#files", sample);
      await useTestClock(page);
      await page.evaluate(() => startSession({ ...readSettings(), pack: "cantonese", clips: 1, minSeconds: 12, maxSeconds: 12, typoRate: 0.5, target: null, kinds: null, seed: 3, allowJump: true, autoNext: false }));
      await page.waitForFunction(() => state.mode === "playing");
      await advance(page, "state.shown && state.shown.edit");
      await page.evaluate(() => stop(0));
      if (size === "desktop") await page.click("#keypadToggle");
      await page.waitForFunction(() => $("keypad").querySelector(".preedit") && $("keypad").querySelector(".preedit").textContent !== "Loading…", null, { timeout: 20000 });
      for (const k of "nei") await page.click(`#keypad [data-key="${k}"]`);
      await page.waitForFunction(() => $("keypad").querySelectorAll(".cand").length > 0);
      await page.screenshot({ path: out(`${size}-6-keypad`) });
    });
  });
}

// The theme gallery, finished and frozen part-way through, on a phone and a desktop.
test.describe("gallery", () => {
  for (const [size, options] of Object.entries({ phone: sizes.phone, desktop: { viewport: { width: 1400, height: 900 } } })) {
    test(`gallery (${size})`, async ({ page }) => {
      await page.setViewportSize(options.viewport);
      for (const t of [0, 100, 200, 400]) {
        await page.goto(`gallery.html?t=${t}`);
        await page.waitForSelector("body[data-ready]");
        if (t === 400) await page.screenshot({ path: out(`gallery-${size}`), fullPage: true });
        const stage = page.locator('.board[data-mode="light"] .stage[data-variant="sweep"]');
        await stage.screenshot({ path: out(`gallery-${size}-sweep-${t}ms`) });
      }
    });
  }

  // Frame strips of each game event, as the game draws them, in light and dark.
  for (const event of ["catch", "rare", "wrong-spot", "false-alarm", "results"]) {
    test(`event ${event}`, async ({ page }) => {
      await page.setViewportSize(sizes.phone.viewport);
      for (const t of [0, 100, 200, 400]) {
        await page.goto(`gallery.html?event=${event}&t=${t}`);
        await page.waitForSelector("body[data-ready]");
        for (const mode of ["light", "dark"]) {
          await page.locator(`.board[data-mode="${mode}"] [data-event="${event}"]`).screenshot({ path: out(`event-${event}-${mode}-${t}ms`) });
        }
      }
    });
  }
});
