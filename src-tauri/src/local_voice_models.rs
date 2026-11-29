use super::{command, input, render, Edit};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub(super) fn run(op: Edit, files: &[PathBuf], target: &Path) -> Result<(), String> {
    let pack = dirs::data_local_dir()
        .ok_or("无法定位本地模型目录。")?
        .join("KK Design/voice-model");
    let runtime = std::env::var_os("KK_DESIGN_VOICE_PYTHON")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            if cfg!(windows) && pack.join("python/python.exe").is_file() {
                pack.join("python/python.exe")
            } else {
                pack.join(if cfg!(windows) {
                    "python/Scripts/python.exe"
                } else {
                    "python/bin/python3"
                })
            }
        });
    if !runtime.is_absolute() || !runtime.is_file() {
        return Err(format!(
            "请安装本地音色模型包到 {}，或指定 KK_DESIGN_VOICE_PYTHON。",
            pack.display()
        ));
    }
    let mut infer = Command::new(runtime);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        infer.creation_flags(0x08000000);
    }
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    let wav = work.path().join("reference.wav");
    infer
        .args(["-I", "-c"])
        .env("HF_HUB_OFFLINE", "1")
        .env("TRANSFORMERS_OFFLINE", "1");
    if op == Edit::IsolateVoice {
        let model = std::env::var_os("KK_DESIGN_VOICE_MODEL")
            .map(PathBuf::from)
            .unwrap_or_else(|| pack.join("hdemucs_high_trained.pt"));
        if !model.is_absolute() || !model.is_file() {
            return Err(
                "缺少 TorchAudio 人声分离模型。请安装模型包或指定 KK_DESIGN_VOICE_MODEL。".into(),
            );
        }
        let mut decode = command("ffmpeg")?;
        input(&mut decode, &files[0]);
        decode.args([
            "-map",
            "0:a:0",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
        ]);
        render(&mut decode, &wav)?;
        infer
            .arg(include_str!("local_voice_isolation.py"))
            .arg(model)
            .arg(wav);
    } else {
        let clone = op == Edit::VoiceClone;
        let model = pack.join(if clone { "qwen-clone" } else { "qwen-design" });
        if !model.join("model.safetensors").is_file() {
            return Err(format!(
                "缺少 Qwen3-TTS 本地模型，请安装到 {}。",
                model.display()
            ));
        }
        infer
            .arg(include_str!("local_voice_generation.py"))
            .arg(model)
            .arg(&files[0]);
        if clone {
            let mut decode = command("ffmpeg")?;
            input(&mut decode, &files[1]);
            decode.args([
                "-map",
                "0:a:0",
                "-t",
                "30",
                "-ar",
                "24000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
            ]);
            render(&mut decode, &wav)?;
            infer.arg("clone").arg(wav);
        } else {
            infer.arg("design").arg(&files[1]);
        }
    }
    let result = infer
        .arg(target)
        .stdin(Stdio::null())
        .output()
        .map_err(|e| e.to_string())?;
    if !result.status.success() {
        let stderr = String::from_utf8_lossy(&result.stderr);
        let reason = stderr
            .lines()
            .rev()
            .find(|l| !l.trim().is_empty())
            .unwrap_or("模型运行失败");
        return Err(format!(
            "本地音色模型失败：{}",
            reason.chars().take(300).collect::<String>()
        ));
    }
    if std::fs::metadata(target).map_or(true, |m| m.len() <= 44) {
        return Err("模型返回的音频为空。".into());
    }
    Ok(())
}
