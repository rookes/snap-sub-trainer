# Design

This is the single outline of Typo Hero. Update it before changing how the app behaves, and keep each section to 300 words or fewer.

Each section describes what the app does, what the **prototype** does today, and what the **real build** should change.

## Overview

Typo Hero turns subtitle proofreading into a speed game. The player loads their own videos and trusted subtitle files. The app plays short random clips and quietly plants typos in some lines. The player stops playback when they see a mistake, taps it, and may type the fix. There is no score: the results show how many typos were caught, the share caught and the time taken.

The app is meant to be open and moddable. The core knows nothing about any one language. Everything language-specific, such as which mistakes are realistic, lives in a language pack.

**Prototype:** static HTML and plain JavaScript in `prototype/`, with no build step. It is a throwaway used to test how the game feels and to develop the typo engine. It is served over HTTP (`npm start`), and its browser libraries are copied into `prototype/vendor/` so it works offline. Playwright tests it on a desktop browser and an emulated Android phone.

## Library

The library is the player's set of videos and subtitles (`.srt` or `.vtt`). Each subtitle file is paired with a video, and the player can change any pairing. The app suggests pairings: first by matching names, so `ep01.mp4` goes with `ep01.srt`, then by pairing the remaining files in name order. A subtitle with no video plays over a blank screen.

**Samples.** New players should be able to play at once, with no files and no setup. The setup screen opens with sample cards; one tap starts a short game. The prototype's samples are four Cantonese Peppa Pig episodes from the CantoCaptions YouTube channel, with CantoCaptions' human-made subtitles kept in `prototype/sample/`. YouTube samples need a connection, and only videos whose owners allow embedding can be used.

**Prototype:** files are picked from disk on every visit, in one go, over several picks, or by dropping them on the page. A small hand-written reader parses them.

**Real build:** use an established subtitle parsing library, remember the library between visits, and support more formats (such as `.ass`).

## Session builder

A session is a run of clips picked at random from the library, possibly from different files. Each clip starts and ends on line boundaries. Its length is drawn at random between the shortest and longest lengths the player chose, so clips vary. The builder then asks the typo engine for a typo in each line at the chosen typo rate, so a clip may hold no typos, one, or several. Lines left alone are shown exactly as written.

**Level.** Every session has one difficulty level from 1 to 5, stored with its results. The engine favors typos near that level. Players see levels as fruits whose colors match, not numbers: Mango, Persimmon, Lychee, Cherry and Plum, from easiest to hardest. The picker shows each fruit and marks the easy and hard ends; picking one shows a one-line note on what to expect. The level's color tints every highlight in the game, and the app names it ("You played Cherry").

**Prototype:** the player sets the level, and under More settings the number of clips, the clip length range, the typo rate and which kinds of typo to use. A seed makes sessions repeatable for testing.

## Typo engine

The typo engine decides what mistakes to plant. Every typo is one **edit** to the original line: a start, an end, the replacement text, a kind, a difficulty from 1 to 5, a note, and the rule that made it. One shape covers changed, added and dropped text. The original line is kept, so the answer is always known.

For each line, the engine:

1. **Reads** the line with the pack's parser (see Rules).
2. **Gathers** every edit the pack's rules suggest. Any character or phrase can be a target. Each edit is trimmed to the characters that actually change. When two rules make the same change, the earlier rule wins.
3. **Rates** each edit by adding up its difficulty parts, plus up to one point for lines shown faster than usual for that file.
4. **Picks** a kind first, so a kind with many suggestions cannot crowd out the rest, then one edit of that kind. It favors plausible edits, the kinds the player turned on, and difficulties near the target.

The **hit zone** is what counts as a correct click: the new text, or for a dropped character the characters either side of the gap.

**Tuning:** `prototype/tools/preview.js` prints sample typos for any subtitle file. `--explain` shows how each difficulty was worked out, and `--rule` tries single rules.

**Speed:** a 10-clip session must build in under 2 seconds on a phone-class CPU. A browser test checks this.

**Real build:** fit the difficulty weights to real play data. Every result is logged with its rule, difficulty parts, and whether it was caught.

## Rules

A rule describes one kind of mistake in plain terms, so anyone can add one. Each rule is a small file:

- **where:** the places it applies, such as "each final particle at the end of a clause".
- **when:** optional extra conditions, such as "never split a dictionary word".
- **change:** what it does there: replace, swap within a set, insert, drop, or a sound-alike.
- **weight:** how often it is chosen compared with other rules.
- **difficulty:** parts that add up to a rating, such as "base 3.5" and "+0.5 if the result is still a word".
- **examples** and **never:** lines it must and must not change. The tests check these.

A helper kit covers common cases, and any field can be plain code instead. Rules see each line through a **parser**, which splits it into tagged words, and a **lexicon**, the pack's dictionary of words, readings, tags and frequencies. They can also use the **corpus**: statistics from the subtitles the player loaded.

The default parser is the browser's own word segmenter (`Intl.Segmenter`). Packs for languages without spaces can use dictionary longest-match instead. It is hand-written (about 30 lines), because no maintained JavaScript segmenter exists for Cantonese.

The lexicon's sound search is also hand-written, because no library compares words by pronunciation with pack-defined costs. Syllables are numbered and costs cached, which made it about ten times faster.

**Guide:** `docs/writing-rules.md`.

## Language packs

A language pack teaches the engine which mistakes are realistic in one language. It supplies its kinds, rules, lexicon and parser, plus any shared difficulty adjustments. Packs plug in without changing the core.

**Generic pack:** works for any language. Its four rules swap in a random letter from the loaded subtitles, drop or double a letter, or swap two neighbors. These typos are easy to spot.

**Cantonese demo pack:** sixteen rules in four kinds.

- **Spelling:** common mix-ups (係/系), strict particles written loosely, particle conventions (啦/喇), same-sound characters, and non-standard spellings.
- **Sound-alike:** replaces one to four syllables with a dictionary word that sounds close, usually keeping the tones (一路做 → 一老祖).
- **Insert:** an aspect marker after a verb, a particle that forms a real compound (㗎咋), a short adverb, or 啲 after an adjective.
- **Omit:** a particle, aspect marker, function word, measure word or, rarely, any character.

**Planned:** a separate rule for interjections (嗯, 哦), which sound-alikes currently change in unlikely ways.

**Data:** a script builds the pack's data from the words.hk dictionary and the sound-confusion tables in `cantocaptions-proofread`. words.hk allows non-commercial use with credit, so the data is published with a notice saying so; it is not MIT. Tests use a small slice of it.

## Player

The player shows each clip with its own subtitle layer instead of the browser's built-in one. This lets the app change the text and edit it in place. It plays local videos, YouTube videos (through YouTube's embedded player, with the subtitles drawn over it), or subtitles alone on a timer. YouTube's player never takes clicks or the keyboard, so taps and keys always reach the game.

**Show, don't tell.** The play screen is a game, so it uses as little text as possible. Controls are icons with spoken labels. Progress is a row of dots, one per clip. Outcomes are shown with strokes and sounds rather than messages. A one-line tip appears only on a player's first stop. Numbers stay off the play screen.

**Clips.** By default a clip stops at its end and waits before the next one starts; automatic advance is an option. The player can skip the rest of a clip at any time.

**Lines.** By default the player can jump to the previous or next line, or to any line from a strip of marks below the video. Harder modes can turn this off. A typo counts as missed once playback has passed its line by a second.

**Real build:** keep all of the above. These were the main lessons of the prototype.

## Audio tracks

Many videos carry several audio tracks, such as a Japanese original and a Cantonese dub. The app picks the track in the language being practised, using the same rules as cantocaptions-ai:

1. A track tagged with that language. For Cantonese, a track tagged `yue` or with "Cantonese" in its title.
2. For Cantonese or Mandarin, otherwise any Chinese track, recognized by its language code or by title words such as 粵語 or 國語. For other languages, a track whose title names the language.
3. Otherwise, the file's first track.

The language comes from the language pack, and the player can choose another one or a specific track for each video.

Browsers other than Safari cannot switch audio tracks themselves. When a video has more than one track, the app copies the chosen track for just the current clip, then plays it in step with the muted video. It reads and copies tracks with Mediabunny, a well-tested media library. If the track's format cannot be played, the video's own audio is used and the player is told.

**Real build:** prepare clip audio in a background worker. Support AC-3, E-AC-3 and DTS, which browsers cannot play, by decoding the clip with the official `@mediabunny/ac3` and `@mediabunny/dts` add-ons and playing it through Web Audio. Load these only when needed. Copy video the phone cannot open, such as MKV on iPhone, into MP4 for each clip. Check the add-ons' licences first. Test on iOS Safari and Android Chrome.

## Phones and the installable app

The game must be fully playable on a phone. Every design decision is checked on an emulated Android phone by the browser tests, and on a real phone before release.

**Layout.** Screens are designed for a phone first.

- **Portrait:** the video spans the width, progress sits above it, and a thumb-sized control bar (Previous line, Stop or Resume, Next line, Submit) sits below it.
- **Landscape:** the video fills the height, and the controls move to a side column.
- **Fullscreen:** the whole app goes fullscreen, so every screen still scrolls, with the landscape layout. Phones turn to landscape where allowed.
- **While editing:** the edited subtitle stays visible above the keyboard.

**Touch.** Tapping the subtitle works like a click: it stops the video and selects that character. Tapping the video stops or resumes it. Swiping left or right on the video jumps to the previous or next line, when jumping is allowed. Hints about keys are hidden on devices without a keyboard.

**Installable app.** The app is a progressive web app: it can be installed from the browser to the home screen and works offline. It caches its own files, libraries and pack data, but never the player's videos, which stay on the device. It is published on GitHub Pages. A store app could later wrap the same code.

**Accessibility.**

- Text contrast is at least 4.5:1.
- Every control has a label and a visible focus ring.
- Feedback is announced to screen readers.
- Keyboard-only play still works on a computer.

An automated check (axe) runs in the browser tests.

**Real build:** test on iPhone as well, and remember the player's library between visits.

## On-screen keyboard

Players without a keyboard for their language can type fixes on an on-screen keyboard. The keyboard frame is part of the core: keys, a row of candidates with ‹ and › to page back and forward, Backspace, Space (choose the first candidate), Enter (submit) and a key to switch back to the system keyboard. While it is open, the phone's own keyboard stays hidden. Typed text goes through the same editing path as any other typing, so judging is unchanged.

Each language pack can supply an **input method**: it loads on demand, takes key presses, and returns what has been typed so far, the candidates, and any text to insert. Packs without one use the system keyboard.

**Cantonese demo:** Jyutping typing (tones optional) powered by TypeDuck, the open-source Cantonese input method (BSD-3). TypeDuck runs the RIME input engine as WebAssembly, using rime-cantonese data (CC BY 4.0). The demo uses a trimmed build with Jyutping only, loaded the first time the keyboard opens and then kept for offline use. If it cannot load, a simpler lookup from the pack's own dictionary takes its place.

On a touch screen, the keyboard opens when editing starts. On a computer it opens with its button. In landscape it covers the lower part of the screen, and the subtitle moves to the top.

## Subtitle display

Players can style the subtitles to suit their eyes and screen. They choose the font, size, text color, a style (a translucent box behind the text, an outline, a shadow, or plain text) and the placement (top or bottom, and the distance from the edge). The default is a translucent black box, which reads well over any video. Choices are remembered on that device, and changes show at once, both in a preview and during play.

## Editing

Editing happens on the video itself, in the subtitle line. Space, the Stop button or clicking the subtitle pauses playback; clicking always pauses, whether or not the click was on a typo. The line then becomes editable. A clicked character is highlighted for editing, but the player can move to and change any other characters too.

The player finishes with Enter or ✓, or simply moves on: resuming, jumping to another line, skipping or ending with a changed line confirms it. Only then does the app judge the edit. A change that touches the typo is a catch, and one that restores the original line is also a correct fix. Selecting the typo without typing anything also counts as a catch. Changing a correct part of the line is a wrong spot; changing a correct line is a false alarm. Esc undoes the edits so far. Enter is ignored while an input method is still composing.

## Modes

A mode is a set of rules for one game. Modes share the library, the player and the results screen.

**Typo catch (prototype):** find planted typos as they play.

**Planned:** harder typo-catch modes (for example, no jumping between lines) and particle guess, where sentence-final particles are hidden until the player guesses them.

## Stats

There are no points: point values were arbitrary and meant nothing to players. Each session records simple counts and times instead.

- **Caught** and **missed** typos, and the **percent caught** (caught ÷ typos that played).
- **Time spent** playing (stopped time included, loading and waiting between clips left out), and **time per character**: time spent ÷ characters in the lines that played.
- **Wrong spots**, **false alarms**, **idle stops** and **correct fixes**, shown in less detail.
- For later tuning, every event is logged with its typo's kind, difficulty and rule, and the reaction time.

A **rare find** is a catch at least one level harder than the session's level (4.8 or more at Plum). It plays a special stroke, in the next level's color (gold at Plum), and a sound at once.

**Time per line.** Time spent is split among the lines: each line gets the time while it is on screen or stopped on, plus any gap after it. The parts add up to the total.

## Results

The results screen is mostly pictures. A large percent caught sits on a stroke in the session's color, with its name. Below it, each typo that played is one brush mark: in color if caught, grey if missed, with rare finds marked. Time spent and time per character are shown small.

Every line that played is listed as it should read, with its time spent drawn as a short bar. Lines with typos have the typo's characters marked and a ✓ or ✗. Details adds only what the screen doesn't already show: wrong spots, false alarms, idle stops, fixes and reaction time (counts of zero are left out), then each typo's kind, how hard it was (as a fruit) and the change, with what the player typed if their fix was wrong.

**Export JSON** saves the full log. These logs are how difficulty ratings will be tuned.

## Look and feel

The game should feel calm, with big brush strokes as the one flourish. Looks come in **themes**, swappable like language packs. A theme is a folder with three parts:

- **Tokens** (`theme.css`): colors, fonts and timing. The screens use only these.
- **Strokes** (`strokes.js`): brush shapes.
- **Sounds** (`sounds.js`): short sound recipes.

The screens announce events with `SST.fx.play(event, details)`: catch, fix, wrong spot, false alarm, miss, clip end and results. The theme decides what to draw and play.

**Ink**, the first theme, looks like brush on rice paper: paper, ink and stone grey, with the level's color for success. Dark mode follows the device; the video area stays dark. Headings use the system serif and controls the system sans, since Chinese web fonts are several MB.

Strokes are drawn with perfect-freehand (MIT) and roughened by a noise filter. Each is revealed in about 350 ms, and no two are alike. On a catch, the subtitle's box fades, a stroke in the level's color sweeps behind the text and a seal lands. A rare find adds a cross-stroke in another color, ink spatter and a bell. A correct fix adds a flick underneath; a mistake gets a grey dab and a shake.

**Motion.** Feedback lasts at most 400 ms and never blocks input. The Effects setting (Full, Reduced or Off) is on the setup screen; Reduced, or the device's reduced-motion setting, shows strokes without movement.

**Sounds** are made with Web Audio, with no audio files: a wood block for a catch, a chime for a fix, a knock for a mistake, a thud for a miss and a bell at the end of a clip. Volume is remembered; 0 is mute.

A **gallery page** shows every effect in light and dark, frozen at any moment for screenshots.
