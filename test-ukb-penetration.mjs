// Use 5% damage in long-running fixtures to let targets survive launch and follow-up actions.
import assert from 'node:assert/strict'
import {initial,player,spawn,tick,attack,building,block} from './sim.mjs'
import {addBots,stepBots} from './bots.mjs'
function state(){let s=initial();s.openWorld=true;s.craterStep=2;return s}
function add(s,id,x,z){let p=player(id,{name:id,height:1});spawn(p,x,z,s);s.players[id]=p;return p}
const first=building(-3,-2),second=building(-2,-2),third=building(-1,-2),fourth=building(0,-2)
let s=state(),p=add(s,'p',first.x-first.w-8,first.z)
p.yaw=Math.PI/2;assert(attack(s,p,'突進'));const d=p.dash;let min=100;
for(let i=0;i<180;i++){tick(s,{},1/30);min=Math.min(min,d.speed)}
const houses=new Set(Object.keys(s.cuts).map(k=>k.split(':')[0]))
assert(houses.size>=4);assert(d.travel>191);assert(p.x>fourth.x+fourth.w);assert(min<65&&min>10);assert(s.debris.length>8);
assert(block(s,first.x-first.w+.18,first.z,first.base+10),'upper wall remains')
console.log('PASS dash: buildings',houses.size,'distance',d.travel.toFixed(1),'final speed',min.toFixed(1),'rubble',s.debris.length);
s=state();s.rules.damage=.05;let caster=add(s,'caster',first.x-first.w-8,first.z);p=add(s,'target',caster.x+2,caster.z);caster.bag['衝撃波']=1;attack(s,caster,'衝撃波');let before=new Set(Object.keys(s.cuts)),entry=p.x;for(let i=0;i<180;i++)tick(s,{},1/30);
const newCuts=Object.keys(s.cuts).filter(k=>!before.has(k));assert(p.x>second.x-second.w);assert(newCuts.some(k=>k.startsWith(second.id+':wallX')));assert(p.hp>0);assert(s.debris.length>6)
console.log('PASS knockback: traveled', (p.x-entry).toFixed(1),'m with',newCuts.length,'additional cuts');
s=state();p=add(s,'weak',first.x-first.w-3,first.z);p.vx=12;p.vy=1;p.impact=1;p.stun=1;for(let i=0;i<80;i++)tick(s,{},1/30);assert(p.x<first.x-first.w+.1);assert(Object.keys(s.cuts).length===0);console.log('PASS insufficient impact stops at intact wall');
s=state();addBots(s,6,30,'free');const bots=Object.values(s.players);assert.equal(bots.length,6);assert(bots.every(p=>p.bot.mode==='free'&&p.bot.difficulty===30&&p.weapon===''));const pairs=new Set()
for(let i=0;i<900;i++){let inp={};stepBots(s,inp,1/30);tick(s,inp,1/30);for(let p of bots){if(s.players[p.lastAttacker]?.bot)pairs.add(p.lastAttacker+'>'+p.id);assert(Number.isFinite(p.x)&&Number.isFinite(p.z));assert(!s.shots.some(b=>b.owner===p.id&&/銃/.test(b.type)))}}
assert(pairs.size>=2);console.log('PASS six autonomous bots, bot-versus-bot attacker/target pairs',pairs.size)
