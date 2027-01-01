import assert from 'node:assert/strict';
import {CameraMotion,blastStrength} from './camera-motion.mjs';
import {stagePoint,stickVector,cameraDelta} from './touch-controls.mjs';
const p={id:'local',x:0,y:0,z:0,hp:100,vx:0,vy:0,vz:-16,yaw:0};
function run(hz){let c=new CameraMotion(),m,peak=0;
 for(let i=0;i<=hz*2;i++){m=c.update({...p,z:-16*i/hz},[],1/hz,0,i/hz,true,0,1,16);peak=Math.max(peak,Math.abs(m.y));}
 return {c,m,peak}
}
const a=run(30),b=run(120);
assert(a.peak>.02&&a.peak<.045);
assert(Math.abs(a.peak-b.peak)<.01);
assert(a.m.fov>5&&a.m.fov<6);
let c=new CameraMotion();c.update(p,[],1/60,0,0,true);
c.update({...p,y:1,vy:-8},[],1/60,0,1/60,true);
let landed=c.update(p,[],1/60,0,2/60,true);assert(landed.y<-.01);
const e={type:'流星着弾',x:0,y:0,z:0,range:30};
assert(blastStrength(e,p)>blastStrength({...e,z:60},p));assert.equal(blastStrength({...e,z:500},p),0);
assert(blastStrength(e,p)>blastStrength({...e,type:'着弾'},p));
let m=c.update(p,[{...e,t:.05,id:2}],1/60,0,.05,true,0,0);assert.equal(m.fov,0);assert.equal(m.roll,0);assert.notEqual(m.walk,undefined);
assert.equal(c.update({...p,dead:2},[],1/60,0,.06,true).fov,0);
assert.deepEqual(stagePoint(80,30,{left:10,top:5,right:210},false),{x:70,y:25});
assert.deepEqual(stagePoint(80,30,{left:10,top:5,right:210},true),{x:25,y:130});
assert.equal(stickVector(1,1,40).x,0);assert(Math.abs(Math.hypot(...Object.values(stickVector(80,80,40)).slice(0,2))-1)<1e-9);
assert.equal(cameraDelta(100,20,800,400,2).yaw,2*cameraDelta(100,20,800,400).yaw);
console.log('PASS motion: frame rate, landing, FOV, distance/strength, shake disabled, rotation, deadzone, sensitivity');
