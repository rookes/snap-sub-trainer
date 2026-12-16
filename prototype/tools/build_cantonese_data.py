"""Build the Cantonese demo pack's data from a local copy of cantocaptions-proofread.

The pack needs three things the proofreader already has: the words.hk dictionary (words and
their Jyutping readings), the table of which sounds get confused, and the CantoCaptions
spelling rules. This script reads them and writes prototype/packs/cantonese/data.js.

The words.hk data may be shared for non-commercial use with credit; see
prototype/packs/cantonese/DATA-NOTICE.md.

Usage:
    python prototype/tools/build_cantonese_data.py [--source ../cantocaptions-proofread]
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import tomllib
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "packs" / "cantonese" / "data.js"
SYLLABLE = re.compile(r"^[a-z]+[1-6]$")
MAX_SYLLABLES = 4
# Parts of speech kept for the pack's rules. Single characters go in "pos" lists; longer words
# become word tags (verb, adjective…), so rules can ask whether a word is, say, a verb.
POS_KEEP = {"verb": "verbs", "adjective": "adjectives", "measure word": "measures",
            "adverb": "adverbs", "particle": "particles"}
POS_TAG = {"verb": "verb", "adjective": "adjective", "measure word": "measure",
           "adverb": "adverb", "particle": "particle"}


def is_cjk(ch: str) -> bool:
    cp = ord(ch)
    return (0x3400 <= cp <= 0x9FFF or 0xF900 <= cp <= 0xFAFF or 0x20000 <= cp <= 0x3134F
            or ch == "〇")


def syllables(reading: str) -> list[str]:
    syl = reading.strip().split()
    return syl if syl and all(SYLLABLE.match(s) for s in syl) else []


def read_dictionary(path: Path):
    """Words with readings, per-character readings and counts, and single-char POS lists."""
    csv.field_size_limit(1 << 30)
    words: dict[str, set[str]] = defaultdict(set)
    char_readings: dict[str, Counter] = defaultdict(Counter)
    pos_chars: dict[str, set[str]] = defaultdict(set)
    word_tags: dict[str, set[str]] = defaultdict(set)
    particle_terms: set[str] = set()
    with path.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            pos = {p.strip() for p in re.split(r"[;,]", row.get("POS_Eng", "")) if p.strip()}
            for reading in (row.get("Reading", ""), row.get("Alt_Reading", "")):
                syl = syllables(reading)
                if not syl:
                    continue
                for form in {row.get("Term", ""), row.get("Altterm", "")} - {""}:
                    chars = list(form)
                    if len(chars) != len(syl) or not all(is_cjk(c) for c in chars):
                        continue
                    for c, s in zip(chars, syl):
                        char_readings[c][s] += 1
                    if len(chars) <= MAX_SYLLABLES:
                        words[form].add(" ".join(syl))
                    for p in pos:
                        if p in POS_KEEP and len(chars) == 1:
                            pos_chars[POS_KEEP[p]].add(form)
                        elif p in POS_TAG and 2 <= len(chars) <= MAX_SYLLABLES:
                            word_tags[POS_TAG[p]].add(form)
                    if "particle" in pos and 2 <= len(chars) <= 3:
                        particle_terms.add(form)
    return words, char_readings, pos_chars, word_tags, particle_terms


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--source", default=str(HERE.parents[2] / "cantocaptions-proofread"),
                    help="path to the cantocaptions-proofread repository")
    args = ap.parse_args()
    src = Path(args.source).resolve()
    dict_path = src / "dictionaries" / "words.hk-ordered.csv"
    if not dict_path.exists():
        raise SystemExit(f"Could not find the words.hk dictionary at {dict_path}")

    words, char_readings, pos_chars, word_tags, particle_terms = read_dictionary(dict_path)
    confusions = tomllib.loads((src / "config" / "confusions.toml").read_text(encoding="utf-8"))
    particles = tomllib.loads((src / "config" / "particles.toml").read_text(encoding="utf-8"))
    std = tomllib.loads((src / "config" / "standardization.snapshot.toml").read_text(encoding="utf-8"))

    data = {
        "source": "words.hk via cantocaptions-proofread",
        # One string per word: "term jp jp" (readings separated by "|" when there are several).
        "words": sorted(f"{w} {'|'.join(sorted(r))}" for w, r in words.items()),
        "readings": {c: [s for s, _ in cnt.most_common(4)] for c, cnt in char_readings.items()},
        "freq": {c: sum(cnt.values()) for c, cnt in char_readings.items()},
        "pos": {k: "".join(sorted(v)) for k, v in pos_chars.items()},
        "tags": {k: sorted(v) for k, v in sorted(word_tags.items())},
        "particleTerms": sorted(particle_terms),
        "confusions": {k: confusions[k] for k in ("weights", "fallback", "initial", "final", "tone")},
        "particleSets": particles.get("sets", {}),
        "particlePairs": particles.get("pairs", {}),
        "variants": [[v["standard"], v["nonstandard"]] for v in std.get("variants", [])]
                    + [[v["standard"], v["nonstandard"]] for v in std.get("particle_variants", [])],
        "compounds": [[c["standard"], c["loose"]] for c in std.get("compounds", []) if c.get("loose")],
        "contrasts": [[c["strict"], c["loose"]] for c in std.get("contrast_sets", [])],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUT.write_text("// Generated by prototype/tools/build_cantonese_data.py. Do not edit by hand.\n"
                   "// Dictionary data from words.hk, for non-commercial use: see DATA-NOTICE.md.\n"
                   "(globalThis.SST_DATA = globalThis.SST_DATA || {}).cantonese = " + body + ";\n",
                   encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size / 1e6:.2f} MB): {len(data['words'])} words, "
          f"{len(data['readings'])} characters, {len(data['particleTerms'])} particle compounds.")


if __name__ == "__main__":
    main()
