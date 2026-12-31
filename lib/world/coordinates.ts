/**
 * Platform-neutral coordinate helpers for the Markd infinite world.
 *
 * These functions are deliberately free of browser, React and Supabase APIs so
 * the same rules can be ported exactly to Android (Kotlin) and Roblox (Luau).
 */

export const CHUNK_SIZE = 256;
export const CHUNK_PIXEL_COUNT = CHUNK_SIZE * CHUNK_SIZE;

export type WorldPoint = Readonly<{ x: number; y: number }>;
export type ChunkAddress = Readonly<{
  chunkX: number;
  chunkY: number;
  localX: number;
  localY: number;
}>;

function assertWorldCoordinate(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer`);
  }
}

/** Maps any signed world coordinate to its containing chunk and local pixel. */
export function toChunkAddress(point: WorldPoint): ChunkAddress {
  assertWorldCoordinate(point.x, "x");
  assertWorldCoordinate(point.y, "y");

  const chunkX = Math.floor(point.x / CHUNK_SIZE);
  const chunkY = Math.floor(point.y / CHUNK_SIZE);

  return {
    chunkX,
    chunkY,
    localX: point.x - chunkX * CHUNK_SIZE,
    localY: point.y - chunkY * CHUNK_SIZE,
  };
}

/** Stable storage/subscription key. */
export function chunkKey(chunkX: number, chunkY: number): string {
  assertWorldCoordinate(chunkX, "chunkX");
  assertWorldCoordinate(chunkY, "chunkY");
  return `${chunkX}:${chunkY}`;
}

/** Row-major index in a 256 x 256 chunk, in the range 0..65535. */
export function localPixelIndex(localX: number, localY: number): number {
  if (!Number.isInteger(localX) || localX < 0 || localX >= CHUNK_SIZE) {
    throw new RangeError("localX must be an integer from 0 to 255");
  }
  if (!Number.isInteger(localY) || localY < 0 || localY >= CHUNK_SIZE) {
    throw new RangeError("localY must be an integer from 0 to 255");
  }
  return localY * CHUNK_SIZE + localX;
}

/** Converts a chunk address and local pixel back to signed world coordinates. */
export function fromChunkAddress(
  chunkX: number,
  chunkY: number,
  localX: number,
  localY: number,
): WorldPoint {
  assertWorldCoordinate(chunkX, "chunkX");
  assertWorldCoordinate(chunkY, "chunkY");
  localPixelIndex(localX, localY);

  const x = chunkX * CHUNK_SIZE + localX;
  const y = chunkY * CHUNK_SIZE + localY;
  assertWorldCoordinate(x, "world x");
  assertWorldCoordinate(y, "world y");
  return { x, y };
}

/** Returns the signed world coordinate of the top-left pixel in a chunk. */
export function chunkOrigin(chunkX: number, chunkY: number): WorldPoint {
  assertWorldCoordinate(chunkX, "chunkX");
  assertWorldCoordinate(chunkY, "chunkY");
  const x = chunkX * CHUNK_SIZE;
  const y = chunkY * CHUNK_SIZE;
  assertWorldCoordinate(x, "chunk origin x");
  assertWorldCoordinate(y, "chunk origin y");
  return { x, y };
}
