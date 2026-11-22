use super::{command, h264_encoder, input, render};
use std::fs::File;
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::Path;
use std::process::Stdio;
use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::DataWriter;

const STEP_CS: usize = 25;

fn ass_time(cs: usize) -> String {
    format!(
        "{}:{:02}:{:02}.{:02}",
        cs / 360000,
        cs / 6000 % 60,
        cs / 100 % 60,
        cs % 100
    )
}

fn analyze(frames: &mut impl BufRead, work: &Path) -> anyhow::Result<()> {
    let engine = OcrEngine::TryCreateFromUserProfileLanguages().map_err(|e| {
        anyhow::anyhow!("无法启动 Windows OCR，请安装系统语言的光学字符识别组件：{e}")
    })?;
    let mut events = BufWriter::new(File::create(work.join("captions.ass"))?);
    let mut mask = Vec::new();
    let mut size = (0usize, 0usize);
    let mut header = String::new();
    let mut frame = Vec::new();
    let mut start = 0;
    loop {
        header.clear();
        if frames.read_line(&mut header)? == 0 {
            break;
        }
        anyhow::ensure!(header.trim() == "P5", "视频帧格式无效。");
        header.clear();
        frames.read_line(&mut header)?;
        let dims = header
            .split_whitespace()
            .map(str::parse::<usize>)
            .collect::<Result<Vec<_>, _>>()?;
        anyhow::ensure!(
            dims.len() == 2 && dims.iter().all(|n| (1..=960).contains(n)),
            "视频分析尺寸无效。"
        );
        let (w, h) = (dims[0], dims[1]);
        header.clear();
        frames.read_line(&mut header)?;
        anyhow::ensure!(header.trim() == "255", "视频帧灰度格式无效。");
        if mask.is_empty() {
            size = (w, h);
            frame.resize(w * h, 0);
            mask.resize(w * h, 0);
            writeln!(events,"[Script Info]\nScriptType: v4.00+\nPlayResX: {w}\nPlayResY: {h}\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Box,Arial,10,&H00FFFFFF,&H00FFFFFF,&H00FFFFFF,&H00FFFFFF,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text")?;
        }
        anyhow::ensure!(size == (w, h), "素材分辨率中途变化，请分段处理。");
        frames.read_exact(&mut frame)?;
        let writer = DataWriter::new()?;
        writer.WriteBytes(&frame)?;
        let bitmap = SoftwareBitmap::CreateCopyFromBuffer(
            &writer.DetachBuffer()?,
            BitmapPixelFormat::Gray8,
            w as i32,
            h as i32,
        )?;
        let result = engine.RecognizeAsync(&bitmap)?.get()?;
        for line in result.Lines()? {
            for word in line.Words()? {
                let rect = word.BoundingRect()?;
                if rect.Y < h as f32 * 0.5 || rect.Height <= 0.0 {
                    continue;
                }
                let pad = (rect.Height * 0.2).ceil().max(2.0);
                let x = (rect.X - pad).max(0.0) as usize;
                let y = (rect.Y - pad).max(0.0) as usize;
                let right = ((rect.X + rect.Width + pad).ceil() as usize).min(w);
                let bottom = ((rect.Y + rect.Height + pad).ceil() as usize).min(h);
                if x >= right || y >= bottom {
                    continue;
                }
                for row in y..bottom {
                    mask[row * w + x..row * w + right].fill(255);
                }
                writeln!(events,"Dialogue: 0,{},{},Box,,0,0,0,,{{\\an7\\pos(0,0)\\p1}}m {x} {y} l {right} {y} {right} {bottom} {x} {bottom}",ass_time(start),ass_time(start+STEP_CS))?;
            }
        }
        start += STEP_CS;
    }
    anyhow::ensure!(
        mask.contains(&255),
        "没有检测到下半部的烧录字幕。可用“去除画面文字”指定区域。"
    );
    events.flush()?;
    let mut pgm = BufWriter::new(File::create(work.join("detected.pgm"))?);
    write!(pgm, "P5\n{} {}\n255\n", size.0, size.1)?;
    pgm.write_all(&mask)?;
    pgm.flush()?;
    Ok(())
}

pub(super) fn erase(file: &Path, target: &Path) -> Result<(), String> {
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    let mut sample = command("ffmpeg")?;
    input(&mut sample, file);
    let mut child = sample.args(["-map","0:v:0","-vf","fps=4:start_time=0,scale=w='min(iw,960)':h='min(ih,960)':force_original_aspect_ratio=decrease,format=gray","-c:v","pgm","-f","image2pipe","pipe:1"]).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| e.to_string())?;
    let result = analyze(
        &mut BufReader::new(child.stdout.take().expect("piped stdout")),
        work.path(),
    );
    if result.is_err() {
        let _ = child.kill();
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    result.map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("视频解码失败。".into());
    }

    let mut scale = command("ffmpeg")?;
    scale.current_dir(work.path()).args(["-i", "detected.pgm"]);
    input(&mut scale, file);
    scale.args([
        "-filter_complex",
        "[0:v][1:v:0]scale=w=rw:h=rh:flags=neighbor[mask]",
        "-map",
        "[mask]",
        "-frames:v",
        "1",
        "-update",
        "1",
    ]);
    render(&mut scale, &work.path().join("regions.pgm"))?;
    let mut encode = command("ffmpeg")?;
    encode.current_dir(work.path());
    input(&mut encode, file);
    // Limit repair to the OCR boxes visible at each timestamp, including gaps between captions.
    encode.args(["-filter_complex","[0:v:0]split=3[base][src][matte];[src]removelogo=regions.pgm,format=gbrp[clean];[matte]format=gbrp,lutrgb=r=0:g=0:b=0,ass=captions.ass,format=gbrp[mask];[base]format=gbrp[original];[original][clean][mask]maskedmerge[out]","-map","[out]","-map","0:a?","-fps_mode","vfr","-c:v",h264_encoder()?,"-pix_fmt","yuv420p","-c:a","aac"]);
    render(
        &mut encode,
        &dunce::canonicalize(target).map_err(|e| e.to_string())?,
    )
}
