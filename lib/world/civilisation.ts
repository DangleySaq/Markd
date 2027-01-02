export type CivPixel = { x: number; y: number; color: string };
export type CivAgent = { id: number; name: string; homeX: number; homeY: number; skill: number; population: number; discoveries: number };
export type CivState = { tick: number; pixels: CivPixel[]; agents: CivAgent[]; learned: Record<string, number> };
const palette = ["#c7f36b", "#3985f6", "#e65baf", "#ffb34d", "#55c7ad", "#e7e8ef"];
const names = ["Mira", "Orrin", "Tavi", "Nox", "Edda", "Sol"];
export function createCivilisation(): CivState {
  return { tick: 0, pixels: [], agents: names.map((name, id) => ({ id, name, homeX: (id % 3 - 1) * 48, homeY: (Math.floor(id / 3) - .5) * 42, skill: 1, population: 1, discoveries: 0 })), learned: { home: 1, garden: 1, road: 1, landmark: 1 } };
}
function motif(kind: string, step: number, agent: CivAgent): CivPixel[] {
  const x = agent.homeX, y = agent.homeY, c = palette[agent.id % palette.length];
  if (kind === "home") {
    const w = 7 + (agent.skill % 4), h = 5 + (agent.skill % 3);
    const perimeter = 2 * w + 2 * h;
    const n = step % perimeter;
    const px = n < w ? n - Math.floor(w/2) : n < w+h ? Math.floor(w/2) : n < 2*w+h ? Math.floor(w/2) - (n-w-h) : -Math.floor(w/2);
    const py = n < w ? -Math.floor(h/2) : n < w+h ? n-w-Math.floor(h/2) : n < 2*w+h ? Math.floor(h/2) : Math.floor(h/2)-(n-2*w-h);
    return [{x:x+px,y:y+py,color:c}];
  }
  if (kind === "garden") return [{x:x-5+(step%11),y:y+7+Math.floor(step/11)%4,color:palette[(agent.id+2)%palette.length]}];
  if (kind === "road") return [{x:x+8+(step%28),y:y+Math.floor(step/28)*((agent.id%2)?1:-1),color:"#8c929e"}];
  const ring = step % 24, angle = ring * Math.PI / 12, radius = 4 + Math.floor(step / 24) % 8;
  return [{x:x+Math.round(Math.cos(angle)*radius),y:y-13+Math.round(Math.sin(angle)*radius),color:palette[(agent.id+3)%palette.length]}];
}
export function advanceCivilisation(state: CivState): CivState {
  const tick = state.tick + 1, pixels = new Map(state.pixels.map(p => [p.x+":"+p.y,p]));
  const learned = {...state.learned};
  const agents = state.agents.map(agent => {
    const preference = ["home","garden","road","landmark"];
    const kind = preference[(tick * (agent.id+3) + agent.skill + agent.id) % preference.length];
    const created = motif(kind, Math.floor(tick / (agent.id+1)), agent);
    for (const p of created) pixels.set(p.x+":"+p.y,p);
    learned[kind] = (learned[kind] ?? 0) + created.length;
    const discoveries = agent.discoveries + (tick % (19 + agent.id*7) === 0 ? 1 : 0);
    return { ...agent, skill: 1 + Math.floor(discoveries/2), population: 1 + Math.floor(tick/(90+agent.id*13)), discoveries };
  });
  // Keep the simulation bounded while preserving a large, evolving settlement.
  const all = Array.from(pixels.values());
  return { tick, pixels: all.length > 9000 ? all.slice(all.length-9000) : all, agents, learned };
}
