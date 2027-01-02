const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),WS=require('ws');
const port=18447,server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)}}),sockets=[];
const timer=setTimeout(()=>{console.error('shared world timeout');server.kill();process.exit(1)},15000);
const wait=(ws,f)=>new Promise(resolve=>{function on(b){const d=JSON.parse(b);if(f(d)){ws.off('message',on);resolve(d)}}ws.on('message',on)});
async function player(name){const ws=new WS('ws://127.0.0.1:'+port+'/world/WORLD226');sockets.push(ws);const {id}=await wait(ws,d=>d.id);ws.send(JSON.stringify({join:{name}}));await wait(ws,d=>d.state?.players[id]);return {ws,id}}
server.stdout.once('data',async()=>{try{
 const {InputCadence}=await import('./visual-performance.mjs');
 const a=await player('A'),b=await player('B');let initial=(await wait(b.ws,d=>d.state?.players[a.id])).state;
 assert(initial.openWorld);assert(!Object.values(initial.players).some(p=>p.bot));
 const p0=initial.players[a.id],ctrl=new InputCadence();
 // One input remains effective on authoritative simulation without 30Hz resend.
 a.ws.send(ctrl.packet({x:0,z:-1,yaw:0,pitch:0},0));let moved=(await wait(b.ws,d=>d.state?.players[a.id]&&d.state.players[a.id].z<p0.z-1)).state.players[a.id];assert(moved.z<p0.z-1);
 a.ws.send(ctrl.packet({x:0,z:0,yaw:0,pitch:0,jump:true},300,true));
 let hop=(await wait(b.ws,d=>d.state?.players[a.id]?.y>moved.y+.4)).state.players[a.id];assert(hop.y>moved.y+.4);
 a.ws.send(ctrl.packet({x:0,z:0,yaw:0,pitch:0,jump:false},500,true));
 const admin=await fetch('http://127.0.0.1:'+port+'/world-admin');assert.equal(admin.status,200);
 console.log('PASS shared world, no initial BOTs, sparse movement, remote jump and admin page');
 }catch(e){console.error(e);process.exitCode=1}finally{clearTimeout(timer);for(const s of sockets)s.close();server.kill()}})
