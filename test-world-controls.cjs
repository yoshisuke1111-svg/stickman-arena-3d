const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),WS=require('ws');
const secret=require("node:crypto").randomBytes(32).toString("hex");
const port=18449,server=spawn(process.execPath,['server.mjs'],{env:{...process.env,WORLD_ADMIN_KEY:secret,PORT:String(port)}}),sockets=[];
const timer=setTimeout(()=>{console.error('shared world timeout');server.kill();process.exit(1)},15000);
const wait=(ws,f)=>new Promise(resolve=>{function on(b){const d=JSON.parse(b);if(f(d)){ws.off('message',on);resolve(d)}}ws.on('message',on)});
async function player(name){const ws=new WS('ws://127.0.0.1:'+port+'/world/WORLD226');sockets.push(ws);const {id}=await wait(ws,d=>d.id);ws.send(JSON.stringify({join:{name}}));await wait(ws,d=>d.state?.players[id]);return {ws,id}}
server.stdout.once('data',async()=>{try{
 const a=await player('A'),b=await player('B'),bots=d=>Object.values(d.state?.players||{}).filter(p=>p.bot).length;
 const first=await wait(b.ws,d=>d.state?.players[a.id]);
 assert.equal(bots(first),0);
 a.ws.send(JSON.stringify({botsEnabled:true}));
 await wait(b.ws,d=>bots(d)===6);
 await new Promise(r=>setTimeout(r,1300));
 a.ws.send(JSON.stringify({botsEnabled:false}));
 await wait(b.ws,d=>d.state?.players[a.id]&&bots(d)===0);
 const c=await player('C');await wait(c.ws,d=>d.state?.players[a.id]&&bots(d)===0);
 await new Promise(r=>setTimeout(r,1300));
 b.ws.send(JSON.stringify({botsEnabled:true}));
 await wait(a.ws,d=>bots(d)===6);
 const url='http://127.0.0.1:'+port+'/api/world-admin',headers={'X-UKB-Admin':'1'};
 assert.equal((await fetch(url,{headers})).status,401);
 const auth=await fetch(url,{headers:{...headers,Authorization:'Bearer '+secret}});
 assert.equal(auth.status,200);
 const set=auth.headers.get('set-cookie');assert(set.includes('HttpOnly')&&set.includes('Secure;')&&set.includes('SameSite=Strict')&&!set.includes(secret));
 const cookie=set.split(';')[0];
 assert.equal((await fetch(url,{headers:{cookie}})).status,401);
 assert.equal((await fetch(url,{headers:{...headers,cookie}})).status,200);
 const change=await fetch(url,{method:'POST',headers:{...headers,cookie},body:JSON.stringify({rules:{speed:17}})});
 assert.equal((await change.json()).rules.speed,17);
 const out=await fetch(url+'?logout',{method:'POST',headers:{...headers,cookie},body:'{}'});
 assert(out.headers.get('set-cookie').includes('Max-Age=0'));
 console.log('PASS shared BOT toggle, late join, admin cookie, authenticated settings and logout');
 }catch(e){console.error(e);process.exitCode=1}finally{clearTimeout(timer);for(const s of sockets)s.close();server.kill()}})
