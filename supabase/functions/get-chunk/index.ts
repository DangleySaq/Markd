import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

const handler = withSupabase({ auth: "publishable" }, async (req, ctx) => {
  if (req.method !== "GET") {
    return json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use GET." } }, 405);
  }

  const url = new URL(req.url);
  const world = url.searchParams.get("world");
  const x = Number(url.searchParams.get("x"));
  const y = Number(url.searchParams.get("y"));

  if (world !== "controlled" && world !== "anarchy") {
    return json({ error: { code: "INVALID_WORLD", message: "Unknown world." } }, 400);
  }
  if (
    !url.searchParams.has("x") || !url.searchParams.has("y") ||
    !Number.isSafeInteger(x) || !Number.isSafeInteger(y)
  ) {
    return json({ error: { code: "INVALID_CHUNK", message: "Chunk coordinates must be safe integers." } }, 400);
  }

  const { data, error } = await ctx.supabase
    .from("world_chunks")
    .select("revision,pixels")
    .eq("world", world)
    .eq("chunk_x", x)
    .eq("chunk_y", y)
    .maybeSingle();

  if (error) {
    console.error("get-chunk query failed:", error.message);
    return json({ error: { code: "CHUNK_READ_FAILED", message: "The chunk could not be loaded." } }, 500);
  }

  return json({
    schema: 1,
    world,
    chunk: { x, y },
    revision: data?.revision ?? 0,
    pixels: data?.pixels ?? [],
  });
});

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return handler(req);
});
