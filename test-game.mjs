import assert from 'node:assert/strict'
import {initial,player,spawn,attack,tick,building,block,breakAt,caveAt,floorAt,tree,treeAt,cube,terrain} from './sim.mjs'
const s=initial(),a=s.players.a=player('a',{}),b=s.players.b=player('b',{});spawn(a,0,0);spawn(b,0,-1.2)
attack(s,a,'投げ');assert.equal(a.holding,'b');assert.equal(b.grabbedBy,'a');for(let i=0;i<9;i++)tick(s,{a:{yaw:0},b:{}},1/30);attack(s,a,'投げ');assert(!b.grabbedBy);assert(b.vz<-20)
spawn(a,0,0);spawn(b,0,-50);a.bag={'合成弾':1};a.cool=0;a.pitch=0;attack(s,a,'合成弾');assert.equal(s.shots.length,1);assert.equal(b.hp,100);for(let i=0;i<12;i++)tick(s,{a:{yaw:0},b:{}},1/30);assert(b.hp<100)
spawn(a,0,0);spawn(b,0,-20);a.bag={'引力':1};a.cool=0;attack(s,a,'引力');assert.equal(s.fields.length,1);for(let i=0;i<15;i++)tick(s,{a:{yaw:0},b:{}},1/30);assert(b.vz<0)
let house;for(let i=-6;i<6;i++)for(let j=-6;j<6;j++){let x=building(i,j);if(x.h>=9)house=x}
assert(house);let p=block(s,house.x-house.w+.1,house.z-house.w+.1,1);assert(p);breakAt(s,p,4);assert(!block(s,p.x-house.w+.1,p.z-house.w+.1,1));assert(s.debris.length>=3);assert(block(s,house.x+house.w-.1,house.z+house.w-.1,1))
for(let [x,z] of [[-1,1],[1,-1]])breakAt(s,block(s,house.x+x*(house.w-.1),house.z+z*(house.w-.1),1),4);assert.equal(s.collapsed[house.id],0)
assert.equal(terrain(-1248,-768),-500);assert(caveAt(-1248,-1100));assert.equal(floorAt(s,-1248,-1100,-499.9),-500)
spawn(a,0,0);spawn(b,0,-1);a.cool=0;s.rules.pvp=0;attack(s,a,'殴る');assert.equal(b.hp,100);s.rules.pvp=1
let max=0;for(let i=0;i<300;i++){tick(s,{},1/30);max=Math.max(max,s.debris.length)}assert(max<=180)
console.log('PASS: grab/throw, moving projectile, continuous attraction, partial wall fracture, structural collapse, debris, underground floor, PvP off')
