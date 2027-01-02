import assert from 'node:assert/strict';
import {terrain,building,crater,cube,initial,player,spawn,tick,attack,MATERIAL_POWER,DASH_COOLDOWN} from './sim.mjs';
import {addBots,stepBots} from './bots.mjs';
assert.equal(MATERIAL_POWER,20);
const world=()=>({...initial(),openWorld:true,craterStep:2});
for(const [move,old] of [['殴る',19],['蹴る',24],['拳銃',23],['連射銃',13],['氷結',27],['直線光線',48]]){
 const s=world(),p=s.players.a=player('a',{}),q=s.players.b=player('b',{});
 spawn(p,0,0,s);spawn(q,0,['殴る','蹴る'].includes(move)?-1.2:-5,s);
 q.hp=10000;p.weapon=move;p.bag[move]=1;attack(s,p,move);
 for(let i=0;i<12&&q.hp===10000;i++)tick(s,{},1/30);
 assert.equal(10000-q.hp,old,move);
}
const s=world(),q=s.players.q=player('q',{});spawn(q,0,0,s);addBots(s,1,30,'enemy');
const bot=Object.values(s.players).find(p=>p.bot);spawn(bot,0,30,s);bot.yaw=0;
for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)s.taken[cube(i,j).id]=60;
const inputs={};for(let i=0;i<40;i++){stepBots(s,inputs,1/30);assert(!bot.dash);tick(s,inputs,1/30)}
assert.equal(attack(s,bot,"突進",q.id),false);assert.deepEqual(bot.bag,{});assert(attack(s,q,"突進",bot.id));assert.equal(q.dashReady,s.time+DASH_COOLDOWN);
const base=world(),blast=world(),caster=blast.players.a=player('a',{});
const distant=blast.players.b=player('b',{});spawn(distant,0,-150,blast);
spawn(caster,0,0,blast);caster.bag['衝撃波']=1;attack(blast,caster,'衝撃波');
crater(base,0,0,1,1.3);
const volume=w=>Object.values(w.craters).reduce((a,b)=>a+b,0)*w.craterStep**2;
const ratio=volume(blast)/volume(base);
assert(Math.abs(ratio-392)<30);
assert.equal(distant.hp,200);assert(Math.abs(blast.craters["0,0"]-12.7)<.1);
assert(blast.craters["6,0"]>0&&!blast.craters["7,0"]);
assert(terrain(30,0,blast)<terrain(30,0));
assert.equal(terrain(228,0,blast),terrain(228,0));
assert(blast.debris.filter(d=>d.kind===2).length<=5);
const walls=Object.keys(blast.broken).filter(k=>k.includes(':wall')||k.includes(':blast,')&&blast.broken[k][0]).map(k=>building(...k.split(':')[0].split(',').map(Number)));
const distance=b=>Math.hypot(Math.max(0,Math.abs(b.x)-b.w),Math.max(0,Math.abs(b.z)-b.w));
assert(walls.some(b=>distance(b)<38));
assert(walls.every(b=>distance(b)<=38));
const off=world(),user=off.players.a=player('a',{});spawn(user,0,0,off);off.rules.destruction=0;user.bag['衝撃波']=1;attack(off,user,'衝撃波');
assert.equal(Object.keys(off.broken).length+Object.keys(off.craters).length+off.debris.length,0);
for(const enabled of [0,1]){
 const s=world(),b=building(-3,-2),p=s.players.a=player('a',{});
 spawn(p,b.x-b.w-8,b.z,s);p.yaw=Math.PI/2;s.rules.destruction=enabled;
 attack(s,p,'拳銃');for(let i=0;i<5;i++)tick(s,{},1/30);
 const holes=[...Object.keys(s.cuts),...Object.keys(s.broken)].some(k=>k.startsWith(b.id+':'));
 assert.equal(holes,!!enabled);
}
console.log('PASS shockwave excavation ratio',ratio,'and pistol wall damage with destruction on/off');
for(const move of ['稲妻','直線光線','天衝砲'])for(const enabled of [0,1]){
 const s=world(),b=building(-3,-2),p=s.players.a=player('a',{});
 spawn(p,b.x-b.w-8,b.z,s);p.yaw=Math.PI/2;p.bag[move]=1;s.rules.destruction=enabled;
 const targets=[45,95].map(dx=>{
  const q=s.players[dx]=player(String(dx),{});spawn(q,p.x+dx,b.z,s);q.y=p.y;return q
 });
 attack(s,p,move);
 assert(s.beams[0].ex>p.x+95,move);
 assert(targets.every(q=>q.hp<200)&&targets[0].hp===targets[1].hp,move);
 assert.equal(Object.keys(s.cuts).length+Object.keys(s.broken).length>0,!!enabled);
}
console.log('PASS piercing through structures and two targets with destruction on/off');
for(const [move,range] of [['斥力',220],['圧縮弾',195],['合成弾',380]]){
 const s=world(),p=s.players.a=player('a',{});
 spawn(p,0,0,s);p.y=400;p.bag[move]=1;attack(s,p,move);
 const a=s.shots[0];
 assert(Math.abs(a.life*Math.hypot(a.vx,a.vy,a.vz)-range)<.01,move)
 if(move==='斥力'){
  for(let i=0;i<110;i++)tick(s,{},1/30)
  assert(s.shots.includes(a)&&Math.hypot(a.x,a.z)>200)
 }
}
{
 const s=world(),b=building(0,4);
 crater(s,b.x,b.z,5,.2,true);
 assert(!s.collapseQueue.some(q=>q.id===b.id));assert.equal(s.collapsed[b.id],undefined)
 const p=s.players.a=player('a',{});spawn(p,0,0,s);
 const bits=[3,150].map(x=>({id:x,x,y:1,z:0,size:1,sx:1,sy:1,sz:1,vx:0,vy:0,vz:0}));
 s.debris.push(...bits);p.bag.衝撃波=1;attack(s,p,'衝撃波')
 assert(bits[0].removed);assert(!bits[1].removed)
}
