import test from "node:test";
import assert from "node:assert/strict";
import { gridLineStart, offsetForAnchor, screenToWorld, screenToWorldFloat, visibleChunkBounds, worldToScreen } from "../lib/world/view.ts";
import { getTestBotPixel } from "../lib/world/bots.ts";

const viewport = { width: 400, height: 300 };

test("world origin and grid lines share the exact viewport centre", () => {
  const view = { zoom: 1, offsetX: 0, offsetY: 0 };
  assert.deepEqual(worldToScreen({ x: 0, y: 0 }, viewport, view), { x: 200, y: 150 });
  assert.equal(gridLineStart(200, 16), 8);
  assert.equal(gridLineStart(150, 16), 6);
});

test("screen-to-world and world-to-screen round-trip at fractional zoom and pan", () => {
  const view = { zoom: 0.73, offsetX: -81.25, offsetY: 42.5 };
  for (const point of [{ x: -400, y: 120 }, { x: 0, y: 0 }, { x: 256, y: -256 }]) {
    const screen = worldToScreen(point, viewport, view);
    assert.deepEqual(screenToWorld(screen, viewport, view), point);
  }
});

test("negative coordinates use floor, not truncation", () => {
  const view = { zoom: 1, offsetX: 0, offsetY: 0 };
  assert.deepEqual(screenToWorld({ x: 199.9, y: 149.9 }, viewport, view), { x: -1, y: -1 });
});

test("pinch zoom anchor remains fixed on screen", () => {
  const anchor = { x: 120, y: 90 };
  const oldView = { zoom: 1, offsetX: 17, offsetY: -22 };
  const world = screenToWorldFloat(anchor, viewport, oldView);
  const nextOffset = offsetForAnchor(anchor, world, viewport, 2);
  const nextScreen = worldToScreen(world, viewport, { zoom: 2, offsetX: nextOffset.x, offsetY: nextOffset.y });
  assert.ok(Math.abs(nextScreen.x - anchor.x) < 1e-9);
  assert.ok(Math.abs(nextScreen.y - anchor.y) < 1e-9);
});

test("visible chunk bounds include negative chunks and preload margin", () => {
  const bounds = visibleChunkBounds({ width: 800, height: 600 }, { zoom: 1, offsetX: 0, offsetY: 0 });
  assert.deepEqual(bounds, { minX: -2, maxX: 1, minY: -2, maxY: 1 });
});

test("test bots are deterministic, bounded and have distinct identities", () => {
  assert.deepEqual(getTestBotPixel(0, 12), getTestBotPixel(0, 12));
  assert.equal(getTestBotPixel(1, 3).botId, 1);
  assert.notDeepEqual(getTestBotPixel(1, 3), getTestBotPixel(2, 3));
  assert.throws(() => getTestBotPixel(3, 0), RangeError);
});
