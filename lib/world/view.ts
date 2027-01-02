import { CHUNK_SIZE } from "./coordinates";

export type CanvasView = Readonly<{ zoom: number; offsetX: number; offsetY: number }>;
export type ViewportSize = Readonly<{ width: number; height: number }>;
export type ScreenPoint = Readonly<{ x: number; y: number }>;

/** Convert integer world-pixel coordinates to canvas-local CSS pixels. */
export function worldToScreen(point: ScreenPoint, viewport: ViewportSize, view: CanvasView, baseCellSize = 16): ScreenPoint {
  const cell = baseCellSize * view.zoom;
  return { x: viewport.width / 2 + view.offsetX + point.x * cell, y: viewport.height / 2 + view.offsetY + point.y * cell };
}

/** Convert canvas-local CSS pixels to the containing integer world pixel. */
export function screenToWorld(point: ScreenPoint, viewport: ViewportSize, view: CanvasView, baseCellSize = 16): ScreenPoint {
  const cell = baseCellSize * view.zoom;
  return {
    x: Math.floor((point.x - viewport.width / 2 - view.offsetX) / cell),
    y: Math.floor((point.y - viewport.height / 2 - view.offsetY) / cell),
  };
}

/** Continuous world coordinate under a screen point, used to keep pinch zoom anchored. */
export function screenToWorldFloat(point: ScreenPoint, viewport: ViewportSize, view: CanvasView, baseCellSize = 16): ScreenPoint {
  const cell = baseCellSize * view.zoom;
  return {
    x: (point.x - viewport.width / 2 - view.offsetX) / cell,
    y: (point.y - viewport.height / 2 - view.offsetY) / cell,
  };
}

/** First grid line after the viewport origin, correctly anchored to world (0, 0). */
export function gridLineStart(origin: number, cellSize: number): number {
  return ((origin % cellSize) + cellSize) % cellSize;
}

/** Chunk rectangle intersecting the viewport, with a one-chunk preload margin. */
export function visibleChunkBounds(
  viewport: ViewportSize,
  view: CanvasView,
  baseCellSize = 16,
  margin = 1,
): { minX: number; maxX: number; minY: number; maxY: number } {
  const cell = baseCellSize * view.zoom;
  const left = (-viewport.width / 2 - view.offsetX) / cell;
  const right = (viewport.width / 2 - view.offsetX) / cell;
  const top = (-viewport.height / 2 - view.offsetY) / cell;
  const bottom = (viewport.height / 2 - view.offsetY) / cell;
  return {
    minX: Math.floor(left / CHUNK_SIZE) - margin,
    maxX: Math.floor(right / CHUNK_SIZE) + margin,
    minY: Math.floor(top / CHUNK_SIZE) - margin,
    maxY: Math.floor(bottom / CHUNK_SIZE) + margin,
  };
}

/** Offset required to keep a world point under a screen point at a new zoom. */
export function offsetForAnchor(
  anchor: ScreenPoint,
  worldPoint: ScreenPoint,
  viewport: ViewportSize,
  zoom: number,
  baseCellSize = 16,
): ScreenPoint {
  const cell = baseCellSize * zoom;
  return {
    x: anchor.x - viewport.width / 2 - worldPoint.x * cell,
    y: anchor.y - viewport.height / 2 - worldPoint.y * cell,
  };
}
