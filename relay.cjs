const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto'),{WebSocketServer}=require('ws')
const server=http.createServer((req,res)=>{
const f={'/':'index.html','/main.js':'main.js','/cover.webp':'cover.webp'}[req.url]
if(typeof f!=='string'){res.writeHead(404);return res.end()}
res.setHeader('Content-Type',{'index.html':'text/html; charset=utf-8','main.js':'text/javascript','cover.webp':'image/webp'}[f])
if(f==='index.html')return res.end(fs.readFileSync('dist/index.html','utf8').replace('<script type=module','<script>window.localRelay=true</script><script type=module'))
res.end(fs.readFileSync('dist/'+f))})
let rooms=new Map(),ws=new WebSocketServer({server,maxPayload:524288})
ws.on('connection',(sock,req)=>{
let [,type,code]=req.url.split('/')
if(!/^[A-Z2-9]{8}$/.test(code)||!['host','join'].includes(type))return sock.close()
let r=rooms.get(code),id=crypto.randomUUID(),send=(c,a)=>{if(c.readyState===1&&c.bufferedAmount<5e5)c.send(JSON.stringify(a))}
if(type==='host'){if(r)return sock.close();r={host:sock,others:new Map()};rooms.set(code,r);send(sock,{id:'host'})
sock.on('message',data=>{for(let c of r.others.values())if(c.readyState===1&&c.bufferedAmount<5e5)c.send(data.toString())})
sock.on('close',()=>{rooms.delete(code);for(let c of r.others.values())c.close()})}
else{if(!r||r.others.size>=8)return sock.close();r.others.set(id,sock);send(sock,{id})
sock.on('message',data=>{if(data.length>4096)return;try{send(r.host,{id,data:JSON.parse(data)})}catch{}})
sock.on('close',()=>{r.others.delete(id);send(r.host,{id,left:true})})}})
server.listen(+process.env.PORT||8090,'0.0.0.0',()=>{console.log('http://localhost:'+server.address().port);try{for(let net of Object.values(os.networkInterfaces()).flat())if(net.family==='IPv4'&&!net.internal)console.log('同じWi-Fiから http://'+net.address+':'+server.address().port)}catch{}})
