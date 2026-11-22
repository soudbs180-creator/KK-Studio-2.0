import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createHash } from "node:crypto";

const exe = resolve(process.argv[2]);
const cwd = mkdtempSync(join(resolve(process.argv[3]), "voice-generation-"));
const options = { cwd, windowsHide: true, timeout: 600000 };
const edit = (...args) => execFileSync(exe, ["--edit-media", ...args], options);
const write = (name, text) => writeFileSync(join(cwd, name), text);
const hash = (name) =>
  createHash("sha256")
    .update(readFileSync(join(cwd, name)))
    .digest("hex");
write(
  "first.txt",
  "The garden is quiet. The morning light falls across the windows of the station.",
);
write(
  "second.txt",
  "Please open the blue door and bring the green paper to the table.",
);
write(
  "direction.txt",
  "A fictional adult narrator with a warm, low voice, measured pace and a clear British accent.",
);
edit("voice-design", "designed.wav", "first.txt", "direction.txt");
const sample = hash("designed.wav");
edit("voice-clone", "cloned.wav", "second.txt", "designed.wav");
assert.equal(hash("designed.wav"), sample);
assert.notEqual(hash("cloned.wav"), sample);
const receipt = { cwd, designed: sample, cloned: hash("cloned.wav") };
for (const [file, expected] of [
  ["designed", /garden/i],
  ["cloned", /blue door/i],
]) {
  const info = JSON.parse(
    execFileSync(
      join(dirname(exe), "ffmpeg/bin/ffprobe.exe"),
      ["-v", "error", "-show_streams", "-of", "json", file + ".wav"],
      options,
    ),
  ).streams[0];
  assert.equal(info.codec_name, "pcm_s16le");
  assert.ok(Number(info.duration) > 2);
  edit("transcribe", file + ".srt", file + ".wav");
  const transcript = readFileSync(join(cwd, file + ".srt"), "utf8");
  assert.match(transcript, expected);
  receipt[file + "Duration"] = Number(info.duration);
  receipt[file + "Transcript"] = transcript;
}
console.log(JSON.stringify(receipt));
