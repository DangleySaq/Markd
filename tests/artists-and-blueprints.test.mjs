import test from "node:test";
import assert from "node:assert/strict";
import { advanceCivilisation, createCivilisation } from "../lib/world/civilisation.ts";
import { BLUEPRINTS } from "../lib/world/blueprints.ts";

test("artists begin with no artwork and six independent learning profiles",()=>{
 const state=createCivilisation();
 assert.equal(state.agents.length,6);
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

test("starter blueprints contain valid, bounded pixel instructions",()=>{
 assert.deepEqual(BLUEPRINTS.map(b=>b.id),["heart","smiley","rocket"]);
 for(const blueprint of BLUEPRINTS){
  assert.ok(blueprint.pixels.length>10);
  assert.ok(blueprint.pixels.every(p=>Number.isInteger(p.x)&&Number.isInteger(p.y)&&/^#[0-9a-f]{6}$/i.test(p.color)));
 }
});
