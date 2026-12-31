import './test-destruction.mjs';
import {WebSocket} from 'ws';import assert from 'node:assert/strict';
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),base=process.env.TEST_BASE||'http://127.0.0.1:38123',code='WORLD226';
function merge(c,n){let d=c.fragments;if(n.fragments){d.clear();for(let row of n.fragments)d.set(row[0],row)}for(let id of n.fragmentRemoved||[])d.delete(id);for(let row of n.fragmentDelta||[])d.set(row[0],row);c.state={...c.state,...n}}
function sock(name){return new Promise((resolve,reject)=>{let w=new WebSocket(base.replace(/^http/,'ws')+'/world/'+code);let c={w,id:'',state:null,fragments:new Map()};w.on('error',reject);w.on('message',b=>{let d=JSON.parse(b);if(d.id){c.id=d.id;w.send(JSON.stringify({join:{name,preset:11}}))}if(d.state){merge(c,d.state);if(c.state.players[c.id])resolve(c)}});setTimeout(()=>reject(Error('timeout')),20000).unref()})}
let A=await sock('QA-A'),B=await sock('QA-B');
try{
 await sleep(500);assert(A.state.players[B.id]&&B.state.players[A.id]);assert(A.state.players[A.id].look.preset===11);
 let old=A.state.players[A.id].x;for(let i=0;i<15;i++){A.w.send(JSON.stringify({u:{x:1,yaw:0,z:0}}));await sleep(50)};assert(A.state.players[A.id].x>old+1);assert(Math.abs(A.state.players[A.id].x-B.state.players[A.id].x)<.7);
 A.w.send(JSON.stringify({u:{x:0,z:0,yaw:0},equip:{power:'円環弾幕',weapon:'拳銃'}}));A.w.send(JSON.stringify({attack:'円環弾幕'}));await sleep(200);assert(!A.state.shots.some(x=>x.type==='円環弾幕'));A.w.send(JSON.stringify({admin:{power:'円環弾幕',ids:[A.id]}}));await sleep(150);A.w.send(JSON.stringify({castStart:'円環弾幕'}));A.w.send(JSON.stringify({attack:'円環弾幕'}));await sleep(250);assert(A.state.shots.some(x=>x.owner===A.id&&x.type==='円環弾幕'));assert(B.state.shots.some(x=>x.owner===A.id&&x.type==='円環弾幕'));
 console.log('PASS two WS clients shared world, model selection, movement, projectiles');
 await sleep(1000);A.w.send(JSON.stringify({admin:{power:'衝撃波',ids:[A.id]}}));await sleep(150);A.w.send(JSON.stringify({attack:'衝撃波'}));await sleep(1600);
 assert(Object.keys(A.state.craters||{}).length&&Object.keys(B.state.mounds||{}).length);
 assert(A.fragments.size>5&&B.fragments.size>5);assert([...A.fragments.keys()].some(id=>B.fragments.has(id)));
 console.log('PASS two WS clients share crater, soil, rubble update deltas');
 const h=await fetch(base+'/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'world',code})});const data=await h.json();assert(h.ok&&data.token);
 const C={id:data.events[0].id,fragments:new Map(),state:null};const post=(path,messages=[])=>fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.token},body:JSON.stringify({messages})}).then(r=>r.json());
 for(let i=0;i<3;i++){let d=await post('poll',i===0?[{join:{name:'QA-HTTP'}}]:[]);for(let n of d.events)if(n.state)merge(C,n.state);await sleep(400)}
 assert(C.state.players[C.id]&&C.fragments.size>5);assert([...C.fragments.keys()].some(id=>A.fragments.has(id)));console.log('PASS HTTP fallback combines rubble snapshots and updates');
 await post('poll',[{leave:true}]).catch(()=>{});await post('leave').catch(()=>{});
}finally{for(let c of [A,B]){c.w.send(JSON.stringify({leave:true}));c.w.close()}}
