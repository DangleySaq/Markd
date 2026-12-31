"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, ArrowDownLeft, CircleHelp, Crown, Eye, Flame, Grid2X2, Minus, MousePointer2, Plus, RotateCcw, Shield, Sparkles, Swords, Users, X } from "lucide-react";

type Mode = "controlled" | "anarchy";
type Point = { x: number; y: number; color: string };

const COLORS = ["#17191f", "#ffffff", "#f04444", "#ff8b3d", "#ffd43b", "#63c96b", "#31b7a5", "#3985f6", "#8059db", "#e65baf", "#9b7653", "#9ca3af"];
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 16;

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("controlled");
  const [color, setColor] = useState(COLORS[0]);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [pixels, setPixels] = useState<Point[]>([]);
  const [tool, setTool] = useState<"draw" | "erase">("draw");
  const [showWarning, setShowWarning] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [cursorCoord, setCursorCoord] = useState({ x: 0, y: 0 });
  const [online] = useState(1);
  const pointer = useRef({ x: 0, y: 0, down: false, panning: false, lastX: 0, lastY: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = wrap.getBoundingClientRect();
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    canvas.style.width = rect.width + "px";
    canvas.style.height = rect.height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#101116";
    ctx.fillRect(0, 0, rect.width, rect.height);
    const cell = 16 * zoom;
    const startX = ((offset.x % cell) + cell) % cell;
    const startY = ((offset.y % cell) + cell) % cell;
    const gridStrength = Math.max(0, Math.min(1, (cell - 5) / 19));
    const gridAlpha = cell < 5 ? 0 : 0.025 + gridStrength * 0.095;
    ctx.strokeStyle = `rgba(220,228,245,${gridAlpha})`;
    ctx.lineWidth = cell > 22 ? 1.15 : 1;
    if (cell >= 5) {
      for (let x = startX; x < rect.width; x += cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, rect.height); ctx.stroke(); }
      for (let y = startY; y < rect.height; y += cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(rect.width, y); ctx.stroke(); }
    }
    const originX = rect.width / 2 + offset.x;
    const originY = rect.height / 2 + offset.y;
    const drawPixel = (x: number, y: number, fill: string) => {
      const px = originX + x * cell;
      const py = originY + y * cell;
      if (px > -cell && py > -cell && px < rect.width && py < rect.height) {
        const inset = cell >= 4 ? 1 : 0;
        ctx.fillStyle = fill;
        ctx.fillRect(px + inset, py + inset, Math.max(0.5, cell - inset * 2), Math.max(0.5, cell - inset * 2));
      }
    };
    for (const p of pixels) drawPixel(p.x, p.y, p.color);
    // A few starter marks make the empty world feel like somewhere to explore.
    const seeds = [{x:-5,y:-2,c:"#ff8b3d"},{x:-4,y:-2,c:"#ff8b3d"},{x:-3,y:-2,c:"#ff8b3d"},{x:-4,y:-1,c:"#ffd43b"},{x:2,y:1,c:"#3985f6"},{x:3,y:1,c:"#3985f6"},{x:2,y:2,c:"#63c96b"},{x:3,y:2,c:"#63c96b"},{x:4,y:2,c:"#63c96b"},{x:-1,y:5,c:"#e65baf"},{x:0,y:5,c:"#e65baf"},{x:1,y:5,c:"#e65baf"}];
    for (const p of seeds) drawPixel(p.x, p.y, p.c);
  }, [pixels, zoom, offset]);

  function pointFromEvent(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const cell = 16 * zoom;
    return { x: Math.floor((e.clientX - rect.left - rect.width / 2 - offset.x) / cell), y: Math.floor((e.clientY - rect.top - rect.height / 2 - offset.y) / cell) };
  }
  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = { ...pointer.current, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, down: true, panning: e.button === 1 || e.shiftKey || e.button === 2 };
    setDragging(pointer.current.panning);
    if (!pointer.current.panning && e.button === 0) paint(e);
  }
  function paint(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = pointFromEvent(e);
    setPixels(old => {
      const filtered = old.filter(v => !(v.x === p.x && v.y === p.y));
      return tool === "erase" ? filtered : [...filtered, { ...p, color }];
    });
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const hovered = pointFromEvent(e);
    setCursorCoord(hovered);
    if (!pointer.current.down) return;
    if (pointer.current.panning) {
      setOffset(v => ({ x: v.x + e.clientX - pointer.current.lastX, y: v.y + e.clientY - pointer.current.lastY }));
      pointer.current.lastX = e.clientX; pointer.current.lastY = e.clientY;
    } else if (e.buttons === 1) paint(e);
  }
  function onPointerUp() { pointer.current.down = false; pointer.current.panning = false; setDragging(false); }
  function onWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    if (!e.ctrlKey && !e.metaKey) { setOffset(v => ({ x: v.x - e.deltaX, y: v.y - e.deltaY })); return; }
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const anchorX = e.clientX - rect.left - rect.width / 2;
    const anchorY = e.clientY - rect.top - rect.height / 2;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom(current => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current * factor));
      const scale = next / current;
      setOffset(offset => ({ x: anchorX - (anchorX - offset.x) * scale, y: anchorY - (anchorY - offset.y) * scale }));
      return next;
    });
  }
  function changeMode(next: Mode) {
    if (next === "anarchy" && mode !== "anarchy") { setShowWarning(true); return; }
    setMode(next);
  }
  function enterAnarchy() { setMode("anarchy"); setShowWarning(false); }
  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><i/><i/><i/><i/></span><span>markd<span className="brand-dot">.</span></span></a>
        <div className="world-switch">
          <button className={mode === "controlled" ? "world-option active" : "world-option"} onClick={() => changeMode("controlled")}><Shield size={14}/> Controlled</button>
          <button className={mode === "anarchy" ? "world-option active anarchy-active" : "world-option"} onClick={() => changeMode("anarchy")}><Swords size={14}/> Anarchy</button>
        </div>
        <div className="top-actions"><div className="online"><span/> {online} here</div><button className="icon-button" onClick={() => setShowHelp(true)} aria-label="Help"><CircleHelp size={18}/></button><div className="avatar">G</div></div>
      </header>

      <section className="canvas-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className={dragging ? "world-canvas grabbing" : "world-canvas"} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onContextMenu={e => e.preventDefault()} onWheel={onWheel}/>
        <div className="stage-vignette"/>
        <div className="coordinates"><span className="live-dot"/> LIVE WORLD <b>·</b> X: {cursorCoord.x}, Y: {cursorCoord.y}</div>
        <div className="world-title"><span className="eyebrow">{mode === "controlled" ? "THE COLLABORATIVE WORLD" : "NO RULES. NO OWNERS."}</span><h1>{mode === "controlled" ? "Make your mark." : "Leave it all behind."}</h1><p>{mode === "controlled" ? "A little pixel. A little piece of the internet." : "Anything goes. Nothing is yours for long."}</p></div>
        <div className="tool-palette">
          <div className="tool-row"><button className={tool === "draw" ? "tool active-tool" : "tool"} onClick={() => setTool("draw")} title="Draw"><MousePointer2 size={17}/></button><button className={tool === "erase" ? "tool active-tool" : "tool"} onClick={() => setTool("erase")} title="Erase"><X size={17}/></button><span className="tool-divider"/><button className="tool" onClick={() => setZoom(v => Math.min(MAX_ZOOM,v*1.2))} title="Zoom in"><Plus size={17}/></button><button className="tool" onClick={() => setZoom(v => Math.max(MIN_ZOOM,v/1.2))} title="Zoom out"><Minus size={17}/></button><button className="tool" onClick={() => {setZoom(1);setOffset({x:0,y:0});}} title="Reset view"><RotateCcw size={16}/></button></div>
          <div className="color-row">{COLORS.map(c => <button key={c} className={color === c ? "swatch selected" : "swatch"} style={{background:c}} onClick={() => {setColor(c);setTool("draw");}} aria-label={"Select "+c}/>)}</div>
          <div className="palette-foot"><span><span className="selected-color" style={{background:color}}/> {tool === "erase" ? "Eraser selected" : "Your colour"}</span><span>{Math.round(zoom*100)}%</span></div>
        </div>
        <div className="zoom-hint">Scroll to move <b>·</b> Ctrl + scroll to zoom <b>·</b> Shift + drag to pan</div>
        <div className="side-stats"><div><span className="stat-icon"><Grid2X2 size={15}/></span><div><b>{(pixels.length + 12).toLocaleString()}</b><small>PIXELS PLACED</small></div></div><div><span className="stat-icon"><Users size={15}/></span><div><b>{online}</b><small>ON THE CANVAS</small></div></div><div><span className="stat-icon gold"><Crown size={15}/></span><div><b>1,311</b><small>LUCKY PIXELS LEFT</small></div></div></div>
        <div className="mode-badge"><span className={mode === "controlled" ? "mode-dot" : "mode-dot danger"}/>{mode === "controlled" ? "CONTROLLED MODE" : "ANARCHY MODE"}</div>
      </section>
      <footer className="bottombar"><div className="footer-left"><span className="footer-logo">m.</span><span>One canvas. Infinite possibilities.</span></div><div className="footer-links"><button onClick={() => setShowHelp(true)}>How it works</button><span>·</span><button onClick={() => setShowHelp(true)}>Lucky Pixels <Sparkles size={12}/></button><span>·</span><button onClick={() => setShowHelp(true)}>Blueprints <Eye size={12}/></button></div><div className="footer-right"><Activity size={14}/> <span>EARLY ACCESS PREVIEW</span></div></footer>

      {showWarning && <div className="modal-backdrop"><div className="modal"><button className="modal-close" onClick={() => setShowWarning(false)}><X size={18}/></button><div className="modal-symbol danger-symbol"><Flame size={22}/></div><span className="eyebrow">YOU&apos;VE BEEN WARNED</span><h2>Enter the chaos?</h2><p>Anarchy is the wild side of Markd. Anyone can overwrite, erase or destroy what you&apos;ve made. There are no protected artworks and no undo button for other people&apos;s changes.</p><div className="modal-note">Lucky Pixel discoveries still count across both worlds. Essential anti-bot and reward security remain active.</div><div className="modal-actions"><button className="button-secondary" onClick={() => setShowWarning(false)}>Stay here</button><button className="button-danger" onClick={enterAnarchy}>I&apos;m going in <ArrowDownLeft size={16}/></button></div></div></div>}
      {showHelp && <div className="modal-backdrop"><div className="modal help-modal"><button className="modal-close" onClick={() => setShowHelp(false)}><X size={18}/></button><span className="eyebrow">WELCOME TO MARKD</span><h2>One world. Made by everyone.</h2><p>Place pixels, explore the infinite canvas and leave something behind. This early preview currently runs locally in your browser. Shared persistence, accounts, realtime collaboration and verified Lucky Pixel rewards are the next build milestones.</p><div className="help-grid"><div><Shield size={18}/><b>Controlled</b><small>Build together with basic protections.</small></div><div><Swords size={18}/><b>Anarchy</b><small>Anything can be changed by anyone.</small></div><div><Sparkles size={18}/><b>Lucky Pixels</b><small>Rare global discoveries, verified server-side.</small></div><div><Eye size={18}/><b>Blueprints</b><small>Follow an image guide, one pixel at a time.</small></div></div><button className="button-primary" onClick={() => setShowHelp(false)}>Let&apos;s make something</button></div></div>}
    </main>
  );
}
