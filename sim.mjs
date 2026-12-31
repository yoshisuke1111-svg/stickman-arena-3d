import {stepRubble} from './rubble.mjs'
export const GRID=8;
export const powers=['衝撃波','引力','突進','瞬間移動','飛行','障壁','超強打','時間停止','重力波','回復','斥力','合成弾','念動力','修復','星弾','扇状弾幕','螺旋弾幕','直線光線','追尾弾','円環弾幕','星雨','氷結','時空斬撃','転位','浮遊結界','稲妻']
export const weapons=['拳銃','連射銃','散弾銃']
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)
export function hash(i,j,k=0){let a=Math.sin(i*789.21+j*91.757+k*2.133)*43758.54;return a-Math.floor(a)}
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export function zone(x,z){let r=Math.hypot(x,z);if(r<950||Math.hypot(x-2560,z+1100)<680||Math.hypot(x+2220,z-1900)<630)return 'city';if(Math.hypot((x+1100)*.8,z+1920)<610)return 'lake';if(r>2600)return 'mountain';return 'forest'}
function rawHeight(x,z){let r=Math.hypot(x,z),city=zone(x,z)==='city';let pit=Math.hypot(x+1248,z+768);if(pit<135)return -500*(1-smooth(48,135,pit));if(city)return 0
if(zone(x,z)==='lake')return -18*(1-smooth(440,610,Math.hypot((x+1100)*.8,z+1920)))
let ridge=Math.max(0,Math.sin(x/810)*Math.cos(z/1120))*.55+Math.max(0,Math.cos((x+z)/1150))*.45
return smooth(900,2000,r)*(12+Math.sin(x/174)*Math.cos(z/220)*8)+smooth(2600,4700,r)*ridge*1420}
export function terrain(x,z,s){let i=Math.floor(x/24),j=Math.floor(z/24),u=x/24-i,v=z/24-j,h=(a,b)=>rawHeight(a*24,b*24),height=(1-v)*((1-u)*h(i,j)+u*h(i+1,j))+v*((1-u)*h(i,j+1)+u*h(i+1,j+1))
if(s?.craters){let step=s.craterStep||24,ci=Math.floor(x/step),cj=Math.floor(z/step),cu=x/step-ci,cv=z/step-cj,c=(a,b)=>s.craters[a+','+b]||0;height-=(1-cv)*((1-cu)*c(ci,cj)+cu*c(ci+1,cj))+cv*((1-cu)*c(ci,cj+1)+cu*c(ci+1,cj+1))}
return Math.max(-500,height)}
export const caveRooms=[{x:-1248,z:-768,w:46,d:46,h:22},{x:-1248,z:-1040,w:12,d:228,h:14},{x:-1248,z:-1240,w:56,d:63,h:26},{x:-1460,z:-768,w:184,d:12,h:14},{x:-1660,z:-768,w:62,d:55,h:24},{x:-1248,z:-515,w:12,d:214,h:14},{x:-1248,z:-342,w:45,d:55,h:22}]
export function caveAt(x,z){return caveRooms.find(r=>Math.abs(x-r.x)<r.w&&Math.abs(z-r.z)<r.d)}
function walkTerrain(x,z,s,y){return y< -450&&caveAt(x,z)?-500:terrain(x,z,s)}
export function building(i,j){let x=i*48+24,z=j*48+24,r=hash(i,j,1),base=terrain(x,z),city=zone(x,z)==='city',h=city&&Math.abs(base)<.01?(r<.24?0:r<.66?6:12+Math.floor(hash(i,j,5)**3*94)*3):0
if(Math.hypot(x+1248,z+768)<165)h=0
return {x,z,base,h,id:i+','+j,w:h>6?10+hash(i,j,7)*6:7+hash(i,j,8)*5,kind:h<=6?'house':h<50?'block':'tower'}}
export function tree(i,j,k){let b=building(i,j),biome=zone(b.x,b.z);if(b.h||biome==='lake'||k>=(biome==='city'?4:7))return null
let x=b.x+hash(i,j,k)*34-17,z=b.z+hash(i,j,k+15)*34-17,y=terrain(x,z),h=6+hash(i,j,k)*12;if(y>700||y< -35)return null
return {x,z,y,h,id:i+','+j+':tree,'+k,r:.37+h*.022}}
export function treeAt(s,x,z,y){let i=Math.floor(x/48),j=Math.floor(z/48);for(let k=0;k<7;k++){let t=tree(i,j,k);if(t&&!s.broken[t.id]&&y>=t.y-.3&&y<t.y+t.h&&Math.hypot(x-t.x,z-t.z)<t.r+.25)return t}return null}
export function cube(i,j){let x=i*48+hash(i,j,2)*7-3.5,z=j*48-5-hash(i,j,3)*32;return {x,z,y:terrain(x,z)+1,id:i+','+j}}
// Independent components: facade segments and horizontal slabs never vanish together unless support fails.
export function brokenPiece(s,b,ix,iz,f,kind='slab'){
 return !!(s.broken[b.id]||s.broken[b.id+':'+kind+','+ix+','+iz+','+f]||s.broken[b.id+':'+ix+','+iz+','+f]||s.broken[b.id+':collapse,'+f]||((s.collapsed?.[b.id]??Infinity)<=f))
}
function piece(b,x,z,y,kind='slab'){
 let n=GRID,step=b.w*2/n,ix=clamp(Math.floor((x-b.x+b.w)/step),0,n-1),iz=clamp(Math.floor((z-b.z+b.w)/step),0,n-1),f=clamp(Math.floor((y-b.base)/3),0,Math.ceil(b.h/3)-1);
 let px=b.x-b.w+(ix+.5)*step,pz=b.z-b.w+(iz+.5)*step,py=b.base+f*3+(kind==='slab'?2.94:1.5);
 if(kind==='wallX')px=b.x+(ix===0?-1:1)*(b.w-.22);
 if(kind==='wallZ')pz=b.z+(iz===0?-1:1)*(b.w-.22);
 return {...b,kind,ix,iz,f,key:b.id+':'+kind+','+ix+','+iz+','+f,px,pz,py,step}
}
export function block(s,x,z,y){
 let b=building(Math.floor(x/48),Math.floor(z/48));if(!b.h||s.broken[b.id]||Math.abs(x-b.x)>b.w+.27||Math.abs(z-b.z)>b.w+.27)return null;
 if(y===undefined)return b;if(y<b.base||y>=b.base+b.h)return null;
 let wallX=Math.abs(x-b.x)>b.w-.65,wallZ=Math.abs(z-b.z)>b.w-.65;
 if(wallX){let p=piece(b,x,z,y,'wallX');if(!brokenPiece(s,b,p.ix,p.iz,p.f,p.kind))return p}
 if(wallZ){let p=piece(b,x,z,y,'wallZ'),door=p.f===0&&((p.iz===0&&p.ix===2)||(p.iz===GRID-1&&p.ix===GRID-3));if(!door&&!brokenPiece(s,b,p.ix,p.iz,p.f,p.kind))return p}
 let slab=piece(b,x,z,y);if(y>slab.py-.17&&y<=slab.py+.12&&!brokenPiece(s,b,slab.ix,slab.iz,slab.f,'slab'))return slab;
 return null
}
export function floorAt(s,x,z,y){let base=walkTerrain(x,z,s,y),b=block(s,x,z);if(!b)return base
let f=Math.min(Math.ceil(b.h/3),Math.max(0,Math.floor((y-b.base+.05)/3)))
for(let k=f;k>0;k--){let p=piece(b,x,z,b.base+(k-1)*3+.5);if(!brokenPiece(s,b,p.ix,p.iz,k-1))return b.base+k*3}
return base}
export function spawn(p,x=Math.floor(Math.random()*39-19)*48,z=Math.floor(Math.random()*39-19)*48,s=null){Object.assign(p,{x,z,y:terrain(x,z,s),vx:0,vy:0,vz:0,stun:0,freeze:0,fly:0,dead:0,hp:100,shield:0,impact:0,grabbedBy:'',holding:'',holdUntil:0,combo:0,anim:0,healAt:0,skillTimers:{}})}
export function player(id,look){let p={id,look,yaw:0,bag:{},act:'',cool:0,move:0};spawn(p);return p}
export function initial(){return {players:{},broken:{},damage:{},collapsed:{},craters:{},taken:{},time:0,fx:[],debris:[],shots:[],fields:[],beams:[],volleys:[],nextObject:1,revision:0,chat:[],collapseQueue:[],storms:[],rules:{gravity:9.81,force:1,speed:4.8,uses:5,delay:30,respawn:3,range:50,night:0,snow:0,pvp:1,destruction:1,damage:1,capacity:3}}}
// Wall/slab fragments retain their material and aspect ratio; no full-size cubes.
function fragment(s,x,y,z,size,vx=0,vy=0,vz=0,wood=false,shape=null,kind=0){
 s.debris??=[];if(s.debris.length>=480){let i=s.debris.findIndex(d=>d.sleep);if(i<0)return;s.debris.splice(i,1)}
 let n=s.nextObject=(s.nextObject||0)+1,dim=shape||[size*(.7+hash(n,11)*.5),size*(.45+hash(n,12)*.5),size*(.6+hash(n,13)*.5)];
 s.debris.push({id:n,x,y,z,vx,vy,vz,size:Math.max(...dim),sx:dim[0],sy:dim[1],sz:dim[2],wood,kind,rx:hash(n,1)*2,rz:hash(n,2)*2,spinX:hash(n,3)*3-1.5,spinZ:hash(n,4)*3-1.5,sleep:0});
}
function breakTree(s,t,vx=0,vz=0){
 if(!t||!s.rules.destruction||s.broken[t.id])return;s.broken[t.id]=1;s.revision++;
 effect(s,{x:t.x,y:t.y+t.h*.4,z:t.z},'木の倒壊');
 let len=t.h*.29;for(let i=0;i<3;i++)fragment(s,t.x,t.y+len*(i+.5),t.z,len,vx*.55,1,vz*.55,true,[t.r*1.8,len,t.r*1.8])
}
function cellRubble(s,b,force,origin){
 let edge=b.kind==='wallX'||b.kind==='wallZ',axisX=b.kind==='wallX',sign=force<0?-1:1,energy=Math.min(14,Math.abs(force)*2.5);
 let px=b.px,pz=b.pz,py=b.py;
 let ax=origin?px-origin.x:hash(b.ix,b.f,1)-.5,az=origin?pz-origin.z:hash(b.iz,b.f,2)-.5,ay=origin?py-origin.y:0,n=Math.hypot(ax,ay,az)||1;
 for(let j=0;j<3;j++){
  let w=.18+hash(b.ix,j,b.f)*.5,h=.16+hash(b.iz,j,b.f+1)*.48,d=.15+hash(b.f,j,b.ix)*.42;
  let shape=edge?(axisX?[.16,h,w]:[w,h,.16]):[w,.13,d];
  fragment(s,px+(hash(j,b.ix,4)-.5)*.6,py+(hash(j,b.f,5)-.5)*1.9,pz+(hash(j,b.iz,6)-.5)*.6,w,ax/n*energy*sign+(hash(j,b.f)-.5)*1.5,ay/n*energy*sign+.4,az/n*energy*sign+(hash(j,b.ix)-.5)*1.5,false,shape)
 }
}
export function breakAt(s,b,force=1,origin=null){
 if(!b||!s.rules.destruction||Object.keys(s.broken).length>14000)return;
 if(!b.key)b=piece(b,b.x-b.w+.1,b.z-b.w+.1,b.base+.5);
 if(brokenPiece(s,b,b.ix,b.iz,b.f,b.kind))return;
 s.broken[b.key]=1;s.revision++;cellRubble(s,b,force,origin);
 if(s.fx.length<40)effect(s,{x:b.px,y:b.py,z:b.pz},'崩壊');
 // Bearing perimeter columns are independent. Loss of a majority of supports
 // schedules the next floors; lateral damage does not erase an entire tower.
 let gone=0,total=0;for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++){
 if(ix===0||ix===GRID-1){total++;if(brokenPiece(s,b,ix,iz,b.f,'wallX'))gone++}
 if(iz===0||iz===GRID-1){total++;if(brokenPiece(s,b,ix,iz,b.f,'wallZ'))gone++}
 }
 if(gone/total>.56&&!s.collapseQueue.some(q=>q.id===b.id)){
  s.collapseQueue.push({id:b.id,f:b.f,at:s.time+.14});effect(s,{x:b.x,y:b.base+b.f*3,z:b.z},'建物崩落')
 }
}
function advanceCollapse(s){
 for(let q of s.collapseQueue||[]){if(q.at>s.time)continue;let [i,j]=q.id.split(',').map(Number),b=building(i,j);
  if(q.f>=Math.ceil(b.h/3)){q.done=true;continue}
  for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++){
   let step=b.w*2/GRID,px=b.x-b.w+(ix+.5)*step,pz=b.z-b.w+(iz+.5)*step,py=b.base+q.f*3+1.5;
   let slab=piece(b,px,pz,py);if(!brokenPiece(s,b,ix,iz,q.f,'slab')&&(ix+iz)%3===0)fragment(s,slab.px,slab.py,slab.pz,step*.65,0,-1,0,false,[step*.55,.23,step*.45]);
   for(let [use,kind] of [[true,'slab'],[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']])if(use){let part=piece(b,px,pz,py,kind);if(!brokenPiece(s,b,ix,iz,q.f,kind)){s.broken[part.key]=1;if(kind!=='slab'&&(ix+iz)%2===0)fragment(s,part.px,part.py,part.pz,.65,0,-1,0,false,kind==='wallX'?[.18,.65,.5]:[.5,.65,.18]);}}
   
  }
  s.revision++;q.f++;q.at=s.time+.12;
 }
 s.collapseQueue=(s.collapseQueue||[]).filter(q=>!q.done)
}
function effect(s,p,type){s.fx.push({x:p.x,y:p.y||0,z:p.z,t:s.time,type,yaw:p.yaw||0});if(s.fx.length>48)s.fx.shift()}
function visible(s,p,q,d){for(let k=.35;k<d;k+=1){let f=k/d,b=block(s,p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f,p.y+(q.y-p.y)*f+.8);if(b)return false}return true}
const attackData={殴る:[1.65,18,7,12],蹴る:[2.15,32,14,16],投げ:[1.8,40,24,18],衝撃波:[30,24,5,22],引力:[30,-28,6,8],斥力:[90,32,7,25],合成弾:[240,50,10,55],念動力:[25,14,4,20],超強打:[4,35,8,45],重力波:[35,8,12,22],時間停止:[30,0,0,0],突進:[12,20,4,23],星弾:[95,12,4,11],扇状弾幕:[75,9,3,7],螺旋弾幕:[95,10,4,8],直線光線:[180,26,12,32],拳銃:[120,3,1,15],連射銃:[130,2,1,8],散弾銃:[38,5,2,7],追尾弾:[75,6,2,12],円環弾幕:[60,5,2,8],星雨:[65,7,3,9],氷結:[28,0,0,8],時空斬撃:[45,18,4,32],転位:[75,0,0,0],浮遊結界:[18,0,0,0],稲妻:[85,13,2,30]}
function release(s,p,q){if(q)q.grabbedBy='';p.holding='';p.holdUntil=0}
function shove(s,p,q,v,up,damage,dx,dz){if(!q||q.dead||q.shield>0||!s.rules.pvp)return;q.healAt=s.time+9
let f=(q.guard?.28:1)*s.rules.force*(p.move>18?1.25:1),d=Math.hypot(dx,dz)||1
if(q.grabbedBy){let h=s.players[q.grabbedBy];if(h)release(s,h,q);else q.grabbedBy=''}
if(q.holding)release(s,q,s.players[q.holding])
Object.assign(q,{vx:dx/d*clamp(v*f,-75,75),vz:dz/d*clamp(v*f,-75,75),vy:clamp(up*f,-35,35),stun:q.guard?.15:Math.min(2.1,.34+Math.abs(v)*.005),impact:1,fly:0,hp:Math.max(0,q.hp-Math.round(damage*(q.guard?.25:1)*s.rules.damage))});effect(s,q,'命中')
}
function crater(s,x,z,r,depth){
 if(!s.rules.destruction||Object.keys(s.craters).length>6500)return;
 let step=s.craterStep||2,radius=r*4+2,cx=Math.round(x/step),cz=Math.round(z/step),n=Math.ceil(radius/step);
 depth=Math.min(depth,18);
 for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){let d=Math.hypot((cx+i)*step-x,(cz+j)*step-z)/radius;if(d>=1)continue;let key=(cx+i)+','+(cz+j);if(!s.craters[key]&&Object.keys(s.craters).length>=6500)continue;s.craters[key]=Math.min(35,(s.craters[key]||0)+depth*(1-d*d)**2)}
 s.revision++;for(let d of s.debris)if(Math.hypot(d.x-x,d.z-z)<radius+1){d.sleep=0;d.quiet=0}
 for(let k=0;k<Math.min(18,Math.ceil(depth*2));k++){let a=hash(k,cx,cz)*Math.PI*2,rad=hash(k,cz,cx)*radius,xx=x+Math.cos(a)*rad,zz=z+Math.sin(a)*rad;fragment(s,xx,terrain(xx,zz,s)+.35,zz,.18+hash(k,cx+1,cz)*.5,Math.cos(a)*5,2+depth*.2,Math.sin(a)*5,false,null,2)}
}
function fractureVolume(s,x,y,z,radius,force,limit=40){
 if(!s.rules.destruction)return;let candidates=[],trees=[];
 for(let i=Math.floor((x-radius)/48);i<=Math.floor((x+radius)/48);i++)for(let j=Math.floor((z-radius)/48);j<=Math.floor((z+radius)/48);j++){
 let b=building(i,j);if(b.h){let lo=Math.max(0,Math.floor((y-radius-b.base)/3)),hi=Math.min(Math.ceil(b.h/3)-1,Math.floor((y+radius-b.base)/3));
 for(let f=lo;f<=hi;f++)for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++){
 let step=b.w*2/GRID,px=b.x-b.w+(ix+.5)*step,pz=b.z-b.w+(iz+.5)*step,py=b.base+f*3+1.5;
 for(let [use,kind] of [[true,'slab'],[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']])if(use&&!brokenPiece(s,b,ix,iz,f,kind)){
 let part=piece(b,px,pz,py,kind),d=Math.hypot(part.px-x,part.py-y,part.pz-z);if(d<=radius+step*.25)candidates.push({d,b:part})
 }
 }
 }else for(let k=0;k<7;k++){let t=tree(i,j,k);if(t&&!s.broken[t.id]&&Math.hypot(t.x-x,t.y+t.h*.4-y,t.z-z)<radius+t.h*.3)trees.push(t)}
 }
 candidates.sort((a,b)=>a.d-b.d);for(let q of candidates.slice(0,limit))breakAt(s,q.b,force,{x,y,z});
 for(let t of trees)breakTree(s,t,(t.x-x)*force*.2,(t.z-z)*force*.2)
}
function damageWall(s,b,amount){if(!b||!s.rules.destruction)return;let n=(s.damage[b.key]||0)+amount;if(n>=100){delete s.damage[b.key];breakAt(s,b,Math.max(1,amount/20))}else if(Object.keys(s.damage).length<7000)s.damage[b.key]=n}
function smash(s,x,y,z,vx,vz,strength=1){if(!s.rules.destruction)return;let b=block(s,x,z,y);if(b)breakAt(s,b,strength);let t=treeAt(s,x,z,y);if(t)breakTree(s,t,vx,vz)}
const shotSpecs={合成弾:[78,4.5],斥力:[46,1.5],星弾:[32,.56],扇状弾幕:[26,.42],螺旋弾幕:[24,.48],直線光線:[150,1.05],拳銃:[155,.35],連射銃:[170,.35],散弾銃:[125,.48],追尾弾:[20,.28],円環弾幕:[17,.26],星雨:[18,.4],時空斬撃:[65,1.3]};
function projectile(s,p,a,dx,dy,dz,phase=0){if(s.shots.length>=240)return;let n=s.nextObject=(s.nextObject||0)+1,[fast,r]=shotSpecs[a]||[110,2],range=attackData[a][0],offset=weapons.includes(a)?0.65:Math.min(2,r+.5);s.shots.push({id:n,owner:p.id,type:a,x:p.x+dx*offset,y:p.y+1.18+dy*offset,z:p.z+dz*offset,vx:dx*fast,vy:dy*fast,vz:dz*fast,life:range/fast,r,hit:{},phase})}
const energyTypes=['合成弾','斥力','星弾','扇状弾幕','螺旋弾幕','直線光線','追尾弾','円環弾幕','時空斬撃',...weapons];
function firePattern(s,p,a,pitch){
let yaw=p.yaw,fan=(offset,angle=pitch,phase=0)=>{let c=Math.cos(angle);projectile(s,p,a,Math.sin(yaw+offset)*c,-Math.sin(angle),-Math.cos(yaw+offset)*c,phase)};
if(a==='扇状弾幕'){for(let i=-6;i<=6;i++)fan(i*.095,pitch);return}
if(a==='追尾弾'){for(let i=-2;i<=2;i++)fan(i*.22,pitch,i);return}
if(a==='円環弾幕'){for(let i=0;i<24;i++)fan(i*Math.PI/12,0,i);return}
if(a==='時空斬撃'){for(let i=-1;i<=1;i++)fan(i*.055,pitch,i);return}
if(a==='螺旋弾幕'){if(s.openWorld){s.volleys.push({owner:p.id,yaw:p.yaw,pitch,at:s.time,wave:0});for(let i=0;i<3;i++)fan(i*Math.PI*2/3,pitch*.4,i);return}for(let i=0;i<12;i++)fan(i*Math.PI/6,pitch*.4,i);return}
if(a==='星弾'){for(let i=-1;i<=1;i++)fan(i*.17,pitch,i);return}
if(a==='散弾銃'){for(let i=-2;i<=2;i++)fan(i*.045,pitch+(i%2)*.04);return}
if(a==='直線光線'&&s.openWorld){beamAttack(s,p,pitch);return}fan(0);
}
function beamAttack(s,p,pitch,type='直線光線'){
let dx=Math.sin(p.yaw)*Math.cos(pitch),dy=-Math.sin(pitch),dz=-Math.cos(p.yaw)*Math.cos(pitch),x=p.x+dx*.8,y=p.y+1.24+dy*.8,z=p.z+dz*.8,start={x,y,z},range=type==='稲妻'?85:180;
for(let i=.4;i<=range;i+=.4){x=start.x+dx*i;y=start.y+dy*i;z=start.z+dz*i;let b=block(s,x,z,y);if(b){damageWall(s,b,80);break}let t=treeAt(s,x,z,y);if(t){breakTree(s,t,dx*10,dz*10);break}if(y<walkTerrain(x,z,s,y)+.08)break;let q=Object.values(s.players).find(q=>q!==p&&!q.dead&&Math.hypot(q.x-x,Math.max(0,Math.abs(q.y+.9-y)-.68),q.z-z)<.66);if(q){shove(s,p,q,16,4,32,dx,dz);if(type==='稲妻')q.stun=.75;break}}
s.beams.push({id:s.nextObject++,type,x:start.x,y:start.y,z:start.z,ex:x,ey:y,ez:z,life:.27});if(s.beams.length>16)s.beams.shift();effect(s,{x,y,z},'着弾')
}
function area(s,p,x,y,z,range,v,up,damage,type){if(s.openWorld&&type!=='時間停止')for(let b of s.debris){let dx=b.x-x,dy=b.y-y,dz=b.z-z,d=Math.hypot(dx,dy,dz);if(d>=range||d<.1)continue;let a=(1-d/range)*v*.18/Math.sqrt(Math.max(.45,b.size));b.sleep=0;b.vx+=dx/d*a;b.vz+=dz/d*a;b.vy+=Math.max(0,dy/d*a)+up*.08}
for(let q of Object.values(s.players)){if(q===p||q.dead||q.shield>0)continue;let dx=q.x-x,dz=q.z-z,d=Math.hypot(dx,q.y-y,dz);if(d>range)continue;if(type==='時間停止'){if(s.rules.pvp)q.freeze=3;continue}let f=1-d/range*.6;shove(s,p,q,v*f,up*f,damage*f,dx,dz)}}
export function attack(s,p,a){if(!p||p.cool>0||p.dead||p.freeze>0||p.stun>.08||p.grabbedBy)return
let special=powers.includes(a),[reach,v,up,damage]=attackData[a]||[0,0,0,0]
let gun=weapons.includes(a),equipped=s.openWorld&&p.equipped===a;
if(gun){if(!s.openWorld||p.weapon!==a)return;p.weaponUntil=s.time+3}
else if(special){if(!equipped&&!p.bag[a])return;if(equipped){if((p.skillTimers?.[a]||0)>s.time)return;(p.skillTimers??={})[a]=s.time+({合成弾:10,衝撃波:10,時間停止:15,回復:14,修復:20,飛行:50,障壁:9,引力:4,氷結:8,転位:6,浮遊結界:9,稲妻:5,星雨:8,時空斬撃:3,斥力:5,瞬間移動:6,直線光線:3,螺旋弾幕:2.5}[a]||2)}else if(--p.bag[a]<=0)delete p.bag[a]}else if(!reach)return
let dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw),pitch=clamp(p.pitch||0,-1.25,1.25),dy=-Math.sin(pitch),cp=Math.cos(pitch)
p.cool=gun?({拳銃:.33,連射銃:.13,散弾銃:.78}[a]):special?.72:.38;p.act=a;p.anim=.38;effect(s,p,a)
if(a==='飛行'){p.fly=p.fly>0?0:35;return}
if(a==='浮遊結界'){p.fly=14;p.shield=5;return}
if(a==='氷結'){for(let q of Object.values(s.players))if(q!==p&&!q.dead&&s.rules.pvp&&dist(p,q)<28){q.freeze=2.5;q.hp=Math.max(0,q.hp-8*s.rules.damage)}return}
if(a==='転位'){let target=Object.values(s.players).filter(q=>q!==p&&!q.dead&&dist(p,q)<75).sort((a,b)=>dist(p,a)-dist(p,b))[0];if(target&&s.rules.pvp){for(let k of ['x','y','z']){let v=p[k];p[k]=target[k];target[k]=v}}return}
if(a==='稲妻'){beamAttack(s,p,pitch,'稲妻');return}
if(a==='星雨'){let x=p.x+dx*cp*20,z=p.z+dz*cp*20,y=Math.max(terrain(x,z,s)+12,p.y+12);for(let i=0;i<24;i++){if(s.shots.length>=240)break;let a=hash(i,s.time)*Math.PI*2,r=2+hash(i,9)*12;s.shots.push({id:s.nextObject++,owner:p.id,type:'星雨',x:x+Math.cos(a)*r,y:y+hash(i,7)*9,z:z+Math.sin(a)*r,vx:dx*2,vy:-18,vz:dz*2,r:.36,life:3,hit:{}})}return}
if(a==='障壁'){p.shield=10;return}
if(a==='回復'){p.hp=100;return}
if(a==='修復'){s.revision++;s.collapseQueue=(s.collapseQueue||[]).filter(q=>{let [i,j]=q.id.split(',').map(Number);return Math.hypot(i*48+24-p.x,j*48+24-p.z)>=120});for(let k of Object.keys(s.collapsed||{})){let [x,z]=k.split(',').map(Number);if(Math.hypot(x*48+24-p.x,z*48+24-p.z)<120)delete s.collapsed[k]}for(let k of Object.keys(s.broken)){let [x,z]=k.split(':')[0].split(',').map(Number);if(Math.hypot(x*48+24-p.x,z*48+24-p.z)<120)delete s.broken[k]}for(let k of Object.keys(s.craters||{})){let [x,z]=k.split(',').map(Number);if(Math.hypot(x*(s.craterStep||24)-p.x,z*(s.craterStep||24)-p.z)<120)delete s.craters[k]}s.debris=s.debris.filter(d=>Math.hypot(d.x-p.x,d.z-p.z)>120);return}
if(a==='瞬間移動'){for(let k=85;k>0;k-=1){let x=clamp(p.x+dx*cp*k,-4999,4999),z=clamp(p.z+dz*cp*k,-4999,4999),y=clamp(p.y+dy*k,-500,5000);if(!block(s,x,z,y+.8)&&(!caveAt(p.x,p.z)||p.y>=-450||caveAt(x,z))){p.x=x;p.z=z;p.y=Math.max(walkTerrain(x,z,s,y),y);p.vx=p.vy=p.vz=0;break}}return}
if(energyTypes.includes(a)){firePattern(s,p,a,pitch);return}
if(a==='引力'){let n=s.nextObject=(s.nextObject||0)+1,x=clamp(p.x+dx*cp*35,-4999,4999),z=clamp(p.z+dz*cp*35,-4999,4999),y=Math.max(terrain(x,z,s)+2,p.y+1+dy*35);s.fields.push({id:n,owner:p.id,type:a,x,y,z,life:2.8,r:25,fractureAt:0});return}
if(['衝撃波','時間停止','重力波','念動力'].includes(a)){area(s,p,p.x,p.y,p.z,reach,v,up,damage,a);if(a==='衝撃波'&&s.rules.destruction){fractureVolume(s,p.x,p.y+1,p.z,12,3,50);if(p.y-terrain(p.x,p.z,s)<2)crater(s,p.x,p.z,1,1.3)}return}
if(a==='投げ'&&p.holding){let q=s.players[p.holding];release(s,p,q);shove(s,p,q,55,28,18,dx,dz);p.anim=.5;return}
let targets=Object.values(s.players).filter(q=>{let d=dist(p,q);return q!==p&&!q.dead&&!q.grabbedBy&&!q.shield&&d<=reach&&((q.x-p.x)*dx+(q.z-p.z)*dz)>=d*.42&&(special||visible(s,p,q,d))}).sort((a,b)=>dist(p,a)-dist(p,b))
if(a==='投げ'&&targets[0]&&s.rules.pvp&&!targets[0].guard){let q=targets[0];if(q.holding)release(s,q,s.players[q.holding]);p.holding=q.id;p.holdUntil=s.time+2.2;q.grabbedBy=p.id;q.vx=q.vy=q.vz=0;q.anim=.4;p.cool=.22;return}
let q=targets[0];if(q){let combo=a==='殴る'?(p.combo=(s.time-(p.lastHit||0)<1.3?(p.combo||0)+1:1)):0;p.lastHit=s.time;shove(s,p,q,v*(combo%3===0&&combo?1.9:1),up,damage,q.x-p.x,q.z-p.z)}
if(a==='突進'){p.vx=dx*20;p.vz=dz*20;p.stun=.45;p.impact=1}
if(s.rules.destruction&&['超強打','突進','蹴る','殴る'].includes(a))for(let k=.5;k<=reach+.4;k+=special?1:.35)smash(s,p.x+k*dx,p.y+.8,p.z+k*dz,dx*v*.2,dz*v*.2,special?5:1)
}
function tickObjects(s,dt){
for(let b of s.beams||[])b.life-=dt;s.beams=(s.beams||[]).filter(b=>b.life>0);
for(let v of s.volleys||[]){let p=s.players[v.owner];if(!p||p.dead){v.wave=4;continue}if(s.time>=v.at+(v.wave+1)*.20&&v.wave<4){v.wave++;for(let i=0;i<3;i++){let yaw=v.yaw+i*Math.PI*2/3+v.wave*.34,cp=Math.cos(v.pitch*.4);projectile(s,p,'螺旋弾幕',Math.sin(yaw)*cp,-Math.sin(v.pitch*.4),-Math.cos(yaw)*cp,v.wave)}}}s.volleys=(s.volleys||[]).filter(v=>v.wave<4)
advanceCollapse(s);for(let f of s.fields){f.life-=dt;let p=s.players[f.owner];if(!p)continue;for(let q of Object.values(s.players)){if(q===p||q.dead||q.shield||!s.rules.pvp)continue;let x=f.x-q.x,z=f.z-q.z,y=f.y-q.y,d=Math.hypot(x,y,z);if(d>f.r||d<1)continue;let a=42*(1-d/f.r);q.vx+=x/d*a*dt;q.vz+=z/d*a*dt;q.vy+=y/d*a*dt;q.stun=Math.max(.14,q.stun);q.impact=1}
if(s.rules.destruction){for(let b of s.debris){let x=f.x-b.x,y=f.y-b.y,z=f.z-b.z,d=Math.hypot(x,y,z);if(d>f.r||d<1)continue;let a=55*(1-d/f.r)*dt;b.sleep=0;b.vx+=x/d*a;b.vy+=y/d*a;b.vz+=z/d*a}
if(s.time>=(f.fractureAt||0)){f.fractureAt=s.time+.16;fractureVolume(s,f.x,f.y,f.z,10,-2.2,8)}}}
s.fields=s.fields.filter(f=>f.life>0)
for(let a of s.shots){a.life-=dt;let p=s.players[a.owner];if(!p){a.life=0;continue}if(a.type==='追尾弾'){let q=Object.values(s.players).filter(q=>q!==p&&!q.dead&&dist(q,a)<30).sort((q,r)=>dist(q,a)-dist(r,a))[0];if(q){let x=q.x-a.x,y=q.y+.85-a.y,z=q.z-a.z,n=Math.hypot(x,y,z)||1,k=Math.min(1,dt*2.6);a.vx+=(x/n*20-a.vx)*k;a.vy+=(y/n*20-a.vy)*k;a.vz+=(z/n*20-a.vz)*k}}let speed=Math.hypot(a.vx,a.vy,a.vz),steps=Math.max(1,Math.ceil(speed*dt/(weapons.includes(a.type)?.38:.78)));for(let k=0;k<steps&&a.life>0;k++){let t=dt/steps;a.x+=a.vx*t;a.y+=a.vy*t;a.z+=a.vz*t
if(Math.abs(a.x)>5000||Math.abs(a.z)>5000||a.y>5000||a.y< -500){a.life=0;break}
if(a.type==='斥力'){let f=s.fields.find(f=>f.type==='引力'&&f.life>0&&Math.hypot(f.x-a.x,f.y-a.y,f.z-a.z)<4.5);if(f){f.life=0;a.type='合成弾';a.r=4.5;a.life=3;let k=78/(speed||1);a.vx*=k;a.vy*=k;a.vz*=k;effect(s,a,'合成弾')}}
let strong=['合成弾','斥力'].includes(a.type);if(a.type==='時空斬撃'&&(!a.nextFracture||a.nextFracture<s.time)){a.nextFracture=s.time+.08;fractureVolume(s,a.x,a.y,a.z,1.5,2,4)}if(s.openWorld&&a.type==='合成弾'&&(!a.nextDig||a.nextDig<s.time)){a.nextDig=s.time+.28;let h=terrain(a.x,a.z,s);if(h>a.y-a.r&&h<a.y+1){crater(s,a.x,a.z,1,Math.min(2.5,(h-a.y+a.r)*.45))}}if(s.openWorld&&a.type==='合成弾'&&(a.nextFracture===undefined||a.nextFracture<s.time)){a.nextFracture=s.time+.045;fractureVolume(s,a.x,a.y,a.z,4.5,3,20)}let ground=walkTerrain(a.x,a.z,s,a.y);if(a.y<ground+(strong?.6:.08)){if(!strong){effect(s,a,'着弾');a.life=0;break}crater(s,a.x,a.z,a.type==='合成弾'?3:1,a.type==='合成弾'?9:2.8);area(s,p,a.x,a.y,a.z,a.type==='合成弾'?14:12,a.type==='合成弾'?45:30,12,45,a.type);effect(s,a,a.type==='合成弾'?'紫の爆発':'赤の爆発');a.life=0;break}
let b=block(s,a.x,a.z,a.y),tr=treeAt(s,a.x,a.z,a.y);if(b||tr){if(!s.rules.destruction){a.life=0;break}if(!strong){if(b)damageWall(s,b,a.type==='直線光線'?80:weapons.includes(a.type)?8:18);if(tr&&a.type==='直線光線')breakTree(s,tr,a.vx*.03,a.vz*.03);effect(s,a,'着弾');a.life=0;break}smash(s,a.x,a.y,a.z,a.vx*.075,a.vz*.075,5);if(a.type==='斥力'){if(s.openWorld)fractureVolume(s,a.x,a.y,a.z,8,3,40);area(s,p,a.x,a.y,a.z,12,30,8,30,a.type);effect(s,a,'赤の爆発');a.life=0;break}}
for(let q of Object.values(s.players)){if(q===p||q.dead||a.hit[q.id]||!s.rules.pvp||Math.hypot(q.x-a.x,Math.max(0,Math.abs(q.y+.9-a.y)-.68),q.z-a.z)>a.r+.35)continue;a.hit[q.id]=1;if(q.shield){a.life=0;break}let data=attackData[a.type];shove(s,p,q,data[1],data[2],data[3],a.vx,a.vz);if(a.type!=='合成弾'){if(a.type==='斥力'){fractureVolume(s,a.x,a.y,a.z,8,3,30);for(let b of s.debris){let dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz);if(d<12&&d>.1){b.sleep=0;b.vx+=dx/d*10*(1-d/12);b.vy+=dy/d*10*(1-d/12);b.vz+=dz/d*10*(1-d/12)}}}a.life=0;effect(s,a,a.type==='斥力'?'赤の爆発':'着弾');break}}
}}
s.shots=s.shots.filter(a=>a.life>0)
stepRubble(s,dt,floorAt,block)
}

export function tick(s,inputs,dt){
s.time+=dt;tickObjects(s,dt);s.fx=s.fx.filter(e=>e.t>s.time-1.1)
for(let [k,t] of Object.entries(s.taken))if(t<=s.time)delete s.taken[k]
for(let p of Object.values(s.players)){
let u=inputs[p.id]||{};p.talk=Math.max(0,(p.talk||0)-dt*2)
if(p.dead){if(s.time>=p.dead){if(s.openWorld)spawn(p,0,0,s);else spawn(p)}continue}
if(p.hp<=0){if(p.holding)release(s,p,s.players[p.holding]);if(p.grabbedBy&&s.players[p.grabbedBy])release(s,s.players[p.grabbedBy],p);p.dead=s.time+s.rules.respawn;continue}
if(s.openWorld&&p.hp<100&&s.time>(p.healAt||0))p.hp=Math.min(100,p.hp+4*dt)
for(let k of ['cool','stun','freeze','fly','shield','anim'])p[k]=Math.max(0,(p[k]||0)-dt)
if(p.grabbedBy){let h=s.players[p.grabbedBy];if(h&&!h.dead&&h.holding===p.id&&h.holdUntil>s.time){p.x=h.x+Math.sin(h.yaw)*1.1;p.z=h.z-Math.cos(h.yaw)*1.1;p.y=h.y+.5;p.yaw=h.yaw+Math.PI;p.vx=p.vy=p.vz=0;continue}if(h)release(s,h,p);p.grabbedBy=''}if(p.holding&&p.holdUntil<s.time){let q=s.players[p.holding];release(s,p,q);shove(s,p,q,27,12,8,Math.sin(p.yaw),-Math.cos(p.yaw))}if(p.freeze>0)continue
let dx=clamp(+u.x||0,-1,1),dz=clamp(+u.z||0,-1,1),speed=u.fast?Math.max(s.rules.speed,8.5):s.rules.speed
p.yaw=Number.isFinite(u.yaw)?u.yaw:p.yaw;p.pitch=Number.isFinite(u.pitch)?u.pitch:0;p.guard=!!u.guard;p.near=!!u.near;p.mic=!!u.mic;p.pose=['座る','手を振る','寝る'].includes(u.pose)?u.pose:''
let target=s.players[u.target]
if(target&&target!==p&&!target.dead){let x=target.x-p.x,z=target.z-p.z,d=Math.hypot(x,z);if(u.aim)p.yaw=Math.atan2(x,-z);if(u.follow&&d>1.1){dx=x/d;dz=z/d;speed=d>15?8.5:speed}if(u.autoGuard&&target.anim&&dist(p,target)<3)p.guard=true}
let ground=floorAt(s,p.x,p.z,p.y),air=p.y>ground+.06
p.move=Math.min(12,Math.hypot(p.vx,p.vz))
if(!p.stun){if((!air&&!p.impact)||p.fly){let a=1-Math.exp(-dt*9);p.vx+=(dx*speed-p.vx)*a;p.vz+=(dz*speed-p.vz)*a}else if(!p.impact){p.vx+=(dx*speed-p.vx)*dt*2;p.vz+=(dz*speed-p.vz)*dt*2}else if(u.recover){p.vx*=.92;p.vz*=.92;p.vy=Math.max(-15,p.vy);p.impact=0}
if(p.fly)p.vy+=( (u.jump?9:u.guard?-9:0)-p.vy)*Math.min(1,dt*6)
else if(!air&&u.jump&&!p.jumpHeld){p.vy=Math.sqrt(2*1.15*s.rules.gravity);p.impact=0}p.jumpHeld=!!u.jump
if((u.auto||u.counter&&target?.anim)&&Object.values(s.players).some(q=>q!==p&&!q.dead&&dist(p,q)<1.65&&(q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw)>0))attack(s,p,p.holding?'投げ':u.combo&&p.combo%3===2?'蹴る':'殴る')}
let steps=Math.min(70,Math.ceil(Math.hypot(p.vx,p.vz)*dt/.65)+1)
for(let i=0;i<steps&&p.hp>0;i++){
let t=dt/steps,x=clamp(p.x+p.vx*t,-4999,4999),z=clamp(p.z+p.vz*t,-4999,4999),b=block(s,x,z,p.y+.75),v=Math.hypot(p.vx,p.vz)
if(b){if(s.rules.destruction&&(p.impact||p.stun||air)&&v>17){breakAt(s,b,v*.1);p.vx*=.91;p.vz*=.91;p.hp=Math.max(0,p.hp-2*s.rules.damage);p.healAt=s.time+9}else{x=p.x;z=p.z;if(p.impact){p.vx*=-.17;p.vz*=-.17}}}let tr=treeAt(s,x,z,p.y+.8);if(tr){if(s.rules.destruction&&v>18){breakTree(s,tr,p.vx*.22,p.vz*.22);p.vx*=.86;p.vz*=.86}else{x=p.x;z=p.z}}if(p.y< -450&&caveAt(p.x,p.z)&&!caveAt(x,z)&&terrain(x,z,s)>p.y+2){x=p.x;z=p.z;p.vx*=.25;p.vz*=.25}
let h=walkTerrain(x,z,s,p.y);if(h>p.y+.55){if(p.impact&&v>70&&s.rules.destruction&&p.y>-440){crater(s,x,z,1,Math.min(24,v*.12));p.vx*=.78;p.vz*=.78}else{p.vx*=p.impact?-.12:.15;p.vz*=p.impact?-.12:.15}x=p.x;z=p.z}let ca=caveAt(x,z);if(ca&&p.y< -450&&terrain(x,z,s)>-470&&p.y+p.vy*t>-500+ca.h-2){p.y=-500+ca.h-2;p.vy=Math.min(0,p.vy)}
p.x=x;p.z=z;let old=p.y
if(!p.fly)p.vy-=s.rules.gravity*t
let next=clamp(p.y+p.vy*t,-500,5000),g=floorAt(s,x,z,old+.08);if(p.vy>0){let b=block(s,x,z);if(b){let ceiling=b.base+Math.ceil((old+1.65-b.base)/3)*3,slab=piece(b,x,z,ceiling-.1);if(ceiling<=b.base+b.h&&next+1.65>=ceiling&&!brokenPiece(s,b,slab.ix,slab.iz,slab.f)){if(p.vy>35&&s.rules.destruction)breakAt(s,slab,p.vy*.1);else{next=Math.max(old,ceiling-1.65);p.vy=-p.vy*.08}}}}
if(next<=g){if(p.vy<-32){effect(s,p,'命中');p.hp=Math.max(0,p.hp-Math.floor(-p.vy/9)*s.rules.damage);p.healAt=s.time+9;if(s.rules.destruction&&p.vy<-75&&p.y>-440)crater(s,x,z,1,Math.min(10,-p.vy*.06));p.vy*=-.22;p.vx*=.66;p.vz*=.66;p.stun=.25}else{p.vy=0;if(p.impact){p.vx*=Math.pow(.2,t);p.vz*=Math.pow(.2,t);if(v<2)p.impact=0}}p.y=g}else p.y=next
}
for(let d of s.debris){if(Math.abs(d.x-p.x)>3||Math.abs(d.z-p.z)>3||Math.abs(d.y-p.y-.8)>d.size*.6+.9)continue;if(Math.hypot(d.x-p.x,d.z-p.z)<d.size*.55+.32){let dx=p.x-d.x,dz=p.z-d.z,n=Math.hypot(dx,dz)||1;if(d.sleep&&p.move>2){d.sleep=0;d.vx=-dx/n*p.move*.55;d.vz=-dz/n*p.move*.55;d.vy=1}if(!d.sleep&&Math.hypot(d.vx,d.vz)>15&&p.stun<.08){p.vx+=d.vx*.2;p.vz+=d.vz*.2;p.stun=.15;p.impact=1;p.hp=Math.max(0,p.hp-2*s.rules.damage);p.healAt=s.time+9}}}
let c=cube(Math.round(p.x/48),Math.ceil(p.z/48));c.y=terrain(c.x,c.z,s)+1
if(!s.openWorld&&!s.taken[c.id]&&dist(p,c)<2.1){let keys=Object.keys(p.bag),pool=keys.length>=s.rules.capacity?keys:powers,a=pool[Math.floor(Math.random()*pool.length)];p.bag[a]=(p.bag[a]||0)+s.rules.uses;s.taken[c.id]=s.time+s.rules.delay;effect(s,p,'取得')}
}}

