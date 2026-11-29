#[tauri::command]
pub async fn recognize_design_png(data_base64: String) -> Result<String, String> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || recognize(&data_base64))
        .await
        .map_err(|_| "设计 OCR 执行中断。".to_string())?;

    #[cfg(not(windows))]
    {
        let _ = data_base64;
        Err("设计 OCR 需要支持中文识别的 Windows 桌面。".into())
    }
}

#[cfg(windows)]
fn recognize(encoded: &str) -> Result<String, String> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{
        BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat, SoftwareBitmap,
    };
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream};

    if encoded.len() > 12 * 1024 * 1024 {
        return Err("设计 OCR 图片超过体积上限。".into());
    }
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|_| "设计 OCR 图片编码无效。")?;
    let header = bytes
        .get(..24)
        .filter(|h| h.starts_with(b"\x89PNG\r\n\x1a\n") && &h[12..16] == b"IHDR")
        .ok_or("设计 OCR 需要 PNG 图片。")?;
    let size = |index: usize| u32::from_be_bytes(header[index..index + 4].try_into().unwrap());
    if !(1..=2048).contains(&size(16)) || !(1..=2048).contains(&size(20)) {
        return Err("设计 OCR 图片宽高须为 1 到 2048。".into());
    }
    let win_error =
        |_: windows::core::Error| "设计 OCR 失败，请检查 PNG 或系统中文识别组件。".to_string();
    let stream = InMemoryRandomAccessStream::new().map_err(win_error)?;
    let output = stream.GetOutputStreamAt(0).map_err(win_error)?;
    let writer = DataWriter::CreateDataWriter(&output).map_err(win_error)?;
    writer.WriteBytes(&bytes).map_err(win_error)?;
    writer
        .StoreAsync()
        .and_then(|op| op.get())
        .map_err(win_error)?;
    writer.DetachStream().map_err(win_error)?;
    stream.Seek(0).map_err(win_error)?;
    let decoder = BitmapDecoder::CreateAsync(&stream)
        .and_then(|op| op.get())
        .map_err(win_error)?;
    let bitmap = decoder
        .GetSoftwareBitmapAsync()
        .and_then(|op| op.get())
        .map_err(win_error)?;
    let rgba = SoftwareBitmap::ConvertWithAlpha(
        &bitmap,
        BitmapPixelFormat::Bgra8,
        BitmapAlphaMode::Ignore,
    )
    .map_err(win_error)?;
    let language =
        Language::CreateLanguage(&windows::core::HSTRING::from("zh-Hans-CN")).map_err(win_error)?;
    let engine = OcrEngine::TryCreateFromLanguage(&language).map_err(win_error)?;
    let result = engine
        .RecognizeAsync(&rgba)
        .and_then(|op| op.get())
        .map_err(win_error)?;
    Ok(result.Text().map_err(win_error)?.to_string_lossy())
}
