const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),WS=require('ws')
let process2=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'18091'}}),timer=setTimeout(()=>{process2.kill();console.error('timeout');process.exit(1)},10000)
function wait(ws,f){return new Promise(resolve=>{function on(b){let d=JSON.parse(b);if(f(d)){ws.off('message',on);resolve(d)}}ws.on('message',on)})}
function c(type){return new WS('ws://127.0.0.1:18091/'+type+'/TEST2326')}
process2.stdout.once('data',async()=>{try{
let a=c('host'),A=(await wait(a,d=>d.id)).id;a.send(JSON.stringify({join:{name:'A'}}))
let b=c('join'),B=(await wait(b,d=>d.id)).id;b.send(JSON.stringify({join:{name:'B'}}))
let both=await wait(a,d=>d.state?.players[B]);assert.equal(Object.keys(both.state.players).length,2);assert.equal(both.state.players[B].look.name,'B')
b.send(JSON.stringify({admin:{rules:{force:3}}}));let r=await wait(a,d=>d.state);assert.equal(r.state.rules.force,1)
a.send(JSON.stringify({admin:{gather:true,ids:[A,B],x:0,z:0,rules:{force:2}}}));await wait(b,d=>d.state?.rules.force===2)
let w=wait(b,d=>d.voice);a.send(JSON.stringify({u:{mic:true,near:false}}));await wait(a,d=>d.state?.players[A].mic);a.send(JSON.stringify({voice:'AAECAw=='}));assert.equal((await w).from,A)
a.close();assert((await wait(b,d=>d.promoted)).promoted);b.close();console.log('PASS: 2 clients, state sync, admin authorization, gather, voice relay, host migration')
}finally{clearTimeout(timer);process2.kill()}})
