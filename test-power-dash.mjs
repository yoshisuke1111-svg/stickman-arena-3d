import assert from 'node:assert/strict';
import {cube,initial,player,spawn,tick,attack,ATTACK_MULTIPLIER,DASH_COOLDOWN} from './sim.mjs';
import {addBots,stepBots} from './bots.mjs';
assert.equal(ATTACK_MULTIPLIER,20);
const world=()=>({...initial(),openWorld:true,craterStep:2});
for(const [move,old] of [['殴る',19],['蹴る',24],['拳銃',23],['連射銃',13],['氷結',27],['直線光線',48]]){
 const s=world(),p=s.players.a=player('a',{}),q=s.players.b=player('b',{});
 spawn(p,0,0,s);spawn(q,0,['殴る','蹴る'].includes(move)?-1.2:-5,s);
 q.hp=10000;p.weapon=move;p.bag[move]=1;attack(s,p,move);
 for(let i=0;i<12&&q.hp===10000;i++)tick(s,{},1/30);
 assert.equal(10000-q.hp,old*20,move);
}
const s=world(),q=s.players.q=player('q',{});spawn(q,0,0,s);addBots(s,1,30,'enemy');
const bot=Object.values(s.players).find(p=>p.bot);spawn(bot,0,30,s);bot.yaw=0;
for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)s.taken[cube(i,j).id]=60;
const inputs={};for(let i=0;i<80&&!bot.dash;i++){stepBots(s,inputs,1/30);if(!bot.dash)tick(s,inputs,1/30)}
assert(bot.dash);assert.deepEqual(bot.bag,{});assert.equal(bot.dashReady,s.time+DASH_COOLDOWN);
bot.dash=null;assert.equal(attack(s,bot,'突進',q.id),false);s.time=bot.dashReady;assert(attack(s,bot,'突進',q.id));assert.deepEqual(bot.bag,{});
console.log('PASS exact 20x damage, autonomous and reusable BOT dash without cubes');
