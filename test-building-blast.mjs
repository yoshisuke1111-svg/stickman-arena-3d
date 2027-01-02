import assert from 'node:assert/strict';
import {attack,initial,player,building,block,tick,blastGone} from './sim.mjs';
import {rotateBody} from './rubble.mjs';
const b=building(0,4),R=14*Math.cbrt(20);
function setup(){
 const s={...initial(),openWorld:true,craterStep:2};
 s.players.p=player('p',{});return s
}
function hit(s,x,y,z){
 const p=s.players.p;
 Object.assign(p,{x,y:y-1,z,bag:{衝撃波:1},cool:0});
 assert.notEqual(attack(s,p,'衝撃波'),false)
}
const intact=setup(),cut=setup();
hit(intact,b.x-b.w,127.5,b.z);
hit(cut,b.x,46.5,b.z);
for(let i=0;i<7;i++)tick(cut,{},1/30);
const upper=cut.debris.find(d=>d.structure?.source===b.id&&d.structure.to===84);
assert(upper);
const q=upper.structure;
upper.rx=.23;upper.rz=-.35;
const [dx,dy,dz]=rotateBody(upper,-b.w,127.5-(q.from+q.to)*1.5,0);
cut.players.p=player('p',{});
hit(cut,upper.x+dx,upper.y+dy,upper.z+dz);
let count=0;
for(let f=29;f<84;f++){
 const key=b.id+':blast,'+f;
 assert.deepEqual(cut.broken[key],intact.broken[key],key);
 for(let ix=0;ix<8;ix++)for(let iz=0;iz<8;iz++){
  const x=ix*b.w/4,z=Math.max(0,Math.abs(iz-3.5)-.5)*b.w/4,y=Math.max(0,Math.abs(f*3+2.94-127.5)-.08);
  assert.equal(blastGone(intact,b,ix,iz,f,'slab'),Math.hypot(x,y,z)<=R);
  if(blastGone(intact,b,ix,iz,f,'slab'))count++
 }
}
assert(!block(intact,b.x+b.w-.22,b.z,127.5));
assert(block(intact,b.x-b.w+.22,b.z,169.5));
assert(upper.removed);
assert(cut.debris.some(d=>!d.removed&&d.structure?.to===84&&d.structure.from>42));
console.log('PASS same shockwave on standing and tilted detached tower, floor panels hit:',count);
