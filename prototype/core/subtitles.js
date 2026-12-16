// Reading subtitle files and pairing them with videos.
// This small reader handles SRT and WebVTT. The real build should use an established
// subtitle library instead (see DESIGN.md, Library).
(function (root) {
  "use strict";
  const SST = (root.SST = root.SST || {});

  // "00:01:02,500", "01:02.500" or "1:02:03.25" -> seconds.
  function parseTime(stamp) {
    const parts = stamp.trim().replace(",", ".").split(":").map(Number);
    if (parts.some(Number.isNaN)) return NaN;
    return parts.reduce((total, part) => total * 60 + part, 0);
  }

  // Remove styling such as <i>, </font> and {\an8}, which players hide.
  function cleanText(text) {
    return text.replace(/<[^>]*>/g, "").replace(/\{\\[^}]*\}/g, "").trim();
  }

  // Turn SRT or VTT text into a list of lines: { start, end, text } in seconds.
  function parseSubtitles(content) {
    const blocks = content.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split(/\n\s*\n/);
    const cues = [];
    for (const block of blocks) {
      const rows = block.split("\n");
      const timing = rows.findIndex((row) => row.includes("-->"));
      if (timing < 0) continue;
      const [from, to] = rows[timing].split("-->");
      const start = parseTime(from);
      const end = parseTime(to.trim().split(/\s+/)[0]); // VTT may add settings after the time
      const text = cleanText(rows.slice(timing + 1).join("\n"));
      if (!Number.isNaN(start) && !Number.isNaN(end) && end > start && text) {
        cues.push({ start, end, text });
      }
    }
    return cues.sort((a, b) => a.start - b.start);
  }

  const VIDEO = /\.(mp4|m4v|webm|mkv|mov|ogv)$/i;
  const SUBTITLE = /\.(srt|vtt)$/i;
  const stem = (name) => name.replace(/\.[^.]+$/, "").toLowerCase();

  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

  // Suggest a video for every subtitle file. These are only suggestions; the player can change
  // any of them. Files with matching names are paired first (a subtitle may carry an extra
  // language tag, so "ep01.yue.srt" matches "ep01.mp4"). The remaining subtitles and videos
  // are then paired in name order. Any subtitle left over gets no video.
  //
  // `kept` holds pairings to leave alone (subtitle name -> video name, or "" for none), so
  // adding more files never reshuffles pairings the player has already seen or chosen.
  function pairFiles(files, kept = new Map()) {
    const videos = files.filter((f) => VIDEO.test(f.name)).sort(byName);
    const subtitles = files.filter((f) => SUBTITLE.test(f.name)).sort(byName);
    const video = new Map();
    const taken = new Set();
    for (const sub of subtitles) {
      if (!kept.has(sub.name)) continue;
      const match = videos.find((v) => v.name === kept.get(sub.name)) || null;
      video.set(sub, match);
      if (match) taken.add(match);
    }
    for (const sub of subtitles) {
      if (video.has(sub)) continue;
      const base = stem(sub.name);
      const match = videos.find((v) => !taken.has(v) && (base === stem(v.name) || base.startsWith(stem(v.name) + ".")));
      if (match) {
        video.set(sub, match);
        taken.add(match);
      }
    }
    const spareVideos = videos.filter((v) => !taken.has(v));
    for (const sub of subtitles) {
      if (!video.has(sub) && spareVideos.length) video.set(sub, spareVideos.shift());
    }
    return {
      videos,
      pairs: subtitles.map((subtitle) => ({ subtitle, video: video.get(subtitle) ?? null })),
    };
  }

  SST.subtitles = { parseTime, parseSubtitles, pairFiles };
})(globalThis);
