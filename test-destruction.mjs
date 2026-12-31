import {initial,building,breakAt,GRID,tick,crater,terrain,fractureRubble,player,spawn,attack,powers} from './sim.mjs';
import {extents,pointInBody,rebuildRubbleIndex,rubbleAt} from './rubble.mjs';
import assert from 'node:assert/strict';
function state(){let s=initial();s.openWorld=true;s.craterStep=2;return s}
function destroyBase(s,b){let step=b.w*2/GRID;for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++)for(let [yes,kind] of [[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']])if(yes){
 let px=b.x-b.w+(ix+.5)*step,pz=b.z-b.w+(iz+.5)*step;
 breakAt(s,{...b,ix,iz,kind,f:0,key:b.id+':'+kind+','+ix+','+iz+',0',px:kind==='wallX'?b.x+(ix===0?-1:1)*(b.w-.22):px,pz:kind==='wallZ'?b.z+(iz===0?-1:1)*(b.w-.22):pz,py:1.5,step},.4)
}}
const s=state(),b=building(-19,-1);assert(b.h===18);destroyBase(s,b);assert(s.collapseQueue.length===1);
for(let i=0;i<6;i++)tick(s,{},1/30);let section=s.debris.find(d=>d.structure);assert(section);assert(s.collapsed[b.id]===0);let id=section.id,y=section.y,angle=section.rz;
for(let i=0;i<8;i++)tick(s,{},1/30);section=s.debris.find(d=>d.id===id);assert(section&&section.y<y&&section.rz!==angle);console.log('PASS lower support removal, actual falling rotating upper body');
const started=performance.now();for(let i=0;i<240;i++)tick(s,{},1/30);console.log('collapse performance ms',Math.round(performance.now()-started),'debris',s.debris.length,'sleep',s.debris.filter(d=>d.sleep).length,'remaining sections',s.debris.filter(d=>d.structure).length);
assert(!s.debris.some(d=>d.id===id));assert(s.debris.length>190);
assert(s.debris.every(d=>[d.x,d.y,d.z,d.vx,d.vy,d.vz,d.rx,d.rz].every(Number.isFinite)));
let d=s.debris.find(d=>d.size>1.6&&d.sleep)||s.debris.find(d=>d.size>1.6);
assert(d);let oldId=d.id;assert(fractureRubble(s,d,20));assert(d.removed);assert(s.debris.some(k=>k.id!==oldId&&k.bornAt===s.time));console.log('PASS impact fracture and repeated fracture of landed fragments');
let stable=s.debris.find(d=>d.sleep&&!d.removed),saved=stable?.id;
for(let i=0;i<150;i++)tick(s,{},1/30);assert(s.debris.some(d=>d.id===saved));console.log('PASS settled fragment retained');
let land=state();crater(land,0,0,1,3);assert(land.debris.every(d=>d.kind===2));assert(land.debris.length>15);assert(Object.keys(land.mounds).length>0);assert(terrain(0,0,land)<-2);console.log('PASS crater, soil particles, raised earth rim');
let target=state();let p=player('a',{name:'QA'});spawn(p,0,0,target);p.weapon='拳銃';p.equipped='合成弾';p.yaw=0;p.pitch=0;target.players.a=p;
// Free-standing settled masonry body lies in projectile path.
let block={id:999,x:0,y:1.15,z:-3,size:2,sx:1.2,sy:2,sz:.6,vx:0,vy:0,vz:0,rx:0,rz:0,spinX:0,spinZ:0,sleep:1,kind:0,wood:false,bornAt:-2};target.debris.push(block);rebuildRubbleIndex(target);
assert(rubbleAt(target,0,1.15,-3)===block);attack(target,p,'合成弾');for(let i=0;i<12;i++)tick(target,{},1/30);assert(!target.debris.some(d=>d.id===999));console.log('PASS projectile hits and fractures existing debris');
for(let a of powers){let w=state();let p=player('a',{name:'A'}),q=player('b',{name:'B'});spawn(p,0,0,w);spawn(q,0,-7,w);w.players={a:p,b:q};p.equipped=a;p.yaw=0;p.pitch=0;attack(w,p,a);for(let i=0;i<120;i++)tick(w,{a:{},b:{}},1/30);assert(Number.isFinite(p.x)&&Number.isFinite(q.hp));}
console.log('PASS all 26 abilities simulation');
