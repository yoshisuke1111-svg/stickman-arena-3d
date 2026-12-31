export const powers=['衝撃波','引力','突進','瞬間移動','飛行','障壁','超強打','時間停止','重力波','回復','斥力','合成弾','念動力','修復']
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)
export function hash(i,j,k=0){let a=Math.sin(i*789.21+j*91.757+k*2.133)*43758.54;return a-Math.floor(a)}
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export function zone(x,z){let r=Math.hypot(x,z);if(r<950||Math.hypot(x-2560,z+1100)<680||Math.hypot(x+2220,z-1900)<630)return 'city';if(Math.hypot((x+1100)*.8,z+1920)<610)return 'lake';if(r>2600)return 'mountain';return 'forest'}
function rawHeight(x,z){let r=Math.hypot(x,z),city=zone(x,z)==='city';let pit=Math.hypot(x+1248,z+768);if(pit<135)return -500*(1-smooth(48,135,pit));if(city)return 0
if(zone(x,z)==='lake')return -18*(1-smooth(440,610,Math.hypot((x+1100)*.8,z+1920)))
let ridge=Math.max(0,Math.sin(x/810)*Math.cos(z/1120))*.55+Math.max(0,Math.cos((x+z)/1150))*.45
return smooth(900,2000,r)*(12+Math.sin(x/174)*Math.cos(z/220)*8)+smooth(2600,4700,r)*ridge*1420}
export function terrain(x,z,s){let i=Math.floor(x/24),j=Math.floor(z/24),u=x/24-i,v=z/24-j,h=(a,b)=>rawHeight(a*24,b*24),height=(1-v)*((1-u)*h(i,j)+u*h(i+1,j))+v*((1-u)*h(i,j+1)+u*h(i+1,j+1))
if(s?.craters){let cr=s.craters[i+','+j];if(cr)height-=cr}
return Math.max(-500,height)}
export function building(i,j){let x=i*48+24,z=j*48+24,r=hash(i,j,1),base=terrain(x,z),city=zone(x,z)==='city',h=city&&Math.abs(base)<.01?(r<.24?0:r<.66?6:12+Math.floor(hash(i,j,5)**3*94)*3):0
if(Math.hypot(x+1248,z+768)<165)h=0
return {x,z,base,h,id:i+','+j,w:h>6?12:9}}
export function cube(i,j){let x=i*48+hash(i,j,2)*7-3.5,z=j*48-5-hash(i,j,3)*32;return {x,z,y:terrain(x,z)+1,id:i+','+j}}
export function brokenPiece(s,b,ix,iz,f){return !!(s.broken[b.id]||s.broken[b.id+':'+ix+','+iz+','+f]||s.broken[b.id+':collapse,'+f]||((s.collapsed?.[b.id]??Infinity)<=f))}
function piece(b,x,z,y){let n=4,step=b.w*2/n,ix=clamp(Math.floor((x-b.x+b.w)/step),0,n-1),iz=clamp(Math.floor((z-b.z+b.w)/step),0,n-1),f=clamp(Math.floor((y-b.base)/3),0,Math.ceil(b.h/3)-1);return {...b,ix,iz,f,key:b.id+':'+ix+','+iz+','+f,px:b.x-b.w+(ix+.5)*step,pz:b.z-b.w+(iz+.5)*step,py:b.base+f*3+1.5,step}}
export function block(s,x,z,y){let b=building(Math.floor(x/48),Math.floor(z/48));if(!b.h||s.broken[b.id]||Math.abs(x-b.x)>b.w+.27||Math.abs(z-b.z)>b.w+.27)return null
if(y===undefined)return b
if(y<b.base||y>=b.base+b.h)return null
let p=piece(b,x,z,y);if(brokenPiece(s,b,p.ix,p.iz,p.f))return null
// Ground-floor doorway; inside is walkable, supported by outer walls and floor slabs.
let edge=p.ix===0||p.iz===0||p.ix===3||p.iz===3,door=p.f===0&&((p.iz===0&&p.ix===1)||(p.iz===3&&p.ix===2))
return (edge&&!door)?p:null}
export function floorAt(s,x,z,y){let base=terrain(x,z,s),b=block(s,x,z);if(!b)return base
let f=Math.min(Math.ceil(b.h/3),Math.max(0,Math.floor((y-b.base+.05)/3)))
for(let k=f;k>0;k--){let p=piece(b,x,z,b.base+(k-1)*3+.5);if(!brokenPiece(s,b,p.ix,p.iz,k-1))return b.base+k*3}
return base}
export function spawn(p,x=Math.floor(Math.random()*39-19)*48,z=Math.floor(Math.random()*39-19)*48){Object.assign(p,{x,z,y:terrain(x,z),vx:0,vy:0,vz:0,stun:0,freeze:0,fly:0,dead:0,hp:100,shield:0,impact:0})}
export function player(id,look){let p={id,look,yaw:0,bag:{},act:'',cool:0,move:0};spawn(p);return p}
export function initial(){return {players:{},broken:{},damage:{},collapsed:{},craters:{},taken:{},time:0,fx:[],rules:{gravity:24,force:1,speed:15,uses:5,delay:30,respawn:3,range:50,night:0,snow:0}}}
export function breakAt(s,b,force=1){if(!b)return;if(!b.key)b=piece(b,b.x-b.w+.1,b.z-b.w+.1,b.base+.5)
if(brokenPiece(s,b,b.ix,b.iz,b.f))return;s.broken[b.key]=1;effect(s,{x:b.px,y:b.py,z:b.pz},'崩壊')
let gone=0;for(let [x,z] of [[0,0],[0,3],[3,0],[3,3]])if(brokenPiece(s,b,x,z,b.f))gone++
if(gone>=3&&!s.broken[b.id+':collapse,'+b.f]){s.broken[b.id+':collapse,'+b.f]=1;(s.collapsed??={})[b.id]=Math.min(s.collapsed[b.id]??Infinity,b.f);effect(s,{x:b.x,y:b.base+b.f*3,z:b.z},'建物崩落')}}
function effect(s,p,type){s.fx.push({x:p.x,y:p.y||0,z:p.z,t:s.time,type,yaw:p.yaw||0});if(s.fx.length>48)s.fx.shift()}
function visible(s,p,q,d){for(let k=.35;k<d;k+=1){let f=k/d,b=block(s,p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f,p.y+(q.y-p.y)*f+.8);if(b)return false}return true}
const attackData={殴る:[1.4,19,8,12],蹴る:[1.8,28,10,16],投げ:[1.27,23,19,15],衝撃波:[160,180,85,34],引力:[150,-72,12,8],斥力:[240,240,115,40],合成弾:[500,300,145,60],念動力:[100,75,60,20],超強打:[5,300,145,45],重力波:[90,8,115,22],時間停止:[65,0,0,0],突進:[25,100,24,23]}
export function attack(s,p,a){if(!p||p.cool>0||p.dead||p.freeze>0||p.stun>.08)return
let special=powers.includes(a),[reach,v,up,damage]=attackData[a]||[0,0,0,0]
if(special){if(!p.bag[a])return;if(--p.bag[a]<=0)delete p.bag[a]}else if(!reach)return
let dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw)
p.cool=special?.65:.36;p.act=a;p.anim=.33;effect(s,p,a)
if(a==='飛行')p.fly=35
if(a==='障壁')p.shield=8
if(a==='回復')p.hp=100
if(a==='修復'){for(let k of Object.keys(s.collapsed||{})){let [x,z]=k.split(',').map(Number);if(Math.hypot(x*48+24-p.x,z*48+24-p.z)<100)delete s.collapsed[k]}for(let k of Object.keys(s.broken)){let [x,z]=k.split(':')[0].split(',').map(Number);if(Math.hypot(x*48+24-p.x,z*48+24-p.z)<100)delete s.broken[k]}for(let k of Object.keys(s.craters||{})){let [x,z]=k.split(',').map(Number);if(Math.hypot(x*24-p.x,z*24-p.z)<100)delete s.craters[k]}}
if(a==='瞬間移動'){for(let k=500;k>0;k-=3){let x=clamp(p.x+dx*k,-4999,4999),z=clamp(p.z+dz*k,-4999,4999);if(!block(s,x,z,p.y+.8)){p.x=x;p.z=z;p.y=Math.max(terrain(x,z,s),p.y);break}}}
if(!reach)return
for(let q of Object.values(s.players)){let d=dist(p,q);if(q===p||q.dead||d>reach||q.shield>0)continue
let nx=d?(q.x-p.x)/d:dx,nz=d?(q.z-p.z)/d:dz,radial=['引力','時間停止','重力波','衝撃波','斥力','念動力'].includes(a)
if(!radial&&nx*dx+nz*dz<.48)continue
if(!special&&!visible(s,p,q,d))continue
if(a==='時間停止'){q.freeze=3;continue}
let f=(q.guard?.28:1)*s.rules.force*(p.move>18?1.3:1)
Object.assign(q,{vx:nx*v*f,vz:nz*v*f,vy:up*f,stun:q.guard?.15:Math.min(1.8,.38+Math.abs(v)*.004),impact:1,fly:0,hp:Math.max(0,q.hp-Math.round(damage*(q.guard?.25:1)))})
effect(s,q,'命中')}
if(a==='突進'){p.vx=dx*100;p.vz=dz*100;p.stun=.45}
if(['超強打','衝撃波','突進','合成弾','斥力','蹴る','殴る'].includes(a)){
let range=special?reach:reach+.3
for(let k=.5;k<=range;k+=special?3:.35){let spread=a==='合成弾'?6:a==='衝撃波'||a==='斥力'?Math.min(20,k*.14):.4;for(let t=-spread;t<=spread;t+=Math.max(.4,spread)){let x=p.x+k*dx+t*dz,z=p.z+k*dz-t*dx,b=block(s,x,z,p.y+.8);if(b)breakAt(s,b)}}
if(['超強打','衝撃波','合成弾','斥力'].includes(a)&&p.y-terrain(p.x,p.z,s)<4){let cx=Math.floor((p.x+dx*Math.min(80,reach))/24),cz=Math.floor((p.z+dz*Math.min(80,reach))/24),radius=a==='合成弾'?3:1;for(let x=-radius;x<=radius;x++)for(let z=-radius;z<=radius;z++){let d=Math.hypot(x,z);if(d<=radius)s.craters[(cx+x)+','+(cz+z)]=Math.min(500,(s.craters[(cx+x)+','+(cz+z)]||0)+Math.ceil((radius+1-d)*5))}}}
}
export function tick(s,inputs,dt){
s.time+=dt;s.fx=s.fx.filter(e=>e.t>s.time-1.1)
for(let [k,t] of Object.entries(s.taken))if(t<=s.time)delete s.taken[k]
for(let p of Object.values(s.players)){
let u=inputs[p.id]||{};p.talk=Math.max(0,(p.talk||0)-dt*2)
if(p.dead){if(s.time>=p.dead)spawn(p);continue}
if(p.hp<=0){p.dead=s.time+s.rules.respawn;continue}
for(let k of ['cool','stun','freeze','fly','shield','anim'])p[k]=Math.max(0,(p[k]||0)-dt)
if(p.freeze>0)continue
let dx=clamp(+u.x||0,-1,1),dz=clamp(+u.z||0,-1,1),speed=u.fast?60:s.rules.speed
p.yaw=Number.isFinite(u.yaw)?u.yaw:0;p.guard=!!u.guard;p.near=!!u.near;p.mic=!!u.mic;p.pose=['座る','手を振る','寝る'].includes(u.pose)?u.pose:''
let target=s.players[u.target]
if(target&&target!==p&&!target.dead){let x=target.x-p.x,z=target.z-p.z,d=Math.hypot(x,z);if(u.aim)p.yaw=Math.atan2(x,-z);if(u.follow&&d>1.1){dx=x/d;dz=z/d;speed=d>15?60:speed}if(u.autoGuard&&target.anim&&dist(p,target)<3)p.guard=true}
let ground=floorAt(s,p.x,p.z,p.y),air=p.y>ground+.06
p.move=Math.min(1,Math.hypot(dx,dz))*speed
if(!p.stun){if((!air&&!p.impact)||p.fly){p.vx=dx*speed;p.vz=dz*speed}else if(u.recover){p.vx*=.92;p.vz*=.92;p.vy=Math.max(-15,p.vy);p.impact=0}
if(p.fly)p.vy=u.jump?150:u.guard?-150:0
else if(!air&&u.jump){p.vy=Math.sqrt(10*s.rules.gravity);p.impact=0}
if(u.auto&&Object.values(s.players).some(q=>q!==p&&!q.dead&&dist(p,q)<1.4&&(q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw)>0))attack(s,p,'殴る')}
let steps=Math.min(70,Math.ceil(Math.hypot(p.vx,p.vz)*dt/.65)+1)
for(let i=0;i<steps;i++){
let t=dt/steps,x=clamp(p.x+p.vx*t,-4999,4999),z=clamp(p.z+p.vz*t,-4999,4999),b=block(s,x,z,p.y+.75),v=Math.hypot(p.vx,p.vz)
if(b){if((p.impact||p.stun||air)&&v>17){breakAt(s,b);p.vx*=.88;p.vz*=.88;p.hp=Math.max(1,p.hp-2)}else{x=p.x;z=p.z}}
let h=terrain(x,z,s);if(h>p.y+1.6&&!p.fly&&!air){x=p.x;z=p.z}
p.x=x;p.z=z;let old=p.y
if(!p.fly)p.vy-=s.rules.gravity*t
let next=clamp(p.y+p.vy*t,-500,5000),g=floorAt(s,x,z,old+.08)
if(next<=g){if(p.vy<-32){effect(s,p,'命中');p.hp=Math.max(1,p.hp-Math.floor(-p.vy/9));p.vy*=-.22;p.vx*=.66;p.vz*=.66;p.stun=.25}else{p.vy=0;if(p.impact){p.vx*=Math.pow(.2,t);p.vz*=Math.pow(.2,t);if(v<2)p.impact=0}}p.y=g}else p.y=next
}
let c=cube(Math.round(p.x/48),Math.ceil(p.z/48))
if(!s.taken[c.id]&&dist(p,c)<2.1){let keys=Object.keys(p.bag),pool=keys.length>=3?keys:powers,a=pool[Math.floor(Math.random()*pool.length)];p.bag[a]=(p.bag[a]||0)+s.rules.uses;s.taken[c.id]=s.time+s.rules.delay;effect(s,p,'取得')}
}}
