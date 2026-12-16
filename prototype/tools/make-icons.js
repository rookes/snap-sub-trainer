// Draws the app icons (PNG, for phones and the install prompt) from icons/icon.svg, using the
// browser Playwright already installs. Run with `node prototype/tools/make-icons.js`.
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

(async () => {
  const dir = path.join(__dirname, "..", "icons");
  const svg = fs.readFileSync(path.join(dir, "icon.svg"), "utf8");
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // "maskable" icons are cropped to a circle or squircle by Android, so they get extra margin.
  for (const [name, size, pad] of [["icon-192.png", 192, 0], ["icon-512.png", 512, 0], ["maskable-512.png", 512, 0.12], ["apple-touch-icon.png", 180, 0]]) {
    await page.setViewportSize({ width: size, height: size });
    const inner = size * (1 - 2 * pad);
    await page.setContent(`<body style="margin:0;background:#1c1b19;display:grid;place-items:center;height:${size}px">
      <div style="width:${inner}px;height:${inner}px">${svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</div></body>`);
    await page.screenshot({ path: path.join(dir, name) });
    console.log("wrote icons/" + name);
  }
  await browser.close();
})();
