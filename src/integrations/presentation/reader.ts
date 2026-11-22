import "./readerStorage.ts";
import { createPptxViewer } from "pptx-vanilla-viewer";
import "pptx-vanilla-viewer/styles.css";
import { createOutlinePresentation } from "./outline";

const input = document.querySelector("input")!;
const status = document.querySelector("output")!;
const host = document.querySelector("main")!;
const prev = document.querySelector<HTMLButtonElement>("#prev")!;
const next = document.querySelector<HTMLButtonElement>("#next")!;
const fit = document.querySelector<HTMLButtonElement>("#fit")!;
const outline = document.querySelector<HTMLInputElement>("#outline")!;
const download = document.querySelector<HTMLButtonElement>("#export")!;
let deck: File | undefined;
download.onclick = () => {
  if (!deck) return;
  const href = URL.createObjectURL(deck);
  const link = document.createElement("a");
  link.download = deck.name;
  link.href = href;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
};
let viewer: ReturnType<typeof createPptxViewer> | undefined;
prev.onclick = () => viewer?.prev();
next.onclick = () => viewer?.next();
fit.onclick = () => viewer?.zoomToFit();

function checkArchive(buffer: ArrayBuffer) {
  const bytes = new DataView(buffer);
  const uint32 = (at: number) => bytes.getUint32(at, true);
  const uint16 = (at: number) => bytes.getUint16(at, true);
  const endMin = Math.max(0, buffer.byteLength - 65557);
  for (let end = buffer.byteLength - 22; end >= endMin; end--) {
    if (
      uint32(end) !== 0x06054b50 ||
      end + 22 + uint16(end + 20) !== buffer.byteLength
    )
      continue;
    const count = uint16(end + 10);
    const start = uint32(end + 16);
    if (
      !count ||
      count > 8192 ||
      uint16(end + 4) ||
      uint16(end + 6) ||
      uint16(end + 8) !== count ||
      start + uint32(end + 12) !== end
    )
      break;
    let cursor = start,
      total = 0;
    for (let i = 0; i < count; i++) {
      if (cursor + 46 > end || uint32(cursor) !== 0x02014b50)
        throw new Error("PPTX 文件目录损坏。");
      total += uint32(cursor + 24);
      if (total > 256 * 1024 * 1024)
        throw new Error("演示文稿展开后超出 256 MB。");
      cursor +=
        46 + uint16(cursor + 28) + uint16(cursor + 30) + uint16(cursor + 32);
    }
    if (cursor === end) return;
    break;
  }
  throw new Error("文件格式无效或不支持，请选择有效的 PPTX。");
}

async function loadDeck(file: File) {
  status.textContent = "正在打开…";
  if (!/\.pptx$/i.test(file.name) || file.size > 64 * 1024 * 1024)
    throw new Error("请选择 64 MB 以内的 PPTX 文件。");
  const bytes = await file.arrayBuffer();
  checkArchive(bytes);
  viewer?.destroy();
  let count = 0;
  const updatePage = (index: number) => {
    prev.disabled = index <= 0;
    next.disabled = index + 1 >= count;
    fit.disabled = count === 0;
    if (count)
      status.textContent =
        file.name + " · 第 " + (index + 1) + " / " + count + " 页";
  };
  viewer = createPptxViewer(host, {
    editable: false,
    showThumbnails: true,
    showToolbar: false,
    locale: "zh-CN",
    onLoad: ({ slideCount }) => {
      count = slideCount;
      updatePage(0);
    },
    onSlideChange: updatePage,
    onError: (message) => {
      status.textContent = String(message);
    },
  });
  await viewer.loadFile(file);
  deck = file;
  download.disabled = false;
}
async function selectFile(source: HTMLInputElement) {
  const file = source.files?.[0];
  if (!file) return;
  input.disabled = outline.disabled = download.disabled = true;
  try {
    if (source === outline) {
      if (file.size > 256 * 1024)
        throw new Error("请选择 256 KiB 以内的大纲。");
      const bytes = await createOutlinePresentation(await file.text());
      await loadDeck(
        new File(
          [Uint8Array.from(bytes).buffer],
          file.name.replace(/\.(md|txt)$/i, "") + ".pptx",
        ),
      );
    } else await loadDeck(file);
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : "演示文稿无法打开。";
  } finally {
    input.disabled = outline.disabled = false;
    download.disabled = !deck;
    source.value = "";
  }
}
input.onchange = () => void selectFile(input);
outline.onchange = () => void selectFile(outline);
input.disabled = outline.disabled = false;
