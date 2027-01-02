// Use 5% damage in long-running fixtures to let targets survive launch and follow-up actions.
import assert from 'node:assert/strict'
import {initial,player,spawn,attack,tick,cube,building,powers,startCast,DASH_SPEED} from './sim.mjs'
import {addBots,stepBots} from './bots.mjs'
import {abilities,POWER_CAPACITY} from './abilities.mjs'
function state(){let s=initial();s.openWorld=true;s.craterStep=2;return s}
function add(s,id,x,z){let p=player(id,{name:id,height:1});spawn(p,x,z,s);s.players[id]=p;return p}
function step(s,n){for(let i=0;i<n;i++)tick(s,{},1/30)}
assert.equal(POWER_CAPACITY,38);assert.equal(powers.length,38)
for(const name of ['分裂弾','地裂波','旋風','圧縮弾','雷柱','隕石']){
 let s=state(),p=add(s,'caster',0,0);p.yaw=0;p.pitch=name==='雷柱'||name==='隕石'?-.02:0;p.bag[name]=1;
 assert(!attack(s,p,'unknown'));assert(startCast(s,p,name));step(s,24);assert(attack(s,p,name)!==false);assert.equal(p.bag[name],undefined);
 let events=new Set(s.fx.map(e=>e.type)),maxShots=s.shots.length,maxFields=s.fields.length,craters=0,beam=s.beams.length;
 for(let i=0;i<190;i++){step(s,1);for(let e of s.fx)events.add(e.type);maxShots=Math.max(maxShots,s.shots.length);maxFields=Math.max(maxFields,s.fields.length);craters=Math.max(craters,Object.keys(s.craters).length);beam=Math.max(beam,s.beams.length)}
 if(name==='分裂弾')assert(maxShots>=5&&events.has('分裂'))
 if(name==='地裂波')assert(craters>0&&events.has('地裂衝突'))
 if(name==='旋風')assert(maxFields>0&&events.has('旋風中心'))
 if(name==='圧縮弾')assert(events.has('圧縮爆発')&&craters>0)
 if(name==='雷柱')assert(beam&&events.has('雷柱着弾'))
 if(name==='隕石')assert(events.has('隕石着弾')&&craters>0)
 console.log('PASS',name,[...events].join(','),'shots',maxShots,'crater cells',craters)
}
let seed=1146;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
let s=state();s.rules.damage=.05;addBots(s,6,30,'free');const bots=Object.values(s.players),keys=new Set(),casts=new Set(),dashes=new Set(),pairs=new Set();
let last=performance.now(),timings=[],deb=0;
for(let i=0;i<2400;i++){let t=performance.now(),inp={};stepBots(s,inp,1/30);tick(s,inp,1/30);timings.push(performance.now()-t);
 for(let p of bots){if(p.lastLoot)keys.add(p.id+'|'+p.lastLoot.at);if(p.lastCastPower&&abilities[p.lastCastPower]&&p.anim>.05)casts.add(p.id+'|'+p.lastCastPower);if(p.dash)dashes.add(p.id+'|'+p.dashReady);if(s.players[p.lastAttacker]?.bot)pairs.add(p.lastAttacker+'>'+p.id);assert(!p.weapon);assert(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z))}deb=Math.max(deb,s.debris.length)}
timings.sort((a,b)=>a-b);console.log('BOTs',keys.size,'actual pickups',casts.size,'different use pairs',dashes.size,'dashes',pairs.size,'fight pairs',deb,'max rubble; p95 tick ms',timings[Math.floor(timings.length*.95)].toFixed(2),'total',Math.round(performance.now()-last));
assert(keys.size>=3);assert(casts.size>=2);assert(dashes.size>=1);assert(pairs.size>=2)
for(let p of bots)assert.equal(p.bot.difficulty,30);
console.log('PASS organic bot pickup, finite powers, autonomous dash, PvP, gunless behavior')
