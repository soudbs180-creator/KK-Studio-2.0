use std::path::Path;

#[cfg(windows)]
pub(super) fn speak(source: &Path, target: &Path) -> Result<(), String> {
    use std::{
        fs::File,
        io::{Read, Write},
        os::windows::process::CommandExt,
        process::{Command, Stdio},
    };
    let mut text = String::new();
    File::open(source)
        .and_then(|f| f.take(65_537).read_to_string(&mut text))
        .map_err(|_| "请使用 UTF-8 文稿。")?;
    if text.len() > 65_536 {
        return Err("文稿超过 65536 字节。".into());
    }
    let text = text.trim_start_matches('\u{feff}').trim();
    if text.is_empty() {
        return Err("文稿须包含 1 至 65536 字节 UTF-8 文字。".into());
    }
    let shell = std::env::var_os("SystemRoot")
        .map(std::path::PathBuf::from)
        .ok_or("无法定位 Windows 语音服务。")?
        .join("System32/WindowsPowerShell/v1.0/powershell.exe");
    let lang = if text.chars().any(|c| ('\u{3400}'..='\u{9fff}').contains(&c)) {
        "zh"
    } else {
        "en"
    };
    let request =
        serde_json::to_vec(&serde_json::json!({"text":text, "lang":lang, "target":target}))
            .map_err(|e| e.to_string())?;
    let script = r#"$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voice = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq $request.lang } | Select-Object -First 1
  if (-not $voice) { throw 'Requested voice language is unavailable' }
  $s.SelectVoice($voice.VoiceInfo.Name)
  $s.SetOutputToWaveFile($request.target)
  $s.Speak([string]$request.text)
} finally { $s.Dispose() }"#;
    let mut child = Command::new(shell)
        .creation_flags(0x08000000)
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            script,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| e.to_string())?;
    let sent = child
        .stdin
        .take()
        .ok_or("无法连接本地语音服务。")?
        .write_all(&request);
    let status = child.wait().map_err(|e| e.to_string())?;
    if sent.is_err()
        || !status.success()
        || std::fs::metadata(target).map_err(|e| e.to_string())?.len() <= 44
    {
        return Err(format!("Windows 本地合成失败，请确认已安装 {lang} 语音。"));
    }
    Ok(())
}

#[cfg(not(windows))]
pub(super) fn speak(_: &Path, _: &Path) -> Result<(), String> {
    Err("此本地语音引擎仅支持 Windows。".into())
}
