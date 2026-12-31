import {
  MARKD_CHUNK_SIZE,
  type ChunkPixel,
  type ChunkSnapshot,
  type MarkdColor,
  type MarkdWorldId,
} from "./contracts";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** Validate the compact sparse chunk payload received from the API. */
export function validateChunkSnapshot(value: unknown): value is ChunkSnapshot {
  if (!value || typeof value !== "object") return false;
  const chunk = value as Partial<ChunkSnapshot>;
  if (chunk.schema !== 1 || (chunk.world !== "controlled" && chunk.world !== "anarchy")) return false;
  if (!chunk.chunk || !Number.isSafeInteger(chunk.chunk.x) || !Number.isSafeInteger(chunk.chunk.y)) return false;
  if (!Number.isSafeInteger(chunk.revision) || (chunk.revision ?? -1) < 0 || !Array.isArray(chunk.pixels)) return false;

  const seen = new Set<number>();
  for (const entry of chunk.pixels) {
    if (!entry || !Number.isInteger(entry.i) || entry.i < 0 || entry.i >= MARKD_CHUNK_SIZE * MARKD_CHUNK_SIZE) return false;
    if (seen.has(entry.i) || typeof entry.c !== "string" || !HEX_COLOR.test(entry.c)) return false;
    seen.add(entry.i);
  }
  return true;
}

/** Decode a validated sparse snapshot into a row-major colour array. */
export function decodeChunk(snapshot: ChunkSnapshot): (MarkdColor | null)[] {
  if (!validateChunkSnapshot(snapshot)) throw new TypeError("Invalid Markd chunk snapshot");
  const pixels: (MarkdColor | null)[] = Array(MARKD_CHUNK_SIZE * MARKD_CHUNK_SIZE).fill(null);
  for (const pixel of snapshot.pixels) pixels[pixel.i] = pixel.c.toLowerCase();
  return pixels;
}

/** Build a deterministic sparse snapshot from a row-major chunk array. */
export function encodeChunk(
  world: MarkdWorldId,
  chunkX: number,
  chunkY: number,
  revision: number,
  pixels: readonly (MarkdColor | null)[],
): ChunkSnapshot {
  if (!Number.isSafeInteger(chunkX) || !Number.isSafeInteger(chunkY)) throw new RangeError("Chunk coordinates must be safe integers");
  if (!Number.isSafeInteger(revision) || revision < 0) throw new RangeError("Revision must be a non-negative safe integer");
  if (pixels.length !== MARKD_CHUNK_SIZE * MARKD_CHUNK_SIZE) throw new RangeError("A chunk must contain exactly 65,536 cells");

  const sparse: ChunkPixel[] = [];
  pixels.forEach((color, index) => {
    if (color === null) return;
    if (!HEX_COLOR.test(color)) throw new TypeError(`Invalid colour at local index ${index}`);
    sparse.push({ i: index, c: color.toLowerCase() });
  });

  return {
    schema: 1,
    world,
    chunk: { x: chunkX, y: chunkY },
    revision,
    pixels: sparse,
  };
}
