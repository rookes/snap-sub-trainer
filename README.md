# Typo Hero

Typo Hero is a game for getting faster at proofreading subtitles. Pick a sample or load your own videos and trusted subtitle files, then watch short random clips. Some lines will contain planted typos. Stop the video, tap the mistake, and type the fix if you can. The results show how many typos you caught and how long you took.

It works with any language. Language packs make the typos realistic. The first pack is a Cantonese demo built for the CantoCaptions subtitles.

## Try the prototype

The prototype is an early experiment. It runs in the browser on a computer or a phone, and can be installed as an app.

1. Open the app. To run it on your own computer, install [Node.js](https://nodejs.org), run `npm install` once, then `npm start`, and open http://localhost:8080.
2. Pick a level (a color), then tap a sample to play at once, or add your own videos and subtitle files. The app suggests which video goes with each subtitle file, and you can change any pairing.
3. Choose your settings and press **Start**.

When a video has several audio tracks, the app plays the one in the language you're practising (Cantonese for the Cantonese pack). You can pick a different track beside each video.

**On a phone:** tap the subtitle to stop and select a character, tap the video to stop or resume, and swipe sideways on the video to move between lines. Use your browser's **Install app** (or the app's Install button) to add it to your home screen; it then works offline. Your videos stay on your phone.

The Cantonese pack's dictionary data comes from [words.hk](https://words.hk) and is not covered by the MIT license; see [its notice](prototype/packs/cantonese/DATA-NOTICE.md). To rebuild it from a local copy of `cantocaptions-proofread`:

```
python prototype/tools/build_cantonese_data.py --source ../cantocaptions-proofread
```

To see sample typos without playing video, run `node prototype/tools/preview.js prototype/sample/peppa/s2e13-traffic-jam.srt --pack cantonese --explain`.

## Add your own typo rules

Each kind of mistake is a small rule file in a language pack. See [Writing typo rules](docs/writing-rules.md).

## License

MIT, except the Cantonese pack's dictionary data (see above) and the libraries in `prototype/vendor/`, which keep their own licenses (the Jyutping keypad's is in [its notice](prototype/vendor/typeduck/NOTICE.md)). See [LICENSE](LICENSE).
