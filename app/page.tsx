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
import { advanceCivilisation, createCivilisation, type CivState, type LearningFocus } from "../lib/world/civilisation";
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
  const [zoom, setZoom] = useState(0.16);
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
  const [civilisationMode, setCivilisationMode] = useState(true);
  const [showBlueprints, setShowBlueprints] = useState(false);
  const [activeBlueprint, setActiveBlueprint] = useState<Blueprint | null>(null);
  const [blueprintOrigin, setBlueprintOrigin] = useState<{x:number;y:number} | null>(null);
  const [civilisationRunning, setCivilisationRunning] = useState(true);
  const [civilisationSpeed, setCivilisationSpeed] = useState(1);
  const [showCivilisationPanel, setShowCivilisationPanel] = useState(true);
  const [immersiveMode, setImmersiveMode] = useState(false);
  const [civilisationTick, setCivilisationTick] = useState(0);
  const [civilisationPopulation, setCivilisationPopulation] = useState(4);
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
        if ((parsed.layoutVersion === 5 || parsed.layoutVersion === 6) && Number.isSafeInteger(parsed.tick) && Array.isArray(parsed.pixels) && Array.isArray(parsed.agents) && parsed.agents.length === 4 && parsed.agents.every(agent => Number.isSafeInteger(agent.drawStep) && !!agent.memory && Array.isArray(agent.stroke) && Number.isSafeInteger(agent.strokeIndex))) {
          civilisation.current = { ...parsed, layoutVersion: 6, agents: parsed.agents.map((agent,index) => ({ ...agent, learningFocus: agent.learningFocus ?? (["experimentation","symmetry","composition","detail"] as const)[index], lessonsLearned: agent.lessonsLearned ?? 0 })) };
        }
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

  function coachArtist(id: number, focus: LearningFocus) {
    civilisation.current = {
      ...civilisation.current,
      agents: civilisation.current.agents.map(agent => agent.id === id
        ? { ...agent, learningFocus: focus, lessonsLearned: (agent.lessonsLearned ?? 0) + 1, stroke: [], strokeIndex: 0, activeMotif: null }
        : agent),
    };
    setBotPixels([...civilisation.current.pixels]);
    try { localStorage.setItem("markd-civilisation-v1", JSON.stringify(civilisation.current)); } catch { /* optional storage */ }
  }

  function coachEveryone(focus: LearningFocus) {
    civilisation.current = {
      ...civilisation.current,
      agents: civilisation.current.agents.map(agent => ({ ...agent, learningFocus: focus, lessonsLearned: (agent.lessonsLearned ?? 0) + 1, stroke: [], strokeIndex: 0, activeMotif: null })),
    };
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
    setCivilisationPopulation(4);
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

  useEffect(() => { enterCivilisation(); }, []);

  return (
    <main className={immersiveMode ? "app-shell ai-app immersive" : "app-shell ai-app"}>
      <header className="ai-topbar">
        <div className="ai-brand"><span className="ai-brand-mark"><i/><i/><i/><i/></span><b>MARKD<span>.</span></b><small>ARTIFICIAL LIFE EXPERIMENT</small></div>
        <div className="ai-live"><i/> SIMULATION LIVE <span>·</span> {civilisationTick.toLocaleString()} CYCLES</div>
        <div className="ai-header-actions">
          <button onClick={() => setCivilisationRunning(v => !v)}>{civilisationRunning ? <Pause size={15}/> : <Play size={15}/>} {civilisationRunning ? "PAUSE" : "RESUME"}</button>
          <button className="ai-hide-button" onClick={() => setImmersiveMode(v => !v)}>{immersiveMode ? "SHOW UI" : "HIDE UI"}</button>
        </div>
      </header>
      <section className="canvas-stage ai-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className={dragging ? "world-canvas grabbing" : "world-canvas"}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp} onLostPointerCapture={onPointerUp}
          onContextMenu={e => e.preventDefault()} onWheel={onWheel}/>
        <div className="ai-canvas-label"><span>THE OBSERVATION ROOM</span><b>Four minds. One evolving world.</b><small>Watch what happens when creativity is left alone.</small></div>
        <div className="ai-zoom-controls">
          <button onClick={() => zoomAt(zoom * 1.25)} aria-label="Zoom in"><Plus size={16}/></button>
          <button onClick={() => zoomAt(zoom / 1.25)} aria-label="Zoom out"><Minus size={16}/></button>
          <button onClick={() => { setZoom(0.16); setOffset({x:0,y:0}); }} aria-label="Fit all artists"><Grid2X2 size={15}/></button>
        </div>
        {!immersiveMode && <aside className="ai-control-panel">
          <div className="ai-panel-heading"><div><span>01 / THE ARTISTS</span><h2>Independent minds</h2></div><b>{civilisation.current.agents.filter(a=>!a.paused).length}<small> ACTIVE</small></b></div>
          <div className="ai-agent-list">{civilisation.current.agents.map(agent => <article key={agent.id} className={agent.paused ? "ai-agent paused" : "ai-agent"}>
            <div className="ai-agent-top"><i style={{background:["#c7f36b","#3985f6","#e65baf","#ffb34d"][agent.id]}}/><div><b>{agent.name}</b><small>{agent.style} · {agent.activeMotif ?? "observing"}</small></div><span>LV {agent.skill}</span></div>
            <div className="ai-agent-metrics"><span>{agent.completed} studies</span><span>{Math.round(agent.bestReward*100)}% best</span></div>
            <div className="ai-agent-actions"><button onClick={() => setArtistPaused(agent.id,!agent.paused)}>{agent.paused ? <Play size={12}/> : <Pause size={12}/>} {agent.paused ? "RESUME" : "PAUSE"}</button><button onClick={() => focusArtist(agent.id)}>FOCUS</button></div>
            <label className="ai-coach-label">TEACH THIS ARTIST <small>{agent.lessonsLearned ?? 0} lessons</small></label>
            <div className="ai-coach-row"><select aria-label={"Learning focus for "+agent.name} value={agent.learningFocus ?? "experimentation"} onChange={e => coachArtist(agent.id,e.target.value as LearningFocus)}>
              <option value="composition">Composition</option><option value="symmetry">Symmetry</option><option value="detail">Fine detail</option><option value="colour">Colour theory</option><option value="experimentation">Experimentation</option>
            </select><button onClick={() => coachArtist(agent.id,agent.learningFocus ?? "experimentation")}>TEACH</button></div>
          </article>)}</div>
          <div className="ai-section-divider"/>
          <div className="ai-panel-heading ai-small-heading"><div><span>02 / THE EXPERIMENT</span><h2>World controls</h2></div></div>
          <div className="ai-global-actions"><button onClick={() => { const paused = civilisation.current.agents.every(a=>a.paused); civilisation.current={...civilisation.current,agents:civilisation.current.agents.map(a=>({...a,paused:!paused}))}; setBotPixels([...civilisation.current.pixels]); }}>{civilisation.current.agents.every(a=>a.paused) ? "RESUME ALL" : "PAUSE ALL"}</button><button onClick={resetCivilisation}><RotateCcw size={13}/> RESET WORLD</button></div>
          <div className="ai-speed-row"><span>SIMULATION SPEED</span>{([1,2,4] as const).map(speed=><button key={speed} className={civilisationSpeed===speed?"selected":""} onClick={() => setCivilisationSpeed(speed)}>{speed}×</button>)}</div>
          <div className="ai-teach-all"><label htmlFor="teach-all-focus">TEACH ALL ARTISTS</label><div><select id="teach-all-focus" defaultValue="experimentation"><option value="composition">Composition</option><option value="symmetry">Symmetry</option><option value="detail">Fine detail</option><option value="colour">Colour theory</option><option value="experimentation">Experimentation</option></select><button onClick={() => { const select=document.getElementById("teach-all-focus") as HTMLSelectElement|null; if(select) coachEveryone(select.value as LearningFocus); }}>APPLY LESSON</button></div></div>
          <div className="ai-social-feed"><div className="ai-feed-heading"><b>UNSCRIPTED MOMENTS</b><span>LIVE FEED</span></div>{(civilisation.current.events??[]).slice(-4).reverse().map(event=><p key={event.id} className={event.kind}><i>{event.kind==="collaboration"?"✳":"↯"}</i>{event.text}</p>)}{!(civilisation.current.events??[]).length&&<p className="ai-feed-empty">No alliances or rivalries yet. Let them find their own way.</p>}</div>
          <div className="ai-footer-stats"><div><b>{civilisation.current.pixels.length.toLocaleString()}</b><small>PIXELS CREATED</small></div><div><b>{civilisation.current.agents.reduce((n,a)=>n+a.discoveries,0)}</b><small>DISCOVERIES</small></div><div><b>{civilisation.current.agents.reduce((n,a)=>n+a.completed,0)}</b><small>STUDIES</small></div></div>
          <button className="ai-export" onClick={exportCivilisationArtwork} disabled={!civilisation.current.pixels.length}><ArrowDownLeft size={14}/> EXPORT WORLD AS PNG</button>
        </aside>}
        {immersiveMode && <button className="ai-restore" onClick={() => setImmersiveMode(false)} aria-label="Restore the control interface">☰ &nbsp; SHOW CONTROLS <span>H</span></button>}
        {!immersiveMode && <div className="ai-bottom-note">DRAG TO EXPLORE <span>·</span> PINCH OR SCROLL TO ZOOM <span>·</span> H TO HIDE INTERFACE</div>}
      </section>
    </main>
  );
}
