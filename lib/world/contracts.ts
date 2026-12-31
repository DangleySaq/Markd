/**
 * Versioned wire contracts shared by every Markd client.
 * Keep these shapes platform-neutral: mirror them in Kotlin and Luau.
 */

export const MARKD_API_VERSION = "v1" as const;
export const MARKD_CHUNK_SIZE = 256 as const;

export type MarkdWorldId = "controlled" | "anarchy";
export type MarkdColor = string; // Canonical #RRGGBB, validated by the server.

export interface ChunkCoordinate {
  x: number;
  y: number;
}

export interface ChunkPixel {
  /** Row-major local index: y * 256 + x. */
  i: number;
  /** Canonical #RRGGBB colour. */
  c: MarkdColor;
}

export interface ChunkSnapshot {
  schema: 1;
  world: MarkdWorldId;
  chunk: ChunkCoordinate;
  /** Monotonically increasing revision for this chunk. */
  revision: number;
  /** Sparse list; absent indexes are empty pixels. */
  pixels: ChunkPixel[];
}

export interface PixelPlacementRequest {
  world: MarkdWorldId;
  x: number;
  y: number;
  color: MarkdColor;
  /** Client-generated UUID, reused for retries of this exact request. */
  idempotencyKey: string;
}

export interface PixelPlacementResult {
  accepted: true;
  world: MarkdWorldId;
  x: number;
  y: number;
  color: MarkdColor;
  chunkRevision: number;
  placedAt: string;
}

export interface MarkdApiError {
  error: {
    code:
      | "UNAUTHENTICATED"
      | "INVALID_COORDINATE"
      | "INVALID_COLOR"
      | "COOLDOWN"
      | "RATE_LIMITED"
      | "WORLD_UNAVAILABLE"
      | "CONFLICT"
      | "FORBIDDEN";
    message: string;
    retryAfterMs?: number;
  };
}

export interface ChangeCursor {
  /** Opaque server-issued cursor. Clients must not manufacture one. */
  value: string;
}

export interface WorldChange {
  eventId: string;
  world: MarkdWorldId;
  x: number;
  y: number;
  color: MarkdColor;
  chunkRevision: number;
  placedAt: string;
}
