# Cantonese pack data

`data.js` in this folder is built by `prototype/tools/build_cantonese_data.py`. It is not covered by this project's MIT license.

- **Dictionary:** words, Jyutping readings and parts of speech come from [words.hk (粵典)](https://words.hk). words.hk allows non-commercial use with credit. Check their current terms before any other use.
- **Sound confusions and spelling standards:** these come from `cantocaptions-proofread` and the CantoCaptions subtitle standards.

To rebuild the file from a local copy of `cantocaptions-proofread`, run:

```
python prototype/tools/build_cantonese_data.py --source ../cantocaptions-proofread
```
