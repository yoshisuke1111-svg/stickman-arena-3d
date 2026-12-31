import {tick,attack,player,spawn,initial,cube,powers} from './sim.mjs'
import assert from 'node:assert/strict'
let s=initial(),p=s.players.a=player('a',{}),q=s.players.b=player('b',{})
spawn(p,0,0);spawn(q,0,-1.26);attack(s,p,'殴る');assert.equal(q.hp,88)
for(let i=0;i<50;i++)tick(s,{},1/30)
assert(q.z<-10);let hp=q.hp;attack(s,p,'殴る');assert.equal(hp,q.hp)
s.taken={};p.bag={};q.bag={};let c=cube(0,0);spawn(p,c.x,c.z);spawn(q,c.x,c.z);tick(s,{},1/30);assert.equal(Object.values(p.bag)[0],5);assert.equal(Object.keys(q.bag).length,0)
for(let a of powers){p.cool=p.stun=0;p.bag={[a]:1};attack(s,p,a);assert(!p.bag[a]);tick(s,{},1/30)}
console.log('OK')
