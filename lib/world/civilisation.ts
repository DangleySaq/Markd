export type CivPixel = { x: number; y: number; color: string };
export type CivAgent = { id: number; name: string; homeX: number; homeY: number; skill: number; population: number; discoveries: number; drawStep?: number };
export type CivState = { tick: number; pixels: CivPixel[]; agents: CivAgent[]; learned: Record<string, number> };
const palette = ["#c7f36b", "#3985f6", "#e65baf", "#ffb34d", "#55c7ad", "#e7e8ef"];
const names = ["Mira", "Orrin", "Tavi", "Nox", "Edda", "Sol"];
export function createCivilisation(): CivState {
  return {
    tick: 0, pixels: [],
    agents: names.map((name, id) => ({
      id, name, homeX: (id % 3 - 1) * 72, homeY: (Math.floor(id / 3) - .5) * 66,
      skill: 1, population: 1, discoveries: 0, drawStep: 0
    })),
    learned: { lines: 0, curves: 0, faces: 0, shading: 0, composition: 0 }
  };
}
function line(x1:number,y1:number,x2:number,y2:number,n:number,color:string): CivPixel[] {
  const out:CivPixel[]=[];
  for(let i=0;i<=n;i++){const t=i/n;out.push({x:Math.round(x1+(x2-x1)*t),y:Math.round(y1+(y2-y1)*t),color});}
  return out;
}
function ellipse(cx:number,cy:number,rx:number,ry:number,count:number,color:string): CivPixel[] {
  const out:CivPixel[]=[];
  for(let i=0;i<count;i++){const a=i/count*Math.PI*2;out.push({x:Math.round(cx+Math.cos(a)*rx),y:Math.round(cy+Math.sin(a)*ry),color});}
  return out;
}
function drawingStroke(agent:CivAgent, step:number): CivPixel[] {
  const x=agent.homeX,y=agent.homeY, id=agent.id, ink=palette[id], shade=["#8b6b58","#6d83a8","#9d6689","#a77a45","#4f8d7d","#aeb5c8"][id];
  const stage=step<90?0:step<220?1:step<430?2:3;
  const local=stage===0?step:stage===1?step-90:stage===2?step-220:step-430;
  // Everyone begins with the same ancient artistic breakthrough: a smiley face.
  if(stage===0){
    const face=ellipse(x,y,13,13,52,ink);
    if(local<52)return [face[local]];
    if(local<56)return [{x:x+(local-54)*6,y:y-4,color:ink}];
    if(local<60)return [{x:x+(local-58)*6,y:y-4,color:ink}];
    const mouth=ellipse(x,y+3,6,3,24,ink);
    return [mouth[(local-60)%mouth.length]];
  }
  // They discover expression, hair and facial structure.
  if(stage===1){
    const paths=[
      line(x-14,y-8,x-10,y-18,10,shade), line(x-10,y-18,x+7,y-20,16,shade),
      line(x+7,y-20,x+15,y-8,12,shade), line(x-8,y-4,x-3,y-4,5,ink),
      line(x+4,y-4,x+9,y-4,5,ink), line(x-5,y+8,x+6,y+8,10,shade),
      line(x-9,y+14,x-16,y+25,12,ink), line(x+9,y+14,x+16,y+25,12,ink)
    ];
    let n=local;for(const path of paths){if(n<path.length)return [path[n]];n-=path.length;}
    return [{x:x+((local*7)%29)-14,y:y+Math.floor(local/29)*2-24,color:shade}];
  }
  // The portrait grows into a person, with clothing and a framed background.
  if(stage===2){
    const paths=[
      ellipse(x,y,16,17,64,ink), line(x-18,y+20,x-28,y+34,18,shade),
      line(x+18,y+20,x+28,y+34,18,shade), line(x-28,y+34,x+28,y+34,56,ink),
      line(x-7,y+2,x-2,y+4,6,shade), line(x+3,y+4,x+8,y+2,6,shade),
      line(x-5,y+13,x+5,y+13,12,ink), ellipse(x-24,y-2,5,12,24,shade),
      ellipse(x+24,y-2,5,12,24,shade)
    ];
    let n=local;for(const path of paths){if(n<path.length)return [path[n]];n-=path.length;}
    return [{x:x-34+(local%69),y:y-31+Math.floor(local/69)%67,color:shade}];
  }
  // Advanced artists add atmosphere, light, texture and a composed landscape.
  const layer=local%240;
  if(layer<70){const a=layer/70*Math.PI*2;return [{x:x+Math.round(Math.cos(a)*38),y:y-8+Math.round(Math.sin(a)*27),color:shade}];}
  if(layer<140){const t=(layer-70)/70;return [{x:x-38+Math.round(t*76),y:y+30+Math.round(Math.sin(t*Math.PI*2)*5),color:ink}];}
  if(layer<190){const t=(layer-140)/50;return [{x:x-30+Math.round(t*60),y:y-34+Math.round(Math.sin(t*Math.PI*4)*3),color:shade}];}
  const t=(layer-190)/50;return [{x:x-36+Math.round(t*72),y:y+38+Math.round(Math.sin(t*Math.PI*3)*4),color:palette[(id+2)%palette.length]}];
}
export function advanceCivilisation(state:CivState):CivState {
  const tick=state.tick+1,pixels=new Map(state.pixels.map(p=>[p.x+":"+p.y,p]));
  const learned={...state.learned};
  const agents=state.agents.map((old)=>{
    const agent={...old,drawStep:(old.drawStep??0)+1};
    for(const p of drawingStroke(agent,agent.drawStep))pixels.set(p.x+":"+p.y,p);
    const stage=agent.drawStep<90?"lines":agent.drawStep<220?"curves":agent.drawStep<430?"faces":"composition";
    learned[stage]=(learned[stage]??0)+1;
    const discoveries=Math.floor(agent.drawStep/90);
    agent.discoveries=discoveries;
    agent.skill=1+Math.floor(agent.drawStep/90);
    return agent;
  });
  const all=Array.from(pixels.values());
  return {tick,pixels:all.length>12000?all.slice(all.length-12000):all,agents,learned};
}
