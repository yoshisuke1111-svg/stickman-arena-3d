import assert from 'node:assert/strict';
import {initial,player,spawn,tick,MAX_HP} from './sim.mjs';
import {addBots,stepBots} from './bots.mjs';
const s=initial(),inputs={};s.openWorld=true;s.rules.respawn=1;
const human=s.players.h=player('h',{});spawn(human,0,0,s);
const bots=()=>Object.values(s.players).filter(p=>p.bot);
assert.equal(bots().length,0);addBots(s,2,30,'neutral');
const [a,b]=bots();stepBots(s,inputs,1/30);a.hp=0;human.grabbedBy=a.id;a.holding=human.id;
tick(s,inputs,1/30);assert.equal(bots().length,1);assert(!inputs[a.id]);assert.equal(human.grabbedBy,'');
b.hp=human.hp=0;
for(let i=0;i<150;i++){stepBots(s,inputs,1/30);tick(s,inputs,1/30);assert.equal(bots().length,0)}
assert.equal(human.hp,MAX_HP);assert(!human.dead);
addBots(s,6,30,'free');assert.equal(bots().length,6);assert(!s.players[a.id]&&!s.players[b.id]);
console.log('PASS no bot respawn, human respawn, manual resummon');
