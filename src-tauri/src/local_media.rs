use serde::Deserialize;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tempfile::Builder;
#[path = "local_gif.rs"]
pub(crate) mod gif;
#[path = "local_narration.rs"]
mod narration;
#[path = "clip_project.rs"]
pub(crate) mod project;
#[cfg(windows)]
#[path = "local_subtitle_removal.rs"]
mod subtitle_removal;
#[path = "local_voice_models.rs"]
mod voice_models;

#[derive(Copy, Clone, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Edit {
    Merge,
    Sequence,
    Trim,
    EraseText,
    EraseSubtitles,
    Soundtrack,
    Audio,
    IsolateVoice,
    VoiceClone,
    VoiceDesign,
    Speak,
    Transcribe,
    Srt,
    Vtt,
}

impl Edit {
    fn extension(self) -> &'static str {
        match self {
            Self::Sequence => "kkcut",
            Self::Audio
            | Self::IsolateVoice
            | Self::VoiceClone
            | Self::VoiceDesign
            | Self::Speak => "wav",
            Self::Srt | Self::Transcribe => "srt",
            Self::Vtt => "vtt",
            _ => "mp4",
        }
    }
    fn validate(self, count: usize, range: &[f64]) -> Result<(), String> {
        let correct = match self {
            Self::Merge | Self::Sequence => (2..=32).contains(&count),
            Self::Soundtrack | Self::VoiceClone | Self::VoiceDesign => count == 2,
            _ => count == 1,
        };
        if !correct {
            return Err(
                "素材数量不符合操作要求：拼接需 2–32 段，配音需视频和音轨，音色克隆与设计需文稿和参考素材，其余操作需一个文件。"
                    .into(),
            );
        }
        if self == Self::Trim {
            if !matches!(range, [a,b] if a.is_finite() && b.is_finite() && *a >= 0.0 && a < b) {
                return Err("请给出有效的起止秒数，例如 1.5 5。".into());
            }
        } else if self == Self::EraseText {
            if range.is_empty()
                || range.len() > 32
                || range.len() % 4 != 0
                || !range.chunks_exact(4).all(|r| {
                    r.iter().all(|v| (0.0..=1.0).contains(v))
                        && r[0] < r[2]
                        && r[1] < r[3]
                        && !(r[0] == 0.0 && r[1] == 0.0 && r[2] == 1.0 && r[3] == 1.0)
                })
            {
                return Err("每个文字区域需要四个 0 至 1 的坐标（左、上、右、下），最多八个区域，区域外须保留背景。".into());
            }
        } else if !range.is_empty() {
            return Err("此操作不接受数值参数。".into());
        }
        Ok(())
    }
}

fn executable(name: &str) -> Result<PathBuf, String> {
    let filename = format!("{name}{}", std::env::consts::EXE_SUFFIX);
    let path = if let Some(root) = std::env::var_os("KK_DESIGN_FFMPEG_DIR") {
        Some(PathBuf::from(root).join(filename))
    } else {
        let portable = std::env::current_exe()
            .ok()
            .and_then(|exe| exe.parent().map(|p| p.join("ffmpeg").join("bin")));
        portable
            .into_iter()
            .chain(std::env::split_paths(
                &std::env::var_os("PATH").unwrap_or_default(),
            ))
            .filter(|p| p.is_absolute())
            .map(|p| p.join(&filename))
            .find(|p| p.is_file())
    };
    path.filter(|p| p.is_absolute() && p.is_file())
        .ok_or_else(|| {
            format!(
                "未找到媒体组件 {name}。请用 KK Design 安装包修复安装，或检查自定义媒体工具目录。"
            )
        })
}

fn command(name: &str) -> Result<Command, String> {
    let mut cmd = Command::new(executable(name)?);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd.stdin(Stdio::null()).args(["-v", "error"]);
    Ok(cmd)
}

fn h264_encoder() -> Result<&'static str, String> {
    static ENCODER: std::sync::OnceLock<Result<&'static str, String>> = std::sync::OnceLock::new();
    ENCODER
        .get_or_init(|| {
            let output = command("ffmpeg")?
                .args(["-hide_banner", "-encoders"])
                .output()
                .map_err(|e| e.to_string())?;
            let encoders = String::from_utf8_lossy(&output.stdout);
            ["libopenh264", "libx264"]
                .into_iter()
                .find(|encoder| {
                    encoders
                        .lines()
                        .any(|line| line.split_whitespace().nth(1) == Some(*encoder))
                })
                .ok_or_else(|| "媒体组件缺少 H.264 编码器，请修复安装或检查自定义版本。".into())
        })
        .clone()
}

const INPUT_OPTIONS: [&str; 4] = [
    "-protocol_whitelist",
    "file",
    "-format_whitelist",
    "mov,matroska,webm,wav,mp3,flac,ogg,aac,srt,webvtt,ass",
];
fn input(cmd: &mut Command, path: &Path) {
    cmd.args(INPUT_OPTIONS).arg("-i").arg(path);
}

fn probe(path: &Path) -> Result<(f64, bool), String> {
    probe_duration(path, false)
}

fn probe_duration(path: &Path, picture_only: bool) -> Result<(f64, bool), String> {
    let mut cmd = command("ffprobe")?;
    cmd.args([
        "-show_entries",
        "format=duration:stream=codec_type,duration",
        "-of",
        "json",
    ]);
    input(&mut cmd, path);
    let out = cmd.output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err("无法读取素材的音视频信息。".into());
    }
    let info: serde_json::Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    let streams = info["streams"].as_array().ok_or("视频流缺失")?;
    let video = streams
        .iter()
        .find(|s| s["codec_type"] == "video")
        .ok_or("素材没有视频轨道。")?;
    let seconds = |v: &serde_json::Value| {
        v.as_str()
            .and_then(|t| t.parse::<f64>().ok())
            .filter(|s| s.is_finite() && *s > 0.0)
    };
    let format_duration = seconds(&info["format"]["duration"]);
    let duration = (if picture_only {
        seconds(&video["duration"]).or(format_duration)
    } else {
        format_duration
    })
    .ok_or("视频时长无效")?;
    Ok((duration, streams.iter().any(|s| s["codec_type"] == "audio")))
}

fn render(cmd: &mut Command, out: &Path) -> Result<(), String> {
    cmd.args(["-nostdin", "-y"]).arg(out);
    let result = cmd.output().map_err(|e| e.to_string())?;
    if !result.status.success() {
        return Err(format!(
            "FFmpeg 导出失败：{}",
            String::from_utf8_lossy(&result.stderr)
                .chars()
                .take(600)
                .collect::<String>()
        ));
    }
    if std::fs::metadata(out).map_err(|e| e.to_string())?.len() == 0 {
        return Err("导出文件为空。".into());
    }
    Ok(())
}

fn erase_text(file: &Path, target: &Path, regions: &[f64]) -> Result<(), String> {
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    // Decode the mask through the same autorotation path as the exported video.
    let mut mask_filter = String::from("format=gray,lut=y=0");
    for r in regions.chunks_exact(4) {
        mask_filter.push_str(&format!(
            ",drawbox=x=floor(iw*{:.12}):y=floor(ih*{:.12}):w=ceil(iw*{:.12})-x:h=ceil(ih*{:.12})-y:color=white:t=fill",
            r[0], r[1], r[2], r[3]
        ));
    }
    let mut mask = command("ffmpeg")?;
    input(&mut mask, file);
    mask.args([
        "-map",
        "0:v:0",
        "-vf",
        &mask_filter,
        "-frames:v",
        "1",
        "-update",
        "1",
    ]);
    let mask_path = work.path().join("regions.pgm");
    render(&mut mask, &mask_path)?;
    // P5 has a text header; a zero byte is an unmasked pixel in the decoded 8-bit image.
    if !std::fs::read(mask_path)
        .map_err(|e| e.to_string())?
        .contains(&0)
    {
        return Err("所选区域覆盖整幅画面，请保留用于修复的背景。".into());
    }

    let mut cmd = command("ffmpeg")?;
    cmd.current_dir(work.path());
    input(&mut cmd, file);
    cmd.args([
        "-map",
        "0:v:0",
        "-map",
        "0:a?",
        "-vf",
        "removelogo=regions.pgm",
        "-c:v",
        h264_encoder()?,
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
    ]);
    render(
        &mut cmd,
        &dunce::canonicalize(target).map_err(|e| e.to_string())?,
    )
}

fn transcribe(file: &Path, target: &Path) -> Result<(), String> {
    let dir = match std::env::var_os("KK_DESIGN_WHISPER_DIR") {
        Some(path) => PathBuf::from(path),
        None => std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|p| p.join("whisper")))
            .ok_or("无法定位本机转写模型。")?,
    };
    let engine = dir.join(format!("whisper-cli{}", std::env::consts::EXE_SUFFIX));
    let model = dir.join("ggml-base.bin");
    if !dir.is_absolute() || !engine.is_file() || !model.is_file() {
        return Err(
            "基础语音转写组件不完整，请用 KK Design 安装包修复安装，或检查自定义转写目录。".into(),
        );
    }
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    let wav = work.path().join("input.wav");
    let mut decode = command("ffmpeg")?;
    input(&mut decode, file);
    decode.args([
        "-map",
        "0:a:0",
        "-ar",
        "16000",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
    ]);
    render(&mut decode, &wav)?;
    // The Windows CLI parses narrow argv. Keep all media paths relative to the job directory.
    let local_model = work.path().join("model.bin");
    if std::fs::hard_link(&model, &local_model).is_err() {
        std::fs::copy(&model, &local_model).map_err(|e| format!("无法读取基础转写模型：{e}"))?;
    }
    let mut infer = Command::new(engine);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        infer.creation_flags(0x08000000);
    }
    let result = infer
        .current_dir(work.path())
        .args(["-m", "model.bin"])
        .args(["-f", "input.wav", "-l", "auto", "-osrt", "-of", "result"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|e| e.to_string())?;
    let subtitle = work.path().join("result.srt");
    if !result.success() || std::fs::metadata(&subtitle).map_or(true, |m| m.len() == 0) {
        return Err("本机转写没有产生有效字幕，请核对语音素材与模型。".into());
    }
    std::fs::copy(subtitle, target).map_err(|e| e.to_string())?;
    Ok(())
}

fn merge(
    files: &[PathBuf],
    fades: &std::collections::BTreeMap<usize, f64>,
    out: &Path,
) -> Result<(), String> {
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    let mut manifest = String::new();
    let mut durations = Vec::new();
    for (i, file) in files.iter().enumerate() {
        let (duration, audio) = probe(file)?;
        let mut cmd = command("ffmpeg")?;
        input(&mut cmd, file);
        if !audio {
            cmd.args(["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]);
        }
        cmd.args(["-map","0:v:0","-map",if audio {"0:a:0"} else {"1:a:0"},
            "-vf","scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30",
            "-af","apad","-t",&duration.to_string(),"-c:v",h264_encoder()?,"-pix_fmt","yuv420p","-c:a","aac","-ar","48000","-ac","2"]);
        let name = format!("clip{i}.mp4");
        render(&mut cmd, &work.path().join(&name))?;
        durations.push((duration * 30.0).round() / 30.0);
        manifest.push_str(&format!("file '{name}'\n"));
    }
    if !fades.is_empty() {
        let mut cmd = command("ffmpeg")?;
        let mut graph = Vec::new();
        for i in 0..files.len() {
            input(&mut cmd, &work.path().join(format!("clip{i}.mp4")));
            graph.push(format!("[{i}:v]settb=AVTB,setpts=PTS-STARTPTS[v{i}]"));
            graph.push(format!(
                "[{i}:a]atrim=duration={},asetpts=PTS-STARTPTS[a{i}]",
                durations[i]
            ));
        }
        let (mut video, mut audio) = ("v0".to_owned(), "a0".to_owned());
        let mut elapsed = durations[0];
        for (i, &duration) in durations.iter().enumerate().skip(1) {
            if let Some(&fade) = fades.get(&i) {
                elapsed -= fade;
                graph.push(format!(
                    "[{video}][v{i}]xfade=duration={fade:.6}:offset={elapsed:.6}[mixv{i}]"
                ));
                graph.push(format!("[{audio}][a{i}]acrossfade=d={fade:.6}[mixa{i}]"));
            } else {
                graph.push(format!("[{video}][v{i}]concat=n=2:v=1:a=0[mixv{i}]"));
                graph.push(format!("[{audio}][a{i}]concat=n=2:v=0:a=1[mixa{i}]"));
            }
            (video, audio) = (format!("mixv{i}"), format!("mixa{i}"));
            elapsed += duration;
        }
        cmd.args([
            "-filter_complex_threads",
            "2",
            "-filter_complex",
            &graph.join(";"),
            "-map",
            &format!("[{video}]"),
            "-map",
            &format!("[{audio}]"),
            "-c:v",
            h264_encoder()?,
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
        ]);
        return render(&mut cmd, out);
    }
    let list = work.path().join("clips.txt");
    std::fs::write(&list, manifest).map_err(|e| e.to_string())?;
    let mut cmd = command("ffmpeg")?;
    cmd.args([
        "-protocol_whitelist",
        "file",
        "-f",
        "concat",
        "-safe",
        "1",
        "-i",
    ])
    .arg(list)
    .args(["-c", "copy", "-movflags", "+faststart"]);
    render(&mut cmd, out)
}

fn edit(op: Edit, files: &[PathBuf], target: &Path, range: &[f64]) -> Result<(), String> {
    op.validate(files.len(), range)?;
    if op == Edit::Sequence {
        return project::create(files, target);
    }
    if !target
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(op.extension()))
    {
        return Err(format!("请选择 .{} 输出文件。", op.extension()));
    }
    if target.exists() {
        return Err("目标文件已存在，请使用新名称以保留原件。".into());
    }
    let files = files
        .iter()
        .map(|p| dunce::canonicalize(p).map_err(|e| e.to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    if files.iter().any(|p| !p.is_file()) {
        return Err("请选择本机文件。".into());
    }
    let parent = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let temp = Builder::new()
        .suffix(&format!(".{}", op.extension()))
        .tempfile_in(parent)
        .map_err(|e| e.to_string())?
        .into_temp_path();
    if op == Edit::Merge {
        merge(&files, &Default::default(), &temp)?;
    } else if op == Edit::Speak {
        narration::speak(&files[0], &temp)?;
    } else if op == Edit::Transcribe {
        transcribe(&files[0], &temp)?;
    } else if op == Edit::EraseText {
        erase_text(&files[0], &temp, range)?;
    } else if op == Edit::EraseSubtitles {
        #[cfg(windows)]
        subtitle_removal::erase(&files[0], &temp)?;
        #[cfg(not(windows))]
        return Err("自动检测字幕需要 Windows 本机 OCR。".into());
    } else if matches!(
        op,
        Edit::IsolateVoice | Edit::VoiceClone | Edit::VoiceDesign
    ) {
        voice_models::run(op, &files, &temp)?;
    } else {
        let mut cmd = command("ffmpeg")?;
        if op == Edit::Trim {
            let (duration, _) = probe(&files[0])?;
            if range[1] > duration {
                return Err("结束时间超出视频时长。".into());
            }
            cmd.args(["-ss", &range[0].to_string()]);
        }
        input(&mut cmd, &files[0]);
        match op {
            Edit::Trim => {
                cmd.args([
                    "-t",
                    &(range[1] - range[0]).to_string(),
                    "-map",
                    "0:v:0",
                    "-map",
                    "0:a:0?",
                    "-c:v",
                    h264_encoder()?,
                    "-c:a",
                    "aac",
                ]);
            }
            Edit::Soundtrack => {
                input(&mut cmd, &files[1]);
                let duration = probe_duration(&files[0], true)?.0;
                cmd.args([
                    "-map",
                    "0:v:0",
                    "-map",
                    "1:a:0",
                    "-c:v",
                    h264_encoder()?,
                    "-af",
                    "apad",
                    "-t",
                    &duration.to_string(),
                    "-c:a",
                    "aac",
                ]);
            }
            Edit::Audio => {
                cmd.args(["-map", "0:a:0", "-c:a", "pcm_s16le"]);
            }
            Edit::Srt | Edit::Vtt => {
                cmd.args([
                    "-map",
                    "0:s:0",
                    "-c:s",
                    if op == Edit::Vtt { "webvtt" } else { "srt" },
                ]);
            }
            Edit::Merge
            | Edit::Sequence
            | Edit::Speak
            | Edit::Transcribe
            | Edit::EraseText
            | Edit::EraseSubtitles
            | Edit::IsolateVoice
            | Edit::VoiceClone
            | Edit::VoiceDesign => {
                unreachable!()
            }
        }
        render(&mut cmd, &temp)?;
    }
    temp.persist_noclobber(target)
        .map_err(|e| format!("无法保存结果：{}", e.error))?;
    Ok(())
}

pub fn from_args(args: Vec<OsString>) -> Result<(), String> {
    if args.first().is_some_and(|a| a == "timeline") {
        return project::from_args(&args[1..]);
    }
    let op: Edit = args.first().and_then(|s| s.to_str()).and_then(|s| serde_json::from_value(s.into()).ok()).ok_or("用法：--edit-media merge|sequence|trim|erase-text|erase-subtitles|soundtrack|audio|isolate-voice|voice-clone|voice-design|speak|transcribe|srt|vtt 输出文件 [操作参数] 输入文件…")?;
    let target = args.get(1).ok_or("缺少输出文件名。")?;
    let (range, offset) = if matches!(op, Edit::Trim | Edit::EraseText) {
        let end = if op == Edit::Trim {
            4
        } else {
            args.len().saturating_sub(1)
        };
        let values = args
            .get(2..end)
            .ok_or("缺少操作参数或输入文件。")?
            .iter()
            .map(|s| {
                s.to_str()
                    .and_then(|s| s.parse::<f64>().ok())
                    .ok_or("操作数值无效。")
            })
            .collect::<Result<Vec<_>, _>>()?;
        (values, end)
    } else {
        (vec![], 2)
    };
    let files = args[offset..].iter().map(PathBuf::from).collect::<Vec<_>>();
    edit(op, &files, Path::new(target), &range)
}

#[tauri::command]
pub async fn edit_local_media(
    app: tauri::AppHandle,
    operation: Edit,
    range: Vec<f64>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    tauri::async_runtime::spawn_blocking(move || {
        let count = if matches!(
            operation,
            Edit::Merge | Edit::Sequence | Edit::Soundtrack | Edit::VoiceClone | Edit::VoiceDesign
        ) {
            2
        } else {
            1
        };
        operation.validate(count, &range)?;
        let mut files = Vec::new();
        for index in 0..count {
            let (title, extensions): (&str, &[&str]) = match (operation, index) {
                (Edit::VoiceClone | Edit::VoiceDesign, 0) => {
                    ("选择要朗读的 UTF-8 文稿", &["txt", "md"])
                }
                (Edit::VoiceClone, _) => (
                    "选择已获授权的参考音频",
                    &["wav", "mp3", "flac", "m4a", "ogg"],
                ),
                (Edit::VoiceDesign, _) => ("选择描述新音色的 UTF-8 文稿", &["txt", "md"]),
                (Edit::Speak, _) => ("选择 UTF-8 旁白文稿", &["txt", "md"]),
                (Edit::Srt | Edit::Vtt, _) => ("选择字幕文件", &["srt", "vtt", "ass"]),
                (Edit::Soundtrack, 1) => (
                    "选择要配入视频的音轨",
                    &["wav", "mp3", "m4a", "flac", "ogg", "aac"],
                ),
                (Edit::Audio | Edit::IsolateVoice | Edit::Transcribe, _) => (
                    "选择含音轨的文件",
                    &[
                        "mp4", "webm", "mov", "mkv", "wav", "mp3", "m4a", "flac", "ogg", "aac",
                    ],
                ),
                (Edit::Merge | Edit::Sequence, 0) => {
                    ("选择第一段视频", &["mp4", "webm", "mov", "mkv"])
                }
                (Edit::Merge | Edit::Sequence, 1) => {
                    ("选择第二段视频", &["mp4", "webm", "mov", "mkv"])
                }
                _ => ("选择视频", &["mp4", "webm", "mov", "mkv"]),
            };
            let Some(file) = app
                .dialog()
                .file()
                .set_title(title)
                .add_filter("素材", extensions)
                .blocking_pick_file()
            else {
                return Ok(None);
            };
            files.push(file.into_path().map_err(|_| "请选择本机文件。")?);
        }
        let ext = operation.extension();
        let Some(output) = app
            .dialog()
            .file()
            .set_title("另存剪辑结果")
            .set_file_name(format!("KK Design.{ext}"))
            .add_filter("导出格式", &[ext])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let path = output.into_path().map_err(|_| "请选择本机输出文件。")?;
        edit(operation, &files, &path, &range)?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}
