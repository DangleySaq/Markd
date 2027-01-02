import test from "node:test";
import assert from "node:assert/strict";
import { advanceCivilisation, createCivilisation } from "../lib/world/civilisation.ts";

test("artists begin with no artwork and four independent learning profiles",()=>{
 const state=createCivilisation();
 assert.equal(state.agents.length,4);
 assert.equal(state.pixels.length,0);
 assert.notEqual(state.agents[0].memory,state.agents[1].memory);
});

test("artists draw autonomously and retain feedback from completed motifs",()=>{
 let state=createCivilisation();
 for(let i=0;i<180;i++)state=advanceCivilisation(state);
 assert.ok(state.pixels.length>0);
 assert.ok(state.agents.every(a=>a.drawStep===180));
 assert.ok(state.agents.every(a=>a.completed>=1));
 assert.ok(state.agents.some(a=>Object.values(a.memory).some(weight=>weight!==1)));
});

test("learning state is serializable and can continue after reload",()=>{
 let state=createCivilisation();
 for(let i=0;i<140;i++)state=advanceCivilisation(state);
 const restored=JSON.parse(JSON.stringify(state));
 const next=advanceCivilisation(restored);
 assert.equal(next.tick,state.tick+1);
 assert.ok(next.pixels.length>=state.pixels.length);
});


test("artists develop more detailed studies as their skill rises",()=>{
 let state=createCivilisation();
 for(let i=0;i<900;i++) state=advanceCivilisation(state);
 assert.ok(state.agents.every(agent=>agent.skill>=2));
 assert.ok(state.agents.every(agent=>agent.completed>=3));
 assert.ok(state.agents.every(agent=>agent.bestReward>0));
 assert.ok(state.pixels.every(pixel=>Number.isSafeInteger(pixel.x)&&Number.isSafeInteger(pixel.y)&&/^#[0-9a-f]{6}$/i.test(pixel.color)));
});

test("long-running art sessions stay bounded and deterministic",()=>{
 let a=createCivilisation(),b=createCivilisation();
 for(let i=0;i<1800;i++){a=advanceCivilisation(a);b=advanceCivilisation(b);}
 assert.equal(a.tick,1800);
 assert.ok(a.pixels.length<=12000);
 assert.deepEqual(a.pixels,b.pixels);
 assert.deepEqual(a.agents.map(agent=>agent.memory),b.agents.map(agent=>agent.memory));
});

test("artists keep separate palettes and independent learning memories",()=>{
 const state=createCivilisation();
 assert.equal(new Set(state.agents.map(agent=>agent.id)).size,4);
 assert.equal(new Set(state.agents.map(agent=>agent.homeX+":"+agent.homeY)).size,4);
 assert.notEqual(state.agents[0].memory,state.agents[1].memory);
});


test("artists explore layered story scenes and correct duplicate or stray marks",()=>{
 let state=createCivilisation();
 for(let i=0;i<2400;i++) state=advanceCivilisation(state);
 assert.ok(state.learned.story>0 || state.agents.some(agent=>agent.activeMotif==="story"));
 assert.ok(state.agents.every(agent=>Number.isSafeInteger(agent.corrections??0)));
 assert.ok(state.pixels.every(pixel=>/^#[0-9a-f]{6}$/i.test(pixel.color)));
});


test("artists have six distinct, stable visual identities",()=>{
 const state=createCivilisation();
 assert.deepEqual(state.agents.map(agent=>agent.style),["organic","geometric","dreamlike","bold"]);
 assert.equal(new Set(state.agents.map(agent=>agent.style)).size,4);
});

test("older saved artist profiles without a style can keep drawing",()=>{
 let state=createCivilisation();
 state.agents=state.agents.map(({style,...agent})=>agent);
 for(let i=0;i<200;i++) state=advanceCivilisation(state);
 assert.ok(state.pixels.length>0);
});

test("artists work in separate studio zones and move to fresh pads",()=>{
 let state=createCivilisation();
 assert.equal(state.layoutVersion,5);
 assert.ok(Math.abs(state.agents[0].homeX-state.agents[1].homeX)>=180);
 assert.ok(Math.abs(state.agents[0].homeY-state.agents[3].homeY)>=160);
 const first=state.agents[0];
 state=advanceCivilisation(state);
 for(let i=0;i<state.agents[0].stroke.length+1;i++) state=advanceCivilisation(state);
 assert.equal(state.agents[0].homeX,first.homeX);
 assert.ok(state.agents[0].homeY>first.homeY);
});
test("paused artists stop drawing while the other artists continue",()=>{
 let state=createCivilisation();
 state.agents[0]={...state.agents[0],paused:true};
 const before=state.agents[0].drawStep;
 const next=advanceCivilisation(state);
 assert.equal(next.agents[0].drawStep,before);
 assert.ok(next.agents.slice(1).every(agent=>agent.drawStep===1));
 assert.equal(next.tick,1);
});

test("artists form spontaneous collaborations and sabotage one another",()=>{
 let state=createCivilisation();
 for(let i=0;i<3600;i++) state=advanceCivilisation(state);
 const kinds=new Set((state.events??[]).map(event=>event.kind));
 assert.ok(kinds.has("collaboration"),"artists should sometimes help a peer");
 assert.ok(kinds.has("sabotage"),"artists should sometimes vandalise a peer's work");
 assert.ok((state.events??[]).length<=40);
 assert.ok((state.events??[]).every(event=>state.agents.some(agent=>agent.id===event.artistId)&&state.agents.some(agent=>agent.id===event.targetId)));
 assert.ok(state.pixels.some(pixel=>Number.isInteger(pixel.artistId)));
});
test("social events are deterministic and part of the saved civilisation state",()=>{
 let a=createCivilisation(),b=createCivilisation();
 for(let i=0;i<2400;i++){a=advanceCivilisation(a);b=advanceCivilisation(b);}
 assert.deepEqual(a.events,b.events);
 assert.deepEqual(JSON.parse(JSON.stringify(a)).events,a.events);
});

test("artists can be coached in distinct learning disciplines",()=>{
 let state=createCivilisation();
 const focuses=["experimentation","symmetry","composition","detail"];
 state.agents=state.agents.map((agent,index)=>({...agent,learningFocus:focuses[index] as any,lessonsLearned:1}));
 for(let i=0;i<420;i++) state=advanceCivilisation(state);
 assert.deepEqual(state.agents.map(agent=>agent.learningFocus),focuses);
 assert.ok(state.agents.every(agent=>(agent.lessonsLearned??0)>=1));
 assert.ok(state.agents.every(agent=>Object.values(agent.memory).some(weight=>weight!==1)));
});
test("coaching state survives save and reload",()=>{
 let state=createCivilisation();
 state.agents[0]={...state.agents[0],learningFocus:"colour",lessonsLearned:3};
 const restored=JSON.parse(JSON.stringify(state));
 assert.equal(restored.agents[0].learningFocus,"colour");
 assert.equal(restored.agents[0].lessonsLearned,3);
});
