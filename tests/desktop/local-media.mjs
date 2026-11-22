import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  renameSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";

const exe = resolve(process.argv[2]);
if (process.argv.includes("--bundled")) {
  delete process.env.KK_DESIGN_FFMPEG_DIR;
  delete process.env.KK_DESIGN_WHISPER_DIR;
  process.env.PATH = join(process.env.SystemRoot, "System32");
  for (const name of ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"]) {
    process.env[name] = "http://127.0.0.1:9";
  }
}
const dir = mkdtempSync(join(process.argv[3] || tmpdir(), "kk-media-"));
const ffmpeg = join(
  process.env.KK_DESIGN_FFMPEG_DIR || join(dirname(exe), "ffmpeg/bin"),
  "ffmpeg.exe",
);
const ffprobe = join(dirname(ffmpeg), "ffprobe.exe");
const options = { cwd: dir, windowsHide: true };
const run = (...args) => execFileSync(exe, ["--edit-media", ...args], options);
const create = (...args) =>
  execFileSync(ffmpeg, ["-v", "error", ...args], options);
const read = (file) => readFileSync(join(dir, file));
const hash = (file) => createHash("sha256").update(read(file)).digest("hex");
const inspect = (file) =>
  JSON.parse(
    execFileSync(
      ffprobe,
      ["-v", "error", "-show_streams", "-show_format", "-of", "json", file],
      options,
    ),
  );
function fails(...args) {
  const result = spawnSync(exe, ["--edit-media", ...args], options);
  assert.equal(result.status, 1, String(result.stderr));
}

create(
  "-f",
  "lavfi",
  "-i",
  "color=red:s=160x96:r=25:d=1",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:duration=1",
  "-c:v",
  "mpeg4",
  "-c:a",
  "aac",
  "first.mp4",
);
create(
  "-f",
  "lavfi",
  "-i",
  "color=blue:s=96x160:r=24:d=1",
  "-c:v",
  "mpeg4",
  "无声 第二段.mp4",
);
const originals = [hash("first.mp4"), hash("无声 第二段.mp4")];
run("merge", "sequence.mp4", "first.mp4", "无声 第二段.mp4");
function centerPixel(time, file = "sequence.mp4") {
  return create(
    "-ss",
    String(time),
    "-i",
    file,
    "-vf",
    "crop=2:2:(iw-2)/2:(ih-2)/2",
    "-frames:v",
    "1",
    "-pix_fmt",
    "rgb24",
    "-f",
    "rawvideo",
    "pipe:1",
  );
}
assert.ok(centerPixel(0.4)[0] > 230, "first shot is red");
assert.equal(inspect("sequence.mp4").streams[0].codec_name, "h264");
assert.ok(centerPixel(1.5)[2] > 230, "second shot is blue");
create(
  "-i",
  "first.mp4",
  "-vf",
  "drawbox=x=72:y=44:w=16:h=8:color=white:t=fill",
  "-c:v",
  "mpeg4",
  "-c:a",
  "copy",
  "文字.mp4",
);
const markedHash = hash("文字.mp4");
assert.ok(centerPixel(0.4, "文字.mp4")[1] > 210);
run("erase-text", "去文字.mp4", "0.43", "0.43", "0.57", "0.57", "文字.mp4");
assert.ok(centerPixel(0.4, "去文字.mp4")[1] < 30);
assert.ok(centerPixel(0.4, "去文字.mp4")[0] > 220);
assert.equal(inspect("去文字.mp4").streams[1].codec_type, "audio");
assert.equal(hash("文字.mp4"), markedHash);
fails("erase-text", "bad.mp4", "0.6", "0.9", "0.2", "0.8", "文字.mp4");
fails(
  "erase-text",
  "bad.mp4",
  "0",
  "0",
  "0.5",
  "1",
  "0.5",
  "0",
  "1",
  "1",
  "文字.mp4",
);
assert.equal(existsSync(join(dir, "bad.mp4")), false);
assert.ok(Math.abs(Number(inspect("sequence.mp4").format.duration) - 2) < 0.12);
run("trim", "cut.mp4", "0.25", "0.75", "sequence.mp4");
assert.ok(Math.abs(Number(inspect("cut.mp4").format.duration) - 0.5) < 0.1);
run("audio", "voice.wav", "first.mp4");
assert.equal(inspect("voice.wav").streams[0].codec_name, "pcm_s16le");
run("soundtrack", "dub.mp4", "无声 第二段.mp4", "voice.wav");
assert.deepEqual(
  inspect("dub.mp4").streams.map((s) => s.codec_type),
  ["video", "audio"],
);
writeFileSync(
  join(dir, "captions.srt"),
  "1\n00:00:00,200 --> 00:00:00,750\n中文 test\n",
);
run("vtt", "captions.vtt", "captions.srt");
assert.match(
  read("captions.vtt").toString(),
  /00:00\.200 --> 00:00\.750[\s\S]*中文 test/,
);
run("srt", "back.srt", "captions.vtt");
assert.match(
  read("back.srt").toString(),
  /00:00:00,200 --> 00:00:00,750[\s\S]*中文 test/,
);
fails("audio", "first.mp4", "first.mp4");
fails("audio", "voice.wav", "first.mp4");
fails("trim", "invalid.mp4", "0", "15", "first.mp4");
fails("audio", "silent.wav", "无声 第二段.mp4");
assert.equal(existsSync(join(dir, "invalid.mp4")), false);
assert.equal(existsSync(join(dir, "silent.wav")), false);
assert.deepEqual([hash("first.mp4"), hash("无声 第二段.mp4")], originals);
writeFileSync(
  join(dir, "narration.txt"),
  "Welcome to the design studio. This recording was created on this computer.",
);
run("speak", "narration.wav", "narration.txt");
assert.ok(Number(inspect("narration.wav").format.duration) > 1);
run("transcribe", "transcript.srt", "narration.wav");
const transcript = read("transcript.srt").toString();
assert.match(transcript, /design studio/i);
writeFileSync(
  join(dir, "中文文稿.txt"),
  "我们现在用本地语音为这个设计项目制作旁白。",
);
run("speak", "中文旁白.wav", "中文文稿.txt");
assert.ok(Number(inspect("中文旁白.wav").format.duration) > 1);
run("sequence", "source.kkcut", "first.mp4", "无声 第二段.mp4");
run("timeline", "transition", "source.kkcut", "fade.kkcut", "1", "0.4");
run("timeline", "export", "fade.kkcut", "fade.mp4");
const blended = [...centerPixel(0.8, "fade.mp4").subarray(0, 3)];
assert.ok(
  blended[0] > 75 && blended[2] > 75 && blended[1] < 15,
  String(blended),
);
const fadeDuration = Number(inspect("fade.mp4").format.duration);
assert.ok(Math.abs(fadeDuration - 1.6) < 0.09, String(fadeDuration));
create("-f", "lavfi", "-i", "sine=frequency=880:duration=1", "overlay.wav");
run(
  "timeline",
  "add-track",
  "fade.kkcut",
  "layer1.kkcut",
  "0.2",
  "0.5",
  "overlay.wav",
);
run(
  "timeline",
  "add-track",
  "layer1.kkcut",
  "layer2.kkcut",
  "0.4",
  "1",
  "voice.wav",
);
run("timeline", "export", "layer2.kkcut", "layer2.mp4");
const toneAmplitude = (file, time, hz) => {
  const pcm = create(
    "-ss",
    String(time),
    "-i",
    file,
    "-t",
    "0.1",
    "-map",
    "0:a:0",
    "-ar",
    "48000",
    "-ac",
    "1",
    "-f",
    "s16le",
    "pipe:1",
  );
  let real = 0,
    imaginary = 0;
  for (let i = 0; i < pcm.length / 2; i++) {
    const angle = (2 * Math.PI * hz * i) / 48000;
    const sample = pcm.readInt16LE(i * 2);
    real += sample * Math.cos(angle);
    imaginary += sample * Math.sin(angle);
  }
  return (4 * Math.hypot(real, imaginary)) / pcm.length;
};
const overlayBefore = toneAmplitude("layer2.mp4", 0.03, 880);
const overlayAfter = toneAmplitude("layer2.mp4", 0.3, 880);
assert.ok(
  overlayBefore < 100 && overlayAfter > 650,
  String([overlayBefore, overlayAfter]),
);
run("timeline", "remove-track", "layer2.kkcut", "removed.kkcut", "1");
run("timeline", "export", "removed.kkcut", "removed.mp4");
assert.ok(toneAmplitude("removed.mp4", 0.3, 880) < 100);
fails(
  "timeline",
  "add-track",
  "source.kkcut",
  "bad-track.kkcut",
  "9",
  "1",
  "overlay.wav",
);
assert.equal(existsSync(join(dir, "bad-track.kkcut")), false);
run("timeline", "waveform", "fade.kkcut", "wave.png");
assert.deepEqual(
  [read("wave.png").readUInt32BE(16), read("wave.png").readUInt32BE(20)],
  [1200, 180],
);
assert.ok(read("wave.png").length > 1000);
fails(
  "timeline",
  "transition",
  "source.kkcut",
  "invalid-fade.kkcut",
  "1",
  "1.1",
);
assert.equal(existsSync(join(dir, "invalid-fade.kkcut")), false);
run("timeline", "move", "source.kkcut", "moved.kkcut", "2", "1");
run("timeline", "split", "moved.kkcut", "split.kkcut", "1", "0.4");
run("timeline", "trim", "split.kkcut", "trimmed.kkcut", "3", "0.1", "0.9");
run("timeline", "soundtrack", "trimmed.kkcut", "dubbed.kkcut", "narration.wav");
run("timeline", "undo", "dubbed.kkcut", "undo.kkcut");
run("timeline", "redo", "undo.kkcut", "redo.kkcut");
run("timeline", "inspect", "redo.kkcut", "timeline.json");
const history = JSON.parse(read("timeline.json"));
assert.equal(history.history[history.revision].video.length, 3);
assert.ok(Number.isInteger(history.history[history.revision].soundtrack));
assert.equal(history.history[history.revision - 1].soundtrack, null);
for (const name of ["first.mp4", "无声 第二段.mp4", "narration.wav"]) {
  renameSync(join(dir, name), join(dir, "offline-" + name));
}
run("timeline", "export", "redo.kkcut", "timeline.mp4");
assert.ok(
  centerPixel(0.15, "timeline.mp4")[2] > 230,
  "reordered first shot is blue",
);
assert.ok(
  centerPixel(1.4, "timeline.mp4")[0] > 230,
  "reordered last shot is red",
);
const timelineDuration = Number(inspect("timeline.mp4").format.duration);
assert.ok(Math.abs(timelineDuration - 1.8) < 0.2);
fails("timeline", "split", "source.kkcut", "rejected.kkcut", "1", "30");
assert.equal(existsSync(join(dir, "rejected.kkcut")), false);
console.log(
  JSON.stringify(
    {
      dir,
      originals,
      operations: [
        "merge",
        "trim",
        "erase-text",
        "audio",
        "soundtrack",
        "vtt",
        "srt",
        "speak",
        "transcribe",
      ],
      transcript,
      timelineDuration,
      fadeDuration,
      blended,
      overlayBefore,
      overlayAfter,
      timelineVersions: history.history.length,
      timelineExportedOffline: true,
      firstFrame: "red",
      secondFrame: "blue",
      duration: inspect("sequence.mp4").format.duration,
      dubTracks: inspect("dub.mp4").streams.map((s) => s.codec_type),
      inputPreserved: true,
    },
    null,
    2,
  ),
);
