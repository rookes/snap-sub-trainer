# TypeDuck (Jyutping input)

These files run the Cantonese pack's Jyutping keypad. They are a trimmed build of
[TypeDuck-Web](https://github.com/TypeDuck-HK/TypeDuck-Web) (BSD-3-Clause), commit 3c1bdb5,
which runs the RIME input engine compiled to WebAssembly.

- `worker.js`, `rime.js`, `rime.wasm`: TypeDuck-Web and librime (both BSD-3-Clause), with
  OpenCC (Apache-2.0), marisa-trie (BSD-2-Clause or LGPL-2.1), yaml-cpp (MIT), LevelDB
  (BSD-3-Clause), glog (BSD-3-Clause) and Boost (Boost Software License). Licence texts are
  in this folder; Boost's is at https://www.boost.org/LICENSE_1_0.txt.
- `rime.data`: the Jyutping schema and dictionary from TypeDuck's schema, which is based on
  [rime-cantonese](https://github.com/rime/rime-cantonese) (CC BY 4.0). It was trimmed to
  Jyutping only, without reverse lookup by other input methods.

How it was built:

1. Clone TypeDuck-Web with its submodules, with Unix line endings
   (`git config core.autocrlf false`), or its patches will not apply.
2. Trim `schema/` to the Jyutping files listed above, keeping `essay.txt` (word frequencies).
3. Run its `Dockerfile`.
4. In the image, compile the schema with `build/librime_native/bin/rime_deployer --build
   /tmp/u schema schema/build`, then run `bun run wasm` again so `rime.data` includes it.
5. Copy `public/rime.*` and `public/worker.js` into this folder.

The keypad maps its tone keys 1 to 6 onto TypeDuck's tone letters (v, x, q; doubled for 4 to 6).
