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
const inputs={};for(let i=0;i<80&&!bot.dash;i++){stepBots(s,inputs,1/30);if(!bot.dash)tick(s,inputs,1/30)}
assert(bot.dash);assert.deepEqual(bot.bag,{});assert.equal(bot.dashReady,s.time+DASH_COOLDOWN);
bot.dash=null;assert.equal(attack(s,bot,'突進',q.id),false);s.time=bot.dashReady;assert(attack(s,bot,'突進',q.id));assert.deepEqual(bot.bag,{});
console.log('PASS restored HP damage, autonomous and reusable BOT dash without cubes');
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
