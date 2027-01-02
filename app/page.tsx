"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, PointerEvent as ReactPointerEvent, WheelEvent } from "react";
import {
  Activity, ArrowDownLeft, CircleHelp, Eye, Flame, Grid2X2,
  LoaderCircle, LogIn, LogOut, Minus, MousePointer2, Move, Plus,
  RotateCcw, Shield, Sparkles, Swords, Users, X, Bot, Play, Pause, Trash2,
} from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "../lib/supabase/browser";
import { getTestBotPixel } from "../lib/world/bots";
import { BLUEPRINTS, type Blueprint } from "../lib/world/blueprints";
import { advanceCivilisation, createCivilisation, type CivState } from "../lib/world/civilisation";
import { gridLineStart, offsetForAnchor, screenToWorld, screenToWorldFloat, visibleChunkBounds } from "../lib/world/view";

type Mode = "controlled" | "anarchy";
type Tool = "draw" | "erase" | "pan";
type Point = { x: number; y: number; color: string };
type ChunkResponse = { schema?: number; chunk: { x: number; y: number }; pixels: { i: number; c: string }[]; revision: number };
type PinchState = { distance: number; zoom: number; world: { x: number; y: number } };
const COLORS = ["#17191f", "#ffffff", "#f04444", "#ff8b3d", "#ffd43b", "#63c96b", "#31b7a5", "#3985f6", "#8059db", "#e65baf", "#9b7653", "#9ca3af"];
const CELL = 16, CHUNK = 256, MIN_ZOOM = 0.05, MAX_ZOOM = 16;

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pointer = useRef({ down: false, panning: false, lastX: 0, lastY: 0 });
  const pointerPositions = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<PinchState | null>(null);
  const pixelsRef = useRef(new Map<string, Point>());
  const pixelsByChunk = useRef(new Map<string, Map<string, Point>>());
  const liveOverrides = useRef(new Map<string, Point>());
  const pendingPlacements = useRef(new Set<string>());
  const lastPainted = useRef<string | null>(null);
  const botMap = useRef(new Map<string, Point>());
  const botTick = useRef(0);
  const civilisation = useRef<CivState>(createCivilisation());
  const sessionKey = useRef<string | null>(null);
  const cursorFrame = useRef(0);

  const [mode, setMode] = useState<Mode>("controlled");
  const [color, setColor] = useState(COLORS[0]);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [pixelRevision, setPixelRevision] = useState(0);
  const [botPixels, setBotPixels] = useState<Point[]>([]);
  const [tool, setTool] = useState<Tool>("draw");
  const [showWarning, setShowWarning] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showBotLab, setShowBotLab] = useState(false);
  const [botLabAllowed, setBotLabAllowed] = useState(false);
  const [botRunning, setBotRunning] = useState(false);
  const [civilisationMode, setCivilisationMode] = useState(false);
  const [showBlueprints, setShowBlueprints] = useState(false);
  const [activeBlueprint, setActiveBlueprint] = useState<Blueprint | null>(null);
  const [blueprintOrigin, setBlueprintOrigin] = useState<{x:number;y:number} | null>(null);
  const [civilisationRunning, setCivilisationRunning] = useState(true);
  const [civilisationSpeed, setCivilisationSpeed] = useState(1);
  const [showCivilisationPanel, setShowCivilisationPanel] = useState(true);
  const [immersiveMode, setImmersiveMode] = useState(false);
  const [civilisationTick, setCivilisationTick] = useState(0);
  const [civilisationPopulation, setCivilisationPopulation] = useState(6);
  const [dragging, setDragging] = useState(false);
  const [cursorCoord, setCursorCoord] = useState({ x: 0, y: 0 });
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [worldBusy, setWorldBusy] = useState(false);
  const [worldError, setWorldError] = useState("");
  const [online, setOnline] = useState(0);
  const [pixelCount, setPixelCount] = useState(0);
  const [loadedChunks, setLoadedChunks] = useState(0);
  const supabase = useMemo(() => getSupabase(), []);
  const blueprintProgress = activeBlueprint && blueprintOrigin
    ? activeBlueprint.pixels.filter(pixel => pixelsRef.current.get((blueprintOrigin.x + pixel.x) + ":" + (blueprintOrigin.y + pixel.y))?.color === pixel.color).length
    : 0;

  const putLocal = useCallback((point: Point) => {
    const key = point.x + ":" + point.y;
    pixelsRef.current.set(key, point);
    const chunkKey = Math.floor(point.x / CHUNK) + ":" + Math.floor(point.y / CHUNK);
    let chunk = pixelsByChunk.current.get(chunkKey);
    if (!chunk) { chunk = new Map<string, Point>(); pixelsByChunk.current.set(chunkKey, chunk); }
    chunk.set(key, point);
    liveOverrides.current.set(key, point);
    if (liveOverrides.current.size > 12000) {
      const oldest = liveOverrides.current.keys().next().value;
      if (oldest) liveOverrides.current.delete(oldest);
    }
    setPixelRevision(v => v + 1);
    setPixelCount(pixelsRef.current.size);
  }, []);

  const loadVisibleChunks = useCallback(async (signal: AbortSignal) => {
    const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const stage = wrapRef.current;
    if (!supabase || !projectUrl || !publishableKey || !stage || civilisationMode) return;
    const rect = stage.getBoundingClientRect();
    const bounds = visibleChunkBounds({ width: rect.width, height: rect.height }, { zoom, offsetX: offset.x, offsetY: offset.y }, CELL, 1);
    const tasks: Promise<ChunkResponse>[] = [];
    for (let cy = bounds.minY; cy <= bounds.maxY; cy++) {
      for (let cx = bounds.minX; cx <= bounds.maxX; cx++) {
        const url = new URL("/functions/v1/get-chunk", projectUrl);
        url.searchParams.set("world", mode);
        url.searchParams.set("x", String(cx));
        url.searchParams.set("y", String(cy));
        tasks.push(fetch(url.toString(), {
          signal,
          headers: { apikey: publishableKey, Authorization: "Bearer " + publishableKey },
        }).then(async response => {
          if (!response.ok) throw new Error("Could not load a canvas section (" + response.status + ").");
          return response.json() as Promise<ChunkResponse>;
        }));
      }
    }
    setWorldBusy(true);
    setWorldError("");
    try {
      const chunks = await Promise.all(tasks);
      if (signal.aborted) return;
      const next = new Map<string, Point>();
      for (const chunk of chunks) {
        if (!chunk?.chunk || !Array.isArray(chunk.pixels)) continue;
        for (const pixel of chunk.pixels) {
          if (!Number.isInteger(pixel.i) || pixel.i < 0 || pixel.i >= CHUNK * CHUNK || !/^#[0-9a-f]{6}$/i.test(pixel.c)) continue;
          const x = chunk.chunk.x * CHUNK + (pixel.i % CHUNK);
          const y = chunk.chunk.y * CHUNK + Math.floor(pixel.i / CHUNK);
          next.set(x + ":" + y, { x, y, color: pixel.c.toLowerCase() });
        }
      }
      // Reapply realtime/local changes that arrived while these snapshots were in flight.
      for (const [key, point] of liveOverrides.current) next.set(key, point);
      const nextByChunk = new Map<string, Map<string, Point>>();
      for (const [key, point] of next) {
        const chunkKey = Math.floor(point.x / CHUNK) + ":" + Math.floor(point.y / CHUNK);
        let chunk = nextByChunk.get(chunkKey);
        if (!chunk) { chunk = new Map<string, Point>(); nextByChunk.set(chunkKey, chunk); }
        chunk.set(key, point);
      }
      pixelsRef.current = next;
      pixelsByChunk.current = nextByChunk;
      setPixelRevision(v => v + 1);
      setLoadedChunks(chunks.length);
      setPixelCount(next.size);
    } catch (error) {
      if (!signal.aborted) setWorldError(error instanceof Error ? error.message : "Could not connect to the shared world.");
    } finally {
      if (!signal.aborted) setWorldBusy(false);
    }
  }, [supabase, mode, zoom, offset.x, offset.y, civilisationMode]);

  useEffect(() => {
    setBotLabAllowed(process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).get("botlab") === "1");
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => { if (active) setUser(data.session?.user ?? null); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!supabase) return;
    if (!sessionKey.current) sessionKey.current = crypto.randomUUID();
    const channel = supabase.channel("markd-world-presence-" + mode, { config: { presence: { key: sessionKey.current } } });
    channel.on("presence", { event: "sync" }, () => setOnline(Object.keys(channel.presenceState()).length));
    channel.subscribe(async status => {
      if (status === "SUBSCRIBED") await channel.track({ online_at: new Date().toISOString(), world: mode, user_id: user?.id ?? null });
    });
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, mode, user?.id]);

  useEffect(() => {
    if (!civilisationMode) return;
    pixelsRef.current.clear();
    pixelsByChunk.current.clear();
    liveOverrides.current.clear();
    setPixelRevision(v => v + 1);
    setPixelCount(0);
    setLoadedChunks(0);
  }, [civilisationMode]);

  useEffect(() => {
    pixelsRef.current.clear();
    pixelsByChunk.current.clear();
    liveOverrides.current.clear();
    setPixelRevision(v => v + 1);
    setPixelCount(0);
    setLoadedChunks(0);
  }, [mode]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel("markd-pixels-" + mode)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "world_changes", filter: "world=eq." + mode }, payload => {
        const row = payload.new as { x: number; y: number; color: string };
        if (!civilisationMode && Number.isSafeInteger(row.x) && Number.isSafeInteger(row.y) && /^#[0-9a-f]{6}$/i.test(row.color)) {
          putLocal({ x: row.x, y: row.y, color: row.color.toLowerCase() });
        }
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, mode, putLocal, civilisationMode]);

  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadVisibleChunks(controller.signal), 260);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [supabase, loadVisibleChunks]);

  useEffect(() => {
    const canvas = canvasRef.current, stage = wrapRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    let frame = 0;
    const render = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(rect.width * dpr));
      const height = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#101116";
      ctx.fillRect(0, 0, rect.width, rect.height);
      const cell = CELL * zoom;
      const originX = rect.width / 2 + offset.x;
      const originY = rect.height / 2 + offset.y;

      // Draw pixels first. The grid is derived from the exact same world origin.
      const drawPoints = (items: Iterable<Point>, isBot = false) => {
        for (const point of items) {
          const screenX = originX + point.x * cell;
          const screenY = originY + point.y * cell;
          if (screenX > -cell && screenY > -cell && screenX < rect.width && screenY < rect.height) {
            ctx.fillStyle = point.color;
            ctx.fillRect(screenX, screenY, cell + 0.15, cell + 0.15);
            if (isBot && cell >= 8) {
              ctx.strokeStyle = "rgba(255,255,255,.65)";
              ctx.lineWidth = 1;
              ctx.strokeRect(screenX + 1, screenY + 1, cell - 2, cell - 2);
            }
          }
        }
      };
      const visible = visibleChunkBounds({ width: rect.width, height: rect.height }, { zoom, offsetX: offset.x, offsetY: offset.y }, CELL, 0);
      for (let cy = visible.minY; cy <= visible.maxY; cy++) {
        for (let cx = visible.minX; cx <= visible.maxX; cx++) {
          const chunk = pixelsByChunk.current.get(cx + ":" + cy);
          if (chunk) drawPoints(chunk.values());
        }
      }
      drawPoints(botPixels, true);
      if (activeBlueprint && blueprintOrigin && !civilisationMode) {
        ctx.save();
        for (const pixel of activeBlueprint.pixels) {
          const sx = originX + (blueprintOrigin.x + pixel.x) * cell;
          const sy = originY + (blueprintOrigin.y + pixel.y) * cell;
          if (sx > -cell && sy > -cell && sx < rect.width && sy < rect.height) {
            const existing = pixelsRef.current.get((blueprintOrigin.x + pixel.x) + ":" + (blueprintOrigin.y + pixel.y));
            ctx.globalAlpha = existing?.color === pixel.color ? .18 : .42;
            ctx.fillStyle = pixel.color;
            ctx.fillRect(sx, sy, cell + .2, cell + .2);
            ctx.globalAlpha = .8;
            ctx.strokeStyle = pixel.color;
            ctx.lineWidth = Math.max(1, cell * .08);
            ctx.strokeRect(sx + 1, sy + 1, Math.max(0,cell - 2), Math.max(0,cell - 2));
          }
        }
        ctx.restore();
      }

      if (cell >= 5) {
        ctx.strokeStyle = "rgba(220,228,245," + Math.max(0.035, Math.min(0.14, cell / 180)) + ")";
        ctx.lineWidth = 1;
        const startX = gridLineStart(originX, cell);
        const startY = gridLineStart(originY, cell);
        ctx.beginPath();
        for (let x = startX; x <= rect.width; x += cell) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, rect.height); }
        for (let y = startY; y <= rect.height; y += cell) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(rect.width, Math.round(y) + 0.5); }
        ctx.stroke();
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(render);
    };
    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(stage);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [pixelRevision, botPixels, zoom, offset.x, offset.y, activeBlueprint, blueprintOrigin, civilisationMode]);

  async function paintAt(point: { x: number; y: number }) {
    if (civilisationMode) return;
    const key = point.x + ":" + point.y;
    if (tool === "erase") {
      setWorldError(mode === "controlled" ? "Erasing is disabled in Controlled mode." : "Shared erasing is not enabled yet.");
      return;
    }
    if (tool === "pan") return;
    if (!user || !supabase) {
      setShowAuth(true);
      setAuthMessage("Create a free account or sign in to place pixels in the shared world.");
      return;
    }
    if (pendingPlacements.current.has(key)) return;
    if (pixelsRef.current.get(key)?.color === color) return;
    pendingPlacements.current.add(key);
    const idempotencyKey = crypto.randomUUID();
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("place-pixel", {
        body: { world: mode, x: point.x, y: point.y, color, idempotencyKey },
        headers: { "Idempotency-Key": idempotencyKey, Authorization: "Bearer " + (sessionData.session?.access_token ?? "") },
      });
      if (error || data?.error || data?.accepted === false) {
        setWorldError(data?.error?.message ?? error?.message ?? "Pixel placement failed.");
        return;
      }
      putLocal({ ...point, color });
      setWorldError("");
    } catch (error) {
      setWorldError(error instanceof Error ? error.message : "Pixel placement failed.");
    } finally {
      pendingPlacements.current.delete(key);
    }
  }

  function pointAt(clientX: number, clientY: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return screenToWorld({ x: clientX - rect.left, y: clientY - rect.top }, { width: rect.width, height: rect.height }, { zoom, offsetX: offset.x, offsetY: offset.y }, CELL);
  }

  function beginPinch() {
    const points = Array.from(pointerPositions.current.values());
    if (points.length < 2 || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const [a, b] = points;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const world = screenToWorldFloat({ x: mid.x - rect.left, y: mid.y - rect.top }, { width: rect.width, height: rect.height }, { zoom, offsetX: offset.x, offsetY: offset.y }, CELL);
    pinch.current = { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom, world };
  }

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerPositions.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointerPositions.current.size >= 2) {
      beginPinch();
      pointer.current.down = true;
      pointer.current.panning = false;
      return;
    }
    pointer.current = { down: true, panning: civilisationMode || tool === "pan" || e.button === 1 || e.shiftKey, lastX: e.clientX, lastY: e.clientY };
    setDragging(pointer.current.panning);
    lastPainted.current = null;
    if (!pointer.current.panning && e.button === 0) {
      const point = pointAt(e.clientX, e.clientY);
      lastPainted.current = point.x + ":" + point.y;
      void paintAt(point);
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const local = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const nextCursor = screenToWorld(local, { width: rect.width, height: rect.height }, { zoom, offsetX: offset.x, offsetY: offset.y }, CELL);
    if (!cursorFrame.current) cursorFrame.current = requestAnimationFrame(() => { setCursorCoord(nextCursor); cursorFrame.current = 0; });
    if (pointerPositions.current.has(e.pointerId)) pointerPositions.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointerPositions.current.size >= 2 && pinch.current) {
      const points = Array.from(pointerPositions.current.values());
      const [a, b] = points;
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const midpoint = { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinch.current.zoom * distance / pinch.current.distance));
      const nextOffset = offsetForAnchor(midpoint, pinch.current.world, { width: rect.width, height: rect.height }, nextZoom, CELL);
      setZoom(nextZoom);
      setOffset(nextOffset);
      return;
    }
    if (!pointer.current.down || !pointerPositions.current.has(e.pointerId)) return;
    if (pointer.current.panning) {
      setOffset(v => ({ x: v.x + e.clientX - pointer.current.lastX, y: v.y + e.clientY - pointer.current.lastY }));
      pointer.current.lastX = e.clientX;
      pointer.current.lastY = e.clientY;
      return;
    }
    if ((e.pointerType !== "mouse" || e.buttons === 1) && tool === "draw") {
      const point = pointAt(e.clientX, e.clientY);
      const key = point.x + ":" + point.y;
      if (key !== lastPainted.current) {
        lastPainted.current = key;
        void paintAt(point);
      }
    }
  }

  function onPointerUp(e: ReactPointerEvent<HTMLCanvasElement>) {
    pointerPositions.current.delete(e.pointerId);
    pinch.current = null;
    if (pointerPositions.current.size === 1) {
      const remaining = Array.from(pointerPositions.current.values())[0];
      pointer.current.lastX = remaining.x;
      pointer.current.lastY = remaining.y;
      // After a pinch, keep the remaining finger in navigation mode until it lifts.
      pointer.current.panning = true;
      setDragging(true);
    } else {
      pointer.current.down = false;
      pointer.current.panning = false;
      setDragging(false);
    }
  }

  function zoomAt(nextZoom: number, anchor?: { x: number; y: number }) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const point = anchor ?? { x: rect.width / 2, y: rect.height / 2 };
    const world = screenToWorldFloat(point, { width: rect.width, height: rect.height }, { zoom, offsetX: offset.x, offsetY: offset.y }, CELL);
    const safeZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    setOffset(offsetForAnchor(point, world, { width: rect.width, height: rect.height }, safeZoom, CELL));
    setZoom(safeZoom);
  }

  function onWheel(e: WheelEvent<HTMLCanvasElement>) {
    if (!e.ctrlKey && !e.metaKey) {
      setOffset(v => ({ x: v.x - e.deltaX, y: v.y - e.deltaY }));
      return;
    }
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    zoomAt(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), { x: e.clientX - rect.left, y: e.clientY - rect.top });
  }

  function startBlueprint(blueprint: Blueprint) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const center = screenToWorld({ x: rect.width / 2, y: rect.height / 2 }, { width: rect.width, height: rect.height }, { zoom, offsetX: offset.x, offsetY: offset.y }, CELL);
    setActiveBlueprint(blueprint);
    setBlueprintOrigin({ x: center.x - Math.floor(blueprint.width / 2), y: center.y - Math.floor(blueprint.height / 2) });
    setShowBlueprints(false);
    setTool("draw");
  }

  function changeMode(next: Mode) {
    if (next === "anarchy" && mode !== "anarchy") { setShowWarning(true); return; }
    setMode(next);
  }
  function enterAnarchy() { setMode("anarchy"); setShowWarning(false); }

  async function submitAuth(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthMessage("");
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) setAuthMessage(result.error.message);
      else if (authMode === "signup" && !result.data.session) setAuthMessage("Check your email to confirm your account, then sign in.");
      else { setShowAuth(false); setPassword(""); setAuthMessage(""); }
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Authentication failed.");
    } finally { setAuthBusy(false); }
  }
  async function signOut() { await supabase?.auth.signOut(); setUser(null); }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "h" && !event.repeat && !(event.target instanceof HTMLElement && ["INPUT","TEXTAREA"].includes(event.target.tagName))) setImmersiveMode(value => !value);
      if (event.key === "Escape") setImmersiveMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!civilisationMode || !civilisationRunning) return;
    const timer = window.setInterval(() => {
      civilisation.current = advanceCivilisation(civilisation.current);
      const next = civilisation.current;
      setBotPixels(next.pixels);
      setCivilisationTick(next.tick);
      setCivilisationPopulation(next.agents.reduce((sum, agent) => sum + agent.skill, 0));
      if (next.tick % 20 === 0) {
        try { localStorage.setItem("markd-civilisation-v1", JSON.stringify(next)); } catch { /* optional storage */ }
      }
    }, Math.max(45, Math.round(220 / civilisationSpeed)));
    return () => { window.clearInterval(timer); try { localStorage.setItem("markd-civilisation-v1", JSON.stringify(civilisation.current)); } catch { /* optional storage */ } };
  }, [civilisationMode, civilisationRunning, civilisationSpeed]);

  function enterCivilisation() {
    try {
      const saved = localStorage.getItem("markd-civilisation-v1");
      if (saved) {
        const parsed = JSON.parse(saved) as CivState;
        if (parsed.layoutVersion === 4 && Number.isSafeInteger(parsed.tick) && Array.isArray(parsed.pixels) && Array.isArray(parsed.agents) && parsed.agents.length === 6 && parsed.agents.every(agent => Number.isSafeInteger(agent.drawStep) && !!agent.memory && Array.isArray(agent.stroke) && Number.isSafeInteger(agent.strokeIndex))) civilisation.current = parsed;
      }
    } catch { /* start fresh */ }
    setBotPixels(civilisation.current.pixels);
    setCivilisationTick(civilisation.current.tick);
    setCivilisationPopulation(civilisation.current.agents.reduce((sum, agent) => sum + agent.skill, 0));
    setCivilisationMode(true);
    setCivilisationRunning(true);
    setShowCivilisationPanel(true);
    setImmersiveMode(false);
    setShowBotLab(false);
    setShowBlueprints(false);
    setBotRunning(false);
    botMap.current.clear();
    botTick.current = 0;
  }

  function exportCivilisationArtwork() {
    const artwork = civilisation.current.pixels;
    if (!artwork.length) return;
    const minX = Math.min(...artwork.map(pixel => pixel.x));
    const minY = Math.min(...artwork.map(pixel => pixel.y));
    const maxX = Math.max(...artwork.map(pixel => pixel.x));
    const maxY = Math.max(...artwork.map(pixel => pixel.y));
    const scale = 8, padding = 3;
    const canvas = document.createElement("canvas");
    canvas.width = (maxX - minX + 1 + padding * 2) * scale;
    canvas.height = (maxY - minY + 1 + padding * 2) * scale;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#101116";
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const pixel of artwork) {
      context.fillStyle = pixel.color;
      context.fillRect((pixel.x - minX + padding) * scale, (pixel.y - minY + padding) * scale, scale, scale);
    }
    const link = document.createElement("a");
    link.download = "markd-civilisation-" + new Date().toISOString().slice(0, 10) + ".png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function setArtistPaused(id: number, paused: boolean) {
    civilisation.current = { ...civilisation.current, agents: civilisation.current.agents.map(agent => agent.id === id ? { ...agent, paused } : agent) };
    setBotPixels([...civilisation.current.pixels]);
    try { localStorage.setItem("markd-civilisation-v1", JSON.stringify(civilisation.current)); } catch { /* optional storage */ }
  }

  function focusArtist(id: number) {
    const agent = civilisation.current.agents.find(item => item.id === id);
    if (!agent) return;
    const nextZoom = 0.4;
    setZoom(nextZoom);
    setOffset({ x: -agent.homeX * CELL * nextZoom, y: -agent.homeY * CELL * nextZoom });
    setImmersiveMode(true);
  }

  function resetCivilisation() {
    civilisation.current = createCivilisation();
    setBotPixels([]);
    setCivilisationTick(0);
    setCivilisationPopulation(6);
    try { localStorage.removeItem("markd-civilisation-v1"); } catch { /* optional storage */ }
  }

  useEffect(() => {
    if (!botRunning) return;
    const timer = window.setInterval(() => {
      for (let botId = 0; botId < 3; botId++) {
        const pixel = getTestBotPixel(botId, botTick.current + botId * 7);
        botMap.current.set(pixel.x + ":" + pixel.y, { x: pixel.x, y: pixel.y, color: pixel.color });
      }
      botTick.current += 1;
      if (botMap.current.size > 600) {
        const keys = Array.from(botMap.current.keys());
        for (const key of keys.slice(0, botMap.current.size - 600)) botMap.current.delete(key);
      }
      setBotPixels(Array.from(botMap.current.values()));
    }, 350);
    return () => window.clearInterval(timer);
  }, [botRunning]);

  function clearBots() {
    setBotRunning(false);
    botMap.current.clear();
    botTick.current = 0;
    setBotPixels([]);
  }

  return (
    <main className={immersiveMode && civilisationMode ? "app-shell immersive" : "app-shell"}>
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><i/><i/><i/><i/></span><span>markd<span className="brand-dot">.</span></span></a>
        <div className="world-switch" style={civilisationMode ? {opacity:.35,pointerEvents:"none"} : undefined}>
          <button className={mode === "controlled" ? "world-option active" : "world-option"} onClick={() => changeMode("controlled")}><Shield size={14}/> Controlled</button>
          <button className={mode === "anarchy" ? "world-option active anarchy-active" : "world-option"} onClick={() => changeMode("anarchy")}><Swords size={14}/> Anarchy</button>
        </div>
        <div className="top-actions">
          <div className="online"><span/> {online} here</div>
          {<button className="bot-lab-toggle" onClick={() => { if (civilisationMode) { setCivilisationMode(false); setBotPixels([]); } else enterCivilisation(); }}><Bot size={15}/>{civilisationMode ? "Exit civilisation" : "Civilisation"}</button>}{botLabAllowed && !civilisationMode && <button className="bot-lab-toggle" onClick={() => setShowBotLab(v => !v)}><Bot size={15}/> Bot lab</button>}
          <button className="icon-button" onClick={() => setShowHelp(true)} aria-label="Help"><CircleHelp size={18}/></button>
          {user ? <button className="account-button" onClick={() => void signOut()} title="Sign out"><LogOut size={15}/><span>Sign out</span></button> : <button className="account-button" onClick={() => setShowAuth(true)}><LogIn size={15}/><span>Sign in</span></button>}
        </div>
      </header>

      <section className="canvas-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className={dragging ? "world-canvas grabbing" : "world-canvas"}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp} onLostPointerCapture={onPointerUp}
          onContextMenu={e => e.preventDefault()} onWheel={onWheel}/>
        <div className="stage-vignette"/>
        <div className="immersive-toggle-wrap"><button className="immersive-toggle" onClick={() => setImmersiveMode(v => !v)} aria-label={immersiveMode ? "Show interface" : "Hide interface"}>{immersiveMode ? "Show controls" : "Hide UI"} <span>{immersiveMode ? "H" : "H"}</span></button></div>
        <div className="coordinates"><span className="live-dot"/> {worldBusy ? "SYNCING" : "LIVE WORLD"} <b>·</b> X: {cursorCoord.x}, Y: {cursorCoord.y}</div>
        <div className="world-title"><span className="eyebrow">{civilisationMode ? "A WORLD THAT LEARNS TO DRAW" : mode === "controlled" ? "THE COLLABORATIVE WORLD" : "NO RULES. NO OWNERS."}</span><h1>{civilisationMode ? "Artists, evolving." : mode === "controlled" ? "Make your mark." : "Leave it all behind."}</h1><p>{civilisationMode ? "They begin with simple studies, then learn to build tiny scenes with layers, light and detail." : mode === "controlled" ? "A little pixel. A little piece of the internet." : "Anything goes. Nothing is yours for long."}</p></div>

        <div className="tool-palette">
          <div className="tool-row">
            <button className={tool === "draw" ? "tool active-tool" : "tool"} onClick={() => setTool("draw")} title="Draw" aria-label="Draw"><MousePointer2 size={17}/></button>
            <button className="tool tool-disabled" disabled title="Shared erasing is coming soon" aria-label="Erase, coming soon"><X size={17}/></button>
            <button className={tool === "pan" ? "tool active-tool" : "tool"} onClick={() => setTool("pan")} title="Pan canvas" aria-label="Pan canvas"><Move size={17}/></button>
            <span className="tool-divider"/>
            <button className="tool" onClick={() => zoomAt(zoom * 1.2)} title="Zoom in" aria-label="Zoom in"><Plus size={17}/></button>
            <button className="tool" onClick={() => zoomAt(zoom / 1.2)} title="Zoom out" aria-label="Zoom out"><Minus size={17}/></button>
            <button className="tool" onClick={() => { setZoom(1); setOffset({ x: 0, y: 0 }); }} title="Reset view" aria-label="Reset view"><RotateCcw size={16}/></button>
          </div>
          <div className="color-row">{COLORS.map(c => <button key={c} className={color === c ? "swatch selected" : "swatch"} style={{ background: c }} onClick={() => { setColor(c); setTool("draw"); }} aria-label={"Select " + c}/>)}</div>
          <div className="palette-foot"><span><span className="selected-color" style={{ background: color }}/>{tool === "erase" ? "Eraser selected" : tool === "pan" ? "Pan selected" : "Your colour"}</span><span>{Math.round(zoom * 100)}%</span></div>
        </div>

        <div className="zoom-hint">{civilisationMode ? "Watch them draw · drag to explore · pinch to zoom" : "Drag to draw · Select pan to move · Pinch to zoom"}</div>
        {activeBlueprint && blueprintOrigin && !civilisationMode && <div className="blueprint-progress-float"><b>{activeBlueprint.name}</b><span>{blueprintProgress} / {activeBlueprint.pixels.length} pixels</span><button onClick={() => { setActiveBlueprint(null); setBlueprintOrigin(null); }}>Finish guide</button></div>}
        <div className="side-stats">
          <div><span className="stat-icon"><Grid2X2 size={15}/></span><div><b>{pixelCount.toLocaleString()}</b><small>LOADED PIXELS</small></div></div>
          <div><span className="stat-icon"><Users size={15}/></span><div><b>{online}</b><small>IN THIS WORLD</small></div></div>
          {botPixels.length > 0 && <div><span className="stat-icon"><Bot size={15}/></span><div><b>{botPixels.length.toLocaleString()}</b><small>{civilisationMode ? "ARTWORK PIXELS" : "LOCAL BOT PIXELS"}</small></div></div>}{civilisationMode && <div><span className="stat-icon"><Users size={15}/></span><div><b>{civilisationPopulation}</b><small>COMBINED SKILL</small></div></div>}
        </div>
        <div className="mode-badge"><span className={civilisationMode ? "mode-dot" : mode === "controlled" ? "mode-dot" : "mode-dot danger"}/>{civilisationMode ? "ARTIST MODE" : mode === "controlled" ? "CONTROLLED MODE" : "ANARCHY MODE"}</div>

        {civilisationMode && !showCivilisationPanel && <button className="bot-lab-toggle civilisation-reopen" onClick={() => setShowCivilisationPanel(true)}><Bot size={15}/> Artist studio</button>}
        {civilisationMode && showCivilisationPanel && <aside className="bot-lab-panel civilisation-panel">
          <div className="bot-lab-heading"><span><Bot size={16}/> THE LITTLE ART STUDIO</span><button onClick={() => setShowCivilisationPanel(false)} aria-label="Hide artist studio"><X size={15}/></button></div>
          <p>They just draw. They learn individual motifs, combine them into layered little scenes, and clean up duplicate or stray marks as they draw. Every pixel stays in this private art world.</p>
          <div className="artist-roster">{civilisation.current.agents.map(agent => <article key={agent.id}><header><i className="bot-dot" style={{background:["#c7f36b","#3985f6","#e65baf","#ffb34d","#55c7ad","#e7e8ef"][agent.id]}}/><b>{agent.name}</b><small>{agent.style ?? ["organic","geometric","dreamlike","bold","ornate","minimal"][agent.id]}</small></header><span>Lv {agent.skill} · {agent.activeMotif ?? "choosing study"}{agent.paused ? " · paused" : ""}</span><footer>{agent.completed} studies · best {Math.round(agent.bestReward*100)}%</footer><div className="artist-card-actions"><button onClick={() => setArtistPaused(agent.id, !agent.paused)}>{agent.paused ? "Resume" : "Pause"}</button><button onClick={() => focusArtist(agent.id)}>Focus</button></div></article>)}</div>
          <div className="civilisation-stats"><b>Era {Math.floor(civilisationTick/120)+1}</b><b>{civilisationTick.toLocaleString()} turns</b><b>{civilisation.current.agents.reduce((sum,a)=>sum+a.discoveries,0)} discoveries</b><b>{civilisation.current.agents.reduce((sum,a)=>sum+a.completed,0)} studies</b></div>
          <div className="artist-social-feed"><header><b>STUDIO DRAMA</b><small>{(civilisation.current.events ?? []).length} recent events</small></header>{(civilisation.current.events ?? []).slice(-5).reverse().map(event => <p key={event.id} className={event.kind}><span>{event.kind === "collaboration" ? "✦" : "⚑"}</span>{event.text}</p>)}{!(civilisation.current.events ?? []).length && <p className="social-empty">They are keeping to themselves... for now.</p>}</div>
          <div className="bot-actions"><button onClick={() => setCivilisationRunning(v => !v)}>{civilisationRunning ? <Pause size={14}/> : <Play size={14}/>} {civilisationRunning ? "Pause drawing" : "Resume drawing"}</button><button onClick={exportCivilisationArtwork} disabled={!civilisation.current.pixels.length}><ArrowDownLeft size={14}/> Export PNG</button><button onClick={resetCivilisation}><Trash2 size={14}/> Reset</button></div>
          <div className="artist-speed" aria-label="Drawing speed">All artists speed {([1,2,4] as const).map(speed => <button key={speed} className={civilisationSpeed === speed ? "selected" : ""} onClick={() => setCivilisationSpeed(speed)}>{speed}×</button>)}</div>
          <small>Autonomous pixel artists · saved on this device · private from the shared canvas</small>
        </aside>}
        {showBotLab && botLabAllowed && <aside className="bot-lab-panel">
          <div className="bot-lab-heading"><span><Bot size={16}/> LOCAL BOT LAB</span><button onClick={() => setShowBotLab(false)} aria-label="Close bot lab"><X size={15}/></button></div>
          <p>Three deterministic test bots draw on this device only. They never write to Supabase or affect the shared world.</p>
          <div className="bot-roster"><span><i className="bot-dot bot-one"/> Orbit</span><span><i className="bot-dot bot-two"/> Grid</span><span><i className="bot-dot bot-three"/> Zigzag</span></div>
          <div className="bot-actions"><button onClick={() => setBotRunning(v => !v)}>{botRunning ? <Pause size={14}/> : <Play size={14}/>} {botRunning ? "Pause bots" : "Start bots"}</button><button onClick={clearBots}><Trash2 size={14}/> Clear</button></div>
          <small>{botPixels.length} simulated pixels · local overlay only</small>
        </aside>}

        {showBlueprints && !civilisationMode && <aside className="bot-lab-panel blueprint-panel"><div className="bot-lab-heading"><span><Eye size={16}/> BLUEPRINT STUDIO</span><button onClick={() => setShowBlueprints(false)} aria-label="Close blueprint studio"><X size={15}/></button></div><p>Choose a guide. It appears faintly over the canvas. Draw the pixels yourself to complete it.</p><div className="blueprint-list">{BLUEPRINTS.map(blueprint => <button key={blueprint.id} onClick={() => startBlueprint(blueprint)}><b>{blueprint.name}</b><small>{blueprint.description} · {blueprint.pixels.length} guide pixels</small></button>)}</div>{activeBlueprint && <button className="blueprint-clear" onClick={() => { setActiveBlueprint(null); setBlueprintOrigin(null); setShowBlueprints(false); }}>Remove current guide</button>}</aside>}

        {worldError && <div className="world-error" role="status">{worldError}<button onClick={() => setWorldError("")} aria-label="Dismiss"><X size={13}/></button></div>}
        {!supabase && <div className="world-error">Supabase configuration is missing. Add the public project URL and publishable key.</div>}
      </section>

      <footer className="bottombar"><div className="footer-left"><span className="footer-logo">m.</span><span>One canvas. Infinite possibilities.</span></div><div className="footer-links"><button onClick={() => setShowHelp(true)}>How it works</button><span>·</span><button onClick={() => setShowHelp(true)}>Lucky Pixels <Sparkles size={12}/></button><span>·</span><button onClick={() => setShowBlueprints(v => !v)} disabled={civilisationMode}>Blueprints <Eye size={12}/></button></div><div className="footer-right"><Activity size={14}/> <span>{loadedChunks ? loadedChunks + " CHUNKS LOADED" : "CONNECTING TO WORLD"}</span></div></footer>

      {showWarning && <div className="modal-backdrop"><div className="modal"><button className="modal-close" onClick={() => setShowWarning(false)}><X size={18}/></button><div className="modal-symbol danger-symbol"><Flame size={22}/></div><span className="eyebrow">YOU&apos;VE BEEN WARNED</span><h2>Enter the chaos?</h2><p>Anarchy is the wild side of Markd. Anyone can overwrite what you&apos;ve made. Pixel history remains recorded.</p><div className="modal-note">Shared pixel placement is live. Erasing and Lucky Pixel rewards are not enabled yet.</div><div className="modal-actions"><button className="button-secondary" onClick={() => setShowWarning(false)}>Stay here</button><button className="button-danger" onClick={enterAnarchy}>I&apos;m going in <ArrowDownLeft size={16}/></button></div></div></div>}
      {showAuth && <div className="modal-backdrop"><form className="modal auth-modal" onSubmit={submitAuth}><button type="button" className="modal-close" onClick={() => setShowAuth(false)}><X size={18}/></button><span className="eyebrow">YOUR PLACE IN THE WORLD</span><h2>{authMode === "signin" ? "Welcome back." : "Join the canvas."}</h2><p>Sign in to place pixels that everyone can see. Your account keeps your work connected across devices.</p><label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={authMode === "signin" ? "current-password" : "new-password"}/></label>{authMessage && <div className="auth-message" role="status">{authMessage}</div>}<button className="button-primary" type="submit" disabled={authBusy}>{authBusy ? <LoaderCircle size={16} className="spin"/> : null}{authMode === "signin" ? "Sign in" : "Create account"}</button><button type="button" className="auth-switch" onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthMessage(""); }}>{authMode === "signin" ? "New to Markd? Create an account" : "Already have an account? Sign in"}</button></form></div>}
      {showHelp && <div className="modal-backdrop"><div className="modal help-modal"><button className="modal-close" onClick={() => setShowHelp(false)}><X size={18}/></button><span className="eyebrow">WELCOME TO MARKD</span><h2>One world. Made by everyone.</h2><p>Markd loads shared 256 × 256 pixel chunks. Sign in to place a pixel, and watch other people&apos;s changes arrive in real time. Pan with the hand tool, zoom with the controls or pinch on touchscreens.</p><div className="help-grid"><div><Shield size={18}/><b>Controlled</b><small>Build together. Server-validated placement.</small></div><div><Swords size={18}/><b>Anarchy</b><small>A separate shared world where pixels can be overwritten.</small></div><div><Sparkles size={18}/><b>Lucky Pixels</b><small>Reward discovery is being prepared, not live yet.</small></div><div><Eye size={18}/><b>Blueprints</b><small>Follow faint pixel guides to build artwork on the shared canvas.</small></div></div><button className="button-primary" onClick={() => setShowHelp(false)}>Let&apos;s make something</button></div></div>}
    </main>
  );
}
