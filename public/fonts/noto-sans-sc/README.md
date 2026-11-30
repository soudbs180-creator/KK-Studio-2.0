# Noto Sans SC variable font

Current design source: Pen `design/kk-design.pen`, global `kk-font = Noto Sans SC`, read through the conversation Pen MCP on 2026-11-30. This family match does not establish which font binary or version the Pen editor uses, or precise glyph/pixel parity.

The source TTF and license come from the official Google Fonts repository at fixed commit `5026800714d07231937d92eb4cceabf06e05d74e`, directory `ofl/notosanssc`:

- Source font: `NotoSansSC[wght].ttf`
- Family: Noto Sans SC
- Font version: 2.004-H2
- Variable axis: wght 100-900
- Upstream commit recorded by Google Fonts: `523d033d6cb47f4a80c58a35753646f5c3608a78`
- Original TTF SHA-256: `a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da`

`NotoSansSC-VF.woff2` is the complete font converted locally with FontTools 4.69.1 and Brotli 1.2.1, with timestamp and bounding-box recalculation disabled. No subsetting, family renaming or outline/metrics editing was performed. The decoded name, cmap/UVS, axes and all tables except head are identical to the source. WOFF2 encoding sets head flag bit 11 and updates checksumAdjustment; the original timestamps and other head fields remain unchanged.

Bundled WOFF2: 7,782,072 bytes; SHA-256 `aef8c34277afad81ecd0227138a830263c0caea65b7aea66d1195395f097b55a`.

License: SIL Open Font License 1.1. The complete original notice is delivered at [OFL.txt](../../licenses/noto-sans-sc/OFL.txt), SHA-256 `1c05c68c34f9708415aada51f17e1b0092d2cea709bf4a94cd38114f9e73d7d9`. Its copyright is Adobe 2014-2021 and its reserved font name is Source; this is the actual upstream notice.

The existing Source Han font, license and historical README remain separately preserved. Adding this Noto resource increases the total font payload; the WOFF2 compression saving is relative to its source TTF.

## Usage boundary

This item changes only the shared main-app font family. The independent director stage keeps its own system-ui font and entry without this face import; context-menu keyboard hints retain Inter, and code monospace, Canvas/SVG and export content retain their separate font choices. This does not claim that every page or exported output uses Noto. Runtime loading and layout acceptance require the separately bound Native and Web evidence.
