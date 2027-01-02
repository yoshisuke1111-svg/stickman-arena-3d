// Use 5% damage in long-running fixtures to let targets survive launch and follow-up actions.
import assert from 'node:assert/strict'
import {initial,player,spawn,attack,tick,building,block,startCast,powers} from './sim.mjs'
import {abilities,POWER_CAPACITY} from './abilities.mjs'
import {techniqueHand} from './technique-motion.mjs'
function state(){let s=initial();s.openWorld=true;s.craterStep=2;s.rules.damage=.05;return s}
function add(s,id,x,z){const p=player(id,{name:id,height:1});spawn(p,x,z,s);s.players[id]=p;return p}
function run(s,t){for(let i=0;i<t*30;i++)tick(s,{},1/30)}
assert.equal(POWER_CAPACITY,38);assert.equal(powers.length,38)
const b=building(-3,-2);
for(let name of ['星弾','扇状弾幕','螺旋弾幕','追尾弾','円環弾幕','氷嵐','分裂弾']){
 const s=state(),p=add(s,'caster',b.x-b.w-8,b.z);p.yaw=Math.PI/2;p.bag[name]=1;startCast(s,p,name);run(s,1);attack(s,p,name);let count=s.shots.length;run(s,1.8);let cuts=Object.keys(s.cuts).length;
 console.log('barrage', name,'initial',count,'cuts',cuts,'rubble',s.debris.length);assert(count>=1);assert(cuts>0||s.debris.length>0||Object.keys(s.damage).length>0)
}
for(let name of ['天衝砲','流星群','震天波','雷嵐','真空断層','星冠弾']){
 const s=state(),p=add(s,'caster',name==='天衝砲'||name==='真空断層'?b.x-b.w-8:0,name==='天衝砲'||name==='真空断層'?b.z:0);p.yaw=name==='天衝砲'||name==='真空断層'?Math.PI/2:0;
 let q=add(s,'target',p.x+(name==='天衝砲'||name==='真空断層'?45:0),p.z+(name==='天衝砲'||name==='真空断層'?0:-30));p.bag[name]=1;startCast(s,p,name);run(s,2.3);assert(attack(s,p,name)!==false);assert.equal(p.bag[name],undefined);
 let events=new Set(s.fx.map(e=>e.type)),maxShots=s.shots.length,maxBeams=s.beams.length;
 let beamDistance=s.beams[0]?Math.hypot(s.beams[0].ex-s.beams[0].x,s.beams[0].ey-s.beams[0].y,s.beams[0].ez-s.beams[0].z):0;
 for(let i=0;i<180;i++){tick(s,{},1/30);for(let f of s.fx)events.add(f.type);maxBeams=Math.max(maxBeams,s.beams.length);maxShots=Math.max(maxShots,s.shots.length);assert(s.shots.length<=240);assert(s.debris.length<=600)}
 let cuts=Object.keys(s.cuts).length,craters=Object.keys(s.craters).length;
 if(name==='天衝砲'){assert(maxBeams>0&&beamDistance>85&&cuts>3);assert(block(s,b.x-b.w+.18,b.z,b.base+10),'upper storey remains')}
 if(name==='流星群')assert(maxShots>=5&&events.has('流星着弾')&&craters>0)
 if(name==='震天波')assert(events.has('震天波展開')&&events.has('震天衝突')&&q.hp<200&&craters>0)
 if(name==='雷嵐')assert(maxBeams>=2&&events.has('雷嵐着弾'))
 if(name==='真空断層')assert(cuts>5&&maxShots>=1)
 if(name==='星冠弾')assert(maxShots>=9&&events.has('星冠爆発'))
 console.log('heavy',name,'shots',maxShots,'beams',maxBeams,'cuts',cuts,'ground cells',craters,'beam distance',beamDistance.toFixed(1),'HP',q.hp.toFixed(0),'events',events.size)
}
for(let name of powers){assert(abilities[name].gesture);let a=techniqueHand(name,'right',1,true,true,1),b=techniqueHand(name,'right',1,true,false,.14),c=techniqueHand(name,'right',1,true,false,.44);assert(a&&b&&c);assert([a,b,c].flat().every(Number.isFinite));assert(abilities[name].anim>=.7)}
let blue=techniqueHand('引力','right',1,true,false,.44),red=techniqueHand('斥力','right',1,true,false,.44);assert(blue[2]<red[2]-.25);let left=techniqueHand('合成弾','left',-1,true,true,1),right=techniqueHand('合成弾','right',1,true,true,1);assert(left[0]>0&&right[0]<0)
console.log('PASS differentiated pull, push, combined and all 38 charge/release gestures')
