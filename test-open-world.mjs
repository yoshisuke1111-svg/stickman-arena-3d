import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import WS from 'ws'
import {initial,player,spawn as respawn,attack,tick,terrain,building,block,breakAt} from './sim.mjs'

const sim=initial();sim.openWorld=true;sim.craterStep=4;let x=sim.players.x=player('x',{}),y=sim.players.y=player('y',{});respawn(x,0,0,sim);respawn(y,0,-10,sim);x.yaw=0;x.pitch=0;x.equipped='直線光線';attack(sim,x,'直線光線');assert.equal(y.hp,68);assert.equal(sim.beams.length,1);assert(sim.beams[0].ez<-8);x.cool=0;x.equipped='螺旋弾幕';attack(sim,x,'螺旋弾幕');assert.equal(sim.shots.length,3);for(let i=0;i<25;i++)tick(sim,{},1/30);assert(sim.shots.length>=9);console.log('PASS beam hit and sequential spiral pattern');
const port=18097,base='http://127.0.0.1:'+port,world='WORLD226',child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)}})
const clients=[],delay=ms=>new Promise(r=>setTimeout(r,ms));
function open(kind='world',resume=''){let w=new WS(base.replace('http','ws')+'/'+kind+'/'+world+(resume?'?token='+resume:'')),p={w,state:null,meta:null,send:x=>w.send(JSON.stringify(x))};clients.push(p);w.on('message',msg=>{let d=JSON.parse(msg);if(d.id)p.meta=d;if(d.state){p.state={...p.state,...d.state};if(d.state.fragments)p.state.debris=d.state.fragments}});return p}
async function until(f,ms=5000){let end=Date.now()+ms;while(Date.now()<end){let v=f();if(v)return v;await delay(25)}throw Error('wait timed out')}
async function post(path,body,token=''){let r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()}
try{
await new Promise((res,rej)=>{child.stdout.once('data',res);child.on('exit',()=>rej(Error('server ended')))});
let a=open(),b=open();let A=await until(()=>a.meta),B=await until(()=>b.meta);
a.send({join:{name:'A',preset:4}});b.send({join:{name:'B',preset:3}});
await until(()=>a.state?.players[B.id]&&b.state?.players[A.id]);assert(a.state.openWorld);assert.equal(a.state.craterStep,4);assert.equal(a.state.players[A.id].look.preset,4);
let h=await post('/api/connect',{type:'world',code:world}),H=h.events.find(e=>e.id);assert(H);
let hstate;let poll=async(messages=[])=>{let d=await post('/api/poll',{messages},h.token);for(let e of d.events)if(e.state)hstate={...hstate,...e.state};return hstate};
await poll([{join:{name:'HTTP',preset:7}}]);await until(()=>a.state?.players[H.id]);await poll();assert(hstate?.broken&&hstate?.craters);assert.equal(hstate.players[A.id].look.preset,4);
a.send({admin:{gather:true,ids:[A.id,B.id],x:0,z:0}});await until(()=>Math.abs(b.state?.players[B.id].x??99)<5);
a.send({equip:{weapon:'拳銃',power:'扇状弾幕'}});await until(()=>a.state.players[A.id].equipped==='扇状弾幕');
let pa=a.state.players[A.id],pb=a.state.players[B.id],yaw=Math.atan2(pb.x-pa.x,pa.z-pb.z);a.send({u:{yaw,pitch:0},attack:'拳銃'});await until(()=>b.state.players[B.id].hp<100);
assert.equal(a.state.players[B.id].hp,b.state.players[B.id].hp);
await delay(500);a.send({u:{yaw:0,pitch:0},attack:'扇状弾幕'});await until(()=>a.state.shots.some(x=>x.type==='扇状弾幕'));assert(a.state.shots.filter(x=>x.type==='扇状弾幕').length>=5);
a.send({admin:{gather:true,ids:[A.id],x:0,z:8}});await delay(1000);a.send({equip:{power:'斥力'},u:{yaw:0,pitch:1.1},attack:'斥力'});await until(()=>Object.keys(a.state.craters).length>0);await until(()=>Object.keys(b.state.craters).length>0&&b.state.debris?.length>0);
assert.deepEqual(a.state.craters,b.state.craters);await poll();assert.deepEqual(hstate.craters,b.state.craters);
let old=B.id;b.w.close();await until(()=>!a.state.players[B.id]);let resumed=open('resume',B.resume);let R=await until(()=>resumed.meta);assert.equal(R.id,old);await until(()=>resumed.state?.players[old]);assert(Object.keys(resumed.state.craters).length>0);
let more=await Promise.all(Array.from({length:6},async(_,i)=>{let x=open();let p=await until(()=>x.meta);x.send({join:{name:'P'+i,preset:i}});return x}));await until(()=>Object.keys(a.state.players).length===9);assert.equal(Object.keys(resumed.state.players).length,9);
await post('/api/leave',{},h.token);for(let x of clients)x.w.close();await delay(400);let next=open();let N=await until(()=>next.meta);next.send({join:{name:'new'}});await until(()=>next.state?.players[N.id]);assert(Object.keys(next.state.craters).length>0);
console.log('PASS OPEN WORLD: automatic shared join, mixed WebSocket/HTTP, 9 players, same preset, selected attack and bullet damage, projectile fan, synchronized crater and rubble, resume, empty world persistence');
}finally{for(let x of clients)x.w.close();child.kill()}
