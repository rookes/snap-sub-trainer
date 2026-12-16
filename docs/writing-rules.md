# Writing typo rules

This guide shows how to add a new kind of mistake to a language pack. A rule is one small file that says where a mistake can happen, what it changes, how often it is chosen and how hard it is to spot.

## A first rule

This rule mixes up sentence-final particles that sound alike but follow different conventions, such as 啦 and 喇. It is a simpler version of the Cantonese pack's `particle-convention` rule, which reads its particle sets from the pack's data:

```js
SST.rules.add("cantonese", (R) => ({
  id: "particle-convention",
  kind: "spelling",
  about: "Mixes up particles that sound alike but follow different conventions, such as 啦 and 喇.",
  where: R.eachChar({ is: "啦喇嘞㗎嘎", at: "clause-end" }),
  change: R.swapWithin("啦喇嘞", "㗎嘎"),
  weight: 0.5,
  difficulty: [R.base(3.5), R.ifShownIsWord(0.5, -0.3)],
  examples: { "佢嚟咗喇": ["佢嚟咗啦", "佢嚟咗嘞"] },
  never: ["喇叭"],
}));
```

To add it, save the file and add a `<script>` line for it in `prototype/index.html`, after the pack's other rules. The tests load the rules in the same order as the page.

## The fields

- **id:** a short name, unique within the pack.
- **kind:** the group the player sees and can turn off, such as `spelling` or `omit`. It must be one of the pack's kinds.
- **about:** one sentence for people reading the pack.
- **where:** the places the rule applies.
- **when:** optional extra conditions.
- **change:** what the rule does at each place. It can offer several options.
- **weight:** how often it is chosen compared with other rules. The default is 1.
- **difficulty:** a number from 1 (obvious) to 5 (very subtle), or a list of parts that add up.
- **examples:** lines the rule must be able to change, and what they may become.
- **never:** lines the rule must leave alone.

When two rules make the same change, the rule listed first wins. List specific rules before general ones.

## The helper kit

The kit is passed in as `R`.

**Where**

- `R.eachChar({ is, at, after, before })`: each character that passes `is`. `at` can be `"clause-end"` or `"clause-start"`. `after` and `before` test the neighboring characters.
- `R.gaps({ after, before, at })`: each gap between characters, for adding text.
- `R.text(["而家", …])`: every place a listed text appears.
- `R.spans({ min, max, every })`: every run of characters that all pass a test.
- `R.tokens({ tag })`: each word the parser found.

A character test can be a string of characters, `{ tag: "verb" }`, `{ han: true }`, `{ letter: true }`, `{ not: … }`, or your own function `(ch, i, line) => true`. A test fails where there is no character, such as before the start of a line.

**When**

- `R.keepsWords()`: never add text inside a dictionary word.
- `R.minSpoken(n)`: only lines with at least n spoken characters.

**Change**

- `R.replace([[right, wrong], …])`
- `R.swapWithin("啦喇嘞", …)`
- `R.insert("咗緊")`
- `R.drop()`, `R.double()` and `R.transpose()`
- `R.sameSound()`
- `R.soundAlike({ maxDistance })`
- `R.randomFromCorpus()`

**Difficulty**

- `R.base(n)`
- `R.byFeature(name, fn)`
- `R.ifShownIsWord(yes, no)`
- `R.ifRare(amount)`
- `R.perExtraChar(amount)`

A pack can also add parts to every rule through its `adjust` list.

Lists can come from the pack's data. Pass a function of `ctx` instead of a list, for example `R.replace((ctx) => ctx.data.variants)`.

## Writing your own code

Any field can be a plain function instead of a helper:

- `where(line, ctx)` returns places as `{ start, end, text }`.
- `change(place, line, ctx)` returns options as `{ replacement, note, weight, features }`.
- A difficulty part `(edit, line, ctx)` returns an amount, or `{ why, amount }`.

The `line` object gives you:

- `chars`: the characters;
- `tokens`: the words, each with tags;
- `lexicon`: the pack's dictionary, with `has`, `hasTag`, `freq`, `readingsOf` and `soundsLike`;
- `clauseEndsAt(i)` and `clauseStartsAt(i)`.

`ctx` holds the pack's `data`, the `corpus` of loaded subtitles and a seeded `rng`.

## Checking a rule

1. Run `npm test`. Every rule's `examples` and `never` lines are checked, and a mistake in a rule's fields is reported in plain words.
2. Run `node prototype/tools/preview.js file.srt --rule particle-convention --explain`. It shows real typos from your rule, with how each difficulty was worked out.
3. Run `node prototype/tools/preview.js --list-rules`. It lists every rule in the order they run.
