export const powers=['衝撃波','引力','突進','瞬間移動','飛行','障壁','超強打','時間停止','重力波','回復']
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)
export function hash(i,j,k=0){let a=Math.sin(i*789.21+j*91.757+k*2.133)*43758.54;return a-Math.floor(a)}
export function building(i,j){let x=i*48+24,z=j*48+24,r=hash(i,j,1),h=r<.24?0:r<.66?6:12+Math.floor(hash(i,j,5)**3*94)*3;return {x,z,h,id:i+','+j,w:h>6?12:9}}
export function cube(i,j){return {x:i*48+hash(i,j,2)*7-3.5,z:j*48-5-hash(i,j,3)*32,y:1,id:i+','+j}}
export function block(s,x,z){let b=building(Math.floor(x/48),Math.floor(z/48));return b.h&&!s.broken[b.id]&&Math.abs(x-b.x)<b.w+.32&&Math.abs(z-b.z)<b.w+.32?b:null}
export function spawn(p,x=Math.floor(Math.random()*15-7)*48,z=Math.floor(Math.random()*15-7)*48){Object.assign(p,{x,z,y:0,vx:0,vy:0,vz:0,stun:0,freeze:0,fly:0,dead:0,hp:100,shield:0})}
export function player(id,look){let p={id,look,yaw:0,bag:{},act:'',cool:0,move:0};spawn(p);return p}
export function initial(){return {players:{},broken:{},taken:{},time:0,fx:[],rules:{gravity:24,force:1,speed:15,uses:5,delay:30,respawn:3,range:50,night:0}}}
export function breakAt(s,b){if(!b||s.broken[b.id])return;s.broken[b.id]=1;effect(s,b,'崩壊')}
function effect(s,p,type){s.fx.push({x:p.x,y:p.y||0,z:p.z,t:s.time,type});if(s.fx.length>24)s.fx.shift()}
function visible(s,p,q,d){for(let k=1;k<d;k+=2){let f=k/d,b=block(s,p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f);if(b&&b.h>p.y+(q.y-p.y)*f+.65)return false}return true}
export function attack(s,p,a){if(!p||p.cool>0||p.dead||p.freeze>0||p.stun>0)return
let special=powers.includes(a),[reach,v,up,damage]=({殴る:[1.4,19,8,12],蹴る:[1.8,28,10,16],投げ:[1.27,23,19,15],衝撃波:[65,158,58,34],引力:[120,-64,13,8],超強打:[5,280,134,45],重力波:[52,4,105,22],時間停止:[40,0,0,0],突進:[19,76,22,23]})[a]||[0,0,0,0]
if(special){if(!p.bag[a])return;if(--p.bag[a]<=0)delete p.bag[a]}else if(!reach)return
let dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw)
p.cool=special?.65:.36;p.act=a;p.anim=.33;effect(s,p,a)
if(a==='飛行')p.fly=14
if(a==='障壁')p.shield=8
if(a==='回復')p.hp=100
if(a==='瞬間移動'){for(let k=140;k>0;k-=2){let x=clamp(p.x+dx*k,-4999,4999),z=clamp(p.z+dz*k,-4999,4999);if(!block(s,x,z)){p.x=x;p.z=z;break}}}
if(!reach)return
for(let q of Object.values(s.players)){let d=dist(p,q);if(q===p||q.dead||d>reach||q.shield>0)continue
let nx=d?(q.x-p.x)/d:dx,nz=d?(q.z-p.z)/d:dz,radial=['引力','時間停止','重力波','衝撃波'].includes(a)
if(!radial&&nx*dx+nz*dz<.48||!visible(s,p,q,d))continue
if(a==='時間停止'){q.freeze=3;continue}
let f=(q.guard?.28:1)*s.rules.force*(p.move>18?1.3:1)
Object.assign(q,{vx:nx*v*f,vz:nz*v*f,vy:up*f,stun:q.guard?.15:.52,fly:0,hp:Math.max(0,q.hp-Math.round(damage*(q.guard?.25:1)))})
effect(s,q,'命中')}
if(a==='突進'){p.vx=dx*90;p.vz=dz*90;p.stun=.22}
for(let k=1;k<=Math.min(reach+.5,70);k+=1){let b=block(s,p.x+k*dx,p.z+k*dz);if(b&&p.y<b.h&&['超強打','衝撃波','突進','蹴る'].includes(a))breakAt(s,b)}
}
export function tick(s,inputs,dt){
s.time+=dt;s.fx=s.fx.filter(e=>e.t>s.time-.85)
for(let [k,t] of Object.entries(s.taken))if(t<=s.time)delete s.taken[k]
for(let p of Object.values(s.players)){
let u=inputs[p.id]||{}
if(p.dead){if(s.time>=p.dead)spawn(p);continue}
if(p.hp<=0){p.dead=s.time+s.rules.respawn;continue}
for(let k of ['cool','stun','freeze','fly','shield','anim'])p[k]=Math.max(0,(p[k]||0)-dt)
if(p.freeze>0)continue
let dx=clamp(+u.x||0,-1,1),dz=clamp(+u.z||0,-1,1),speed=u.fast?60:s.rules.speed
p.yaw=Number.isFinite(u.yaw)?u.yaw:0;p.guard=!!u.guard;p.near=!!u.near;p.mic=!!u.mic;p.pose=['座る','手を振る','寝る'].includes(u.pose)?u.pose:''
let ground=block(s,p.x,p.z)?.h||0,air=p.y>ground+.01
p.move=Math.min(1,Math.hypot(dx,dz))*speed
if(!p.stun){if(!air||p.fly){p.vx=dx*speed;p.vz=dz*speed}else if(u.recover){p.vx*=.92;p.vz*=.92;p.vy=Math.max(-15,p.vy)}
if(p.fly)p.vy=u.jump?26:u.guard?-26:0
else if(!air&&u.jump)p.vy=Math.sqrt(10*s.rules.gravity)
if(u.auto&&Object.values(s.players).some(q=>q!==p&&!q.dead&&dist(p,q)<1.4&&(q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw)>0))attack(s,p,'殴る')}
let steps=Math.ceil(Math.hypot(p.vx,p.vz)*dt/2)+1
for(let i=0;i<steps;i++){
let t=dt/steps,x=clamp(p.x+p.vx*t,-4999,4999),z=clamp(p.z+p.vz*t,-4999,4999),b=block(s,x,z)
if(b&&b.h>p.y+.01){if((p.stun||air)&&Math.hypot(p.vx,p.vz)>17){breakAt(s,b);p.vx*=.82;p.vz*=.82}else{x=p.x;z=p.z}}
p.x=x;p.z=z;let g=block(s,x,z)?.h||0
if(!p.fly)p.vy-=s.rules.gravity*t
p.y=Math.min(5000,p.y+p.vy*t)
if(p.y<=g){if(p.vy<-32){effect(s,p,'命中');p.hp=Math.max(0,p.hp-Math.floor(-p.vy/6));p.vy*=-.22;p.vx*=.55;p.vz*=.55;p.stun=.25}else p.vy=0;p.y=g}}
let c=cube(Math.round(p.x/48),Math.ceil(p.z/48))
if(!s.taken[c.id]&&dist(p,c)<2.1){let keys=Object.keys(p.bag),pool=keys.length>=3?keys:powers,a=pool[Math.floor(Math.random()*pool.length)];p.bag[a]=(p.bag[a]||0)+s.rules.uses;s.taken[c.id]=s.time+s.rules.delay;effect(s,p,'取得')}
}}
