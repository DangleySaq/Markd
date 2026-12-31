import test from "node:test";
import assert from "node:assert/strict";
import {
  CHUNK_SIZE,
  chunkKey,
  chunkOrigin,
  fromChunkAddress,
  localPixelIndex,
  toChunkAddress,
} from "../lib/world/coordinates.ts";

test("negative world coordinates map into the correct chunks", () => {
  assert.deepEqual(toChunkAddress({ x: -1, y: -1 }), {
    chunkX: -1, chunkY: -1, localX: 255, localY: 255,
  });
  assert.deepEqual(toChunkAddress({ x: -256, y: -257 }), {
    chunkX: -1, chunkY: -2, localX: 0, localY: 255,
  });
});

test("chunk boundaries are stable on both sides of zero", () => {
  assert.deepEqual(toChunkAddress({ x: 255, y: 256 }), {
    chunkX: 0, chunkY: 1, localX: 255, localY: 0,
  });
  assert.deepEqual(toChunkAddress({ x: -257, y: -256 }), {
    chunkX: -2, chunkY: -1, localX: 255, localY: 0,
  });
});

test("world coordinates round-trip through chunk addresses", () => {
  for (const point of [
    { x: 0, y: 0 }, { x: 256, y: 256 }, { x: -999, y: 2048 },
    { x: 9007199254740000, y: -9007199254740000 },
  ]) {
    const address = toChunkAddress(point);
    assert.deepEqual(
      fromChunkAddress(address.chunkX, address.chunkY, address.localX, address.localY),
      point,
    );
  }
});

test("local pixel indexes are row-major and bounded", () => {
  assert.equal(localPixelIndex(0, 0), 0);
  assert.equal(localPixelIndex(255, 0), 255);
  assert.equal(localPixelIndex(0, 1), CHUNK_SIZE);
  assert.equal(localPixelIndex(255, 255), 65535);
  assert.throws(() => localPixelIndex(256, 0), RangeError);
});

test("chunk keys and origins remain signed and overflow-safe", () => {
  assert.equal(chunkKey(-2, 7), "-2:7");
  assert.deepEqual(chunkOrigin(-2, 7), { x: -512, y: 1792 });
  assert.throws(() => chunkOrigin(Number.MAX_SAFE_INTEGER, 0), RangeError);
  assert.throws(() => toChunkAddress( { x: Number.POSITIVE_INFINITY, y: 0 }), RangeError);
});
