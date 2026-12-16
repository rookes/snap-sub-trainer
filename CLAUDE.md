# Snap Sub Trainer

An open-source web app that trains people to read and correct subtitles quickly. It plants realistic typos in real subtitles while a clip plays, and the player catches them.

## How we work

- **Plan, prototype, then build.** Nothing is implemented without tests, and tests must pass before work is called done.
- **DESIGN.md comes first.** It is the single outline of the app. Update it before changing how the app behaves. Keep each module section to 300 words or fewer; trim old text when adding new text.
- **Use proven tools.** Prefer well-tested, widely used libraries over custom code. If you must hand-write a utility, say why in DESIGN.md.

## How we write

- Code comments, docs and READMEs are read by users. Write short, plain prose and avoid jargon.
- Open each paragraph with a sentence that says what it is about.
- Before each major release, review every doc for length and clarity.

## Scope

- The core must work with any language and any set of subtitles and videos.
- Language-specific behavior lives in language packs. The Cantonese pack and anything tied to CantoCaptions is a demo, and may later move to its own repository.
- `prototype/` is a throwaway experiment. The real app will be built fresh.

## Commands

- Install tools once: `npm install`, then `npx playwright install chromium`
- Run unit tests: `npm test`
- Run browser tests (desktop and emulated Android): `npm run e2e`
- Serve the app locally (builds the offline cache first): `npm start`, then open http://localhost:8080
- Take screenshots of every screen (phone and desktop) into `prototype/shots/`: `npm run shots`
- Redraw the app icons from `prototype/icons/icon.svg`: `npm run icons`
- Copy browser libraries into `prototype/vendor/`: `npm run vendor`
- Preview typos: `node prototype/tools/preview.js <file.srt> --pack cantonese [--rule id] [--explain]`
- Build Cantonese data: `python prototype/tools/build_cantonese_data.py`
