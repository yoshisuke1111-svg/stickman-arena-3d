const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),WS=require('ws')
const proc=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'18093'}})
let clients=[],code='PARTY236',timeout=setTimeout(()=>{proc.kill();console.error('TIMEOUT');process.exit(1)},16000)
function wait(ws,f){return new Promise((resolve,reject)=>{let t=setTimeout(()=>{ws.off('message',on);reject(Error('message timeout'))},4000);function on(raw){let d=JSON.parse(raw);if(f(d)){clearTimeout(t);ws.off('message',on);resolve(d)}}ws.on('message',on)})}
function open(type,token=''){let ws=new WS('ws://127.0.0.1:18093/'+type+'/'+code+(token?'?token='+token:''));clients.push(ws);return ws}
function send(w,d){w.send(JSON.stringify(d))}
proc.stdout.once('data',async()=>{try{
let a=open('host'),A=await wait(a,d=>d.id);send(a,{join:{name:'A'}})
let peers=await Promise.all(Array.from({length:8},async(_,i)=>{let w=open('join'),data=await wait(w,d=>d.id);send(w,{join:{name:'P'+i}});return {w,data}}))
let all=await wait(a,d=>Object.keys(d.state?.players||{}).length===9);assert.equal(Object.keys(all.state.players).length,9)
let b=peers[0].w,B=peers[0].data
send(a,{admin:{rules:{pvp:0,destruction:0},gather:true,ids:[A.id,B.id],x:0,z:0}});await wait(b,d=>d.state?.rules.pvp===0)
send(b,{admin:{rules:{pvp:1}}});assert.equal((await wait(a,d=>d.state)).state.rules.pvp,0)
send(a,{chat:'hello 9'});assert.equal((await wait(b,d=>d.state?.chat?.at(-1)?.text==='hello 9')).state.chat.at(-1).from,'A')
send(a,{admin:{gather:true,ids:[B.id],x:900,z:900}});await wait(b,d=>d.state?.players[B.id].x>800)
send(a,{u:{mic:true,near:true}});send(b,{u:{near:false}});await wait(a,d=>d.state?.players[A.id].mic);send(a,{voice:'AAECAw=='});let near=false;let on=d=>{if(JSON.parse(d).voice)near=true};b.on('message',on);await new Promise(r=>setTimeout(r,250));b.off('message',on);assert(!near)
send(a,{u:{mic:true,near:false}});await wait(a,d=>d.state?.players[A.id].near===false);let v=wait(b,d=>d.voice);send(a,{voice:'AAECAw=='});assert.equal((await v).from,A.id)
b.close();await wait(a,d=>Object.keys(d.state?.players||{}).length===8);let w=open('resume',B.resume),R=await wait(w,d=>d.id);assert.equal(R.id,B.id);let state=await wait(w,d=>d.state?.players[B.id]);assert(state.state.players[B.id].x>800)
console.log('PASS: 9 concurrent clients, host-only rules, chat, proximity/global voice, warm resume with same player/position')
}catch(e){console.error(e);process.exitCode=1}finally{for(let w of clients)w.close();clearTimeout(timeout);proc.kill()}})
