// The Cantonese pack's input method for the on-screen keyboard: type Jyutping (tones
// optional) and pick characters or words. It runs TypeDuck, the open-source Cantonese input
// method (BSD-3), built as WebAssembly in vendor/typeduck/. If that cannot load, a simpler
// lookup from the pack's own dictionary takes its place.
//
// An input method engine has four async methods, each returning what to show:
//   press(key)      key is a letter, a tone digit 1-6, "Backspace" or "Space"
//   pick(i)         choose candidate i on the page shown
//   page(backward)  show the next page of candidates, or the one before
//   reset()         drop whatever is being typed
// and they return { preedit, candidates: [text], commit, more, less }, where `commit` is text
// to insert now, `more` says a later page exists and `less` an earlier one.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  // ---- TypeDuck (RIME in WebAssembly, run in a worker) ----------------------------------

  function typeduck(base = "vendor/typeduck/") {
    return new Promise((resolve, reject) => {
      let worker;
      try { worker = new Worker(base + "worker.js"); } catch (e) { return reject(e); }
      const waiting = [];
      worker.addEventListener("message", ({ data }) => {
        if (data.type === "listener") {
          if (data.name === "initialized") data.args[0] ? resolve(engine) : reject(new Error("TypeDuck did not start"));
          return;
        }
        const next = waiting.shift();
        if (!next) return;
        data.type === "success" ? next.resolve(data.result) : next.reject(data.error);
      });
      worker.addEventListener("error", (e) => reject(new Error(e.message || "TypeDuck failed to load")));
      // The worker answers messages in order, so replies are matched to calls by position.
      const call = (name, ...args) => new Promise((ok, fail) => {
        waiting.push({ resolve: ok, reject: fail });
        worker.postMessage({ name, args });
      });
      let pageNo = 0; // TypeDuck says if a page is the last, but not if it is the first
      const show = (r) => ({
        preedit: r.isComposing ? r.inputBuffer.before + r.inputBuffer.active + r.inputBuffer.after : "",
        candidates: r.isComposing ? r.candidates.map((c) => c.text) : [],
        commit: r.committed || "",
        more: r.isComposing ? !r.isLastPage : false,
        less: r.isComposing && pageNo > 0,
      });
      // TypeDuck types tones as letters (v, x, q; doubled for tones 4 to 6) and shows them as digits.
      const KEYS = { Backspace: "{BackSpace}", Space: "{space}", Escape: "{Escape}", 1: "v", 2: "x", 3: "q", 4: "vv", 5: "xx", 6: "qq" };
      const engine = {
        name: "TypeDuck",
        press: async (key) => { pageNo = 0; return show(await call("processKey", KEYS[key] || key)); },
        pick: async (i) => { pageNo = 0; return show(await call("selectCandidate", i)); },
        page: async (backward) => {
          const r = await call("flipPage", backward);
          pageNo = Math.max(0, pageNo + (backward ? -1 : 1));
          return show(r);
        },
        reset: async () => { pageNo = 0; return show(await call("processKey", "{Escape}")); },
      };
      // Ask for a first reply, so a worker that loads but never starts is noticed.
      setTimeout(() => reject(new Error("TypeDuck took too long to start")), 20000);
    });
  }

  // ---- Fallback: Jyutping lookup in the pack's dictionary --------------------------------

  function dictionaryLookup(lexicon) {
    let index = null; // "nei5" and "nei" -> terms
    const build = () => {
      index = new Map();
      const add = (key, term) => {
        if (!index.has(key)) index.set(key, new Set());
        index.get(key).add(term);
      };
      for (const [term, readings] of lexicon.words()) {
        for (const syl of readings) {
          add(syl.join(""), term);
          add(syl.map((s) => s.replace(/\d$/, "")).join(""), term);
        }
      }
    };
    let buffer = "";
    let found = [];
    let offset = 0; // where the page shown starts in `found`
    const PAGE = 30;
    const lookup = () => {
      if (!index) build();
      if (!buffer) return [];
      let terms = [...(index.get(buffer) || [])];
      if (!terms.length) {
        // Nothing yet: show words whose reading starts with what has been typed.
        for (const [key, set] of index) if (key.startsWith(buffer) && terms.length < 200) terms.push(...set);
      }
      return [...new Set(terms)].sort((a, b) => Array.from(a).length - Array.from(b).length || lexicon.freq(b) - lexicon.freq(a));
    };
    const show = (commit = "") => ({ preedit: buffer, candidates: found.slice(offset, offset + PAGE), commit, more: found.length > offset + PAGE, less: offset > 0 });
    return {
      name: "dictionary lookup",
      async press(key) {
        if (/^[a-z1-6']$/.test(key)) buffer += key;
        else if (key === "Backspace") buffer = buffer.slice(0, -1);
        else if (key === "Space") return this.pick(0);
        found = lookup();
        offset = 0;
        return show();
      },
      async pick(i) {
        const text = found[offset + i] || "";
        buffer = "";
        found = [];
        offset = 0;
        return show(text);
      },
      async page(backward) {
        if (backward) offset = Math.max(0, offset - PAGE);
        else if (found.length > offset + PAGE) offset += PAGE;
        return show();
      },
      async reset() { buffer = ""; found = []; offset = 0; return show(); },
    };
  }

  // Load TypeDuck if it is there; otherwise fall back to the dictionary.
  function makeInput(lexicon) {
    let loading = null;
    return {
      id: "jyutping",
      label: "Jyutping",
      load() {
        loading ||= typeduck().catch((e) => {
          console.warn("Using dictionary lookup for Jyutping:", e.message);
          return dictionaryLookup(lexicon);
        });
        return loading;
      },
      dictionaryLookup: () => dictionaryLookup(lexicon),
    };
  }

  SST.cantonese = SST.cantonese || {};
  SST.cantonese.makeInput = makeInput;
  if (SST.packs && SST.packs.cantonese) SST.packs.cantonese.input = makeInput(SST.packs.cantonese.lexicon);
})(globalThis);
