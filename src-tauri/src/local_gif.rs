use serde::Deserialize;
use std::fs;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Settings {
    size: String,
    frames: u8,
    delay_ms: u16,
}

impl Settings {
    fn dimensions(&self) -> Result<(u16, u16), String> {
        let dims = match self.size.as_str() {
            "288x288" => (288, 288),
            "384x384" => (384, 384),
            "512x288" => (512, 288),
            "288x512" => (288, 512),
            "512x512" => (512, 512),
            "768x768" => (768, 768),
            _ => return Err("不支持的 GIF 画幅。".into()),
        };
        let max = if dims.0 == 768 { 12 } else { 16 };
        if !(2..=max).contains(&self.frames) || !(20..=2000).contains(&self.delay_ms) {
            return Err("GIF 帧数或时长超出范围。".into());
        }
        Ok(dims)
    }
}

pub fn encode(source: &[u8], settings: Settings) -> Result<Vec<u8>, String> {
    let (w, h) = settings.dimensions()?;
    if source.get(4..8) != Some(b"ftyp") || source.len() > 32 * 1024 * 1024 {
        return Err("动图视频源无效或过大。".into());
    }
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let input = dir.path().join("source.mp4");
    let output = dir.path().join("loop.gif");
    fs::write(&input, source).map_err(|e| e.to_string())?;
    let n = settings.frames;
    let delay = (settings.delay_ms + 5) / 10;
    // Sample one second of generated motion, then assign GIF centisecond timestamps.
    let filter = format!("fps={n},tpad=stop_mode=clone:stop={n},trim=end_frame={n},scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,settb=1/100,setpts=N*{delay},split[a][b];[a]palettegen[p];[b][p]paletteuse");
    let mut cmd = super::command("ffmpeg")?;
    cmd.args([
        "-protocol_whitelist",
        "file",
        "-threads",
        "1",
        "-max_pixels",
        "1048576",
        "-f",
        "mov",
        "-t",
        "1",
        "-i",
    ])
    .arg(input)
    .args([
        "-an",
        "-filter_complex_threads",
        "1",
        "-filter_complex",
        &filter,
        "-r",
        &format!("100/{delay}"),
        "-fps_mode",
        "cfr",
        "-frames:v",
        &n.to_string(),
        "-loop",
        "0",
        "-final_delay",
        &delay.to_string(),
    ]);
    super::render(&mut cmd, &output)?;
    fs::read(output).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn enforces_maximum_frames_for_large_canvas() {
        for (size, n, ok) in [
            ("768x768", 12, true),
            ("768x768", 13, false),
            ("512x288", 16, true),
            ("512x288", 1, false),
            ("1x1", 2, false),
        ] {
            assert_eq!(
                Settings {
                    size: size.into(),
                    frames: n,
                    delay_ms: 200
                }
                .dimensions()
                .is_ok(),
                ok
            );
        }
    }
}
