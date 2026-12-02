import test from "node:test";
import assert from "node:assert/strict";
import {
  arrangeCanvasPositions,
  freeCanvasPosition,
  placeGeneratedCanvasResults,
  CANVAS_CARD_GAP,
} from "../../src/domain/canvasNodePlacement.ts";
import { cardLayout } from "../../src/domain/canvasGraph.ts";
import type { CanvasCollectionItem } from "../../src/domain/canvasItems.ts";

test("adding beside an occupied center keeps a full card gap and leaves existing coordinates intact", () => {
  const occupied = [
    { x: 0, y: 0, width: 520, height: 254 },
    { x: 0, y: 286, width: 320, height: 140 },
  ];
  const before = structuredClone(occupied);
  const size = { width: 320, height: 208 };
  const point = freeCanvasPosition({ x: 100, y: 100 }, size, occupied);
  assert.notDeepEqual(point, { x: 100, y: 100 });
  for (const rect of occupied)
    assert.ok(
      point.x + size.width + CANVAS_CARD_GAP <= rect.x ||
        rect.x + rect.width + CANVAS_CARD_GAP <= point.x ||
        point.y + size.height + CANVAS_CARD_GAP <= rect.y ||
        rect.y + rect.height + CANVAS_CARD_GAP <= point.y,
    );
  assert.deepEqual(occupied, before);
});

test("generated results reserve enough room for settled media and respect existing card bounds", () => {
  const origin = { x: 680, y: 0 };
  const obstacle = { ...origin, width: 610, height: 380 };
  const pending = (["image", "image", "video", "audio"] as const).map(
    (kind, generationIndex): CanvasCollectionItem => ({
      id: String(generationIndex),
      title: kind,
      description: "",
      kind,
      generationStatus: "pending",
      generationIndex,
    }),
  );
  const bothImages = placeGeneratedCanvasResults(
    origin,
    pending.slice(0, 2),
    [],
  );
  assert.equal(bothImages[1].x - bothImages[0].x, 520 + CANVAS_CARD_GAP);

  const positions = placeGeneratedCanvasResults(origin, pending, [obstacle]);
  const occupied = [obstacle];
  for (const [index, item] of pending.entries()) {
    const loaded = {
      ...item,
      preview: `kk-asset:${item.id}`,
      generationStatus: "ready" as const,
    };
    const { width, height, left } = cardLayout(loaded);
    const next = {
      x: positions[index].x + left,
      y: positions[index].y,
      width,
      height,
    };
    assert.ok(
      occupied.every(
        (other) =>
          next.x + next.width + CANVAS_CARD_GAP <= other.x ||
          other.x + other.width + CANVAS_CARD_GAP <= next.x ||
          next.y + next.height + CANVAS_CARD_GAP <= other.y ||
          other.y + other.height + CANVAS_CARD_GAP <= next.y,
      ),
    );
    occupied.push(next);
  }
  assert.deepEqual(obstacle, { x: 680, y: 0, width: 610, height: 380 });
});

test("a vacant placement stays exact, including negative world coordinates", () => {
  assert.deepEqual(
    freeCanvasPosition({ x: -900, y: -500 }, { width: 280, height: 184 }, [
      { x: 0, y: 0, width: 520, height: 254 },
    ]),
    { x: -900, y: -500 },
  );
});

const items: CanvasCollectionItem[] = [
  {
    id: "image",
    kind: "image",
    title: "Image",
    description: "",
    preview: "kk-asset:one",
  },
  { id: "text", kind: "text", title: "Text", description: "" },
  {
    id: "audio",
    kind: "audio",
    title: "Audio",
    description: "",
    result: {
      id: "audio",
      kind: "audio",
      title: "Audio",
      description: "",
      src: "kk-asset:audio",
    },
  },
];

test("arrangement uses media bounds without the former 780 unit row slots", () => {
  const positions = arrangeCanvasPositions(items, {}, 2);
  assert.deepEqual(positions.image, { x: 30, y: 90 });
  assert.deepEqual(positions.text, { x: 30 + 520 + CANVAS_CARD_GAP, y: 90 });
  assert.deepEqual(positions.audio, { x: 30, y: 90 + 254 + CANVAS_CARD_GAP });
});

test("arrangement preserves a manually sized locked card and places other cards outside it", () => {
  const locked = {
    ...items[0],
    canvasPresentation: { locked: true, width: 900, height: 400 },
  };
  const nodes = { image: { x: 30, y: 90 } };
  const positions = arrangeCanvasPositions([locked, items[1]], nodes, 1);
  assert.deepEqual(positions.image, nodes.image);
  const layout = cardLayout(locked),
    next = cardLayout(items[1]);
  const point = positions.text;
  assert.ok(
    point.x + next.width + CANVAS_CARD_GAP <= 30 ||
      point.x >= 30 + layout.width + CANVAS_CARD_GAP ||
      point.y + next.height + CANVAS_CARD_GAP <= 90 ||
      point.y >= 90 + layout.height + CANVAS_CARD_GAP,
  );
});
