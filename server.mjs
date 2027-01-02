import http from 'node:http'
import fs from 'node:fs'
import crypto from 'node:crypto'
import {EventEmitter} from 'node:events'
import {WebSocketServer} from 'ws'
import {MAX_MODEL,inspectModel} from './model-format.mjs'
import {MAX_HP,initial,player,spawn,attack,startCast,cancelCast,dropRubble,tick,block,clamp,dist,powers,weapons,terrain} from './sim.mjs'
import {addBots,editBots,removeBots,stepBots} from './bots.mjs'
const WORLD='WORLD226';const roomMap=new Map(),maxRooms=24,httpSessions=new Map();let lastSourceCheck=0,lastMessageError=0
const server=http.createServer((req,res)=>{
const path=new URL(req.url,'http://local').pathname
if(req.headers.origin==='https://nenmatsu-2026.onrender.com'){res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Vary','Origin')}
if(path==='/source/server.mjs'){res.writeHead(404);return res.end()}
if(path.startsWith('/source/')){let file=path.slice(8);if(['sim.mjs','render.js','avatar.js','main.js','voice.js','server.mjs','model-format.mjs','imported-avatar.js','battle-vfx.js','rubble.mjs','pose-rig.mjs','technique-motion.mjs','fracture.mjs','camera-motion.mjs','abilities.mjs','sfx.js','index.html'].includes(file)){res.setHeader('Content-Type','text/plain; charset=utf-8');return res.end(fs.readFileSync(file))}}
if(path==='/api/check-source'&&req.method==='POST'){if(Date.now()-lastSourceCheck<600){res.writeHead(429,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'少し待って再試行してください'}))}lastSourceCheck=Date.now();let buf=[],n=0;req.on('data',b=>{if((n+=b.length)>100000)req.destroy();else buf.push(b)});req.on('end',async()=>{res.setHeader('Content-Type','application/json');try{let {file,source}=JSON.parse(Buffer.concat(buf).toString());if(!['sim.mjs','render.js','avatar.js','main.js','voice.js','server.mjs','model-format.mjs','imported-avatar.js','battle-vfx.js','rubble.mjs','pose-rig.mjs','technique-motion.mjs','fracture.mjs','camera-motion.mjs','abilities.mjs','sfx.js','index.html'].includes(file)||typeof source!=='string')throw Error('invalid');if(file==='index.html')throw Error('HTMLはGitHubの差分で確認してください');let es=await import('esbuild');await es.transform(source,{loader:'js'});res.end(JSON.stringify({ok:true}))}catch(e){res.end(JSON.stringify({error:String(e.message).slice(0,180)}))}});return}

if(path==='/world-admin'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});return res.end(fs.readFileSync('world-admin.html'))}
if(path==='/api/world-admin')return worldAdmin(req,res);
if(path.startsWith('/api/avatar/'))return avatarApi(req,res,path);
if(path.startsWith('/api/'))return httpApi(req,res,path);
if(path==='/healthz'){res.writeHead(200);return res.end('ok')}
let f={'/':'index.html','/main.js':'main.js'}[path]
if(!f){res.writeHead(404);return res.end()}
res.setHeader('Content-Type',{'index.html':'text/html; charset=utf-8','main.js':'text/javascript','cover.webp':'image/webp'}[f]);res.setHeader('Cache-Control','no-cache')
if(f==='index.html')return res.end(fs.readFileSync('dist/index.html','utf8').replace('<script type=module','<script>window.onlineServer=true</script><script type=module'))
res.end(fs.readFileSync('dist/'+f))})
const ws=new WebSocketServer({server,maxPayload:256*1024});ws.on('error',e=>console.error('WebSocket server:',e.message))
const send=(c,data)=>{if(c.readyState===1&&c.bufferedAmount<262144)c.send(JSON.stringify(data))}
const defaults={name:'名無し',hair:'#242039',skin:'#ffcfb5',coat:'#d93b32',pants:'#27334e',trim:'#ffce67',eye:'#4a8baa',style:1,outfit:1,width:1,height:1,face:0,eyes:1,brow:1,hairLength:1,lower:0,shoe:0,body:0,accessory:0,preset:1}
const ranges={style:[0,19],outfit:[0,19],width:[.75,1.25],height:[.75,1.25],face:[0,9],eyes:[0,4],brow:[0,4],hairLength:[.5,1.7],lower:[0,5],shoe:[0,4],body:[0,9],accessory:[0,5],preset:[0,11]}
function appearance(a={}){let b={...defaults};for(let k of Object.keys(b)){let v=a[k];if(k==='name')b[k]=String(v||'名無し').slice(0,12);else if(ranges[k]&&Number.isFinite(v))b[k]=k==='preset'?Math.round(clamp(v,...ranges[k])):clamp(v,...ranges[k]);else if(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))b[k]=v}return b}
const ruleBounds={gravity:[2,100],force:[.1,3],speed:[2,28],uses:[1,99],delay:[1,600],respawn:[1,60],range:[2,500],night:[0,1],snow:[0,1],pvp:[0,1],destruction:[0,1],damage:[0,3],capacity:[1,powers.length]}
function rules(s,p){if(!p||typeof p!=='object')return;for(let [k,b] of Object.entries(ruleBounds))if(Number.isFinite(p[k]))s.rules[k]=['uses','delay','respawn','range','night','snow','pvp','destruction','capacity'].includes(k)?Math.round(clamp(p[k],...b)):clamp(p[k],...b)}
function input(d={}){let u={};for(let k of ['x','z','yaw','pitch'])u[k]=Number.isFinite(d[k])?clamp(d[k],k==='yaw'?-1e7:k==='pitch'?-1.25:-1,k==='yaw'?1e7:k==='pitch'?1.25:1):0;for(let k of ['fast','guard','jump','recover','near','mic','auto','follow','aim','counter','autoGuard','combo'])u[k]=!!d[k];u.pose=['座る','寝る','手を振る'].includes(d.pose)?d.pose:'';u.target=typeof d.target==='string'?d.target.slice(0,50):'';return u}
function switchBots(r,enabled){
 const s=r.s,bots=Object.values(s.players).filter(p=>p.bot);
 if(enabled===!!bots.length||Date.now()<(r.nextBotToggle||0))return;
 r.nextBotToggle=Date.now()+1200;
 if(enabled){
  if(r.botRoster?.length)for(const b of r.botRoster)addBots(s,1,b.difficulty,b.mode,appearance);
  else addBots(s,6,30,'free',appearance);
 }else{
  r.botRoster=bots.map(p=>({difficulty:p.bot.difficulty,mode:p.bot.mode}));
  const ids=new Set(bots.map(p=>p.id));
  removeBots(s,[...ids],r.inputs);
  for(const k of ['fields','shots','stops','volleys','storms','beams'])if(s[k])s[k]=s[k].filter(a=>!ids.has(a.owner));
 }
}
function admin(r,d){const s=r.s;if(d.rules)rules(s,d.rules);if(s.openWorld){if(d.botAdd)addBots(s,+d.botAdd.count,+d.botAdd.difficulty,d.botAdd.mode,appearance);if(d.botEdit&&Array.isArray(d.ids))editBots(s,d.ids.slice(0,15),d.botEdit.difficulty,d.botEdit.mode);if(d.botRemove&&Array.isArray(d.ids))removeBots(s,d.ids.slice(0,15),r.inputs)}
if(d.fix){s.collapseQueue=[];s.revision=(s.revision||0)+1;s.broken={};s.cuts={};s.taken={};s.cubeCycles={};s.stops=[];s.damage={};s.collapsed={};s.craters={};s.mounds={};s.debris=[];s.shots=[];s.fields=[];s.beams=[];s.volleys=[]}
if(d.load&&typeof d.load==='object'){if([2,6,12].includes(d.load.craterStep))s.craterStep=d.load.craterStep;s.collapseQueue=[];s.revision=(s.revision||0)+1;let entries=Object.entries(d.load.broken||{}).slice(0,20000).filter(([k,v])=>/^-?\d+,-?\d+(?::[\w,-]+)?$/.test(k)&&(v===1||/:blast,\d+$/.test(k)&&Array.isArray(v)&&v.length===3&&v.every(n=>Number.isInteger(n)&&(n|0)===n)));s.broken=Object.fromEntries(entries);s.cuts=Object.fromEntries(Object.entries(d.load.cuts||{}).slice(0,5500).filter(([k,p])=>/^-?\d+,-?\d+:(wallX|wallZ|slab),\d+,\d+,\d+$/.test(k)&&Array.isArray(p)&&p.length<=32&&p.every(q=>Array.isArray(q)&&q.length>=3&&q.length<=60&&q.every(v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=30)))));s.craters=Object.fromEntries(Object.entries(d.load.craters||{}).slice(0,6500).filter(([k,v])=>/^-?\d+,-?\d+$/.test(k)&&Number.isFinite(v)&&v>=0&&v<=500));s.mounds=Object.fromEntries(Object.entries(d.load.mounds||{}).slice(0,6000).filter(([k,v])=>/^-?\d+,-?\d+$/.test(k)&&Number.isFinite(v)&&v>=0&&v<=3));s.debris=(Array.isArray(d.load.debris)?d.load.debris:[]).slice(0,r.s.openWorld?600:480).filter(v=>v&&['x','y','z','size','rx','rz'].every(k=>Number.isFinite(v[k]))&&Math.abs(v.x)<=5000&&Math.abs(v.z)<=5000&&v.y>=-500&&v.y<=5000&&v.size>=.1&&v.size<=900).map(v=>({...v,id:s.nextObject++,vx:0,vy:0,vz:0,sleep:v.sleep?1:0,spinX:0,spinZ:0,sx:clamp(Number(v.sx)||v.size,.03,900),sy:clamp(Number(v.sy)||v.size,.03,900),sz:clamp(Number(v.sz)||v.size,.03,900),wood:!!v.wood,structure:v.structure&&/^-?\d+,-?\d+$/.test(v.structure.source)&&Number.isInteger(v.structure.from)&&Number.isInteger(v.structure.to)&&v.structure.from>=0&&v.structure.to>v.structure.from&&v.structure.to<=300?{source:v.structure.source,from:v.structure.from,to:v.structure.to}:null}));s.collapsed={};for(let k of Object.keys(s.broken))if(k.includes(':collapse,')){let [b,f]=k.split(':collapse,');s.collapsed[b]=Math.min(s.collapsed[b]??Infinity,+f)};rules(s,d.load.rules)}
if(Array.isArray(d.ids)){let i=0;for(let id of d.ids.slice(0,15)){let p=s.players[id];if(!p)continue
if(d.scatter){dropRubble(s,p);spawn(p)}else if(d.gather&&Number.isFinite(d.x)&&Number.isFinite(d.z)){let x=clamp(d.x+2*(i%3-1),-4999,4999),z=clamp(d.z+2*Math.floor(i/3),-4999,4999);dropRubble(s,p);spawn(p,x,z,s);p.y=Number.isFinite(d.y)?clamp(d.y,-500,5000):block(s,x,z)?.h??terrain(x,z,s);i++}
if(d.recover)p.hp=MAX_HP;if(d.clearBag)p.bag={};if(d.power&&powers.includes(d.power)&&(Object.keys(p.bag).length<s.rules.capacity||p.bag[d.power]))p.bag[d.power]=Math.min(99,(p.bag[d.power]||0)+s.rules.uses)}}}
// World administration is separate from player credentials. No key is shipped in the client.
function worldAdmin(req,res){
 const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))};
 const key=process.env.WORLD_ADMIN_KEY||'',provided=(req.headers.authorization||'').replace(/^Bearer /,'');
 if(key.length<24)return reply(503,{error:'管理者キーが設定されていません'});
 const hash=v=>crypto.createHash('sha256').update(v).digest();
 const direct=!!provided&&crypto.timingSafeEqual(hash(key),hash(provided));
 const ui=req.headers['x-ukb-admin']==='1'&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin');
 const ttl=30*86400,name='__Secure-ukbAdmin';
 const setSession=(value,seconds)=>res.setHeader('Set-Cookie',name+'='+value+'; Max-Age='+seconds+'; Path=/api/world-admin; HttpOnly; Secure; SameSite=Strict');
 const sign=value=>crypto.createHmac('sha256',key).update('world-admin-session:'+value).digest('base64url');
 const token=(req.headers.cookie||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(name+'='))?.slice(name.length+1)||'';
 const [expiry,nonce,signature]=token.split('.');
 const valid=ui&&!provided&&/^\d{13}\.[A-Za-z0-9_-]{32}\.[A-Za-z0-9_-]{43}$/.test(token)&&Number(expiry)>Date.now()&&crypto.timingSafeEqual(hash(signature),hash(sign(expiry+'.'+nonce)));
 if(ui&&req.method==='POST'&&req.url==='/api/world-admin?logout'){setSession('',0);return reply(200,{ok:true})}
 if(!direct&&!valid)return reply(401,{error:'管理者キーを入力してください'});
 if(direct&&ui&&req.method==='GET'){
  const value=(Date.now()+ttl*1000)+'.'+crypto.randomBytes(24).toString('base64url');
  setSession(value+'.'+sign(value),ttl);
 }
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'method'});
 let r=roomMap.get(WORLD);
 if(!r){const s=initial();s.openWorld=true;s.craterStep=2;r={s,inputs:{},clients:new Map(),dormant:new Map(),tokens:new Map(),models:new Map(),host:null,empty:0};roomMap.set(WORLD,r)}
 const s=r.s;
 const snapshot=()=>({version:4,craterStep:s.craterStep,broken:s.broken,cuts:s.cuts,craters:s.craters,mounds:s.mounds,debris:s.debris,rules:s.rules});
 const view=()=>({time:s.time,rules:s.rules,powers,players:Object.values(s.players).map(p=>({id:p.id,name:p.look.name,hp:p.hp,x:p.x,y:p.y,z:p.z,bag:p.bag,bot:p.bot||null})),rubble:s.debris.length,broken:Object.keys(s.broken).length});
 if(req.method==='GET')return reply(200,new URL(req.url,'http://local').searchParams.has('snapshot')?snapshot():view());
 let count=0,chunks=[];req.on('data',b=>{count+=b.length;if(count<=4*1024*1024)chunks.push(b)});req.on('end',()=>{try{
 if(count>4*1024*1024)return reply(413,{error:'保存ファイルが大きすぎます'});
 const d=JSON.parse(Buffer.concat(chunks).toString());if(!d||typeof d!=='object'||Array.isArray(d))return reply(400,{error:'無効な操作'});
 if(d.load&&(!d.load.rules||![2,6,12].includes(d.load.craterStep)||!d.load.broken||typeof d.load.broken!=='object'))return reply(400,{error:'保存ファイルが無効です'});
 admin(r,d);return reply(200,view());
 }catch(e){return reply(400,{error:'操作を反映できませんでした'})}});
}
function connectRoom(sock,req){
sock.on('error',()=>{try{sock.close()}catch{}});
let url=new URL(req.url,'http://local'),[,type,code]=url.pathname.split('/')
if(!/^[A-Z2-9]{8}$/.test(code)||!['host','join','resume','world'].includes(type))return sock.close(1008)
if(type==='world')code=WORLD;
let r=roomMap.get(code),id=crypto.randomUUID(),resume=crypto.randomBytes(24).toString('base64url')
if(type==='host'&&code===WORLD)return sock.close(1008);if(type==='host'||type==='world'&&!r){if(r||roomMap.size>=maxRooms)return sock.close(1008);r={s:initial(),inputs:{},clients:new Map(),dormant:new Map(),tokens:new Map(),models:new Map(),host:id,empty:0};r.s.openWorld=type==='world';if(r.s.openWorld)r.s.craterStep=2;roomMap.set(code,r)}
if(!r||r.clients.size>=9)return sock.close(1008);if(r.s.openWorld&&type==='join')return sock.close(1008)
if(type==='resume'){resume=url.searchParams.get('token')||'';id=r.tokens.get(resume);let old=r.dormant.get(id);if(!id||!old||old.until<Date.now()||r.clients.has(id))return sock.close(1008);r.s.players[id]=old.player;r.dormant.delete(id)}
else r.tokens.set(resume,id)
if(!r.clients.size){r.host=id;r.lastTick=performance.now()}r.empty=0;r.clients.set(id,sock);send(sock,{id,host:!r.s.openWorld&&id===r.host,resume});let count=0,bytes=0,last=Date.now(),explicit=false
sock.on('message',(raw,isBinary)=>{let now=Date.now();if(now-last>1000){last=now;count=bytes=0}if(++count>120||(bytes+=raw.length)>150000)return
try{let d=JSON.parse(raw);if(!d||typeof d!=='object')return;let p=r.s.players[id]
if(d.join){if(!p){p=r.s.players[id]=player(id,appearance(d.join));if(r.s.openWorld){let n=Object.values(r.s.players).filter(q=>!q.bot).length-1;spawn(p,(-3+n%3*3),(-3+Math.floor(n/3)*3),r.s);p.equipped='';p.weapon='拳銃';p.look.preset=Math.round(p.look.preset)}else if(id===r.host)rules(r.s,d.rules)}return}
if(!p)return
if(r.s.openWorld&&typeof d.botsEnabled==='boolean'){switchBots(r,d.botsEnabled);return}
if(d.leave){explicit=true;sock.close();return}
if(d.look){let model=p.look.model;p.look=appearance(d.look);if(model)p.look.model=model}
if(d.equip&&r.s.openWorld){if(weapons.includes(d.equip.weapon))p.weapon=d.equip.weapon}
if(d.removeModel&&p.look.model){r.models.delete(p.look.model);delete p.look.model}
if(d.u){r.inputs[id]=input(d.u);r.inputs[id].last=Date.now();p.mic=r.inputs[id].mic;p.near=r.inputs[id].near}
if(d.castCancel)cancelCast(p);if(typeof d.castStart==='string')startCast(r.s,p,d.castStart);
if(typeof d.attack==='string'){if(r.inputs[id]){p.yaw=r.inputs[id].yaw;p.pitch=r.inputs[id].pitch}attack(r.s,p,d.attack,r.inputs[id]?.target)}
if(d.admin&&!r.s.openWorld&&r.host===id)admin(r,d.admin)
if(typeof d.chat==='string'&&d.chat.trim()&&Date.now()-(p.lastChat||0)>500){p.lastChat=Date.now();let m={id:crypto.randomUUID(),from:p.look.name,text:d.chat.trim().slice(0,140)};r.s.chat.push(m);if(r.s.chat.length>30)r.s.chat.shift()}
if(typeof d.voice==='string'&&d.voice.length<=6000&&p.mic&&/^[A-Za-z0-9+/=]+$/.test(d.voice)){p.talk=Number.isFinite(d.level)?clamp(d.level,0,1):.3;for(let [k,c] of r.clients){if(k===id)continue;let q=r.s.players[k];if(!q)continue;let distance=dist(p,q);if(p.near||q.near){if(distance>=r.s.rules.range)continue}send(c,{voice:d.voice,from:id})}}
}catch(e){if(Date.now()-lastMessageError>3000){lastMessageError=Date.now();console.error('client message:',e.message)}}})
sock.on('close',()=>{if(r.clients.get(id)!==sock)return;r.clients.delete(id);let p=r.s.players[id];if(p)dropRubble(r.s,p);if(p&&!explicit){p.mic=false;p.talk=0;p.vx=p.vy=p.vz=0;p.dash=null;p.holding='';p.grabbedBy='';cancelCast(p);r.dormant.set(id,{player:p,until:Date.now()+90000})}else{r.tokens.delete(resume);if(p?.look.model)r.models.delete(p.look.model)}delete r.s.players[id];delete r.inputs[id];if(!r.clients.size){r.empty=Date.now();if(!r.s.openWorld&&explicit&&!r.dormant.size)roomMap.delete(code)}else if(id===r.host){r.host=r.clients.keys().next().value;if(!r.s.openWorld)send(r.clients.get(r.host),{promoted:true})}})

}
ws.on('connection',connectRoom)
// HTTP fallback for networks blocking WebSocket upgrades. Bearer tokens are random and scoped to a single room participant.
function avatarApi(req,res,path){
let origin=req.headers.origin;if(['https://nenmatsu-2026.onrender.com','https://nenmatsu-2026-online.onrender.com'].includes(origin)){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Allow-Methods','POST, GET, OPTIONS');res.setHeader('Vary','Origin')}
if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
let [,api,name,code,key]=path.split('/'),r=roomMap.get(code),token=(req.headers.authorization||'').replace(/^Bearer /,''),id=r?.tokens.get(token),p=id&&r?.s.players[id]
let fail=(status,error)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify({error}))}
if(!r||!p||!r.clients.has(id))return fail(401,'部屋の参加者のみ使えます')
if(req.method==='GET'&&key){let m=r.models.get(key);if(!m)return fail(404,'モデルがありません');res.writeHead(200,{'Content-Type':'model/gltf-binary','Cache-Control':'private, max-age=300'});return res.end(m)}
if(req.method!=='POST'||key)return fail(405,'method')
if(Date.now()-(p.modelUpload||0)<2500)return fail(429,'少し待ってから再試行してください');p.modelUpload=Date.now()
let n=0,chunks=[];req.on('data',c=>{n+=c.length;if(n<=MAX_MODEL)chunks.push(c)});req.on('end',()=>{try{if(n>MAX_MODEL)throw Error('1.5MB以内にしてください');let buf=Buffer.concat(chunks);inspectModel(buf);let total=0;for(let r of roomMap.values())for(let b of r.models.values())total+=b.length;let old=p.look.model?r.models.get(p.look.model):null;if(total-(old?.length||0)+buf.length>20*1024*1024)throw Error('無料サーバーのモデル容量上限です')
if(p.look.model)r.models.delete(p.look.model);let key=crypto.randomBytes(16).toString('hex');r.models.set(key,buf);p.look.model=key;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({key}))}catch(e){fail(400,String(e.message).slice(0,120))}})
}
function httpApi(req,res,path){
const origin=req.headers.origin
if(origin==='https://nenmatsu-2026.onrender.com'||origin==='https://nenmatsu-2026-online.onrender.com'){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Vary','Origin')}
res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
function reply(code,data){res.writeHead(code);res.end(JSON.stringify(data))}
if(req.method!=='POST')return reply(405,{error:'method'})
let n=0,buf=[];req.on('data',b=>{if((n+=b.length)>262144)req.destroy();else buf.push(b)})
req.on('end',()=>{try{
let d=JSON.parse(Buffer.concat(buf).toString()||'{}')
if(path==='/api/connect'){
if(httpSessions.size>=216||!['host','join','resume','world'].includes(d.type)||! /^[A-Z2-9]{8}$/.test(d.code))return reply(400,{error:'invalid room'})
let token=crypto.randomBytes(24).toString('base64url'),sock=new EventEmitter(),events=[],state=null,closed=false,fragmentFull=null,delta=new Map(),removed=new Set()
sock.readyState=1;sock.bufferedAmount=0;sock.send=raw=>{let v=JSON.parse(raw);if(v.state){
let {fragments,fragmentDelta,fragmentRemoved}=v.state;
if(fragments){fragmentFull=new Map(fragments.map(b=>[b[0],b]));delta.clear();removed.clear()}
for(let id of fragmentRemoved||[]){if(fragmentFull)fragmentFull.delete(id);else{delta.delete(id);removed.add(id)}}
for(let b of fragmentDelta||[]){if(fragmentFull)fragmentFull.set(b[0],b);else{removed.delete(b[0]);delta.set(b[0],b)}}
delete v.state.fragments;delete v.state.fragmentDelta;delete v.state.fragmentRemoved;
if(state?.state&&v.state.openWorld)v.state={...state.state,...v.state};state=v;
}else {events.push(v);if(events.length>50)events.shift()}}
sock.close=()=>{if(closed)return;closed=true;sock.readyState=3;sock.emit('close');httpSessions.delete(token)}
connectRoom(sock,{url:'/'+d.type+'/'+d.code+(d.type==='resume'?'?token='+encodeURIComponent(d.resume||''):'')})
if(closed)return reply(404,{error:'部屋が見つからないか満員です'})
let session={sock,t:Date.now(),take(){let a=events.splice(0);if(state){if(fragmentFull){state.state.fragments=[...fragmentFull.values()];fragmentFull=null}else{if(delta.size)state.state.fragmentDelta=[...delta.values()];if(removed.size)state.state.fragmentRemoved=[...removed]}delta.clear();removed.clear();a.push(state)}state=null;return a}};httpSessions.set(token,session)
return reply(200,{token,events:session.take()})
}
let token=(req.headers.authorization||'').replace(/^Bearer /,'');let session=httpSessions.get(token);if(!session)return reply(401,{error:'session ended'});session.t=Date.now()
if(path==='/api/leave'){session.sock.close();return reply(200,{events:[]})}
if(path!=='/api/poll')return reply(404,{error:'path'})
for(let a of (Array.isArray(d.messages)?d.messages:[]).slice(0,24))session.sock.emit('message',Buffer.from(JSON.stringify(a)),false)
reply(200,{events:session.take()})
}catch{reply(400,{error:'invalid JSON'})}})
}
setInterval(()=>{for(let s of httpSessions.values())if(Date.now()-s.t>20000)s.sock.close();for(let [code,r] of roomMap){for(let [id,d] of r.dormant)if(d.until<Date.now()){r.dormant.delete(id);if(d.player?.look.model)r.models.delete(d.player.look.model);for(let [k,v] of r.tokens)if(v===id)r.tokens.delete(k)}if(!r.s.openWorld&&!r.clients.size&&r.empty&&Date.now()-r.empty>90000)roomMap.delete(code)}},5000)
let seq=0;setInterval(()=>{for(let r of roomMap.values()){if(!r.clients.size){r.lastTick=performance.now();continue}const now=performance.now(),elapsed=Math.max(.001,(now-(r.lastTick||now-1000/30))/1000);r.lastTick=now;for(let [id,u] of Object.entries(r.inputs))if(Date.now()-u.last>2000)r.inputs[id]={yaw:u.yaw,pitch:u.pitch,near:u.near,mic:u.mic,last:Date.now()};if(r.s.openWorld)stepBots(r.s,r.inputs,Math.min(.085,elapsed));tick(r.s,r.inputs,Math.min(.085,elapsed),elapsed);if(seq%2===0){if(!r.s.openWorld){let packet=JSON.stringify({state:r.s});for(let c of r.clients.values())if(c.readyState===1&&c.bufferedAmount<262144)c.send(packet)}else{
const {broken,cuts,collapsed,craters,mounds,damage,debris,volleys,collapseQueue,storms,...dynamic}=r.s;let revision=r.s.revision||0,staticState={broken,cuts,collapsed,craters,mounds,staticRevision:revision};let num=v=>Math.round((v||0)*100)/100;
const fragmentTick=seq%4===0;let bits=null,signatures=null;
function getBits(){if(bits)return;bits=debris.filter(b=>!b.removed).map(b=>[b.id,num(b.x),num(b.y),num(b.z),num(b.size),num(b.rx),num(b.rz),+!!b.wood,num(b.sx||b.size),num(b.sy||b.size),num(b.sz||b.size),b.kind||0,b.structure||null,+!!b.sleep,b.outline||null,b.axis??null,+!!b.frozen]);signatures=new Map(bits.map(b=>[b[0],JSON.stringify(b)]))}
let compactShots=dynamic.shots.map(({hit,life,nextFracture,nextDig,...a})=>a),base={...dynamic,shots:compactShots};let basePacket;
for(let c of r.clients.values()){
 if(c.readyState!==1||c.bufferedAmount>=262144)continue;
 let full=c.worldRevision===undefined||c.worldRevision!==revision&&(!c.staticAt||now-c.staticAt>=180),sendFragment=full||fragmentTick||!c.fragmentState,state={...base,...(full?staticState:{})};
 if(sendFragment){getBits();if(!c.fragmentState||seq%300===0){state.fragments=bits}
 else{let changed=bits.filter(b=>c.fragmentState.get(b[0])!==signatures.get(b[0])),gone=[...c.fragmentState.keys()].filter(id=>!signatures.has(id));if(changed.length)state.fragmentDelta=changed;if(gone.length)state.fragmentRemoved=gone}
 c.fragmentState=signatures}
 c.send(!full&&!state.fragments&&!state.fragmentDelta&&!state.fragmentRemoved?(basePacket??=JSON.stringify({state:base})):JSON.stringify({state}));if(full){c.worldRevision=revision;c.staticAt=now}
}

}}}seq++},1000/30)
setInterval(()=>{for(let c of ws.clients){if(c.alive===false)c.terminate();else{c.alive=false;c.ping()}}},30000)
ws.on('connection',c=>{c.alive=true;c.on('pong',()=>c.alive=true)})
server.listen(+process.env.PORT||8090,'0.0.0.0',()=>console.log('ready '+server.address().port))

