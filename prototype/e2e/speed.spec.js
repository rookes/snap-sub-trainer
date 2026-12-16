// Speed budget: on a phone-class CPU (4× slower than this machine), building a 10-clip
// session must take under 2 seconds, or the start button feels broken.
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const { sample, open } = require("./helpers");

// A 20-minute subtitle file made by repeating the sample's lines.
function longSubtitles() {
  const cues = fs.readFileSync(sample, "utf8").trim().split(/\r?\n\r?\n/).map((b) => b.split(/\r?\n/).slice(2).join("\n"));
  const stamp = (s) => new Date(s * 1000).toISOString().slice(11, 23).replace(".", ",");
  let out = "";
  for (let i = 0; i < 400; i++) out += `${i + 1}\n${stamp(i * 3)} --> ${stamp(i * 3 + 2.5)}\n${cues[i % cues.length]}\n\n`;
  return out;
}

test("a 10-clip session builds in under 2 s at 4× CPU slowdown", async ({ page }) => {
  const errors = await open(page);
  test.skip(!(await page.evaluate(() => SST.packs.cantonese)), "needs the Cantonese pack data");
  await page.setInputFiles("#files", { name: "long.srt", mimeType: "text/plain", buffer: Buffer.from(longSubtitles()) });
  await expect(page.locator("#start")).toBeEnabled();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const ms = await page.evaluate(() => {
    const settings = { ...readSettings(), pack: "cantonese", clips: 10, minSeconds: 20, maxSeconds: 60, typoRate: 0.25, seed: 7 };
    const t0 = performance.now();
    SST.session.buildSession(state.tracks, SST.packs.cantonese, settings);
    return performance.now() - t0;
  });
  console.log(`session build: ${Math.round(ms)} ms at 4× slowdown`);
  expect(ms).toBeLessThan(2000);
  expect(errors).toEqual([]);
});
