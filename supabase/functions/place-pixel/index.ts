import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, idempotency-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

const handler = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "POST") {
    return json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." } }, 405);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: { code: "INVALID_BODY", message: "A JSON object is required." } }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } }, 400);
  }

  if (body.world !== "controlled" && body.world !== "anarchy") {
    return json({ error: { code: "INVALID_WORLD", message: "Unknown world." } }, 400);
  }
  if (
    typeof body.x !== "number" || typeof body.y !== "number" ||
    !Number.isSafeInteger(body.x) || !Number.isSafeInteger(body.y)
  ) {
    return json({ error: { code: "INVALID_COORDINATE", message: "Coordinates must be safe integers." } }, 400);
  }
  if (typeof body.color !== "string" || !HEX_COLOR.test(body.color)) {
    return json({ error: { code: "INVALID_COLOR", message: "Use a six-digit hexadecimal colour." } }, 400);
  }

  const idempotencyKey = req.headers.get("Idempotency-Key") ?? body.idempotencyKey;
  if (typeof idempotencyKey !== "string" || !UUID.test(idempotencyKey)) {
    return json({ error: { code: "INVALID_IDEMPOTENCY_KEY", message: "A valid Idempotency-Key UUID is required." } }, 400);
  }

  const actorId = ctx.userClaims?.id;
  if (typeof actorId !== "string" || !UUID.test(actorId)) {
    return json({ error: { code: "UNAUTHENTICATED", message: "Sign in before placing a pixel." } }, 401);
  }

  const { data, error } = await ctx.supabaseAdmin.rpc("place_pixel", {
    p_actor_id: actorId,
    p_world: body.world,
    p_x: body.x,
    p_y: body.y,
    p_color: body.color.toLowerCase(),
    p_idempotency_key: idempotencyKey,
  });

  if (error) {
    console.error("place-pixel RPC failed:", error.message);
    return json({ error: { code: "PLACEMENT_FAILED", message: "The pixel could not be placed." } }, 500);
  }

  return json(data);
});

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return handler(req);
});
