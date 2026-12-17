// The samples, levels and results: a new player taps a sample card and plays at once, with
// YouTube's player (a stand-in here), then sees a results screen of pictures, not points.
const { test, expect } = require("@playwright/test");
const { open, advance } = require("./helpers");

// Let the test move the stand-in YouTube clock with the usual advance() helper.
const useYouTubeClock = (page) => page.evaluate(() => { window.__advance = (dt) => __yt.advance(dt); });

test("a sample card starts a game on YouTube that follows YouTube's own pause and play", async ({ page }) => {
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await expect(page.locator(".sample")).toHaveCount(4);
  // The chosen level is remembered and colors the page.
  await page.click('.level[data-level="4"]');
  await page.reload();
  await expect(page.locator('input[name="level"][value="4"]')).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.dataset.level)).toBe("4");

  await page.locator(".sample").first().click();
  await page.waitForFunction(() => state.mode === "playing" && window.__yt);
  await useYouTubeClock(page);
  expect(await page.evaluate(() => [player === youtube.player, __yt.video, state.settings.target])).toEqual([true, "09ekhgWLF84", 4]);
  await expect(page.locator("#youtubeBox")).toBeVisible();
  await expect(page.locator("#clipDots i")).toHaveCount(2);
  // No score and no file name on the play screen.
  await expect(page.locator("#play")).not.toContainText(/score|\.srt/i);

  // Tapping YouTube's video pauses it, and the game stops on that line.
  await advance(page, "state.shown && state.shown.edit");
  await page.evaluate(() => __yt.tapVideo());
  await page.waitForFunction(() => state.mode === "stopped");
  await page.evaluate(() => { sub.textContent = state.shown.original; submitEdit(); });
  expect(await page.evaluate(() => state.events.map((e) => e.type))).toEqual(["catch", "fix"]);
  // ...and tapping it again resumes.
  await page.evaluate(() => __yt.tapVideo());
  await page.waitForFunction(() => state.mode === "playing");

  await page.click("#quit");
  await expect(page.locator("#results")).toBeVisible();
  await expect(page.locator("#percent")).toHaveText(/^\d+%$/);
  await expect(page.locator("#levelName")).toHaveText("Cherry");
  await expect(page.locator("#tally i.caught")).toHaveCount(1);
  await expect(page.locator("#clipReports li.caught")).toHaveCount(1);
  await expect(page.locator("#results")).not.toContainText(/score|points/i);
  expect(await page.evaluate(() => sessionStats().seconds)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("if the browser blocks playing, the game waits for a tap on ▶", async ({ page }) => {
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await page.evaluate(() => { window.__ytBlockPlay = true; });
  await page.locator(".sample").nth(1).click();
  await page.waitForFunction(() => state.mode === "stopped", null, { timeout: 5000 });
  await expect(page.locator("#playPause")).toHaveClass(/invite/);
  await page.evaluate(() => { window.__ytBlockPlay = false; });
  await page.click("#playPause");
  await page.waitForFunction(() => state.mode === "playing" && __yt.getPlayerState() === 1);
  // Waiting for the tap was not an idle stop.
  expect(await page.evaluate(() => state.events.filter((e) => e.type === "idle-stop").length)).toBe(0);
  expect(errors).toEqual([]);
});

test("without a connection, the samples say so", async ({ page }) => {
  await open(page, { youtube: false });
  await page.locator(".sample").first().click();
  await expect(page.locator("#sampleNote")).toHaveText(/internet connection/);
  await expect(page.locator("#setup")).toBeVisible();
});

test("a video that can't be embedded goes back to setup with a note", async ({ page }) => {
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await page.locator(".sample").first().click();
  await page.waitForFunction(() => state.mode === "playing" && window.__yt);
  await page.evaluate(() => __yt.fail(150));
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("#sampleNote")).toHaveText(/only be watched on YouTube/);
  expect(errors).toEqual([]);
});
