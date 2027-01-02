import assert from 'node:assert/strict'
import {initial,player,spawn,tick} from './sim.mjs'
import {addBots,editBots,stepBots} from './bots.mjs'
function setup(level,d=14){
 const s=initial(),inputs={}
 s.openWorld=true;s.rules.destruction=0
 addBots(s,1,level,'enemy')
 const p=Object.values(s.players)[0],q=s.players.target=player('target',{})
 spawn(p,0,0,s);spawn(q,0,-d,s);p.yaw=0
 const run=n=>{
  for(let i=0;i<n;i++){
   stepBots(s,inputs,1/30);tick(s,inputs,1/30)
  }
 }
 return {s,p,q,inputs,run}
}
for(const level of [30,100]){
 const {s,p,run}=setup(level,32)
 if(level===30){
  assert.deepEqual(p.bag,{})
  editBots(s,[p.id],100,'enemy')
 }
 assert.equal(p.bag['合成弾'],1)
 p.bag['星弾']=2
 run(17)
 assert(s.shots.some(a=>a.owner===p.id&&a.type==='合成弾'))
 assert.equal(p.bag['合成弾'],undefined)
 editBots(s,[p.id],100,'enemy');assert(!p.bag['合成弾'])
}
for(const level of [0,30,99]){
 const {s,p,q,inputs}=setup(level)
 p.bag={'星弾':2,'直線光線':1,'稲妻':1}
 const shots=[]
 for(let i=0;i<150;i++){
  s.time=i/30;p.cool=Math.max(0,p.cool-1/30)
  stepBots(s,inputs,1/30)
  if(p.dash)assert.equal(shots.length,4);if(p.cool===.72)shots.push(p.lastCastPower)
 }
 assert.deepEqual(p.bag,{})
 assert.equal(shots.length,4);assert(p.dash)
}
for(const reason of ['dead','disabled','ally']){
 const {s,p,q,inputs}=setup(100)
 stepBots(s,inputs,1/30);assert(p.cast)
 if(reason==='dead')q.dead=5
 if(reason==='disabled')s.rules.pvp=0
 if(reason==='ally')editBots(s,[p.id],100,'ally')
 s.time=1;stepBots(s,inputs,1/30)
 assert(!p.cast);assert.equal(p.bag['合成弾'],1)
}
console.log('PASS level 100 purple, finite reserves, close chains and cancellation')
