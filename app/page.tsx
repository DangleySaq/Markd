"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, PointerEvent as ReactPointerEvent, WheelEvent } from "react";
import { Activity, ArrowDownLeft, CircleHelp, Crown, Eye, Flame, Grid2X2, Minus, MousePointer2, Move, Plus, RotateCcw, Shield, Sparkles, Swords, Users, X, LogIn, LogOut, LoaderCircle } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "../lib/supabase/browser";

type Mode = "controlled" | "anarchy";
type Tool = "draw" | "erase" | "pan";
type Point = { x: number; y: number; color: string };
type ChunkResponse = { chunk: { x: number; y: number }; pixels: { i: number; c: string }[]; revision: number };

const COLORS = ["#17191f", "#ffffff", "#f04444", "#ff8b3d", "#ffd43b", "#63c96b", "#31b7a5", "#3985f6", "#8059db", "#e65baf", "#9b7653", "#9ca3af"];
const MIN_ZOOM = 0.05, MAX_ZOOM = 16, CELL = 16, CHUNK = 256;

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pointer = useRef({ down: false, panning: false, lastX: 0, lastY: 0 });
  const pixelsRef = useRef<Map<string, Point>>(new Map());
  const [mode, setMode] = useState<Mode>("controlled");
  const [color, setColor] = useState(COLORS[0]);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [pixels, setPixels] = useState<Point[]>([]);
  const [tool, setTool] = useState<Tool>("draw");
  const [showWarning, setShowWarning] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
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

  const pointFromEvent = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cell = CELL * zoom;
    return { x: Math.floor((e.clientX - rect.left - rect.width / 2 - offset.x) / cell), y: Math.floor((e.clientY - rect.top - rect.height / 2 - offset.y) / cell) };
  }, [zoom, offset]);

  const putLocal = useCallback((point: Point) => {
    const key = point.x + ":" + point.y;
    pixelsRef.current.set(key, point);
    setPixels(Array.from(pixelsRef.current.values()));
  }, []);

  const loadVisibleChunks = useCallback(async () => {
    if (!supabase || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const cell = CELL * zoom;
    const centerX = Math.floor((-offset.x / cell) / CHUNK);
    const centerY = Math.floor((-offset.y / cell) / CHUNK);
    const radiusX = Math.min(3, Math.ceil(rect.width / (cell * CHUNK) / 2) + 1);
    const radiusY = Math.min(3, Math.ceil(rect.height / (cell * CHUNK) / 2) + 1);
    setWorldBusy(true);
    setWorldError("");
    try {
      const tasks: Promise<ChunkResponse>[] = [];
      for (let cy = centerY - radiusY; cy <= centerY + radiusY; cy++) {
        for (let cx = centerX - radiusX; cx <= centerX + radiusX; cx++) {
          const url = new URL("/functions/v1/get-chunk", process.env.NEXT_PUBLIC_SUPABASE_URL!);
          url.searchParams.set("world", mode); url.searchParams.set("x", String(cx)); url.searchParams.set("y", String(cy));
          tasks.push(fetch(url, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "", Authorization: "Bearer " + (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "") } }).then(async r => {
            if (!r.ok) throw new Error("Could not load a canvas section (" + r.status + ").");
            return r.json() as Promise<ChunkResponse>;
          }));
        }
      }
      const chunks = await Promise.all(tasks);
      const next = new Map<string, Point>();
      for (const chunk of chunks) for (const pixel of chunk.pixels ?? []) {
        const x = chunk.chunk.x * CHUNK + (pixel.i % CHUNK);
        const y = chunk.chunk.y * CHUNK + Math.floor(pixel.i / CHUNK);
        next.set(x + ":" + y, { x, y, color: pixel.c });
      }
      pixelsRef.current = next;
      setPixels(Array.from(next.values()));
      setLoadedChunks(chunks.length);
      setPixelCount(chunks.reduce((sum, chunk) => sum + (chunk.pixels?.length ?? 0), 0));
    } catch (error) {
      setWorldError(error instanceof Error ? error.message : "Could not connect to the shared world.");
    } finally { setWorldBusy(false); }
  }, [supabase, mode, zoom, offset]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel("markd-world-presence-" + mode, { config: { presence: { key: user?.id ?? crypto.randomUUID() } } });
    channel.on("presence", { event: "sync" }, () => setOnline(Object.keys(channel.presenceState()).length));
    channel.subscribe(async status => { if (status === "SUBSCRIBED") await channel.track({ online_at: new Date().toISOString(), world: mode }); });
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, mode, user?.id]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel("markd-pixels-" + mode).on("postgres_changes", { event: "INSERT", schema: "public", table: "world_changes", filter: "world=eq." + mode }, payload => {
      const row = payload.new as { x: number; y: number; color: string };
      putLocal({ x: row.x, y: row.y, color: row.color });
      setPixelCount(v => v + 1);
    }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, mode, putLocal]);

  useEffect(() => {
    if (!supabase) return;
    const timer = window.setTimeout(() => void loadVisibleChunks(), 220);
    return () => window.clearTimeout(timer);
  }, [supabase, loadVisibleChunks]);

  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const render = () => {
      const rect = wrap.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr)); canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = rect.width + "px"; canvas.style.height = rect.height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = "#101116"; ctx.fillRect(0, 0, rect.width, rect.height);
      const cell = CELL * zoom, startX = ((offset.x % cell) + cell) % cell, startY = ((offset.y % cell) + cell) % cell;
      if (cell >= 5) {
        ctx.strokeStyle = "rgba(220,228,245," + Math.max(0.025, Math.min(0.12, cell / 220)) + ")";
        ctx.lineWidth = cell > 22 ? 1.15 : 1;
        for (let x = startX; x < rect.width; x += cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, rect.height); ctx.stroke(); }
        for (let y = startY; y < rect.height; y += cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(rect.width, y); ctx.stroke(); }
      }
      const ox = rect.width / 2 + offset.x, oy = rect.height / 2 + offset.y;
      for (const p of pixels) {
        const x = ox + p.x * cell, y = oy + p.y * cell;
        if (x > -cell && y > -cell && x < rect.width && y < rect.height) {
          ctx.fillStyle = p.color; ctx.fillRect(x + (cell >= 4 ? 1 : 0), y + (cell >= 4 ? 1 : 0), Math.max(.5, cell - (cell >= 4 ? 2 : 0)), Math.max(.5, cell - (cell >= 4 ? 2 : 0)));
        }
      }
    };
    render();
    const observer = new ResizeObserver(render); observer.observe(wrap);
    return () => observer.disconnect();
  }, [pixels, zoom, offset]);

  async function paint(e: ReactPointerEvent<HTMLCanvasElement>) {
    const p = pointFromEvent(e), key = p.x + ":" + p.y;
    if (tool === "erase") {
      if (mode === "controlled") { setWorldError("Controlled mode does not allow erasing shared pixels yet."); return; }
      setWorldError("Erasing shared pixels is not enabled in this beta."); return;
    }
    if (!user || !supabase) { setShowAuth(true); setAuthMessage("Create a free account or sign in to place pixels in the shared world."); return; }
    const idempotencyKey = crypto.randomUUID();
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("place-pixel", {
      body: { world: mode, x: p.x, y: p.y, color, idempotencyKey },
      headers: { "Idempotency-Key": idempotencyKey, Authorization: "Bearer " + (sessionData.session?.access_token ?? "") },
    });
    if (error || data?.error) {
      setWorldError(data?.error?.message ?? error?.message ?? "Pixel placement failed.");
      return;
    }
    putLocal({ ...p, color });
    setPixelCount(v => v + 1);
    setWorldError("");
  }

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = { down: true, panning: tool === "pan" || e.button === 1 || e.shiftKey, lastX: e.clientX, lastY: e.clientY };
    setDragging(pointer.current.panning);
    if (!pointer.current.panning && e.button === 0) void paint(e);
  }
  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    setCursorCoord(pointFromEvent(e));
    if (!pointer.current.down) return;
    if (pointer.current.panning) {
      setOffset(v => ({ x: v.x + e.clientX - pointer.current.lastX, y: v.y + e.clientY - pointer.current.lastY }));
      pointer.current.lastX = e.clientX; pointer.current.lastY = e.clientY;
    } else if (e.buttons === 1 && tool === "draw") void paint(e);
  }
  function onPointerUp() { pointer.current.down = false; pointer.current.panning = false; setDragging(false); }
  function onWheel(e: WheelEvent<HTMLCanvasElement>) {
    if (!e.ctrlKey && !e.metaKey) { setOffset(v => ({ x: v.x - e.deltaX, y: v.y - e.deltaY })); return; }
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect(), ax = e.clientX - rect.left - rect.width / 2, ay = e.clientY - rect.top - rect.height / 2;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom(current => { const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current * factor)), scale = next / current; setOffset(v => ({ x: ax - (ax - v.x) * scale, y: ay - (ay - v.y) * scale })); return next; });
  }
  function changeMode(next: Mode) { if (next === "anarchy" && mode !== "anarchy") { setShowWarning(true); return; } setMode(next); }
  function enterAnarchy() { setMode("anarchy"); setShowWarning(false); }
  async function submitAuth(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setAuthBusy(true); setAuthMessage("");
    const result = authMode === "signup" ? await supabase.auth.signUp({ email, password }) : await supabase.auth.signInWithPassword({ email, password });
    setAuthBusy(false);
    if (result.error) setAuthMessage(result.error.message);
    else if (authMode === "signup" && !result.data.session) setAuthMessage("Check your email to confirm your account, then sign in.");
    else { setShowAuth(false); setPassword(""); setAuthMessage(""); }
  }
  async function signOut() { await supabase?.auth.signOut(); setUser(null); }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><i/><i/><i/><i/></span><span>markd<span className="brand-dot">.</span></span></a>
        <div className="world-switch">
          <button className={mode === "controlled" ? "world-option active" : "world-option"} onClick={() => changeMode("controlled")}><Shield size={14}/> Controlled</button>
          <button className={mode === "anarchy" ? "world-option active anarchy-active" : "world-option"} onClick={() => changeMode("anarchy")}><Swords size={14}/> Anarchy</button>
        </div>
        <div className="top-actions"><div className="online"><span/> {online} here</div><button className="icon-button" onClick={() => setShowHelp(true)} aria-label="Help"><CircleHelp size={18}/></button>{user ? <button className="account-button" onClick={() => void signOut()} title="Sign out"><LogOut size={15}/><span>Sign out</span></button> : <button className="account-button" onClick={() => setShowAuth(true)}><LogIn size={15}/><span>Sign in</span></button>}</div>
      </header>
      <section className="canvas-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className={dragging ? "world-canvas grabbing" : "world-canvas"} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onContextMenu={e => e.preventDefault()} onWheel={onWheel}/>
        <div className="stage-vignette"/>
        <div className="coordinates"><span className="live-dot"/> {worldBusy ? "SYNCING" : "LIVE WORLD"} <b>·</b> X: {cursorCoord.x}, Y: {cursorCoord.y}</div>
        <div className="world-title"><span className="eyebrow">{mode === "controlled" ? "THE COLLABORATIVE WORLD" : "NO RULES. NO OWNERS."}</span><h1>{mode === "controlled" ? "Make your mark." : "Leave it all behind."}</h1><p>{mode === "controlled" ? "A little pixel. A little piece of the internet." : "Anything goes. Nothing is yours for long."}</p></div>
        <div className="tool-palette">
          <div className="tool-row"><button className={tool === "draw" ? "tool active-tool" : "tool"} onClick={() => setTool("draw")} title="Draw"><MousePointer2 size={17}/></button><button className={tool === "erase" ? "tool active-tool" : "tool"} onClick={() => setTool("erase")} title="Erase"><X size={17}/></button><button className={tool === "pan" ? "tool active-tool" : "tool"} onClick={() => setTool("pan")} title="Pan canvas"><Move size={17}/></button><span className="tool-divider"/><button className="tool" onClick={() => setZoom(v => Math.min(MAX_ZOOM,v*1.2))} title="Zoom in"><Plus size={17}/></button><button className="tool" onClick={() => setZoom(v => Math.max(MIN_ZOOM,v/1.2))} title="Zoom out"><Minus size={17}/></button><button className="tool" onClick={() => {setZoom(1);setOffset({x:0,y:0});}} title="Reset view"><RotateCcw size={16}/></button></div>
          <div className="color-row">{COLORS.map(c => <button key={c} className={color === c ? "swatch selected" : "swatch"} style={{background:c}} onClick={() => {setColor(c);setTool("draw");}} aria-label={"Select "+c}/>)}</div>
          <div className="palette-foot"><span><span className="selected-color" style={{background:color}}/> {tool === "erase" ? "Eraser selected" : tool === "pan" ? "Pan selected" : "Your colour"}</span><span>{Math.round(zoom*100)}%</span></div>
        </div>
        <div className="zoom-hint">Scroll to move <b>·</b> Ctrl + scroll to zoom <b>·</b> Select pan to drag on touch</div>
        <div className="side-stats"><div><span className="stat-icon"><Grid2X2 size={15}/></span><div><b>{pixelCount.toLocaleString()}</b><small>PIXELS IN LOADED AREA</small></div></div><div><span className="stat-icon"><Users size={15}/></span><div><b>{online}</b><small>IN THIS WORLD</small></div></div><div><span className="stat-icon gold"><Crown size={15}/></span><div><b>Coming soon</b><small>LUCKY PIXELS</small></div></div></div>
        <div className="mode-badge"><span className={mode === "controlled" ? "mode-dot" : "mode-dot danger"}/>{mode === "controlled" ? "CONTROLLED MODE" : "ANARCHY MODE"}</div>
        {worldError && <div className="world-error" role="status">{worldError}<button onClick={() => setWorldError("")} aria-label="Dismiss"><X size={13}/></button></div>}
        {!supabase && <div className="world-error">Supabase configuration is missing. Add the public project URL and publishable key.</div>}
      </section>
      <footer className="bottombar"><div className="footer-left"><span className="footer-logo">m.</span><span>One canvas. Infinite possibilities.</span></div><div className="footer-links"><button onClick={() => setShowHelp(true)}>How it works</button><span>·</span><button onClick={() => setShowHelp(true)}>Lucky Pixels <Sparkles size={12}/></button><span>·</span><button onClick={() => setShowHelp(true)}>Blueprints <Eye size={12}/></button></div><div className="footer-right"><Activity size={14}/> <span>{loadedChunks ? loadedChunks + " CHUNKS LOADED" : "CONNECTING TO WORLD"}</span></div></footer>
      {showWarning && <div className="modal-backdrop"><div className="modal"><button className="modal-close" onClick={() => setShowWarning(false)}><X size={18}/></button><div className="modal-symbol danger-symbol"><Flame size={22}/></div><span className="eyebrow">YOU&apos;VE BEEN WARNED</span><h2>Enter the chaos?</h2><p>Anarchy is the wild side of Markd. Anyone can overwrite what you&apos;ve made. Pixel history remains recorded.</p><div className="modal-note">Shared pixel placement is live. Erasing and Lucky Pixel rewards are not enabled yet.</div><div className="modal-actions"><button className="button-secondary" onClick={() => setShowWarning(false)}>Stay here</button><button className="button-danger" onClick={enterAnarchy}>I&apos;m going in <ArrowDownLeft size={16}/></button></div></div></div>}
      {showAuth && <div className="modal-backdrop"><form className="modal auth-modal" onSubmit={submitAuth}><button type="button" className="modal-close" onClick={() => setShowAuth(false)}><X size={18}/></button><span className="eyebrow">YOUR PLACE IN THE WORLD</span><h2>{authMode === "signin" ? "Welcome back." : "Join the canvas."}</h2><p>Sign in to place pixels that everyone can see. Your account keeps your work connected across devices.</p><label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={authMode === "signin" ? "current-password" : "new-password"}/></label>{authMessage && <div className="auth-message" role="status">{authMessage}</div>}<button className="button-primary" type="submit" disabled={authBusy}>{authBusy ? <LoaderCircle size={16} className="spin"/> : null}{authMode === "signin" ? "Sign in" : "Create account"}</button><button type="button" className="auth-switch" onClick={() => {setAuthMode(authMode === "signin" ? "signup" : "signin");setAuthMessage("");}}>{authMode === "signin" ? "New to Markd? Create an account" : "Already have an account? Sign in"}</button></form></div>}
      {showHelp && <div className="modal-backdrop"><div className="modal help-modal"><button className="modal-close" onClick={() => setShowHelp(false)}><X size={18}/></button><span className="eyebrow">WELCOME TO MARKD</span><h2>One world. Made by everyone.</h2><p>Markd now loads shared 256 × 256 pixel chunks from the live world. Sign in to place a pixel, and watch other people&apos;s changes arrive in real time.</p><div className="help-grid"><div><Shield size={18}/><b>Controlled</b><small>Build together. Server-validated placement.</small></div><div><Swords size={18}/><b>Anarchy</b><small>A separate shared world where pixels can be overwritten.</small></div><div><Sparkles size={18}/><b>Lucky Pixels</b><small>Reward discovery is being prepared, not live yet.</small></div><div><Eye size={18}/><b>Blueprints</b><small>Guided artwork is on the roadmap.</small></div></div><button className="button-primary" onClick={() => setShowHelp(false)}>Let&apos;s make something</button></div></div>}
    </main>
  );
}
