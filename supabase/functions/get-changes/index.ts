import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}
function encodeCursor(value: { placedAt: string; eventId: string }) {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeCursor(value: string) {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
    const parsed = JSON.parse(atob(padded));
    if (
      typeof parsed.placedAt !== "string" ||
      Number.isNaN(Date.parse(parsed.placedAt)) ||
      typeof parsed.eventId !== "string" ||
      !UUID.test(parsed.eventId)
    ) return null;
    return { placedAt: new Date(parsed.placedAt).toISOString(), eventId: parsed.eventId };
  } catch {
    return null;
  }
}

const handler = withSupabase({ auth: "publishable" }, async (req, ctx) => {
  if (req.method !== "GET") {
    return json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use GET." } }, 405);
  }

  const url = new URL(req.url);
  const world = url.searchParams.get("world");
  const limitParam = url.searchParams.get("limit");
  const limit = limitParam === null ? 250 : Number(limitParam);
  if (world !== "controlled" && world !== "anarchy") {
    return json({ error: { code: "INVALID_WORLD", message: "Unknown world." } }, 400);
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    return json({ error: { code: "INVALID_LIMIT", message: "Limit must be between 1 and 1000." } }, 400);
  }

  const cursorParam = url.searchParams.get("cursor");
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) {
    return json({ error: { code: "INVALID_CURSOR", message: "The change cursor is invalid." } }, 400);
  }

  let query = ctx.supabase
    .from("world_changes")
    .select("event_id,world,x,y,color,chunk_revision,placed_at")
    .eq("world", world)
    .order("placed_at", { ascending: true })
    .order("event_id", { ascending: true })
    .limit(limit + 1);

  if (cursor) {
    query = query.or(
      `placed_at.gt.${cursor.placedAt},and(placed_at.eq.${cursor.placedAt},event_id.gt.${cursor.eventId})`,
    );
  }

  const { data, error } = await query;
  if (error) {
    console.error("get-changes query failed:", error.message);
    return json({ error: { code: "CHANGE_READ_FAILED", message: "World changes could not be loaded." } }, 500);
  }

  const rows = data ?? [];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return json({
    changes: page.map((row) => ({
      eventId: row.event_id,
      world: row.world,
      x: row.x,
      y: row.y,
      color: row.color,
      chunkRevision: row.chunk_revision,
      placedAt: row.placed_at,
    })),
    nextCursor: hasMore && last
      ? encodeCursor({ placedAt: last.placed_at, eventId: last.event_id })
      : null,
  });
});

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return handler(req);
});
