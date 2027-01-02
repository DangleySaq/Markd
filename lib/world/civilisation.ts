export type CivPixel = { x: number; y: number; color: string; artistId?: number };
export type Motif = "face" | "flower" | "heart" | "landscape" | "spiral" | "story";
export type ArtistStyle = "geometric" | "organic" | "minimal" | "ornate" | "dreamlike" | "bold";
export type LearningFocus = "composition" | "symmetry" | "detail" | "colour" | "experimentation";
export type CivAgent = {
  id: number; name: string; style: ArtistStyle; homeX: number; homeY: number; skill: number; paused?: boolean;
  population: number; discoveries: number; drawStep: number;
  memory: Record<Motif, number>; activeMotif: Motif | null;
  strokeIndex: number; stroke: CivPixel[]; completed: number; bestReward: number; corrections?: number;
  socialAction?: "collaborated" | "sabotaged" | "observed" | null; socialTarget?: number | null;
  learningFocus?: LearningFocus; lessonsLearned?: number;
};
export type CivEvent = { id: number; tick: number; artistId: number; targetId: number; kind: "collaboration" | "sabotage"; text: string };
export type CivState = { tick: number; layoutVersion?: number; pixels: CivPixel[]; agents: CivAgent[]; learned: Record<string, number>; events?: CivEvent[] };

const names = ["Mira", "Orrin", "Tavi", "Nox"];
const styles: ArtistStyle[] = ["organic", "geometric", "dreamlike", "bold"];
const palettes = [
  ["#c7f36b", "#8b6b58", "#f4e6c8", "#f0a5a5"],
  ["#3985f6", "#6d83a8", "#d9e8ff", "#ffb34d"],
  ["#e65baf", "#9d6689", "#ffd8e9", "#55c7ad"],
  ["#ffb34d", "#a77a45", "#f6e4b8", "#e65baf"],
];
const motifs: Motif[] = ["face", "flower", "heart", "landscape", "spiral", "story"];
const emptyMemory = (): Record<Motif, number> => ({ face: 1, flower: 1, heart: 1, landscape: 1, spiral: 1, story: 1 });
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const line = (x1: number, y1: number, x2: number, y2: number, n: number, color: string): CivPixel[] => {
  const out: CivPixel[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push({ x: Math.round(x1 + (x2 - x1) * t), y: Math.round(y1 + (y2 - y1) * t), color }); }
  return out;
};
const ellipse = (cx: number, cy: number, rx: number, ry: number, n: number, color: string): CivPixel[] => {
  const out: CivPixel[] = [];
  for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; out.push({ x: Math.round(cx + Math.cos(t) * rx), y: Math.round(cy + Math.sin(t) * ry), color }); }
  return out;
};
function makeMotif(motif: Motif, agent: CivAgent): CivPixel[] {
  const x = agent.homeX, y = agent.homeY, [ink, shade, light, accent] = palettes[agent.id];
  const style = agent.style ?? styles[agent.id] ?? "organic";
  const level = agent.skill, phase = agent.completed, variation = hash(agent.id * 97 + phase * 13 + style.charCodeAt(0) * 7);
  const detail = Math.min(5, Math.floor(level / 2) + (style === "ornate" ? 1 : 0));
  if (motif === "face") {
    const radius = 11 + Math.round(variation * 3);
    const out = [...ellipse(x, y, radius, radius + 1, 64, ink),
      ...ellipse(x - 4, y - 3, 1 + detail * .2, 2, 8, shade),
      ...ellipse(x + 4, y - 3, 1 + detail * .2, 2, 8, shade),
      ...line(x - 4, y + 5, x, y + 7, 3, shade), ...line(x, y + 7, x + 4, y + 5, 3, shade)];
    if (level >= 3) out.push(...line(x - radius - 2, y - 2, x - radius, y + 5, 7, accent), ...line(x + radius, y + 5, x + radius + 2, y - 2, 7, accent));
    if (level >= 5) out.push(...ellipse(x, y - radius + 3, radius * .7, 3, 24, shade), { x: x - 5, y: y - 1, color: light }, { x: x + 5, y: y - 1, color: light });
    return out;
  }
  if (motif === "flower") {
    const petals = 5 + Math.floor(variation * 3), out: CivPixel[] = [];
    for (let k = 0; k < petals; k++) { const t = k * Math.PI * 2 / petals; out.push(...ellipse(x + Math.round(Math.cos(t) * 9), y + Math.round(Math.sin(t) * 9), 4 + detail * .35, 5 + detail * .3, 22, ink)); }
    out.push(...ellipse(x, y, 4, 4, 20, accent), ...line(x, y + 13, x + Math.round(variation * 5 - 2), y + 30 + detail, 18, shade));
    if (level >= 3) out.push(...line(x, y + 20, x - 8, y + 16, 8, light), ...line(x - 8, y + 16, x - 2, y + 23, 8, shade));
    if (level >= 5) out.push(...line(x, y + 25, x + 9, y + 20, 8, light), ...line(x + 9, y + 20, x + 3, y + 27, 8, shade));
    return out;
  }
  if (motif === "heart") {
    const out: CivPixel[] = [];
    for (let t = 0; t < Math.PI * 2; t += Math.PI / 42) {
      const hx = 16 * Math.pow(Math.sin(t), 3), hy = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t);
      out.push({ x: x + Math.round(hx * (.85 + variation * .2)), y: y - Math.round(hy), color: ink });
    }
    if (level >= 3) out.push(...line(x - 5, y - 2, x - 1, y + 5, 7, light), ...line(x - 1, y + 5, x + 3, y + 9, 5, accent));
    if (level >= 5) out.push(...ellipse(x - 5, y - 7, 2, 2, 10, light), ...ellipse(x + 5, y - 7, 2, 2, 10, light));
    return out;
  }
  if (motif === "landscape") {
    const horizon = y + 14, peak = 8 + Math.round(variation * 7), out = [
      ...line(x - 25, horizon, x + 25, horizon, 50, shade),
      ...line(x - 23, horizon - 2, x - 7, y - peak, 22, ink),
      ...line(x - 7, y - peak, x + 2, y + 3, 14, ink),
      ...line(x + 2, y + 3, x + 14, y - peak - 3, 20, ink),
      ...line(x + 14, y - peak - 3, x + 24, horizon - 2, 15, ink),
      ...ellipse(x + 16, y - 22, 4 + detail * .35, 4 + detail * .35, 24, accent),
    ];
    if (level >= 3) out.push(...line(x - 22, horizon + 4, x - 10, horizon + 4, 12, light), ...line(x + 7, horizon + 5, x + 22, horizon + 5, 15, light));
    if (level >= 5) out.push(...line(x - 14, y - 4, x - 8, y - 10, 6, light), ...line(x + 4, y - 3, x + 10, y - 10, 7, light));
    return out;
  }
  if (motif === "story") {
    // A tiny layered scene: sky, sun, hills, a cottage and a tree.
    const out: CivPixel[] = [];
    const ground = y + 17;
    out.push(...ellipse(x + 17, y - 19, 5 + detail * .25, 5 + detail * .25, 28, accent));
    out.push(...line(x - 29, ground, x + 29, ground, 58, shade));
    out.push(...line(x - 28, ground - 1, x - 13, y + 5, 20, ink));
    out.push(...line(x - 13, y + 5, x + 1, ground - 1, 20, ink));
    out.push(...line(x + 1, ground - 1, x + 15, y + 7, 20, ink));
    out.push(...line(x + 15, y + 7, x + 29, ground - 1, 20, ink));
    // Cottage body and roof.
    out.push(...line(x - 10, y + 5, x - 10, ground, 13, light));
    out.push(...line(x + 10, y + 5, x + 10, ground, 13, light));
    out.push(...line(x - 10, ground, x + 10, ground, 20, light));
    out.push(...line(x - 12, y + 6, x, y - 5, 17, ink));
    out.push(...line(x, y - 5, x + 12, y + 6, 17, ink));
    out.push(...line(x - 2, y + 11, x - 2, ground, 7, shade));
    if (level >= 3) {
      // Tree, window, stepping stones and cloud.
      out.push(...line(x + 21, y + 5, x + 21, ground, 13, shade));
      out.push(...ellipse(x + 21, y + 2, 6, 7, 22, light));
      out.push(...line(x + 4, y + 10, x + 8, y + 10, 4, accent));
      out.push(...line(x - 23, y - 17, x - 16, y - 17, 7, light));
      out.push(...ellipse(x - 20, y - 18, 3, 2, 12, light));
    }
    if (level >= 5) {
      // Texture and reflected light give the scene a little depth.
      out.push(...line(x - 28, ground + 4, x - 18, ground + 4, 10, light));
      out.push(...line(x + 12, ground + 4, x + 27, ground + 4, 15, light));
      out.push(...line(x - 7, y + 8, x - 4, y + 8, 3, accent));
      out.push(...line(x + 5, y + 8, x + 8, y + 8, 3, accent));
      out.push(...ellipse(x + 17, y - 19, 2, 2, 8, light));
    }
    return out;
  }
  const out: CivPixel[] = [];
  const turns = 4 + Math.min(3, Math.floor(level / 2));
  for (let i = 0; i < 120 + detail * 30; i++) { const t = i / (119 + detail * 30) * Math.PI * 2 * turns, r = 1 + i / (119 + detail * 30) * (17 + detail * 2); out.push({ x: x + Math.round(Math.cos(t) * r), y: y + Math.round(Math.sin(t) * r), color: i % 9 === 0 ? accent : i % 5 === 0 ? shade : ink }); }
  if (level >= 4) out.push(...ellipse(x, y, 2, 2, 12, light));
  return out;
}
function evaluate(motif: Motif, stroke: CivPixel[], agent: CivAgent): number {
  if (!stroke.length) return .05;
  const unique = new Set(stroke.map(p => p.x + ":" + p.y)).size;
  const xs = stroke.map(p => p.x), ys = stroke.map(p => p.y);
  const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
  const density = unique / Math.max(1, w * h), novelty = unique / Math.max(1, stroke.length);
  const mirrored = new Set(stroke.map(p => p.x + ":" + p.y));
  let symmetryHits = 0;
  for (const p of stroke) if (mirrored.has((2 * agent.homeX - p.x) + ":" + p.y)) symmetryHits++;
  const symmetry = symmetryHits / stroke.length, balance = 1 - Math.min(1, Math.abs(w - h) / Math.max(w, h));
  const detailBonus = Math.min(.12, new Set(stroke.map(p => p.color)).size * .025);
  const shapeBias = motif === "landscape" || motif === "spiral" || motif === "story" ? .04 : .08;
  const focus = agent.learningFocus ?? "experimentation";
  const coachedBonus = focus === "composition" ? balance * .09 : focus === "symmetry" ? symmetry * .10 : focus === "detail" ? detailBonus * 1.8 : focus === "colour" ? Math.min(.16, new Set(stroke.map(p => p.color)).size * .035) : novelty * .1;
  return Math.max(.05, Math.min(1, .34 + density * .14 + symmetry * .10 + balance * .08 + novelty * .10 + detailBonus + shapeBias + coachedBonus));
}
function refineStroke(stroke: CivPixel[], agent: CivAgent): { pixels: CivPixel[]; corrections: number } {
  // Remove duplicate coordinates and stray marks outside the artist's working frame.
  // This is deterministic self-correction, not a neural-network prediction.
  const seen = new Set<string>();
  const pixels: CivPixel[] = [];
  let corrections = 0;
  for (const point of stroke) {
    if (!Number.isSafeInteger(point.x) || !Number.isSafeInteger(point.y) || !/^#[0-9a-f]{6}$/i.test(point.color)) {
      corrections++;
      continue;
    }
    if (Math.abs(point.x - agent.homeX) > 34 || Math.abs(point.y - agent.homeY) > 34) {
      corrections++;
      continue;
    }
    const key = point.x + ":" + point.y;
    if (seen.has(key)) {
      corrections++;
      continue;
    }
    seen.add(key);
    pixels.push(point);
  }
  return { pixels, corrections };
}
function chooseMotif(agent: CivAgent): Motif {
  // Each artist has a different curiosity profile; coaching changes what they prioritise.
  const preferences: Record<ArtistStyle, Motif[]> = {
    organic: ["flower", "landscape", "spiral", "story", "heart", "face"],
    geometric: ["spiral", "face", "landscape", "heart", "story", "flower"],
    dreamlike: ["story", "spiral", "flower", "heart", "landscape", "face"],
    bold: ["heart", "face", "landscape", "flower", "spiral", "story"],
    minimal: ["face", "heart", "spiral", "flower", "landscape", "story"],
    ornate: ["flower", "story", "face", "landscape", "heart", "spiral"],
  };
  const focus = agent.learningFocus ?? "experimentation";
  const preference = preferences[agent.style ?? styles[agent.id]];
  const focusMotifs: Record<LearningFocus, Motif[]> = {
    composition: ["landscape", "story", "flower"], symmetry: ["face", "heart", "flower"],
    detail: ["story", "flower", "face"], colour: ["spiral", "flower", "landscape"],
    experimentation: [...motifs],
  };
  const scores = motifs.map(motif => ({ motif, score: (agent.memory[motif] ?? 1) + (5 - preference.indexOf(motif)) * .055 + (focusMotifs[focus].includes(motif) ? .18 : 0) + hash(agent.id * 29 + agent.completed * 17 + motifs.indexOf(motif)) * (focus === "experimentation" ? .22 : .07) }));
  // Explore periodically rather than becoming trapped in a single high-scoring subject.
  if (agent.completed > 0 && agent.completed % 4 === 3) return motifs[(agent.completed + agent.id * 2) % motifs.length];
  return scores.sort((a, b) => b.score - a.score)[0].motif;
}
export function createCivilisation(): CivState {
  return { tick: 0, layoutVersion: 6, pixels: [], events: [], agents: names.map((name, id) => ({
    id, name, style: styles[id], homeX: (id % 2 === 0 ? -115 : 115), homeY: (Math.floor(id / 2) === 0 ? -105 : 105),
    skill: 1, population: 1, discoveries: 0, drawStep: 0, memory: emptyMemory(), learningFocus: (["experimentation","symmetry","composition","detail"] as LearningFocus[])[id], lessonsLearned: 0,
    activeMotif: null, strokeIndex: 0, stroke: [], completed: 0, bestReward: 0,
  })), learned: { face: 0, flower: 0, heart: 0, landscape: 0, spiral: 0, story: 0 } };
}
export function advanceCivilisation(state: CivState): CivState {
  const tick = state.tick + 1, pixels = new Map(state.pixels.map(p => [p.x + ":" + p.y, p]));
  const learned = { ...state.learned };
  const events = [...(state.events ?? [])];
  const agents = state.agents.map(previous => {
    const agent = { ...previous, memory: { ...previous.memory }, stroke: [...(previous.stroke ?? [])] };
    if (agent.paused) return agent;
    if (!agent.stroke.length || agent.strokeIndex >= agent.stroke.length) {
      if (agent.stroke.length && agent.activeMotif) {
        const reward = evaluate(agent.activeMotif, agent.stroke, agent);
        const prior = agent.memory[agent.activeMotif] ?? 1;
        agent.memory[agent.activeMotif] = Math.max(.15, Math.min(4, prior * .72 + reward * .48));
        agent.bestReward = Math.max(agent.bestReward, reward);
        agent.completed++;
        const finishedX = agent.homeX, finishedY = agent.homeY;
        // Social choices emerge from experience and personality seeds, not a fixed turn order.
        // Some artists wander over to embellish a peer's work; others occasionally sabotage it.
        const socialRoll = hash(agent.id * 211 + agent.completed * 47 + tick * .013);
        const peers = state.agents.filter(peer => peer.id !== agent.id && !peer.paused);
        const peer = peers.length ? peers[Math.floor(hash(agent.id * 31 + agent.completed * 19) * peers.length)] : undefined;
        if (peer && socialRoll < .20) {
          const targetX = peer.homeX, targetY = peer.homeY - (peer.completed > 0 ? 82 : 0);
          if (socialRoll < .13) {
            const guest = { ...agent, homeX: targetX, homeY: targetY, skill: Math.max(1, agent.skill), completed: agent.completed };
            const guestMotif = peer.activeMotif ?? agent.activeMotif;
            const additions = makeMotif(guestMotif, guest).filter((_, index) => index % 3 !== 1);
            for (const extra of additions) pixels.set(extra.x + ":" + extra.y, { ...extra, artistId: agent.id });
            agent.socialAction = "collaborated";
            agent.socialTarget = peer.id;
            events.push({ id: tick * 10 + agent.id, tick, artistId: agent.id, targetId: peer.id, kind: "collaboration", text: agent.name + " joined " + peer.name + " and added to their artwork." });
          } else {
            let removed = 0;
            for (const [key, point] of pixels) {
              if (point.artistId === peer.id && Math.abs(point.x - targetX) <= 34 && Math.abs(point.y - targetY) <= 34 && hash(point.x * 13 + point.y * 7 + agent.id * 97 + agent.completed) < .32) {
                pixels.delete(key); removed++;
              }
            }
            agent.socialAction = "sabotaged";
            agent.socialTarget = peer.id;
            events.push({ id: tick * 10 + agent.id, tick, artistId: agent.id, targetId: peer.id, kind: "sabotage", text: agent.name + " vandalised " + peer.name + "'s latest study (" + removed + " pixels erased)." });
          }
        } else {
          agent.socialAction = "observed";
          agent.socialTarget = peer?.id ?? null;
        }
        // Move to a fresh study pad inside this artist's own studio. Old work stays untouched.
        const baseX = (agent.id % 2 === 0 ? -115 : 115);
        const baseY = (Math.floor(agent.id / 2) === 0 ? -105 : 105);
        agent.homeX = baseX;
        agent.homeY = baseY + agent.completed * 82;
        agent.discoveries = Object.values(agent.memory).filter(value => value > 1.35).length;
        learned[agent.activeMotif] = (learned[agent.activeMotif] ?? 0) + 1;
      }
      agent.activeMotif = chooseMotif(agent);
      const refined = refineStroke(makeMotif(agent.activeMotif, agent), agent);
      agent.stroke = refined.pixels;
      agent.corrections = (agent.corrections ?? 0) + refined.corrections;
      agent.strokeIndex = 0;
    }
    const point = agent.stroke[agent.strokeIndex++];
    if (point) pixels.set(point.x + ":" + point.y, { ...point, artistId: agent.id });
    agent.drawStep++;
    agent.skill = 1 + Math.floor(agent.completed / 3) + Math.floor(agent.discoveries / 2);
    return agent;
  });
  const all = Array.from(pixels.values());
  return { tick, layoutVersion: 6, pixels: all.length > 12000 ? all.slice(-12000) : all, agents, learned, events: events.slice(-40) };
}
