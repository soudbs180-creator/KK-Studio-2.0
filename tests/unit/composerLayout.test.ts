import assert from "node:assert/strict";
import test from "node:test";
import {
  composerReportedHeight,
  visibleComposerExtraHeight,
} from "../../src/components/canvas/composerLayout.ts";
import {
  cardLayout,
  cardSelectionLayout,
  cardVisualBounds,
} from "../../src/domain/canvasGraph.ts";
import { BASE_CANVAS_ITEMS } from "../../src/domain/canvasItems.ts";

test("参考图、展开和错误反馈按实际高度扩展画布可见边界", () => {
  for (const height of [156, 236, 356, 436]) {
    assert.equal(
      visibleComposerExtraHeight(composerReportedHeight(height)),
      height - 156,
    );
  }
  assert.equal(visibleComposerExtraHeight(composerReportedHeight(132)), 0);
});

test("屏幕输入框的展开和错误反馈不放大世界坐标中的卡片边界", () => {
  for (const height of [132, 156, 236, 436]) {
    assert.equal(
      visibleComposerExtraHeight(composerReportedHeight(height, true)),
      0,
    );
  }
});

test("屏幕输入区不进入图片和视频的世界边界与连线锚点", () => {
  for (const kind of ["image", "video"] as const) {
    const item = {
      ...BASE_CANVAS_ITEMS[0],
      kind,
      preview: "asset://reference",
    };
    const body = cardVisualBounds(item);
    const selected = cardSelectionLayout(item);
    const frame = cardLayout(item);
    assert.equal(frame.width, kind === "image" ? 520 : 460);
    assert.deepEqual(selected, frame);
    assert.equal(selected.left + selected.width / 2, body.x + body.width / 2);
    assert.equal(selected.height, body.y + body.height);
    assert.deepEqual(selected.anchor, {
      x: body.x + body.width,
      y: body.y + body.height / 2,
    });
  }
});
