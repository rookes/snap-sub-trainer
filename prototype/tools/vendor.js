// Copies the browser libraries the prototype uses from node_modules into prototype/vendor/,
// so the app works offline and on GitHub Pages without a CDN. Run with `npm run vendor`
// after installing or upgrading them.
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const out = path.join(root, "prototype", "vendor");
fs.mkdirSync(out, { recursive: true });

const files = [
  // [package, file inside the package, name in vendor/]
  ["mediabunny", "dist/bundles/mediabunny.min.cjs", "mediabunny.min.js"],
  ["mediabunny", "LICENSE", "mediabunny.LICENSE.txt"],
  ["perfect-freehand", "dist/esm/index.mjs", "perfect-freehand.mjs"],
  ["perfect-freehand", "LICENSE", "perfect-freehand.LICENSE.txt"],
];

for (const [pkg, file, name] of files) {
  const from = path.join(root, "node_modules", pkg, file);
  const fallback = path.join(root, "node_modules", pkg, file.replace(/LICENSE$/, "LICENSE.md"));
  const source = fs.existsSync(from) ? from : fallback;
  fs.copyFileSync(source, path.join(out, name));
  const { version } = require(path.join(root, "node_modules", pkg, "package.json"));
  console.log(`${pkg} ${version} -> vendor/${name}`);
}
