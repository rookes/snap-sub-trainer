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

  await page.evaluate(() => { $("seed").value = "1"; }); // the same typos every run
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

test("the first video starts at the clip, even if YouTube loses the first seek", async ({ page }) => {
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await page.evaluate(() => { window.__ytLoseFirstSeek = true; });
  await page.locator(".sample").first().click();
  await page.waitForFunction(() => state.mode === "playing" && window.__yt);
  const { t, start } = await page.evaluate(() => ({ t: player.time(), start: clip().start - LEAD_IN }));
  expect(t).toBeGreaterThan(start - 1);
  expect(t).toBeLessThan(start + 1);
  // Even if it does start too early, the game moves it to the clip.
  await page.evaluate(() => { __yt.t = 0; tick(); });
  await expect.poll(() => page.evaluate(() => player.time())).toBeGreaterThan(start - 1);
  expect(errors).toEqual([]);
});

test("clicking the video stops the game and leaves the keyboard with it", async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, "phones have no physical keyboard");
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await page.locator(".sample").first().click();
  await page.waitForFunction(() => state.mode === "playing" && window.__yt);
  // YouTube's player can't take clicks or the keyboard focus.
  expect(await page.evaluate(() => [getComputedStyle(__yt.frame).pointerEvents, __yt.frame.tabIndex])).toEqual(["none", -1]);
  const box = await page.locator("#stage").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 4);
  await page.waitForFunction(() => state.mode === "stopped");
  expect(await page.evaluate(() => document.activeElement.tagName)).not.toBe("IFRAME");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => state.mode === "playing");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => state.mode === "stopped");
  expect(errors).toEqual([]);
});
