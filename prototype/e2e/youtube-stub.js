// A stand-in for YouTube's IFrame API, for tests: no network, and a clock the test moves.
// window.__yt is the player; __yt.advance(dt) moves its clock, __yt.tapVideo() acts like a tap
// on YouTube's own video, __yt.fail(code) reports an error, and window.__ytBlockPlay makes
// playVideo() do nothing, like a browser that blocks playing without a tap.
(() => {
  const S = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
  class Player {
    constructor(id, opts) {
      const frame = document.createElement("div");
      frame.id = id;
      frame.className = "fake-youtube";
      document.getElementById(id).replaceWith(frame);
      Object.assign(this, { opts, t: 0, s: S.UNSTARTED, video: opts.videoId });
      window.__yt = this;
      setTimeout(() => opts.events.onReady({ target: this }), 0);
    }
    set(s) { this.s = s; setTimeout(() => this.opts.events.onStateChange({ data: s, target: this }), 0); }
    playVideo() { if (!window.__ytBlockPlay && this.s !== S.PLAYING) this.set(S.PLAYING); }
    pauseVideo() { if (this.s === S.PLAYING) this.set(S.PAUSED); }
    seekTo(t) { this.t = t; }
    cueVideoById(id) { Object.assign(this, { video: id, t: 0 }); this.set(S.CUED); }
    getCurrentTime() { return this.t; }
    getPlayerState() { return this.s; }
    advance(dt) { if (this.s === S.PLAYING) this.t += dt; }
    tapVideo() { this.set(this.s === S.PLAYING ? S.PAUSED : S.PLAYING); }
    fail(code) { this.opts.events.onError({ data: code, target: this }); }
  }
  window.YT = { Player, PlayerState: S };
  if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady();
})();
