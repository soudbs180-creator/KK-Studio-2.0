import { PptxHandler } from "ooxml-core/pptx";

export async function createOutlinePresentation(text: string) {
  const pages: { title: string; body: string[] }[] = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const heading = /^#{1,6}\s+(.+)$/.exec(line.trim());
    if (heading) pages.push({ title: heading[1].trim(), body: [] });
    else if (line.trim() && !pages.length)
      pages.push({ title: line.trim(), body: [] });
    else if (pages.length) pages[pages.length - 1].body.push(line);
  }
  if (!pages.length || pages.length > 200)
    throw new Error("大纲须包含 1 至 200 页。每个 Markdown 标题另起一页。");
  const { handler, data, createSlide } = await PptxHandler.createBlank({
    title: pages[0].title,
    creator: "KK Design",
  });
  for (const page of pages) {
    const slide = createSlide("Blank").addText(page.title, {
      x: 64,
      y: 45,
      width: 1120,
      height: 104,
      fontSize: 36,
      bold: true,
    });
    const body = page.body.join("\n").trim();
    if (body)
      slide.addText(body, {
        x: 64,
        y: 160,
        width: 1120,
        height: 475,
        fontSize: 22,
      });
    data.slides.push(slide.build());
  }
  return handler.save(data.slides);
}
