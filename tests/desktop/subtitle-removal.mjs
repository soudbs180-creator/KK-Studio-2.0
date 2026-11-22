import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const exe = resolve(process.argv[2]);
const cwd = mkdtempSync(join(resolve(process.argv[3]), "ocr-"));
const tools =
  process.env.KK_DESIGN_FFMPEG_DIR || join(dirname(exe), "ffmpeg/bin");
const options = { cwd, windowsHide: true };
const ffmpeg = (...args) =>
  execFileSync(join(tools, "ffmpeg.exe"), ["-v", "error", ...args], options);
const events = "1\n00:00:00,500 --> 00:00:01,500\nLOCAL CAPTIONS\n";
writeFileSync(join(cwd, "captions.srt"), events);
writeFileSync(
  join(cwd, "heading.srt"),
  events
    .replace("00:00:00,500", "00:00:00,000")
    .replace("01,500", "02,500")
    .replace("LOCAL CAPTIONS", "KEEP TITLE"),
);
ffmpeg(
  "-f",
  "lavfi",
  "-i",
  "color=#202020:s=640x360:r=24:d=2.5",
  "-f",
  "lavfi",
  "-i",
  "sine=d=2.5",
  "-vf",
  "subtitles=heading.srt:force_style='Fontname=Arial,FontSize=32,Alignment=8,MarginV=25',subtitles=captions.srt:force_style='Fontname=Arial,FontSize=32,MarginV=28',drawbox=x=290:y=300:w=60:h=12:color=white:t=fill:enable='gte(t,1.75)'",
  "-c:v",
  "mpeg4",
  "-q:v",
  "2",
  "-c:a",
  "aac",
  "source.mp4",
);
const hash = () =>
  createHash("sha256")
    .update(readFileSync(join(cwd, "source.mp4")))
    .digest("hex");
const original = hash();
execFileSync(
  exe,
  ["--edit-media", "erase-subtitles", "result.mp4", "source.mp4"],
  options,
);
const count = (file, time, y) =>
  ffmpeg(
    "-ss",
    String(time),
    "-i",
    file,
    "-vf",
    `crop=640:${y === 0 ? 210 : 130}:0:${y},format=gray`,
    "-frames:v",
    "1",
    "-f",
    "rawvideo",
    "pipe:1",
  ).reduce((n, v) => n + Number(v > 165), 0);
const caption = count("source.mp4", 1, 230);
const cleaned = count("result.mp4", 1, 230);
const heading = count("source.mp4", 1, 0);
const preservedHeading = count("result.mp4", 1, 0);
const after = count("source.mp4", 2, 230);
const preservedAfter = count("result.mp4", 2, 230);
assert.ok(
  caption > 500 && cleaned < caption * 0.12,
  JSON.stringify({ caption, cleaned }),
);
assert.ok(
  heading > 500 && Math.abs(heading - preservedHeading) < heading * 0.12,
);
assert.ok(after > 600 && Math.abs(after - preservedAfter) < after * 0.08);
const streams = JSON.parse(
  execFileSync(
    join(tools, "ffprobe.exe"),
    ["-v", "error", "-show_streams", "-of", "json", "result.mp4"],
    options,
  ),
).streams;
assert.deepEqual(
  streams.map((s) => s.codec_type),
  ["video", "audio"],
);
assert.equal(Number(streams[0].nb_frames), 60);
assert.equal(hash(), original);
ffmpeg(
  "-f",
  "lavfi",
  "-i",
  "color=gray:s=160x96:r=4:d=1",
  "-c:v",
  "mpeg4",
  "blank.mp4",
);
const missing = spawnSync(
  exe,
  ["--edit-media", "erase-subtitles", "missing.mp4", "blank.mp4"],
  options,
);
assert.equal(missing.status, 1);
assert.equal(existsSync(join(cwd, "missing.mp4")), false);
console.log(
  JSON.stringify({
    passed: true,
    cwd,
    original,
    caption,
    cleaned,
    heading,
    preservedHeading,
    after,
    preservedAfter,
    frames: 60,
    audio: streams[1].codec_name,
  }),
);
