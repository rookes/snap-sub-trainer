// Audio track choice: the app reads a video's tracks, picks the one in the pack's language
// (Cantonese here) and plays it in step with the muted video.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const { media, open } = require("./helpers");

const SRT = "1\n00:00:01,000 --> 00:00:04,000\n第一句\n\n2\n00:00:04,500 --> 00:00:08,000\n第二句\n\n3\n00:00:08,500 --> 00:00:12,000\n第三句\n\n4\n00:00:12,500 --> 00:00:16,000\n第四句\n\n5\n00:00:16,500 --> 00:00:20,000\n第五句\n\n6\n00:00:20,500 --> 00:00:26,000\n第六句\n";

// The main frequency of an audio URL, from zero crossings of its first channel.
const frequencyOf = (page, url) => page.evaluate(async (url) => {
  const buf = await (await fetch(url)).arrayBuffer();
  const audio = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(buf);
  const data = audio.getChannelData(0);
  let crossings = 0;
  for (let i = 1; i < data.length; i++) if ((data[i - 1] < 0) !== (data[i] < 0)) crossings++;
  return Math.round(crossings / 2 / audio.duration);
}, url);

async function addFiles(page, video) {
  await page.setInputFiles("#files", [
    { name: video, mimeType: video.endsWith(".mkv") ? "video/x-matroska" : "video/mp4", buffer: fs.readFileSync(media(video)) },
    { name: "episode subs.srt", mimeType: "text/plain", buffer: Buffer.from(SRT) },
  ]);
  await page.waitForFunction((v) => audioInfo.get(v) && audioInfo.get(v).status !== "reading", video);
}

test("picks the Cantonese track and the setting can override it", async ({ page }) => {
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await addFiles(page, "dual.mkv");
  const info = await page.evaluate(() => audioInfo.get("dual.mkv"));
  expect(info.tracks.map((t) => t.language)).toEqual(["jpn", "yue"]);
  expect(await page.evaluate(() => audioChoice(picked.get("dual.mkv")).index)).toBe(1);
  await expect(page.locator("#fileList")).toContainText("(auto)");

  await page.click("#more summary"); // the setting is under More settings
  await page.selectOption("#audioLanguage", "");
  expect(await page.evaluate(() => audioChoice(picked.get("dual.mkv")))).toBeNull();
  await page.selectOption("#audioLanguage", "ja");
  expect(await page.evaluate(() => audioChoice(picked.get("dual.mkv")).index)).toBe(0);

  // Each copied track holds its own tone: Japanese 440 Hz, Cantonese 880 Hz.
  for (const [i, hz] of [[0, 440], [1, 880]]) {
    const url = await page.evaluate((i) => copyAudio(picked.get("dual.mkv"), i, { from: 5, to: 15 }), i);
    expect(Math.abs((await frequencyOf(page, url)) - hz)).toBeLessThan(10);
  }
  expect(errors).toEqual([]);
});

test("the chosen track plays in step with the video through stop, jump and resume", async ({ page }) => {
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await addFiles(page, "dual.mp4");
  await page.evaluate(() => startSession({ ...readSettings(), clips: 2, minSeconds: 10, maxSeconds: 10, typoRate: 0, seed: 3 }));
  await page.waitForFunction(() => state.mode === "playing" && dub.active, null, { timeout: 20_000 });
  expect(await page.evaluate(() => $("video").muted)).toBe(true);
  expect(Math.abs((await frequencyOf(page, await page.evaluate(() => dub.audio.src))) - 880)).toBeLessThan(10);

  const drift = () => page.evaluate(() => Math.abs(dub.audio.currentTime - ($("video").currentTime - dub.offset)));
  await page.waitForTimeout(2000);
  expect(await drift()).toBeLessThan(0.2);
  await page.evaluate(() => stop());
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => [$("video").paused, dub.audio.paused])).toEqual([true, true]);
  await page.evaluate(() => jumpTo(0));
  expect(await drift()).toBeLessThan(0.2);
  await page.evaluate(() => resume());
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => [$("video").paused, dub.audio.paused])).toEqual([false, false]);
  expect(await drift()).toBeLessThan(0.2);
  expect(errors).toEqual([]);
});
