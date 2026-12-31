import {initial,building,breakAt,GRID,tick,crater,terrain,fractureRubble,player,spawn,attack,powers,piece,block,cube} from './sim.mjs';
import {rebuildRubbleIndex,rubbleAt} from './rubble.mjs';
import assert from 'node:assert/strict';
function state(){let s=initial();s.openWorld=true;s.craterStep=2;return s}
function destroyBase(s,b){let step=b.w*2/GRID;for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++)for(let [yes,kind] of [[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']])if(yes)breakAt(s,piece(b,b.x-b.w+(ix+.5)*step,b.z-b.w+(iz+.5)*step,b.base+1.5,kind),.4)}
const b=building(-19,-1),partial=state(),step=b.w*2/GRID,part=piece(b,b.x-b.w+.25,b.z-b.w+step*2.5,1.35,'wallX'),origin={x:part.px,y:part.py,z:part.pz};
assert(block(partial,origin.x,origin.z,origin.y));assert(breakAt(partial,part,.5,origin));assert(!partial.broken[part.key]&&partial.cuts[part.key].length>1);assert(!block(partial,origin.x,origin.z,origin.y));assert(block(partial,origin.x,origin.z,origin.y+1.2));assert(partial.debris[0].outline?.length>=3);console.log('PASS continuous impact contour, hole collision, surrounding wall preserved');
const s=state();assert(b.h===18);destroyBase(s,b);assert(s.collapseQueue.length===1);
for(let i=0;i<6;i++)tick(s,{},1/30);let section=s.debris.find(d=>d.structure?.from===1);assert(section);assert(s.collapsed[b.id]===0);let id=section.id,y=section.y,angle=section.rz;
for(let i=0;i<8;i++)tick(s,{},1/30);section=s.debris.find(d=>d.id===id);assert(section&&section.y<y&&section.rz!==angle);console.log('PASS lower support removal, actual falling rotating upper body');
const started=performance.now();for(let i=0;i<240;i++)tick(s,{},1/30);console.log('collapse performance ms',Math.round(performance.now()-started),'debris',s.debris.length,'sleep',s.debris.filter(d=>d.sleep).length,'remaining sections',s.debris.filter(d=>d.structure).length);
assert(s.debris.length>30&&s.debris.length<250);assert(s.debris.every(d=>[d.x,d.y,d.z,d.vx,d.vy,d.vz,d.rx,d.rz].every(Number.isFinite)));
let d=s.debris.find(d=>d.size>1.6&&d.sleep)||s.debris.find(d=>d.size>1.6);assert(d);let oldId=d.id;assert(fractureRubble(s,d,20));assert(d.removed);assert(s.debris.some(k=>k.id!==oldId&&k.bornAt===s.time));console.log('PASS impact fracture and repeated fracture of landed fragments');
let saved=s.debris.find(d=>d.sleep&&!d.removed)?.id;for(let i=0;i<150;i++)tick(s,{},1/30);assert(s.debris.some(d=>d.id===saved));console.log('PASS settled fragment retained');
let land=state();crater(land,0,0,1,3);assert(land.debris.every(d=>d.kind===2));assert(land.debris.length>=8);assert(Object.keys(land.mounds).length>0);assert(terrain(0,0,land)<-2);console.log('PASS crater, soil particles, raised earth rim');
let target=state();let p=player('a',{name:'QA'});spawn(p,0,0,target);p.weapon='拳銃';p.equipped='合成弾';p.yaw=0;p.pitch=0;target.players.a=p;
let body={id:999,x:0,y:1.15,z:-3,size:2,sx:1.2,sy:2,sz:.6,vx:0,vy:0,vz:0,rx:0,rz:0,spinX:0,spinZ:0,sleep:1,kind:0,wood:false,bornAt:-2};target.debris.push(body);rebuildRubbleIndex(target);
assert(rubbleAt(target,0,1.15,-3)===body);attack(target,p,'合成弾');for(let i=0;i<12;i++)tick(target,{},1/30);assert(!target.debris.some(d=>d.id===999));console.log('PASS projectile hits and fractures existing debris');
let w=state(),c=cube(0,0);p=player('p',{name:'QA'});spawn(p,c.x,c.z,w);w.players.p=p;tick(w,{p:{}},1/30);assert(w.taken[c.id]);let a=Object.keys(p.bag)[0];assert.equal(p.bag[a],w.rules.uses);attack(w,p,a);assert.equal(p.bag[a],w.rules.uses-1);console.log('PASS ability cube in online world and inventory consumption');
w=state();p=player('p',{name:'QA'});spawn(p,0,0,w);w.players.p=p;for(let i=0;i<30;i++)tick(w,{p:{x:1}},1/30);assert(p.x>7);p.x=p.y=p.z=p.vx=p.vy=p.vz=0;let max=0;for(let i=0;i<60;i++){tick(w,{p:{jump:i<3}},1/30);max=Math.max(max,p.y)}assert(max>3.2);p.cool=10;p.freeze=3;tick(w,{p:{}},.033,2.5);assert.equal(p.cool,7.5);assert.equal(p.freeze,.5);console.log('PASS movement, 3.6m jump and wall-clock cooldowns');
for(let a of powers){let w=state();let p=player('a',{name:'A'}),q=player('b',{name:'B'});spawn(p,0,0,w);spawn(q,0,-7,w);w.players={a:p,b:q};p.equipped=a;p.yaw=0;p.pitch=0;attack(w,p,a);for(let i=0;i<120;i++)tick(w,{a:{},b:{}},1/30);assert(Number.isFinite(p.x)&&Number.isFinite(q.hp));}
console.log('PASS all 26 abilities simulation');
// The capacity limit may delay collapse, but must never remove the top.
w=state();for(let i=0;i<599;i++)w.debris.push({id:10000+i,x:4500,y:0,z:4500,size:.5,sx:.5,sy:.5,sz:.5,rx:0,rz:0,sleep:1,vx:0,vy:0,vz:0});destroyBase(w,b);for(let i=0;i<6;i++)tick(w,{},1/30);assert.equal(w.collapsed[b.id],undefined);assert(w.collapseQueue.length===1);console.log('PASS upper structure stays intact if allocation fails');
