import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const exe = resolve(process.argv[2]);
const work = mkdtempSync(join(resolve(process.argv[3]), "voice-separation-"));
const options = { cwd: work, windowsHide: true, timeout: 180000 };
const media = (...args) =>
  execFileSync(exe, ["--edit-media", ...args], options);
const ffmpeg = (...args) =>
  execFileSync(
    join(dirname(exe), "ffmpeg/bin/ffmpeg.exe"),
    ["-v", "error", ...args],
    { ...options, maxBuffer: 16 * 1024 * 1024 },
  );
writeFileSync(
  join(work, "narration.txt"),
  "The morning train leaves the station. The design team checks every picture, every film, and every sound before the new release.",
);
media("speak", "reference.wav", "narration.txt");
ffmpeg(
  "-i",
  "reference.wav",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=196:sample_rate=44100",
  "-filter_complex",
  "[0:a]aresample=44100[voice];[1:a]volume=1.5[tone];[voice][tone]amix=duration=first:normalize=0",
  "-ac",
  "2",
  "mixture.wav",
);
media("isolate-voice", "人声.wav", "mixture.wav");
function samples(file) {
  const bytes = ffmpeg(
    "-i",
    file,
    "-ar",
    "44100",
    "-ac",
    "1",
    "-f",
    "f32le",
    "pipe:1",
  );
  return new Float32Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
  );
}
const reference = samples("reference.wav");
function quality(file) {
  const audio = samples(file);
  assert.equal(audio.length, reference.length);
  let signal = 0,
    output = 0,
    covariance = 0;
  for (let i = 0; i < audio.length; i++) {
    signal += reference[i] ** 2;
    output += audio[i] ** 2;
    covariance += audio[i] * reference[i];
  }
  const projected = covariance ** 2 / signal;
  return 10 * Math.log10(projected / (output - projected));
}
const originalDb = quality("mixture.wav");
const separatedDb = quality("人声.wav");
assert.ok(
  separatedDb > originalDb + 6,
  JSON.stringify({ originalDb, separatedDb }),
);
console.log(
  JSON.stringify({
    work,
    seconds: reference.length / 44100,
    originalDb,
    separatedDb,
  }),
);
