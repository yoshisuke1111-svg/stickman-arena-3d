import assert from 'node:assert/strict';
import {initial,player,spawn,tick,attack,MAX_HP} from './sim.mjs';
import {cameraLead} from './camera-motion.mjs';
import {poseLimbs} from './pose-rig.mjs';
import * as T from 'three';
assert.equal(MAX_HP,200);
for(const move of ['殴る','蹴る','拳銃','連射銃','散弾銃','星弾','氷結','念動力','直線光線']){
 const s=initial();s.openWorld=true;s.rules.destruction=0;
 const p=s.players.a=player('a',{}),q=s.players.b=player('b',{});
 spawn(p,0,0,s);spawn(q,0,['殴る','蹴る'].includes(move)?-1.2:-5,s);
 p.weapon=move;p.bag[move]=1;attack(s,p,move);
 for(let i=0;i<12&&q.hp===MAX_HP;i++)tick(s,{},1/30);
 console.log(move,MAX_HP-q.hp,Math.round(Math.hypot(q.vx,q.vz)));
 assert(q.hp<MAX_HP&&Math.hypot(q.vx,q.vz)>35&&q.vy>0,move);
 spawn(q,0,0,s);assert.equal(q.hp,MAX_HP);
}
const p={vy:12,vz:-15,air:true};
assert(cameraLead(p,.035)>.03);assert.equal(cameraLead(p,.5),cameraLead(p,.2));assert.equal(cameraLead({...p,freeze:1},.05),0);
const root=new T.Group(),bones={};
for(const side of ['left','right']){
 let parent=root;
 for(const name of ['UpperArm','LowerArm','Hand']){
  const bone=new T.Bone();parent.add(bone);bone.position.set(name==='UpperArm'?(side==='left'?-.2:.2):0,name==='UpperArm'?1.4:-.28,0);
  bones[side+name]={bone,rest:bone.quaternion.clone()};parent=bone;
 }
}
const m={root,bones},q={poseDt:1/60};
for(const pitch of [0,1,-1,0]){
 poseLimbs(m,root,q,0,0,true,pitch);
 const w=bones.rightHand.bone.getWorldPosition(new T.Vector3()).sub(bones.rightUpperArm.bone.getWorldPosition(new T.Vector3()));
 assert(w.toArray().every(Number.isFinite));assert(w.length()<.561&&w.length()>.35);if(pitch)assert(w.y*pitch<-.18);
}
console.log('PASS movement lead, wrist tracking, respawn and launch speeds');
