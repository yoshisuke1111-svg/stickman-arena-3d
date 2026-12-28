import http from 'node:http';
import {timingSafeEqual,randomUUID} from 'node:crypto';
const key=process.env.ADMIN_KEY,origin='https://hand-tracking-lab.onrender.com';
if(!key||key.length<24)throw Error('Set ADMIN_KEY');
let state={hour:16,weather:'晴れ',season:'春',mist:12,speed:3.35,eye:160,x:0,z:12,objects:[]},rev=randomUUID();
const valid=s=>s&&[['hour',0,23],['mist',3,35],['speed',1,12],['eye',100,220],['x',-499,499],['z',-499,499]].every(([k,l,h])=>Number.isFinite(s[k])&&s[k]>=l&&s[k]<=h)&&['晴れ','雨','雪'].includes(s.weather)&&['春','夏','秋','冬'].includes(s.season)&&Array.isArray(s.objects)&&s.objects.length<=60&&s.objects.every(o=>o&&['民家','桜','灯籠'].includes(o.kind)&&[o.x,o.z].every(v=>Number.isFinite(v)&&Math.abs(v)<499)&&Math.abs(o.z)>6);
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','authorization,content-type');res.setHeader('Access-Control-Allow-Methods','GET,PUT,OPTIONS');
 const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
 if(req.method==='OPTIONS')return send(204,{});
 if(req.url==='/health')return send(200,{ok:true});
 if(req.url==='/world'&&req.method==='GET')return send(200,{state,rev});
 if(req.url!=='/admin')return send(404,{});
 const token=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+key);
 if(token.length!==expected.length||!timingSafeEqual(token,expected))return send(401,{});
 if(req.method==='GET')return send(200,{state,rev});
 if(req.method!=='PUT')return send(405,{});
 try{
 let data='';req.setEncoding('utf8');for await(const part of req){data+=part;if(data.length>12000)return send(413,{})}
 const input=JSON.parse(data);if(input.rev!==rev)return send(409,{});
 if(!valid(input.state))return send(400,{});
 const clean=Object.fromEntries(Object.keys(state).map(k=>[k,input.state[k]]));clean.objects=clean.objects.map(({kind,x,z})=>({kind,x,z}));
 state=clean;rev=randomUUID();send(200,{state,rev});
 }catch{send(400,{})}
}).listen(process.env.PORT||8080,'0.0.0.0');
