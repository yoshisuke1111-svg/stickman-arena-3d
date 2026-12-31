import http from 'node:http'
import fs from 'node:fs'
import crypto from 'node:crypto'
import {WebSocketServer} from 'ws'
import {initial,player,spawn,attack,tick,block,clamp,dist,powers} from './sim.mjs'
const roomMap=new Map(),maxRooms=24
const server=http.createServer((req,res)=>{
const path=new URL(req.url,'http://local').pathname
if(path==='/healthz'){res.writeHead(200);return res.end('ok')}
let f={'/':'index.html','/main.js':'main.js','/cover.webp':'cover.webp'}[path]
if(!f){res.writeHead(404);return res.end()}
res.setHeader('Content-Type',{'index.html':'text/html; charset=utf-8','main.js':'text/javascript','cover.webp':'image/webp'}[f]);res.setHeader('Cache-Control','no-cache')
if(f==='index.html')return res.end(fs.readFileSync('dist/index.html','utf8').replace('<script type=module','<script>window.onlineServer=true</script><script type=module'))
res.end(fs.readFileSync('dist/'+f))})
const ws=new WebSocketServer({server,maxPayload:256*1024})
const send=(c,data)=>{if(c.readyState===1&&c.bufferedAmount<262144)c.send(JSON.stringify(data))}
const defaults={name:'名無し',hair:'#242039',skin:'#ffcfb5',coat:'#d93b32',pants:'#27334e',trim:'#ffce67',eye:'#4a8baa',style:1,outfit:1,width:1,height:1,face:0,eyes:1,brow:1,hairLength:1,lower:0,shoe:0,body:0,accessory:0}
const ranges={style:[0,19],outfit:[0,19],width:[.75,1.25],height:[.75,1.25],face:[0,9],eyes:[0,4],brow:[0,4],hairLength:[.5,1.7],lower:[0,5],shoe:[0,4],body:[0,9],accessory:[0,5]}
function appearance(a={}){let b={...defaults};for(let k of Object.keys(b)){let v=a[k];if(k==='name')b[k]=String(v||'名無し').slice(0,12);else if(ranges[k]&&Number.isFinite(v))b[k]=clamp(v,...ranges[k]);else if(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))b[k]=v}return b}
const ruleBounds={gravity:[2,100],force:[.1,3],speed:[2,60],uses:[1,99],delay:[1,600],respawn:[1,60],range:[2,500],night:[0,1]}
function rules(s,p){if(!p||typeof p!=='object')return;for(let [k,b] of Object.entries(ruleBounds))if(Number.isFinite(p[k]))s.rules[k]=clamp(p[k],...b)}
function input(d={}){let u={};for(let k of ['x','z','yaw'])u[k]=Number.isFinite(d[k])?clamp(d[k],k==='yaw'?-1e7:-1,k==='yaw'?1e7:1):0;for(let k of ['fast','guard','jump','recover','near','mic','auto','follow','aim','counter','autoGuard'])u[k]=!!d[k];u.pose=['座る','寝る','手を振る'].includes(d.pose)?d.pose:'';u.target=typeof d.target==='string'?d.target.slice(0,50):'';return u}
function admin(r,d){const s=r.s;if(d.rules)rules(s,d.rules)
if(d.fix){s.broken={};s.taken={};s.damage={};s.craters={}}
if(d.load&&typeof d.load==='object'){let entries=Object.entries(d.load.broken||{}).slice(0,20000).filter(([k,v])=>/^-?\d+,-?\d+(?::[\w,-]+)?$/.test(k)&&v===1);s.broken=Object.fromEntries(entries);rules(s,d.load.rules)}
if(Array.isArray(d.ids)){let i=0;for(let id of d.ids.slice(0,9)){let p=s.players[id];if(!p)continue
if(d.scatter)spawn(p);else if(d.gather&&Number.isFinite(d.x)&&Number.isFinite(d.z)){let x=clamp(d.x+2*(i%3-1),-4999,4999),z=clamp(d.z+2*Math.floor(i/3),-4999,4999);spawn(p,x,z);p.y=block(s,x,z)?.h||0;i++}
if(d.recover)p.hp=100;if(d.power&&powers.includes(d.power))p.bag[d.power]=(p.bag[d.power]||0)+5}}}
ws.on('connection',(sock,req)=>{
let [,type,code]=req.url.split('/')
if(!/^[A-Z2-9]{8}$/.test(code)||!['host','join'].includes(type))return sock.close(1008)
let r=roomMap.get(code),id=crypto.randomUUID()
if(type==='host'){if(r||roomMap.size>=maxRooms)return sock.close(1008);r={s:initial(),inputs:{},clients:new Map(),host:id};roomMap.set(code,r)}
if(!r||r.clients.size>=9)return sock.close(1008)
r.clients.set(id,sock);send(sock,{id,host:id===r.host});let count=0,bytes=0,last=Date.now()
sock.on('message',(raw,isBinary)=>{let now=Date.now();if(now-last>1000){last=now;count=bytes=0}if(++count>120||(bytes+=raw.length)>150000)return
try{let d=JSON.parse(raw);if(!d||typeof d!=='object')return;let p=r.s.players[id]
if(d.join){if(!p){p=r.s.players[id]=player(id,appearance(d.join));if(id===r.host)rules(r.s,d.rules)}return}
if(!p)return
if(d.look)p.look=appearance(d.look)
if(d.u)r.inputs[id]=input(d.u)
if(typeof d.attack==='string'){if(r.inputs[id])p.yaw=r.inputs[id].yaw;attack(r.s,p,d.attack)}
if(d.admin&&r.host===id)admin(r,d.admin)
if(typeof d.voice==='string'&&d.voice.length<=6000&&p.mic&&/^[A-Za-z0-9+/=]+$/.test(d.voice)){for(let [k,c] of r.clients){if(k===id)continue;let q=r.s.players[k];if(!q)continue;let distance=dist(p,q);if(p.near||q.near){if(distance>=r.s.rules.range)continue}send(c,{voice:d.voice,from:id})}}
}catch{}})
sock.on('close',()=>{r.clients.delete(id);delete r.s.players[id];delete r.inputs[id];if(!r.clients.size)roomMap.delete(code);else if(id===r.host){r.host=r.clients.keys().next().value;send(r.clients.get(r.host),{promoted:true})}})
})
let seq=0;setInterval(()=>{for(let r of roomMap.values()){tick(r.s,r.inputs,1/30);if(seq%2===0)for(let c of r.clients.values())send(c,{state:r.s})}seq++},1000/30)
setInterval(()=>{for(let c of ws.clients){if(c.alive===false)c.terminate();else{c.alive=false;c.ping()}}},30000)
ws.on('connection',c=>{c.alive=true;c.on('pong',()=>c.alive=true)})
server.listen(+process.env.PORT||8090,'0.0.0.0',()=>console.log('ready '+server.address().port))
