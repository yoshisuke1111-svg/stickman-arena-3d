// Use 5% damage in long-running fixtures to let targets survive launch and follow-up actions.
import assert from 'node:assert/strict'
import {initial,player,spawn,tick,attack,powers,building,DASH_DISTANCE,DASH_SPEED} from './sim.mjs'
import {addBots,stepBots} from './bots.mjs'
import {abilities,cubeReward} from './abilities.mjs'
function state(){let s=initial();s.openWorld=true;s.craterStep=2;return s}
function add(s,id,x,z){let p=player(id,{name:id,height:1});spawn(p,x,z,s);s.players[id]=p;return p}
const step=(s,n=1,inputs={})=>{for(let i=0;i<n;i++)tick(s,inputs,1/30)}
let s=state(),p=add(s,'p',0,0);assert.equal(s.rules.speed,16);step(s,30,{p:{x:1,yaw:0}});console.log('walking in 1 s',p.x.toFixed(1));assert(p.x>13);assert(!p.bag['突進']);assert(!powers.includes('突進')&&!abilities['突進']);for(let i=-20;i<20;i++)assert.notEqual(cubeReward(i,1).power,'突進');
s=state();p=add(s,'p',0,0);p.yaw=0;assert(attack(s,p,'突進'));assert(!attack(s,p,'突進'));let d=p.dash;step(s,70);console.log('dash clear road',d.travel.toFixed(1), 'final',p.x.toFixed(1),p.z.toFixed(1));assert(d.travel>190&&d.travel<194);assert(!p.dash);assert(s.time<p.dashReady);assert(!attack(s,p,'突進'));assert(!p.bag['突進']);
s=state();p=add(s,'p',0,0);let q=add(s,'q',36,0);p.yaw=0;assert(attack(s,p,'突進'));assert(p.dash.x>.99&&p.dash.target==='q');step(s,12);console.log('dash hit',p.x.toFixed(1),q.hp,q.vx);assert(q.hp<200);assert(!p.dash);assert(p.x>28&&p.x<36);
s=state();s.rules.damage=.05;p=add(s,'p',0,0);q=add(s,'q',0,-2);p.bag['衝撃波']=1;attack(s,p,'衝撃波');let speed=Math.hypot(q.vx,q.vz),max=0;for(let i=0;i<240;i++){step(s);max=Math.max(max,Math.hypot(q.x,q.z+2))}console.log('shockwave initial velocity',speed,'max displacement',max.toFixed(1),'final',q.z.toFixed(1));assert(max>=215&&max<=280);assert(q.hp<200||max>215);
s=state();const wall=building(-19,-1);p=add(s,'p',wall.x-wall.w-8,wall.z);p.yaw=Math.PI/2;s.rules.destruction=0;attack(s,p,'突進');step(s,45);assert(p.x<wall.x-wall.w+.3);console.log('dash blocked by solid wall without destruction',p.x);
s=state();addBots(s,1,30,'enemy');let bot=Object.values(s.players)[0];p=add(s,'p',0,0);spawn(bot,0,10,s);bot.yaw=0;assert.equal(bot.weapon,'');bot.weapon='拳銃';assert.equal(attack(s,bot,'拳銃'),false);bot.weapon='連射銃';assert.equal(attack(s,bot,'連射銃'),false);bot.weapon='';let inp={};for(let i=0;i<330;i++){stepBots(s,inp,1/30);tick(s,inp,1/30);assert(!s.shots.some(b=>b.owner===bot.id&&/銃/.test(b.type)))}console.log('bot attacks',bot.act,'hp',p.hp);assert(p.hp<200||bot.act==='投げ'||bot.act==='殴る'||bot.act==='蹴る');
console.log('PASS permanent dash, target, cooldown, solid collisions, shockwave travel, and gunless bot')
