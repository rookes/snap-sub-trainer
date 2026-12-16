// Choosing the audio track in the language being practised.
//
// These rules follow cantocaptions-ai (cantocaptions_ai/utils/audio.py, select_track), so both
// tools pick the same track from the same file. Container tags are often missing or wrong, so
// the player can always choose a different track.
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  // Language codes and title words that mark a Chinese-language track (Cantonese, Mandarin or
  // unspecified Chinese).
  const CHINESE_CODES = new Set([
    "yue", "zh", "zho", "chi", "cmn", "nan", "hak", "wuu",
    "zh-hans", "zh-hant", "zh-hk", "zh-tw", "zh-cn", "zh-sg",
  ]);
  const CHINESE_TITLE_WORDS = [
    "chinese", "cantonese", "mandarin", "putonghua", "guoyu", "huayu",
    "中文", "汉语", "漢語", "华语", "華語", "国语", "國語",
    "普通话", "普通話", "粤", "粵", "粵語", "粤语", "廣東話", "广东话",
  ];
  const MANDARIN_CODES = new Set(["zh", "zho", "chi", "cmn", "zh-hans", "zh-cn", "zh-tw", "zh-hant"]);

  // Three-letter codes containers use, for languages whose code differs from the two-letter one.
  const ISO639_2 = {
    en: ["eng"], ja: ["jpn"], ko: ["kor"], fr: ["fre", "fra"], de: ["ger", "deu"], es: ["spa"],
    it: ["ita"], pt: ["por"], ru: ["rus"], nl: ["dut", "nld"], th: ["tha"], vi: ["vie"],
    id: ["ind"], ms: ["may", "msa"], hi: ["hin"], ar: ["ara"], tr: ["tur"], pl: ["pol"],
    sv: ["swe"], tl: ["tgl", "fil"],
  };

  // Languages a player can choose, with the English name used to match track titles.
  const LANGUAGES = {
    yue: "Cantonese", zh: "Mandarin", en: "English", ja: "Japanese", ko: "Korean", fr: "French",
    de: "German", es: "Spanish", it: "Italian", pt: "Portuguese", ru: "Russian", th: "Thai",
    vi: "Vietnamese", id: "Indonesian", ms: "Malay", hi: "Hindi", ar: "Arabic", tr: "Turkish",
    pl: "Polish", nl: "Dutch", sv: "Swedish", tl: "Tagalog",
  };

  const codeOf = (track) => (track.language || "").toLowerCase();
  const titleOf = (track) => (track.name || "").toLowerCase();

  function isChinese(track) {
    return CHINESE_CODES.has(codeOf(track)) || CHINESE_TITLE_WORDS.some((w) => titleOf(track).includes(w));
  }

  // Pick the index of the track most likely to carry `language`, from tracks shaped like
  // { language, name }. Returns 0 (the first track) when nothing matches.
  function selectAudioTrack(tracks, language) {
    const first = (test) => tracks.findIndex(test);
    const found = (i) => (i >= 0 ? i : null);
    if (language === "yue") {
      return found(first((t) => codeOf(t) === "yue" || titleOf(t).includes("cantonese"))) ??
        found(first(isChinese)) ?? 0;
    }
    if (language === "zh") {
      return found(first((t) => MANDARIN_CODES.has(codeOf(t)))) ?? found(first(isChinese)) ?? 0;
    }
    const codes = new Set([language, ...(ISO639_2[language] || [])]);
    const name = (LANGUAGES[language] || "").toLowerCase();
    return found(first((t) => codes.has(codeOf(t)) || (name && titleOf(t).includes(name)))) ?? 0;
  }

  // Language names by any code a container may use ("ja" or "jpn").
  const NAME_BY_CODE = { ...LANGUAGES, chi: "Chinese", zho: "Chinese", cmn: "Mandarin" };
  for (const [code, longer] of Object.entries(ISO639_2)) for (const c of longer) NAME_BY_CODE[c] = LANGUAGES[code];

  // A short label for a track, such as "2: 粵語 (yue, aac)".
  function describeTrack(track, index) {
    const code = codeOf(track) && codeOf(track) !== "und" ? codeOf(track) : "";
    const details = [code, track.codec].filter(Boolean).join(", ");
    return `${index + 1}: ${track.name || NAME_BY_CODE[code] || "Untitled"}${details ? ` (${details})` : ""}`;
  }

  SST.audio = { selectAudioTrack, describeTrack, isChinese, LANGUAGES };
})(globalThis);
