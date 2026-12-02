use super::{edit, probe, Edit};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::ffi::OsString;
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::write::SimpleFileOptions;

const LIMIT: u64 = 512 * 1024 * 1024;

#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Clip {
    source: usize,
    start: f64,
    end: f64,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Timeline {
    video: Vec<Clip>,
    soundtrack: Option<usize>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    fades: BTreeMap<usize, f64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    audio_tracks: Vec<AudioTrack>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct AudioTrack {
    source: usize,
    start: f64,
    gain: f64,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Project {
    version: u8,
    history: Vec<Timeline>,
    revision: usize,
}

impl Project {
    fn check(&self, sources: usize) -> Result<(), String> {
        if !(1..=2).contains(&self.version)
            || self.history.is_empty()
            || self.history.len() > 128
            || self.revision >= self.history.len()
        {
            return Err("工程版本或历史无效。".into());
        }
        for timeline in &self.history {
            let duration = timeline
                .video
                .iter()
                .map(|clip| clip.end - clip.start)
                .sum::<f64>()
                - timeline.fades.values().sum::<f64>();
            if timeline.audio_tracks.len() > 16
                || timeline.audio_tracks.iter().any(|track| {
                    self.version < 2
                        || track.source >= sources
                        || !(0.0..duration).contains(&track.start)
                        || !(0.0..=2.0).contains(&track.gain)
                })
            {
                return Err("附加音轨的位置、音量或原件无效。".into());
            }
            if timeline.fades.iter().any(|(&cut, &seconds)| {
                self.version < 2
                    || cut == 0
                    || cut >= timeline.video.len()
                    || !seconds.is_finite()
                    || seconds < 1.0 / 30.0
            }) || timeline.video.iter().enumerate().any(|(i, c)| {
                let overlap = timeline.fades.get(&i).unwrap_or(&0.0)
                    + timeline.fades.get(&(i + 1)).unwrap_or(&0.0);
                overlap > 0.0 && overlap >= c.end - c.start
            }) {
                return Err("转场必须位于两个镜头之间，且重叠总时长须短于镜头。".into());
            }
            if timeline.video.is_empty()
                || timeline.video.len() > 32
                || timeline.soundtrack.is_some_and(|id| id >= sources)
                || timeline.video.iter().any(|c| {
                    c.source >= sources
                        || !c.start.is_finite()
                        || !c.end.is_finite()
                        || c.start < 0.0
                        || c.end <= c.start
                })
            {
                return Err("剪辑轨道、区间或原件引用无效。".into());
            }
        }
        Ok(())
    }
}

fn save(target: &Path, project: &Project, sources: &[PathBuf]) -> Result<(), String> {
    if !target
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case("kkcut"))
        || target.exists()
    {
        return Err("请选择新的 .kkcut 工程名。".into());
    }
    project.check(sources.len())?;
    if sources.is_empty() || sources.len() > 64 {
        return Err("原件数量超出范围。".into());
    }
    let parent = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let mut stage = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
    {
        let mut archive = zip::ZipWriter::new(stage.as_file_mut());
        let stored =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
        archive
            .start_file("timeline.json", stored)
            .map_err(|e| e.to_string())?;
        serde_json::to_writer(&mut archive, project).map_err(|e| e.to_string())?;
        let mut remaining = LIMIT;
        for (i, path) in sources.iter().enumerate() {
            let mut file = File::open(path).map_err(|e| e.to_string())?;
            archive
                .start_file(format!("source-{i}"), stored)
                .map_err(|e| e.to_string())?;
            let size = std::io::copy(&mut (&mut file).take(remaining + 1), &mut archive)
                .map_err(|e| e.to_string())?;
            if size == 0 || size > remaining {
                return Err("工程原件为空或合计超过 512 MB。".into());
            }
            remaining -= size;
        }
        archive.finish().map_err(|e| e.to_string())?;
    }
    stage.as_file().sync_all().map_err(|e| e.to_string())?;
    stage
        .persist_noclobber(target)
        .map_err(|e| e.error.to_string())?;
    Ok(())
}

pub(super) fn create(files: &[PathBuf], target: &Path) -> Result<(), String> {
    let video = files
        .iter()
        .enumerate()
        .map(|(source, p)| {
            probe(p).map(|(end, _)| Clip {
                source,
                start: 0.0,
                end,
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    save(
        target,
        &Project {
            version: 1,
            history: vec![Timeline {
                video,
                soundtrack: None,
                fades: BTreeMap::new(),
                audio_tracks: Vec::new(),
            }],
            revision: 0,
        },
        files,
    )
}

fn open(path: &Path, work: &Path) -> Result<(Project, Vec<PathBuf>), String> {
    let file = File::open(path).map_err(|e| e.to_string())?;
    if file.metadata().map_err(|e| e.to_string())?.len() > LIMIT + 2 * 1024 * 1024 {
        return Err("工程包过大。".into());
    }
    let mut archive = zip::ZipArchive::new(file).map_err(|_| "无法读取剪辑工程。")?;
    if !(2..=65).contains(&archive.len()) {
        return Err("工程原件数量无效。".into());
    }
    let mut manifest = Vec::new();
    archive
        .by_name("timeline.json")
        .map_err(|_| "缺少时间线。")?
        .take(1024 * 1024 + 1)
        .read_to_end(&mut manifest)
        .map_err(|e| e.to_string())?;
    if manifest.len() > 1024 * 1024 {
        return Err("时间线过大。".into());
    }
    let project: Project = serde_json::from_slice(&manifest).map_err(|_| "时间线无效。")?;
    project.check(archive.len() - 1)?;
    let mut files = Vec::new();
    let mut remaining = LIMIT;
    for id in 0..archive.len() - 1 {
        let name = format!("source-{id}");
        let part = archive.by_name(&name).map_err(|_| "缺少工程原件。")?;
        let size = part.size();
        if size == 0 || size > remaining {
            return Err("工程原件大小无效。".into());
        }
        let path = work.join(name);
        let written = std::io::copy(
            &mut part.take(size + 1),
            &mut File::create(&path).map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())?;
        if written != size {
            return Err("工程原件不完整。".into());
        }
        files.push(path);
        remaining -= size;
    }
    Ok((project, files))
}

fn export(
    timeline: &Timeline,
    files: &[PathBuf],
    target: &Path,
    work: &Path,
) -> Result<(), String> {
    let mut trimmed = Vec::new();
    for (index, clip) in timeline.video.iter().enumerate() {
        let path = work.join(format!("trim-{index}.mp4"));
        edit(
            Edit::Trim,
            &[files[clip.source].clone()],
            &path,
            &[clip.start, clip.end],
        )?;
        trimmed.push(path);
    }
    let output = if timeline.soundtrack.is_some() || !timeline.audio_tracks.is_empty() {
        work.join("picture.mp4")
    } else {
        target.to_owned()
    };
    if trimmed.len() == 1 {
        edit(Edit::Trim, &trimmed, &output, &[0.0, probe(&trimmed[0])?.0])?;
    } else if timeline.fades.is_empty() {
        edit(Edit::Merge, &trimmed, &output, &[])?;
    } else {
        new_output(&output, "mp4", |p| {
            super::merge(&trimmed, &timeline.fades, p)
        })?;
    }
    let base_audio = if let Some(id) = timeline.soundtrack {
        let dubbed = if timeline.audio_tracks.is_empty() {
            target.to_owned()
        } else {
            work.join("dubbed.mp4")
        };
        edit(Edit::Soundtrack, &[output, files[id].clone()], &dubbed, &[])?;
        dubbed
    } else {
        output
    };
    if !timeline.audio_tracks.is_empty() {
        new_output(target, "mp4", |temp| {
            mix(&base_audio, &timeline.audio_tracks, files, temp)
        })?;
    }
    Ok(())
}

fn mix(movie: &Path, tracks: &[AudioTrack], sources: &[PathBuf], out: &Path) -> Result<(), String> {
    let (duration, has_audio) = probe(movie)?;
    let mut cmd = super::command("ffmpeg")?;
    super::input(&mut cmd, movie);
    let base = if has_audio {
        0
    } else {
        cmd.args(["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]);
        1
    };
    let mut graph = vec![format!(
        "[{base}:a:0]aresample=48000,apad,atrim=duration={duration:.6}[bed]"
    )];
    let mut labels = String::from("[bed]");
    for (i, track) in tracks.iter().enumerate() {
        super::input(&mut cmd, &sources[track.source]);
        let index = i + base + 1;
        let delay = (track.start * 1000.0).round() as u64;
        graph.push(format!("[{index}:a:0]asetpts=PTS-STARTPTS,aresample=48000,volume={},adelay={delay}:all=1[t{i}]",track.gain));
        labels.push_str(&format!("[t{i}]"));
    }
    graph.push(format!(
        "{labels}amix=inputs={}:duration=first:normalize=0[mixed]",
        tracks.len() + 1
    ));
    cmd.args([
        "-filter_complex",
        &graph.join(";"),
        "-map",
        "0:v:0",
        "-map",
        "[mixed]",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-t",
        &duration.to_string(),
    ]);
    super::render(&mut cmd, out)
}

fn audio_source(path: &OsString) -> Result<PathBuf, String> {
    let path = PathBuf::from(path);
    let mut cmd = super::command("ffmpeg")?;
    super::input(&mut cmd, &path);
    cmd.args(["-map", "0:a:0", "-t", "0.01", "-f", "null", "-"]);
    if !cmd.output().map_err(|e| e.to_string())?.status.success() {
        return Err("素材没有可解码音轨。".into());
    }
    Ok(path)
}

fn new_output(
    path: &Path,
    ext: &str,
    write: impl FnOnce(&Path) -> Result<(), String>,
) -> Result<(), String> {
    if path.exists()
        || !path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case(ext))
    {
        return Err(format!("请选择新的 .{ext} 文件名。"));
    }
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let stage = tempfile::Builder::new()
        .suffix(&format!(".{ext}"))
        .tempfile_in(parent)
        .map_err(|e| e.to_string())?
        .into_temp_path();
    write(&stage)?;
    stage
        .persist_noclobber(path)
        .map_err(|e| e.error.to_string())
}

pub(super) fn from_args(args: &[OsString]) -> Result<(), String> {
    let action = args
        .first()
        .and_then(|s| s.to_str())
        .ok_or("缺少时间线操作。")?;
    let input = args.get(1).ok_or("缺少输入工程。")?;
    let output = args.get(2).ok_or("缺少输出路径。")?;
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    let (mut project, mut sources) = open(Path::new(input), work.path())?;
    let mut timeline = project.history[project.revision].clone();
    let values = &args[3..];
    let index = |s: &OsString| {
        s.to_str()
            .and_then(|t| t.parse::<usize>().ok())
            .and_then(|n| n.checked_sub(1))
            .filter(|n| *n < timeline.video.len())
            .ok_or("镜头编号无效。")
    };
    match (action, values) {
        ("waveform", []) => {
            return new_output(Path::new(output), "png", |p| {
                let movie = work.path().join("wave-source.mp4");
                export(&timeline, &sources, &movie, work.path())?;
                let mut cmd = super::command("ffmpeg")?;
                super::input(&mut cmd, &movie);
                let (duration, has_audio) = super::probe(&movie)?;
                if !has_audio {
                    cmd.args([
                        "-f",
                        "lavfi",
                        "-i",
                        "anullsrc",
                        "-filter_complex",
                        &format!("[1:a]atrim=duration={},showwavespic=s=1200x180", duration),
                    ]);
                } else {
                    cmd.args(["-filter_complex", "[0:a:0]showwavespic=s=1200x180"]);
                }
                cmd.args(["-frames:v", "1"]);
                super::render(&mut cmd, p)
            });
        }
        ("export", []) => return export(&timeline, &sources, Path::new(output), work.path()),
        ("undo", []) if project.revision > 0 => project.revision -= 1,
        ("redo", []) if project.revision + 1 < project.history.len() => project.revision += 1,
        ("inspect", []) => {
            let mut f = std::fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(output)
                .map_err(|e| e.to_string())?;
            f.write_all(&serde_json::to_vec_pretty(&project).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())?;
            return Ok(());
        }
        _ => {
            match (action, values) {
                ("transition", [a, b]) => {
                    let cut = index(a)? + 1;
                    let seconds = b
                        .to_str()
                        .and_then(|x| x.parse::<f64>().ok())
                        .ok_or("转场秒数无效。")?;
                    if cut >= timeline.video.len() {
                        return Err("请选择后面还有镜头的剪辑点。".into());
                    }
                    if seconds == 0.0 {
                        timeline.fades.remove(&cut);
                    } else {
                        timeline.fades.insert(cut, seconds);
                        project.version = 2;
                    }
                }
                ("move", [a, b]) => {
                    let (from, to) = (index(a)?, index(b)?);
                    let clip = timeline.video.remove(from);
                    timeline.video.insert(to, clip);
                }
                ("split", [a, b]) => {
                    let id = index(a)?;
                    let clip = &mut timeline.video[id];
                    let point = b
                        .to_str()
                        .and_then(|s| s.parse::<f64>().ok())
                        .filter(|v| v.is_finite() && *v > 0.0 && *v < clip.end - clip.start)
                        .ok_or("分割点须位于镜头内。")?
                        + clip.start;
                    let next = Clip {
                        source: clip.source,
                        start: point,
                        end: clip.end,
                    };
                    clip.end = point;
                    timeline.video.insert(id + 1, next);
                    timeline.fades = std::mem::take(&mut timeline.fades)
                        .into_iter()
                        .map(|(cut, fade)| (if cut > id { cut + 1 } else { cut }, fade))
                        .collect();
                }
                ("trim", [a, b, c]) => {
                    let id = index(a)?;
                    let clip = &mut timeline.video[id];
                    let parse = |v: &OsString| {
                        v.to_str()
                            .and_then(|s| s.parse::<f64>().ok())
                            .ok_or("裁剪时间无效。")
                    };
                    let start = parse(b)?;
                    let end = parse(c)?;
                    if end > probe(&sources[clip.source])?.0 {
                        return Err("裁剪结束时间超过原件时长。".into());
                    }
                    clip.start = start;
                    clip.end = end;
                }
                ("add-track", [start, gain, p]) => {
                    let number = |v: &OsString| {
                        v.to_str()
                            .and_then(|s| s.parse::<f64>().ok())
                            .ok_or("音轨参数无效。")
                    };
                    timeline.audio_tracks.push(AudioTrack {
                        source: sources.len(),
                        start: number(start)?,
                        gain: number(gain)?,
                    });
                    sources.push(audio_source(p)?);
                    project.version = 2;
                }
                ("remove-track", [n]) => {
                    let id = n
                        .to_str()
                        .and_then(|s| s.parse::<usize>().ok())
                        .and_then(|n| n.checked_sub(1))
                        .filter(|n| *n < timeline.audio_tracks.len())
                        .ok_or("附加音轨编号无效。")?;
                    timeline.audio_tracks.remove(id);
                }
                ("soundtrack", [p]) => {
                    timeline.soundtrack = Some(sources.len());
                    sources.push(audio_source(p)?);
                }
                ("mute-soundtrack", []) => timeline.soundtrack = None,
                _ => return Err("请检查剪辑操作和参数。".into()),
            }
            project.history.truncate(project.revision + 1);
            project.history.push(timeline);
            project.revision += 1;
        }
    }
    save(Path::new(output), &project, &sources)
}

#[tauri::command]
pub async fn edit_clip_project(
    app: tauri::AppHandle,
    action: String,
    values: Vec<String>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let (count, ext) = match action.as_str() {
        "split" | "move" | "transition" | "add-track" => (2, "kkcut"),
        "remove-track" => (1, "kkcut"),
        "trim" => (3, "kkcut"),
        "undo" | "redo" | "soundtrack" => (0, "kkcut"),
        "export" => (0, "mp4"),
        "waveform" => (0, "png"),
        _ => return Err("剪辑操作无效。".into()),
    };
    if values.len() != count
        || values
            .iter()
            .any(|s| s.len() > 24 || s.parse::<f64>().map_or(true, |v| !v.is_finite()))
    {
        return Err("请在上一行填写命令说明中的数字。".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let Some(input) = app
            .dialog()
            .file()
            .set_title("打开剪辑工程")
            .add_filter("KK 剪辑工程", &["kkcut"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let input = input.into_path().map_err(|_| "请选择本机文件。")?;
        let Some(output) = app
            .dialog()
            .file()
            .set_title("另存剪辑结果")
            .set_file_name(format!("剪辑结果.{ext}"))
            .add_filter("输出", &[ext])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let output = output.into_path().map_err(|_| "请选择本机路径。")?;
        let mut args = vec![
            OsString::from(&action),
            input.into_os_string(),
            output.clone().into_os_string(),
        ];
        args.extend(values.into_iter().map(OsString::from));
        if action == "soundtrack" || action == "add-track" {
            let Some(audio) = app
                .dialog()
                .file()
                .set_title("选择配音")
                .add_filter("音频", &["wav", "mp3", "m4a", "ogg", "flac", "aac"])
                .blocking_pick_file()
            else {
                return Ok(None);
            };
            args.push(
                audio
                    .into_path()
                    .map_err(|_| "请选择本机音轨。")?
                    .into_os_string(),
            );
        }
        from_args(&args)?;
        Ok(Some(output.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}
