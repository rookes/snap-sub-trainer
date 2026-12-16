// Loads the prototype's scripts into Node, in the same order index.html lists them, so tests
// and tools run exactly the code the page runs. Pack data that has not been built is skipped.
const fs = require("node:fs");
const path = require("node:path");

const here = __dirname;
const html = fs.readFileSync(path.join(here, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((src) => !/^(vendor|ui)\//.test(src) && !/^https?:/.test(src));
for (const src of scripts) {
  const file = path.join(here, src);
  if (fs.existsSync(file) || !src.endsWith("data.js")) require(file);
}

module.exports = globalThis.SST;
