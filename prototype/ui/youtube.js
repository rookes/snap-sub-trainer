// YouTube videos, played in YouTube's own embedded player through its IFrame API
// (https://developers.google.com/youtube/iframe_api_reference). The game drives it like any
// other player: time, play, pause and seek.
"use strict";

const youtube = (() => {
  let api = null; // a promise for the YT object
  let yt = null; // the YT.Player
  let current = null; // the video ID loaded
  let ours = false; // true while a pause or play we asked for is still arriving

  // Load YouTube's script once. It calls onYouTubeIframeAPIReady when ready.
  function loadApi() {
    if (!api) {
      api = new Promise((resolve, reject) => {
        if (window.YT && YT.Player) return resolve(YT);
        window.onYouTubeIframeAPIReady = () => resolve(YT);
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.onerror = () => { api = null; reject(new Error("YouTube could not be reached")); };
        document.head.append(script);
      });
    }
    return api;
  }

  // Wait until check() is true, or give up after `ms`.
  const until = (check, ms) => new Promise((done) => {
    const startedAt = performance.now();
    (function poll() {
      if (check() || performance.now() - startedAt > ms) return done(check());
      setTimeout(poll, 50);
    })();
  });

  // The game draws its own subtitles, so YouTube's captions stay off, even when the video's
  // owner or the viewer has turned them on. YouTube may load them again at any change.
  function captionsOff() {
    if (yt && yt.unloadModule) { yt.unloadModule("captions"); yt.unloadModule("cc"); }
  }

  // The player's own taps on the video pause and play it. The game follows along.
  function changed(e) {
    const S = YT.PlayerState;
    captionsOff();
    if (ours) { if (e.data === S.PLAYING || e.data === S.PAUSED) ours = false; return; }
    if (e.data === S.PAUSED && state.mode === "playing") stop();
    else if (e.data === S.PLAYING && state.mode === "stopped") resume();
    else if (e.data === S.ENDED && state.mode === "playing") endClip();
  }

  // Some videos can't be played outside YouTube (errors 101 and 150), or are gone (100).
  function failed(e) {
    if (["loading", "playing", "stopped", "between"].includes(state.mode)) videoFailed(e.data);
  }

  // Load video `id`, ready to start at `start` seconds. A video that has never played may
  // ignore a seek, so the start time is also given when the video is loaded.
  // YouTube's player is a page of its own. If it took the keyboard focus, keys such as Space
  // would go to it and not to the game, so it is kept out of the tab order (and app.css stops
  // it taking clicks; the game handles taps on the video itself).
  function keepFocus() {
    const frame = yt.getIframe && yt.getIframe();
    if (frame) frame.tabIndex = -1;
  }

  async function load(id, start = 0) {
    await loadApi();
    if (!yt) {
      await new Promise((ready) => {
        yt = new YT.Player("youtube", {
          videoId: id,
          // No YouTube controls or captions: the game has its own controls and subtitles.
          playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, iv_load_policy: 3, cc_load_policy: 0, fs: 0, start: Math.floor(start) },
          events: { onReady: () => { captionsOff(); keepFocus(); ready(); }, onStateChange: changed, onError: failed },
        });
      });
    } else if (current !== id) {
      yt.cueVideoById({ videoId: id, startSeconds: start });
      await until(() => yt.getPlayerState() === YT.PlayerState.CUED, 5000);
    }
    captionsOff();
    current = id;
  }

  const player = {
    time: () => (yt && yt.getCurrentTime ? yt.getCurrentTime() || 0 : 0),
    play: () => { ours = !player.playing(); yt.playVideo(); },
    pause: () => {
      if (!yt) return;
      ours = yt.getPlayerState() === YT.PlayerState.PLAYING;
      yt.pauseVideo();
    },
    seek: (t) => {
      yt.seekTo(t, true);
      return until(() => Math.abs(player.time() - t) < 1, 3000);
    },
    // Whether the video has really started, as browsers may block playing without a tap.
    playing: () => yt && yt.getPlayerState() === YT.PlayerState.PLAYING,
  };

  return { load, player, loadApi };
})();
