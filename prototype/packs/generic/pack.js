// The generic pack: simple typos that work in any language. They are fairly easy to spot,
// and are the fallback when no language pack fits. Its rules are in packs/generic/rules/.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  SST.packs.define({
    id: "generic",
    name: "Generic (any language)",
    language: null, // unknown: keep each video's default audio track
    kinds: [
      { id: "swap", label: "Wrong character" },
      { id: "omit", label: "Dropped character" },
      { id: "double", label: "Doubled character" },
      { id: "transpose", label: "Swapped neighbors" },
    ],
  });
})(globalThis);
