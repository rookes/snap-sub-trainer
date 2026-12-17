// The on-screen keypad: lets players type in the pack's language without that keyboard
// installed. The pack supplies the input method (pack.input); this file only draws keys,
// shows candidates and inserts the chosen text into the subtitle, just as typing would.
"use strict";

const keypad = (() => {
  const box = $("keypad");
  const toggle = $("keypadToggle");
  const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const TONES = "123456";
  let input = null; // the pack's input method, if it has one
  let engine = null; // its loaded engine
  let view = { preedit: "", candidates: [], more: false };
  let wanted = touchOnly; // open by itself while editing? Phones yes, desktops on request.
  let busy = Promise.resolve();

  function key(label, value, cls = "") {
    return `<button type="button" class="key ${cls}" data-key="${value}" aria-label="${value}">${label}</button>`;
  }
  function draw() {
    box.innerHTML =
      `<div class="candidates" aria-live="polite"><span class="preedit"></span><span class="list"></span></div>` +
      `<div class="row tones">${[...TONES].map((t) => key(t, t, "tone")).join("")}</div>` +
      ROWS.map((r, i) => `<div class="row">${[...r].map((c) => key(c, c)).join("")}${i === 2 ? key("⌫", "Backspace", "wide") : ""}</div>`).join("") +
      `<div class="row">${key("ABC", "System", "wide")}${key("space", "Space", "space")}${key(icon("check"), "Enter", "wide primary")}</div>`;
    box.querySelector('[data-key="System"]').setAttribute("aria-label", "Use the system keyboard");
    box.querySelector('[data-key="Enter"]').setAttribute("aria-label", "Submit");
    render();
  }
  function render() {
    if (!box.firstChild) return;
    box.querySelector(".preedit").textContent = engine ? view.preedit : "Loading…";
    box.querySelector(".list").innerHTML =
      (view.less ? `<button type="button" class="cand page less" data-page="back" aria-label="Previous candidates">‹</button>` : "") +
      view.candidates.map((c, i) => `<button type="button" class="cand" data-pick="${i}">${escape(c)}</button>`).join("") +
      (view.more ? `<button type="button" class="cand page more" data-page="next" aria-label="More candidates">›</button>` : "");
  }

  // Put text in the subtitle at the caret, through the browser's own editing (so undo works
  // and judging sees exactly what typing would have produced).
  function insert(text) {
    if (!text) return;
    if (document.activeElement !== sub) sub.focus();
    const sel = getSelection();
    if (!sel.rangeCount || !sub.contains(sel.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(sub);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    document.execCommand("insertText", false, text);
  }

  const apply = (r) => {
    view = r;
    insert(r.commit);
    render();
  };
  // Engine calls run one at a time, in the order keys were pressed.
  const run = (fn) => (busy = busy.then(fn).catch((e) => console.warn("Keypad:", e)));

  function press(k) {
    if (k === "System") return useSystemKeyboard();
    if (k === "Enter") return run(async () => { if (engine && view.preedit) apply(await engine.reset()); submitEdit(); });
    run(async () => {
      if (k === "Backspace" && !view.preedit) return document.execCommand("delete");
      if (k === "Space" && !view.preedit) return insert(" ");
      if (engine) apply(await engine.press(k));
    });
  }

  // Keys must not take focus from the subtitle, or the caret and selection would be lost.
  box.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.key) press(b.dataset.key);
    else if (b.dataset.pick) run(async () => apply(await engine.pick(Number(b.dataset.pick))));
    else if (b.dataset.page) run(async () => apply(await engine.page(b.dataset.page === "back")));
  });
  toggle.addEventListener("pointerdown", (e) => e.preventDefault());
  toggle.addEventListener("click", () => { wanted = true; open(); });

  function open() {
    if (!input) return;
    box.hidden = false;
    toggle.hidden = true;
    document.body.classList.add("keypadOpen");
    sub.inputMode = "none"; // keep the system keyboard away
    if (!box.firstChild) draw();
    if (!engine) {
      render();
      input.load().then((e) => { engine = e; view = { preedit: "", candidates: [], more: false }; render(); });
    }
  }
  function close() {
    box.hidden = true;
    document.body.classList.remove("keypadOpen");
    sub.inputMode = "";
    if (engine && view.preedit) run(async () => { view = await engine.reset(); render(); });
  }
  function useSystemKeyboard() {
    wanted = false;
    close();
    toggle.hidden = false;
    sub.blur(); // focusing again makes the browser show its own keyboard
    sub.focus();
  }

  return {
    // The loaded engine's name, for tests and bug reports.
    get engineName() { return engine ? engine.name : null; },
    // Called at the start of each session with the chosen pack.
    usePack(pack) {
      input = pack.input || null;
      engine = null;
      box.innerHTML = "";
      close();
      toggle.hidden = true;
      if (input) setIcon(toggle, "keyboard", `${input.label} keypad`);
    },
    // Called whenever editing starts or stops.
    editing(on) {
      if (!input) return;
      if (on && wanted) open();
      else if (on) toggle.hidden = false;
      else { close(); toggle.hidden = true; }
    },
  };
})();
