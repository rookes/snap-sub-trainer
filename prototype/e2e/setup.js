// Makes the test videos once, with ffmpeg, in prototype/e2e/media/ (git-ignored).
//   sample.mp4  60 s of test pattern for the sample subtitles
//   dual.mkv    10 s, two audio tracks: 1 Japanese (440 Hz tone, the default), 2 Cantonese (880 Hz)
//   dual.mp4    the same as an MP4
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async () => {
  const dir = path.join(__dirname, "media");
  fs.mkdirSync(dir, { recursive: true });
  const make = (name, args) => {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) execFileSync("ffmpeg", ["-v", "error", "-y", ...args, file]);
  };
  make("sample.mp4", ["-f", "lavfi", "-i", "testsrc=size=320x180:rate=12", "-t", "60", "-pix_fmt", "yuv420p"]);
  const dual = [
    "-f", "lavfi", "-i", "testsrc=size=320x180:rate=12:duration=30",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=30",
    "-f", "lavfi", "-i", "sine=frequency=880:duration=30",
    "-map", "0:v", "-map", "1:a", "-map", "2:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
    "-metadata:s:a:0", "language=jpn", "-metadata:s:a:0", "title=Japanese",
    "-metadata:s:a:1", "language=yue", "-metadata:s:a:1", "title=粵語",
    "-disposition:a:0", "default", "-disposition:a:1", "0",
  ];
  make("dual.mkv", dual);
  make("dual.mp4", dual);
};
