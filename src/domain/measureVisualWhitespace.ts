export type WhitespaceMeasurement =
  | { status: "measured"; ratio: number; borderAgreement: number }
  | { status: "unverified"; reason: string };

/** Measures the edge-connected background that matches the dominant border color. */
export function measureVisualWhitespace(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): WhitespaceMeasurement {
  const count = width * height;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    Math.min(width, height) < 24 ||
    Math.max(width, height) > 256 ||
    pixels.length !== count * 4
  )
    return { status: "unverified", reason: "图片像素不足或采样尺寸无效。" };
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x, count - width + x);
  for (let y = 1; y < height - 1; y++)
    edge.push(y * width, y * width + width - 1);
  const bins = new Map<number, { count: number; index: number }>();
  for (const index of edge) {
    const i = index * 4;
    const alpha = pixels[i + 3];
    if (alpha >= 16 && alpha <= 240) continue;
    const key =
      alpha < 16
        ? -1
        : (pixels[i] >> 4) * 256 +
          (pixels[i + 1] >> 4) * 16 +
          (pixels[i + 2] >> 4);
    const bucket = bins.get(key);
    if (bucket) bucket.count++;
    else bins.set(key, { count: 1, index });
  }
  const dominant = [...bins.values()].sort((a, b) => b.count - a.count)[0];
  if (!dominant)
    return { status: "unverified", reason: "画面边缘无法确定背景。" };
  const base = dominant.index * 4;
  const transparent = pixels[base + 3] < 16;
  const matches = (index: number) => {
    const i = index * 4;
    if (transparent) return pixels[i + 3] < 16;
    return (
      pixels[i + 3] > 240 &&
      Math.abs(pixels[i] - pixels[base]) <= 12 &&
      Math.abs(pixels[i + 1] - pixels[base + 1]) <= 12 &&
      Math.abs(pixels[i + 2] - pixels[base + 2]) <= 12
    );
  };
  const seeds = edge.filter(matches);
  const borderAgreement = seeds.length / edge.length;
  if (borderAgreement < 0.65)
    return {
      status: "unverified",
      reason: "边缘背景不一致，留白无法可靠分离。",
    };

  const visited = new Uint8Array(count);
  const queue: number[] = [];
  function add(index: number) {
    if (visited[index]) return;
    visited[index] = 1;
    if (matches(index)) queue.push(index);
  }
  seeds.forEach(add);
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % width;
    if (x > 0) add(index - 1);
    if (x < width - 1) add(index + 1);
    if (index >= width) add(index - width);
    if (index < count - width) add(index + width);
  }
  const ratio = queue.length / count;
  if (ratio >= 0.97)
    return {
      status: "unverified",
      reason: "画面近乎全空或主体与背景无法分离。",
    };
  return { status: "measured", ratio, borderAgreement };
}
