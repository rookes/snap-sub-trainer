// Shared steps for the browser tests.
const path = require("node:path");

const media = (name) => path.join(__dirname, "media", name);
const sample = path.join(__dirname, "..", "sample", "sample.srt");

// Open the app and collect page errors, so each test can check there were none.
async function open(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("index.html");
  return errors;
}

// Replace the subtitle-only clock with one the test moves by hand, so play is fast and exact.
async function useTestClock(page) {
  await page.evaluate(() => {
    let base = 0, running = false;
    clockPlayer.time = () => base;
    clockPlayer.play = () => { running = true; };
    clockPlayer.pause = () => { running = false; };
    clockPlayer.seek = (t) => { base = t; return Promise.resolve(); };
    window.__advance = (dt) => { if (running) base += dt; };
  });
}

// Move the test clock in 0.1 s steps until `until` (a page expression) is true.
async function advance(page, until, limit = 600) {
  const ok = await page.evaluate(([until, limit]) => {
    const check = new Function("return (" + until + ")");
    for (let i = 0; i < limit; i++) {
      if (check()) return true;
      __advance(0.1);
      tick();
    }
    return check();
  }, [until, limit]);
  if (!ok) throw new Error("timed out waiting for " + until);
}

module.exports = { media, sample, open, useTestClock, advance };
