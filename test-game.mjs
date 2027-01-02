import assert from 'node:assert/strict'
import {initial,GRID,piece,player,spawn,attack,tick,building,block,breakAt,caveAt,floorAt,tree,treeAt,cube,terrain} from './sim.mjs'
const s=initial(),a=s.players.a=player('a',{}),b=s.players.b=player('b',{});spawn(a,0,0);spawn(b,0,-1.2)
attack(s,a,'投げ');assert.equal(a.holding,'b');assert.equal(b.grabbedBy,'a');for(let i=0;i<9;i++)tick(s,{a:{yaw:0},b:{}},1/30);attack(s,a,'投げ');assert(!b.grabbedBy);assert(b.vz<-20)
spawn(a,0,0);spawn(b,0,-50);a.bag={'合成弾':1};a.cool=0;a.pitch=0;attack(s,a,'合成弾');assert.equal(s.shots.length,1);assert.equal(b.hp,200);for(let i=0;i<20;i++)tick(s,{a:{yaw:0},b:{}},1/30);assert(b.hp<200)
spawn(a,0,0);spawn(b,0,-20);a.bag={'引力':1};a.cool=0;attack(s,a,'引力');assert.equal(s.fields.length,1);for(let i=0;i<15;i++)tick(s,{a:{yaw:0},b:{}},1/30);assert(b.vz>0&&b.z>-20)
const house=building(-19,-1),step=house.w*2/GRID;
const part=piece(house,house.x-house.w+.25,house.z-house.w+step*2.5,1.35,'wallX');
const point={x:part.px,y:part.py,z:part.pz};
assert(block(s,point.x,point.z,point.y));breakAt(s,part,.5,point);
assert(!block(s,point.x,point.z,point.y));assert(block(s,point.x,point.z,point.y+1.2));
assert(s.debris.length>0);
function destroyBase(s,b){let step=b.w*2/GRID;for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++)for(let [yes,kind] of [[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']])if(yes)breakAt(s,piece(b,b.x-b.w+(ix+.5)*step,b.z-b.w+(iz+.5)*step,b.base+1.5,kind),.4)}
destroyBase(s,house);for(let i=0;i<6;i++)tick(s,{},1/30);assert.equal(s.collapsed[house.id],0);
assert.equal(terrain(-1248,-768),-500);assert(caveAt(-1248,-1100));assert.equal(floorAt(s,-1248,-1100,-499.9),-500)
spawn(a,0,0);spawn(b,0,-1);a.cool=0;s.rules.pvp=0;attack(s,a,'殴る');assert.equal(b.hp,200);s.rules.pvp=1
let max=0;for(let i=0;i<300;i++){tick(s,{},1/30);max=Math.max(max,s.debris.length)}assert(max<=180)
console.log('PASS: grab/throw, moving projectile, continuous attraction, partial wall fracture, structural collapse, debris, underground floor, PvP off')
