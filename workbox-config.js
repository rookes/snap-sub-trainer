// Settings for the offline cache (service worker), built with `npm run pwa`.
// It stores the app's own files, libraries and pack data so the installed app works offline.
// The player's videos and subtitles are never cached: they stay where the player keeps them.
module.exports = {
  globDirectory: "prototype/",
  globPatterns: ["**/*.{html,js,mjs,css,webmanifest,png,svg,wasm,json,data}"],
  globIgnores: ["e2e/**", "test/**", "tools/**", "shots/**", "load.js", "sw.js"],
  swDest: "prototype/sw.js",
  maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
  inlineWorkboxRuntime: true,
  skipWaiting: true,
  clientsClaim: true,
  sourcemap: false,
};
