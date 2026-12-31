import type { PixelPlacementRequest } from "./contracts";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type PixelPlacementValidation =
  | { valid: true; value: PixelPlacementRequest }
  | {
      valid: false;
      code: "INVALID_WORLD" | "INVALID_COORDINATE" | "INVALID_COLOR" | "INVALID_IDEMPOTENCY_KEY";
      message: string;
    };

/**
 * Runtime validation for untrusted placement payloads.
 * The API must still repeat authorization, cooldown and rate-limit checks server-side.
 */
export function validatePixelPlacementRequest(
  input: unknown,
): PixelPlacementValidation {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, code: "INVALID_COORDINATE", message: "A placement object is required." };
  }

  const value = input as Record<string, unknown>;

  if (value.world !== "controlled" && value.world !== "anarchy") {
    return { valid: false, code: "INVALID_WORLD", message: "The requested world is not valid." };
  }

  if (
    typeof value.x !== "number" ||
    typeof value.y !== "number" ||
    !Number.isSafeInteger(value.x) ||
    !Number.isSafeInteger(value.y)
  ) {
    return {
      valid: false,
      code: "INVALID_COORDINATE",
      message: "Pixel coordinates must be safe integers.",
    };
  }

  if (typeof value.color !== "string" || !HEX_COLOR.test(value.color)) {
    return {
      valid: false,
      code: "INVALID_COLOR",
      message: "Colour must be a six-digit hexadecimal value such as #39A1FF.",
    };
  }

  if (typeof value.idempotencyKey !== "string" || !UUID.test(value.idempotencyKey)) {
    return {
      valid: false,
      code: "INVALID_IDEMPOTENCY_KEY",
      message: "A valid UUID idempotency key is required.",
    };
  }

  return {
    valid: true,
    value: {
      world: value.world,
      x: value.x,
      y: value.y,
      color: value.color.toLowerCase(),
      idempotencyKey: value.idempotencyKey,
    },
  };
}
