import {abilities,cubeReward,chargeFactor,POWER_CAPACITY} from './abilities.mjs'
import {area as polygonArea,rectangle,subtract,contour,frame,materialAt,remainingRatio} from './fracture.mjs'
import {stepRubble,rebuildRubbleIndex,rubbleAt,rubbleFloor,rotateBody,inverse,rubbleMass,extents,pointInBody} from './rubble.mjs'
export const MAX_HP=200;
export const MATERIAL_POWER=20;
// Radius and depth scale together so the nominal excavated volume scales with energy.
export const MATERIAL_RADIUS=7;
const blastScale=Math.cbrt(MATERIAL_POWER),panelScale=Math.sqrt(MATERIAL_POWER);
export const GRID=8;
export const powers=Object.keys(abilities)
export const weapons=['拳銃','連射銃','散弾銃']
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)
export function hash(i,j,k=0){let a=Math.sin(i*789.21+j*91.757+k*2.133)*43758.54;return a-Math.floor(a)}
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export function zone(x,z){let r=Math.hypot(x,z);if(r<950||Math.hypot(x-2560,z+1100)<680||Math.hypot(x+2220,z-1900)<630)return 'city';if(Math.hypot((x+1100)*.8,z+1920)<610)return 'lake';if(r>2600)return 'mountain';return 'forest'}
function rawHeight(x,z){let r=Math.hypot(x,z),city=zone(x,z)==='city';let pit=Math.hypot(x+1248,z+768);if(pit<135)return -500*(1-smooth(48,135,pit));if(city)return 0
if(zone(x,z)==='lake')return -18*(1-smooth(440,610,Math.hypot((x+1100)*.8,z+1920)))
let ridge=Math.max(0,Math.sin(x/810)*Math.cos(z/1120))*.55+Math.max(0,Math.cos((x+z)/1150))*.45
return smooth(900,2000,r)*(12+Math.sin(x/174)*Math.cos(z/220)*8)+smooth(2600,4700,r)*ridge*1420}
const heightMemo=new Map(),buildingMemo=new Map(),terrainMeta=new WeakMap();
function gridHeight(i,j){const k=(i+256)*1024+j+256;let h=heightMemo.get(k);if(h===undefined){h=rawHeight(i*24,j*24);if(heightMemo.size>230000)heightMemo.clear();heightMemo.set(k,h)}return h}
function groundChanges(s){if(!s)return null;let m=terrainMeta.get(s);if(!m||m.craters!==s.craters||m.mounds!==s.mounds||m.revision!==s.revision&&(!m.hasC||!m.hasM)){m={revision:s.revision,craters:s.craters,mounds:s.mounds,hasC:!!s.craters&&Object.keys(s.craters).length>0,hasM:!!s.mounds&&Object.keys(s.mounds).length>0};terrainMeta.set(s,m)}return m}
export function terrain(x,z,s){let i=Math.floor(x/24),j=Math.floor(z/24),u=x/24-i,v=z/24-j,h=gridHeight,height=(1-v)*((1-u)*h(i,j)+u*h(i+1,j))+v*((1-u)*h(i,j+1)+u*h(i+1,j+1))
let changes=groundChanges(s);if(changes?.hasC){let step=s.craterStep||24,ci=Math.floor(x/step),cj=Math.floor(z/step),cu=x/step-ci,cv=z/step-cj,c=(a,b)=>s.craters[a+','+b]||0;height-=(1-cv)*((1-cu)*c(ci,cj)+cu*c(ci+1,cj))+cv*((1-cu)*c(ci,cj+1)+cu*c(ci+1,cj+1))}
if(changes?.hasM){let step=s.craterStep||24,i=Math.floor(x/step),j=Math.floor(z/step),u=x/step-i,v=z/step-j,m=(a,b)=>s.mounds[a+','+b]||0;height+=(1-v)*((1-u)*m(i,j)+u*m(i+1,j))+v*((1-u)*m(i,j+1)+u*m(i+1,j+1))}
return Math.max(-500,height)}
export const caveRooms=[{x:-1248,z:-768,w:46,d:46,h:22},{x:-1248,z:-1040,w:12,d:228,h:14},{x:-1248,z:-1240,w:56,d:63,h:26},{x:-1460,z:-768,w:184,d:12,h:14},{x:-1660,z:-768,w:62,d:55,h:24},{x:-1248,z:-515,w:12,d:214,h:14},{x:-1248,z:-342,w:45,d:55,h:22}]
export function caveAt(x,z){return caveRooms.find(r=>Math.abs(x-r.x)<r.w&&Math.abs(z-r.z)<r.d)}
function walkTerrain(x,z,s,y){return y< -450&&caveAt(x,z)?-500:terrain(x,z,s)}
export function building(i,j){const id=i+','+j;let cached=buildingMemo.get(id);if(cached)return cached;let x=i*48+24,z=j*48+24,r=hash(i,j,1),base=terrain(x,z),city=zone(x,z)==='city',h=city&&Math.abs(base)<.01?(r<.24?0:r<.66?6:12+Math.floor(hash(i,j,5)**3*94)*3):0
if(Math.hypot(x+1248,z+768)<165)h=0
let b={x,z,base,h,id,w:h>6?10+hash(i,j,7)*6:7+hash(i,j,8)*5,kind:h<=6?'house':h<50?'block':'tower'};if(buildingMemo.size>60000)buildingMemo.clear();buildingMemo.set(id,b);return b}
export function tree(i,j,k){let b=building(i,j),biome=zone(b.x,b.z);if(b.h||biome==='lake'||k>=(biome==='city'?4:7))return null
let x=b.x+hash(i,j,k)*34-17,z=b.z+hash(i,j,k+15)*34-17,y=terrain(x,z),h=6+hash(i,j,k)*12;if(y>700||y< -35)return null
return {x,z,y,h,id:i+','+j+':tree,'+k,r:.37+h*.022}}
export function treeAt(s,x,z,y){let i=Math.floor(x/48),j=Math.floor(z/48);for(let k=0;k<7;k++){let t=tree(i,j,k);if(t&&!s.broken[t.id]&&y>=t.y-.3&&y<t.y+t.h&&Math.hypot(x-t.x,z-t.z)<t.r+.25)return t}return null}
export function cube(i,j){let x=i*48+hash(i,j,2)*7-3.5,z=j*48-4-hash(i,j,3)*9;return {x,z,y:terrain(x,z)+1,id:i+','+j}}
// One 96-bit record per floor: four rows of eight wall panels and 8x8 slabs.
function panelBit(ix,iz,kind){
 return kind==='wallX'?(ix?8:0)+iz:kind==='wallZ'?(iz?24:16)+ix:32+ix*8+iz
}
export function blastGone(s,b,ix,iz,f,kind){
 const mask=s.broken[b.id+':blast,'+f];if(!mask)return false;
 const bit=panelBit(ix,iz,kind);return !!(mask[bit>>5]&(1<<(bit&31)))
}
export function emptyFloor(s,id,f){
 const m=s.broken[id+':blast,'+f];return m&&m[0]===-1&&m[1]===-1&&m[2]===-1
}
function blastFloors(s,b,from,to,x,y,z,R,falling){
 const w=b.w,step=w/GRID*2,rr=R*R;
 if(Math.max(0,Math.abs(x)-w)**2+Math.max(0,Math.abs(z)-w)**2>rr)return false;
 let changed=false,check=true;
 for(let f=Math.max(from,Math.floor((y-R)/3));f<Math.min(to,Math.ceil((y+R)/3));f++){
  if(emptyFloor(s,b.id,f))continue;
  const key=b.id+':blast,'+f,old=s.broken[key],mask=old?old.slice():[0,0,0];
  const wall=rr-Math.max(0,Math.abs(y-f*3-1.5)-1.5)**2;
  const slab=rr-Math.max(0,Math.abs(y-f*3-2.94)-.08)**2;
  const span=(v,i)=>Math.max(0,Math.abs(v+w-(i+.5)*step)-step*.5)**2;
  for(let i=0;i<8;i++){
   const a=span(x,i),c=span(z,i);
   for(const side of [-1,1]){
    const edge=side*(w-.22),bit=side<0?i:i+8;
    if(Math.max(0,Math.abs(x-edge)-.22)**2+c<=wall)mask[0]|=1<<bit;
    if(Math.max(0,Math.abs(z-edge)-.22)**2+a<=wall)mask[0]|=1<<(16+bit)
   }
   if(a<=slab)for(let j=0;j<8;j++)if(a+span(z,j)<=slab)mask[1+(i>>2)]|=1<<((i*8+j)&31)
  }
  if(!mask.some((v,k)=>v!==(old?.[k]||0)))continue;
  s.broken[key]=mask;changed=true;
  if(!falling&&check&&mask[0]!== (old?.[0]||0)){
   evaluateSupport(s,b,f);
   if(s.collapseQueue.some(q=>q.id===b.id&&q.f<=f))check=false
  }
 }
 if(changed)s.revision++;
 return changed
}
function blastSections(s,x,y,z,R){
 for(let i=s.debris.length-1;i>=0;i--){
  const d=s.debris[i];if(!d.structure||d.removed||d.frozen||d.heldBy)continue;
  const {source,from,to}=d.structure,b=building(...source.split(',').map(Number));
  const [u,v,w]=inverse(d,x-d.x,y-d.y,z-d.z);
  if(!blastFloors(s,b,from,to,u,v+(from+to)*1.5,w,R,true))continue;
  d.sleep=0;d.quiet=0;
  // Split at the actual missing floors, preserving orientation and velocity.
  const runs=[];
  for(let f=from;f<to;){
   if(emptyFloor(s,source,f)){f++;continue}
   const lo=f++;while(f<to&&!emptyFloor(s,source,f))f++;
   runs.push([lo,f])
  }
  if(runs.length===1&&runs[0][0]===from&&runs[0][1]===to)continue;
  if(!roomFor(s,runs.length))continue;
  d.removed=true;
  for(const [lo,hi] of runs)rotatedChild(s,d,0,(lo+hi-from-to)*1.5,0,[d.sx,(hi-lo)*3,d.sz],3,{source,from:lo,to:hi},.35);

 }
}
// Independent components: facade segments and horizontal slabs never vanish together unless support fails.
export function brokenPiece(s,b,ix,iz,f,kind='slab'){
 return !!(blastGone(s,b,ix,iz,f,kind)||s.broken[b.id]||s.broken[b.id+':'+kind+','+ix+','+iz+','+f]||s.broken[b.id+':'+ix+','+iz+','+f]||s.broken[b.id+':collapse,'+f]||((s.collapsed?.[b.id]??Infinity)<=f))
}
export function piece(b,x,z,y,kind='slab'){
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
 if(wallX){let p=piece(b,x,z,y,'wallX');if(!brokenPiece(s,b,p.ix,p.iz,p.f,p.kind)&&materialAt(s,p,x,y,z))return p}
 if(wallZ){let p=piece(b,x,z,y,'wallZ'),door=p.f===0&&((p.iz===0&&p.ix===2)||(p.iz===GRID-1&&p.ix===GRID-3));if(!door&&!brokenPiece(s,b,p.ix,p.iz,p.f,p.kind)&&materialAt(s,p,x,y,z))return p}
 let slab=piece(b,x,z,y);if(y>slab.py-.17&&y<=slab.py+.12&&!brokenPiece(s,b,slab.ix,slab.iz,slab.f,'slab')&&materialAt(s,slab,x,y,z))return slab;
 return null
}
export function floorAt(s,x,z,y){let base=walkTerrain(x,z,s,y),b=block(s,x,z);if(!b)return base
let f=Math.min(s.collapsed?.[b.id]??Math.ceil(b.h/3),Math.max(0,Math.floor((y-b.base+.05)/3)))
let step=b.w*2/GRID,ix=clamp(Math.floor((x-b.x+b.w)/step),0,GRID-1),iz=clamp(Math.floor((z-b.z+b.w)/step),0,GRID-1);
for(let k=f;k>0;k--){if(!brokenPiece(s,b,ix,iz,k-1)){let key=b.id+':slab,'+ix+','+iz+','+(k-1);if(!s.cuts?.[key]||materialAt(s,piece(b,x,z,b.base+(k-1)*3+.5),x,b.base+k*3,z))return b.base+k*3}}
return base}
export function spawn(p,x=Math.floor(Math.random()*39-19)*48,z=Math.floor(Math.random()*39-19)*48,s=null){Object.assign(p,{x,z,y:terrain(x,z,s),vx:0,vy:0,vz:0,stun:0,freeze:0,fly:0,dead:0,hp:MAX_HP,shield:0,impact:0,grabbedBy:'',holding:'',heldRubble:null,holdUntil:0,recoverUntil:0,dash:null,dashReady:0,combo:0,anim:0,animDuration:.38,healAt:0,skillTimers:{},cast:null,castPower:'',castStart:0,air:false})}
export function player(id,look){let p={id,look,yaw:0,bag:{},weapon:'拳銃',act:'',cool:0,move:0};spawn(p);return p}
export function initial(){return {players:{},broken:{},cuts:{},damage:{},collapsed:{},craters:{},mounds:{},taken:{},cubeCycles:{},stops:[],time:0,fx:[],debris:[],shots:[],fields:[],beams:[],volleys:[],nextObject:1,revision:0,chat:[],collapseQueue:[],storms:[],rules:{gravity:9.81,force:1,speed:16,uses:5,delay:30,respawn:3,range:50,night:0,snow:0,pvp:1,destruction:1,damage:1,capacity:POWER_CAPACITY}}}
// Persist physical debris. Sleeping fragments are NOT erased to make room for routine hits.
const MAX_RUBBLE=145,MAX_ACTIVE=48;
const activeRubble=s=>s.debris.reduce((n,d)=>n+(!d.sleep&&!d.removed),0);
const roomFor=(s,n=1)=>s.debris.length+n<=MAX_RUBBLE+80;
function fragment(s,x,y,z,size,vx=0,vy=0,vz=0,wood=false,shape=null,kind=0,meta=null){
 s.debris??=[];const n=s.nextObject=(s.nextObject||0)+1,dim=shape||[size*(.7+hash(n,11)*.5),size*(.45+hash(n,12)*.5),size*(.6+hash(n,13)*.5)];
 let body={id:n,x,y,z,vx,vy,vz,size:Math.max(...dim),sx:dim[0],sy:dim[1],sz:dim[2],wood,kind,rx:(hash(n,1)-.5)*.8,rz:(hash(n,2)-.5)*.8,spinX:hash(n,3)*2-1,spinZ:hash(n,4)*2-1,sleep:0,bornAt:s.time,...(meta||{})};
 if(!body.structure&&(s.debris.length>=MAX_RUBBLE||activeRubble(s)>=MAX_ACTIVE)){
   // Use fewer/larger existing piles under load, never delete an upper storey.
   if(!meta?.preserve){let d=s.debris.find(d=>!d.removed&&d.sleep&&d.kind===kind&&d.wood===wood&&d.size<2&&Math.hypot(d.x-x,d.z-z)<4);if(d){const f=Math.min(1.5,Math.cbrt(1+dim[0]*dim[1]*dim[2]/(d.sx*d.sy*d.sz)));d.sx*=f;d.sy*=f;d.sz*=f;d.size=Math.max(d.sx,d.sy,d.sz)}return null}
 }
 if(!roomFor(s))return null;
 s.debris.push(body);return body;
}
function breakTree(s,t,vx=0,vz=0){
 if(!t||!s.rules.destruction||s.broken[t.id]||!roomFor(s)||activeRubble(s)>=MAX_ACTIVE)return null;
 // Trunk is initially continuous. It falls as a long body, and can split later.
 let angle=Math.atan2(vz||1,vx||1),body=fragment(s,t.x,t.y+t.h*.46,t.z,t.h,vx*.15,0,vz*.15,true,[t.r*1.8,t.h*.92,t.r*1.8],1,{preserve:1,rx:0,rz:0,spinX:Math.sin(angle)*.55,spinZ:-Math.cos(angle)*.55});if(!body)return null;s.broken[t.id]=1;s.revision++;effect(s,{x:t.x,y:t.y+t.h*.4,z:t.z},'木の倒壊');return body;
}
function chipTree(s,t,amount,vx,vz){if(!t||!s.rules.destruction)return;let key=t.id+':wood',n=(s.damage[key]||0)+amount;if(n>=65){delete s.damage[key];breakTree(s,t,vx,vz)}else s.damage[key]=n}
function cellRubble(s,b,force,origin,whole=false){
 let edge=b.kind==='wallX'||b.kind==='wallZ',axisX=b.kind==='wallX',sign=force<0?-1:1,energy=Math.min(15,Math.abs(force)*2.5);
 let px=b.px,pz=b.pz,py=b.py,ax=origin?px-origin.x:hash(b.ix,b.f,1)-.5,az=origin?pz-origin.z:hash(b.iz,b.f,2)-.5,ay=origin?py-origin.y:0,n=Math.hypot(ax,ay,az)||1;
 if(whole){let dim=edge?(axisX?[.44,3,b.step]:[b.step,3,.44]):[b.step,.19,b.step];fragment(s,px,py,pz,b.step,ax/n*energy*.22,ay/n*energy*.15,az/n*energy*.22,false,dim,0,{rx:0,rz:0,spinX:(hash(b.ix,b.f)-.5)*.5,spinZ:(hash(b.iz,b.f)-.5)*.5});return}
 // Split the actual panel or slab into four material-bearing pieces.
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){
  let off=(i-.5)*b.step*.5,oy=(j-.5)*1.5,oz=(j-.5)*b.step*.5;
  let shape=edge?(axisX?[.38,1.46,b.step*.48]:[b.step*.48,1.46,.38]):[b.step*.48,.18,b.step*.48];
  let x=px+(edge&&axisX?0:off),z=pz+(edge&&!axisX?0:edge?off:oz),y=py+(edge?oy:0);
  fragment(s,x,y,z,b.step*.5,ax/n*energy*sign+(hash(i,j,b.f)-.5)*1.3,ay/n*energy*sign+.35,az/n*energy*sign+(hash(j,i,b.ix)-.5)*1.3,false,shape,0,{rx:0,rz:0,spinX:(hash(i,j,b.ix)-.5)*1.4,spinZ:(hash(j,i,b.iz)-.5)*1.4})
 }
}
function evaluateSupport(s,b,f){
 const top=s.collapsed[b.id]??Math.ceil(b.h/3);if(f>=top)return;
 let gone=0,total=0,cx=0,cz=0,minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++)for(let [use,kind] of [[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']]){
  if(!use)continue;total++;let door=kind==='wallZ'&&f===0&&((iz===0&&ix===2)||(iz===GRID-1&&ix===GRID-3));if(door||brokenPiece(s,b,ix,iz,f,kind)){gone++;continue}
  let x=ix-(GRID-1)/2,z=iz-(GRID-1)/2,step=b.w*2/GRID,part=piece(b,b.x-b.w+(ix+.5)*step,b.z-b.w+(iz+.5)*step,b.base+f*3+1.5,kind),remain=remainingRatio(s,part);gone+=1-remain;cx+=x*remain;cz+=z*remain;if(remain>.2){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z)}
 }
 let remaining=Math.max(1,total-gone),leanX=-cx/remaining,leanZ=-cz/remaining;
 // Lost support area plus eccentric remaining support: collapse if the
 // load is excessive or its centre is no longer carried by the supports.
 if(gone/total>.70||minX>=0||maxX<=0||minZ>=0||maxZ<=0){
  const old=s.collapseQueue.find(q=>q.id===b.id);
  if(old){if(f<old.f)Object.assign(old,{f,leanX,leanZ,at:s.time+.1})}
  else{s.collapseQueue.push({id:b.id,f,at:s.time+.12,leanX,leanZ});effect(s,{x:b.x,y:b.base+f*3,z:b.z},'建物崩落')}
 }
}
export function panelMaterial(b,origin){
 if(!origin||b.kind==='slab'||b.h<=3)return 'concrete';
 let F=frame(b),[u,v]=F.uv(origin.x,origin.y,origin.z);
 // Framed glazed centre. The supporting concrete around the pane remains solid.
 return Math.abs(u)<F.w*.32&&v>-.98&&v<.92?'glass':'concrete'
}
export function breakAt(s,b,force=1,origin=null,radius=null,material='concrete'){
 if(!b||!s.rules.destruction||Object.keys(s.broken).length>14000)return false;
 if(!b.key)b=piece(b,b.x-b.w+.1,b.z-b.w+.1,b.base+.5);
 if(brokenPiece(s,b,b.ix,b.iz,b.f,b.kind))return false;
 s.cuts??={};const F=frame(b),old=s.cuts[b.key]||[rectangle(F.w,F.h)];
 // A direct hit has a continuous position, while a fully undermined
 // foundation loses its entire load-bearing cross-section.
 let removed,result;if(!origin){removed=old;result=[]}else{
   let [u,v,n]=F.uv(origin.x,origin.y,origin.z),rad=radius??Math.min(3.8,.38+Math.abs(force)*.52);
   if(radius!==null){if(Math.abs(n)>=rad+F.t*.5)return false;rad=Math.sqrt(Math.max(.0025,rad*rad-Math.max(0,Math.abs(n)-F.t*.5)**2))}
   else {u=clamp(u,-F.w/2,F.w/2);v=clamp(v,-F.h/2,F.h/2)}
   const cut=subtract(old,contour(u,v,rad,Math.round(origin.x*7+origin.y*11+origin.z*13)));
   result=cut.result;removed=cut.removed;
 }
 let lost=removed.reduce((n,p)=>n+polygonArea(p),0);if(lost<.012)return false;
 let rest=result.reduce((n,p)=>n+polygonArea(p),0);
 if(rest<F.w*F.h*.012){s.broken[b.key]=1;delete s.cuts[b.key]}
 // Keep exact convex material pieces, with a generous cap on local
 // polygon complexity. Stop further cuts instead of replacing the wall.
 else if(result.length>32||(!s.cuts[b.key]&&Object.keys(s.cuts).length>5500))return false;
 else s.cuts[b.key]=result.map(p=>p.map(v=>v.map(x=>Math.round(x*10000)/10000)));
 s.revision++;
 // One irregular, area-scaled physical piece for this cut, rather than
 // four predetermined cubes; tiny fragments can merge under load.
 let best=removed.reduce((a,p)=>!a||polygonArea(p)>polygonArea(a)?p:a,null),minU=Math.min(...best.map(p=>p[0])),maxU=Math.max(...best.map(p=>p[0])),minV=Math.min(...best.map(p=>p[1])),maxV=Math.max(...best.map(p=>p[1])),u=(minU+maxU)*.5,v=(minV+maxV)*.5,[x,y,z]=F.xyz(u,v);
 let w=Math.max(.12,maxU-minU),h=Math.max(.12,maxV-minV),dx=origin?x-origin.x:0,dy=origin?y-origin.y:0,dz=origin?z-origin.z:0,L=Math.hypot(dx,dy,dz)||1,imp=clamp(force*1.6,-10,10);
 let shape=b.kind==='wallX'?[F.t,h,w]:b.kind==='wallZ'?[w,h,F.t]:[w,F.t,h],axis=b.kind==='wallX'?0:b.kind==='wallZ'?2:1,outline=best.map(p=>[Math.round((p[0]-u)/w*1000)/1000,Math.round((p[1]-v)/h*1000)/1000]);
 if(material==='glass'){
  shape[axis]=.045;fragment(s,x,y,z,Math.max(...shape),dx/L*imp,dy/L*imp+.65,dz/L*imp,false,shape,4,{outline,axis});
  for(let i=0;i<3;i++){let sz=.1+hash(b.ix,i,b.f)*.24;fragment(s,x+(hash(i,b.iz)-.5)*w,y+(hash(i,b.ix)-.5)*h,z,sz,(hash(i,2,b.f)-.5)*5,1+hash(i,3)*2,(hash(i,4)-.5)*5,false,[sz,sz*.78,.035],4)}
 }else fragment(s,x,y,z,Math.max(...shape),dx/L*imp,dy/L*imp+.8,dz/L*imp,false,shape,0,{outline,axis});
 for(let d of s.debris)if(d.sleep&&Math.abs(d.x-x)<b.step+1&&Math.abs(d.z-z)<b.step+1&&d.y>=y-1&&d.y<y+5){d.sleep=0;d.quiet=0}
 if(s.fx.length<40)effect(s,{x,y,z},material==='glass'?'ガラス破砕':'崩壊');
 if(b.kind!=='slab')evaluateSupport(s,b,b.f);return true
}
function createSection(s,b,from,to,leanX,leanZ){
 const h=(to-from)*3;if(h<=0)return null;
 let d=Math.hypot(leanX,leanZ);if(d<.04){leanX=hash(from,to,17)-.5;leanZ=hash(from,to,19)-.5;d=Math.hypot(leanX,leanZ)||1}
 let omega=Math.min(.48,.095+Math.min(1,d/2)*.30),x=leanX/d,z=leanZ/d;
 return fragment(s,b.x,b.base+(from+to)*1.5,b.z,Math.max(b.w*2,h),x*.22,0,z*.22,false,[b.w*2,h,b.w*2],3,{structure:{source:b.id,from,to},rx:0,rz:0,spinX:z*omega,spinZ:-x*omega})
}
function advanceCollapse(s){
 let budget=3;
 for(const q of s.collapseQueue||[]){if(q.at>s.time)continue;if(!budget--)break;let [i,j]=q.id.split(',').map(Number),b=building(i,j),top=s.collapsed[b.id]??Math.ceil(b.h/3);
  if(q.f>=top){q.done=true;continue}
  // Move all surviving upper material to ONE rigid body, retaining the
  // facade and every floor. Only remove the static representation after
  // successful allocation. Under pressure leave it intact and retry.

  const oldLength=s.debris.length;
  let first=q.f;
  while(first<top&&emptyFloor(s,b.id,first))first++;
  if(first<top&&!roomFor(s,q.whole||first+1===top?1:2)){q.at=s.time+.2;continue}
  const lower=first===top||createSection(s,b,first,q.whole?top:first+1,q.leanX||0,q.leanZ||0);
  let next=first+1;
  while(next<top&&emptyFloor(s,b.id,next))next++;
  const upper=q.whole||next>=top||createSection(s,b,next,top,q.leanX||0,q.leanZ||0);
  if(!lower||!upper){s.debris.length=oldLength;q.at=s.time+.5;continue}
  s.collapsed[b.id]=q.f;s.broken[b.id+':collapse,'+q.f]=1;s.revision++;q.done=true;
  for(let d of s.debris)if(d.sleep&&Math.abs(d.x-b.x)<=b.w+1&&Math.abs(d.z-b.z)<=b.w+1&&d.y>b.base+q.f*3){d.sleep=0;d.quiet=0}
 }
 s.collapseQueue=(s.collapseQueue||[]).filter(q=>!q.done)
}
function rotatedChild(s,body,x,y,z,shape,kind=body.kind,structure=null,extra=0){
 const [dx,dy,dz]=rotateBody(body,x,y,z),r=Math.hypot(dx,dy,dz)||1;
 return fragment(s,body.x+dx,body.y+dy,body.z+dz,Math.max(...shape),body.vx+dx/r*extra,body.vy+dy/r*extra,body.vz+dz/r*extra,body.wood,shape,kind,{rx:body.rx,rz:body.rz,spinX:(body.spinX||0)*.9,spinZ:(body.spinZ||0)*.9,preserve:1,...(structure?{structure}:{})})
}
export function fractureRubble(s,b,strength=8,origin=null){
 if(!b||b.removed||b.heldBy||b.frozen||!s.rules.destruction||b.size<.45||!roomFor(s,6)||activeRubble(s)>=MAX_ACTIVE-8)return false;
 b.removed=true;
 // Debris resting on the piece loses its support, so it wakes and falls.
 for(let d of s.debris)if(d!==b&&d.sleep&&Math.abs(d.x-b.x)<Math.min(25,b.size*.7+2)&&Math.abs(d.z-b.z)<Math.min(25,b.size*.7+2)&&d.y>b.y-b.size*.5&&d.y<b.y+b.size*.7+3){d.sleep=0;d.quiet=0}
 const burst=Math.min(3.5,strength*.12);
 if(b.structure){
  const {source,from,to}=b.structure,levels=to-from;
  if(levels>1){let mid=Math.floor((from+to)/2),a=mid-from,c=to-mid;
   rotatedChild(s,b,0,-b.sy*.5+a*1.5,0,[b.sx,a*3,b.sz],3,{source,from,to:mid},.35);
   rotatedChild(s,b,0,b.sy*.5-c*1.5,0,[b.sx,c*3,b.sz],3,{source,from:mid,to},.35);
  }else{
   // A final storey can break into its four actual walls and one floor.
   // Keep physical dimensions, not dozens of little predefined blocks.
   let orig=building(...source.split(',').map(Number)),step=orig.w*2/GRID;
   for(let side of [-1,1]){
     for(let kind of ['wallX','wallZ']){
       let remain=0;for(let k=0;k<GRID;k++){
        let ix=kind==='wallX'?(side<0?0:7):k,iz=kind==='wallZ'?(side<0?0:7):k,key=source+':'+kind+','+ix+','+iz+','+from;
        if(!s.broken[key]&&!blastGone(s,orig,ix,iz,from,kind))remain+=remainingRatio(s,{...orig,step,kind,key});
       }
       if(remain>.15){let frac=remain/GRID;if(kind==='wallX')rotatedChild(s,b,side*(b.sx*.5-.22),0,0,[.44,2.94,b.sz*frac],0,null,burst);else rotatedChild(s,b,0,0,side*(b.sz*.5-.22),[b.sx*frac,2.94,.44],0,null,burst)}
     }
   }
   let remaining=0;for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++){let key=source+':slab,'+ix+','+iz+','+from;if(!s.broken[key]&&!blastGone(s,orig,ix,iz,from,'slab'))remaining+=remainingRatio(s,{...orig,step,kind:'slab',key})}
   if(remaining>.1){let a=Math.sqrt(remaining/(GRID*GRID));rotatedChild(s,b,0,1.43,0,[b.sx*a,.16,b.sz*a],0,null,burst)}
  }
 }else{
  let dims=[b.sx,b.sy,b.sz],axis=dims.indexOf(Math.max(...dims)),length=dims[axis],f=.42+hash(b.id,13)*.16;
  if(length<.51){b.removed=false;return false}
  for(let [fraction,offset] of [[f,-length*(1-f)*.5],[1-f,length*f*.5]]){let shape=dims.slice(),p=[0,0,0];shape[axis]=length*fraction*.975;p[axis]=offset;rotatedChild(s,b,...p,shape,b.kind,null,burst)}
 }
 if(s.fx.length<44)effect(s,b,'崩壊');return true
}
function damageRubble(s,b,amount,origin=null,impulse=0){
 if(!b||b.removed||b.heldBy||b.frozen||!s.rules.destruction)return;
 b.sleep=0;b.quiet=0;
 if(origin&&impulse){let dx=b.x-origin.x,dy=b.y-origin.y,dz=b.z-origin.z,d=Math.hypot(dx,dy,dz)||1,scale=Math.min(18,impulse/Math.sqrt(Math.max(.3,b.size)));b.vx+=dx/d*scale;b.vy+=dy/d*scale+.35;b.vz+=dz/d*scale}
 b.damage=(b.damage||0)+amount;let threshold=b.structure?45+Math.min(140,b.size*1.6):12+Math.min(90,b.size*6)*(b.kind===4?.22:b.kind===2?.4:b.wood?.72:1);
 if(b.damage>=threshold)fractureRubble(s,b,amount*.12,origin)
}
function impactSound(s,a,speed,point){
 if(speed<3.5||s.time<(a.soundAt||0))return;
 a.soundAt=s.time+.22;effect(s,{...point,size:a.size,energy:.5*rubbleMass(a)*speed*speed},a.wood?'木の衝突':a.kind===4?'ガラスの衝突':a.kind===2?'土の衝突':'瓦礫の衝突');
}
function rubbleImpact(s,a,b,speed,point){
 if(a.removed||a.heldBy||a.frozen||s.time-(a.bornAt||0)<.10)return;
 let relative=speed;if(b&&b.size<a.size*.35)relative*=.15+Math.min(.85,b.size/a.size);
 let m=rubbleMass(a),other=b?rubbleMass(b):Infinity,energy=.5*(b?m*other/(m+other):m)*relative**2;
 impactSound(s,a,speed,point);
 if(s.rules.destruction&&point.surface==='ground'&&!b&&speed>6&&s.time>(a.groundDamageAt||0)){
   let hit=block(s,point.x,point.z,point.y-.045);
   if(hit&&energy>8000){a.groundDamageAt=s.time+.2;damageWall(s,hit,Math.min(280,energy/350),point)}
   else if(!hit&&speed>13&&energy>55000&&a.size>.65&&point.y>-435&&Math.abs(point.y-terrain(point.x,point.z,s))<.35){a.groundDamageAt=s.time+.6;crater(s,point.x,point.z,Math.min(1.5,.25+Math.sqrt(energy/250000)),Math.min(2.5,energy/150000))}
 }
 if(a.structure&&relative>(b?8:8.5)){
  if(!b){let hit=block(s,point.x,point.z,point.y-.045);if(hit)fractureVolume(s,point.x,point.y,point.z,Math.min(7,a.sx*.3),3,18)}
  fractureRubble(s,a,relative,point)
 }else if(a.size>1.2&&relative>(a.wood?9.5:a.kind===4?3.1:a.kind===2?10:12.0)&&energy>(a.kind===4?800:4500))fractureRubble(s,a,relative,point);
 if(b&&!b.removed&&!b.heldBy&&b.size>1.2&&energy>6500&&speed>9&&s.time-(b.bornAt||0)>.12)fractureRubble(s,b,speed,point);
}
function rubbleWallImpact(s,a,b,speed,point){
 if(!s.rules.destruction||a.removed||a.heldBy||a.frozen)return;
 let energy=.5*rubbleMass(a)*speed*speed,material=panelMaterial(b,point),threshold=material==='glass'?700:4500;
 if(energy>threshold&&s.time>=(a.wallDamageAt||0)){a.wallDamageAt=s.time+.08;damageWall(s,b,Math.min(280,energy/(material==='glass'?100:350)),point)}
 rubbleImpact(s,a,null,speed,point);
}
function reachRubble(s,p,reach){
 const dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw),dy=-Math.sin(p.pitch||0),cp=Math.cos(p.pitch||0);
 // Aim along the hand ray but also allow a kick towards low fragments.
 for(let t=.36;t<=reach+.4;t+=.25){let x=p.x+dx*cp*t,z=p.z+dz*cp*t,y=p.y+1.05+dy*t;
  if(block(s,x,z,y))break;
  let d=rubbleAt(s,x,y,z,.22,.25)||rubbleAt(s,x,Math.max(p.y+.15,y-.65),z,.22,.25);
  if(d&&!d.heldBy&&!d.frozen)return {d,x,y,z}
 }return null
}
function pushRubble(s,p,hit,a,boost=1){
 let b=hit.d,m=rubbleMass(b),impulse=({殴る:1800,蹴る:3900,超強打:18000,突進:6800}[a]||1800)*boost*s.rules.force;
 let dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw),dy=-Math.sin(p.pitch||0),dv=Math.min(42,impulse/m);
 b.sleep=0;b.quiet=0;b.vx=clamp(b.vx+dx*dv,-65,65);b.vz=clamp(b.vz+dz*dv,-65,65);b.vy=clamp(b.vy+(dy*.7+.22)*dv,-45,55);
 let rx=hit.x-b.x,ry=hit.y-b.y,rz=hit.z-b.z;b.spinX=clamp((b.spinX||0)+ry*dz*dv/Math.max(.25,b.size),-6,6);b.spinZ=clamp((b.spinZ||0)-ry*dx*dv/Math.max(.25,b.size),-6,6);
 b.thrownBy=p.id;b.thrownAt=s.time;
 const localDamage=Math.min(70,impulse/210)*(b.kind===4?2:1);
 if(a==='超強打'||b.kind===4||b.structure)damageRubble(s,b,localDamage*MATERIAL_POWER,undefined,0);
 effect(s,{...hit, id:p.id,x:b.x,y:b.y,z:b.z,size:b.size,energy:.5*m*dv*dv},b.wood?'木の衝突':b.kind===4?'ガラスの衝突':'瓦礫の衝突');
}
export function dropRubble(s,p,throwing=false){
 if(!p?.heldRubble)return false;
 let b=s.debris.find(d=>d.id===p.heldRubble&&d.heldBy===p.id);p.heldRubble=null;
 if(!b)return false;
 delete b.heldBy;b.sleep=0;b.quiet=0;b.vx=p.vx*.6;b.vy=p.vy*.6;b.vz=p.vz*.6;
 if(throwing){let v=clamp(6500/Math.max(120,rubbleMass(b)),4,32),pitch=clamp(p.pitch||0,-1.1,1.1);b.vx+=Math.sin(p.yaw)*Math.cos(pitch)*v;b.vz-=Math.cos(p.yaw)*Math.cos(pitch)*v;b.vy+=-Math.sin(pitch)*v+3;b.spinX=1.4;b.spinZ=.7;b.thrownBy=p.id;b.thrownAt=s.time}
 rebuildRubbleIndex(s);return true
}
function grabRubble(s,p,d){
 if(!d||d.frozen||d.heldBy||d.structure||rubbleMass(d)>(d.wood?6500:1800)||d.size>(d.wood?20:4.2))return false;
 p.heldRubble=d.id;d.heldBy=p.id;d.sleep=0;d.quiet=0;d.vx=d.vy=d.vz=d.spinX=d.spinZ=0;rebuildRubbleIndex(s);return true
}
function heldRubbleStep(s){
 let changed=false;
 for(let b of s.debris){if(!b.heldBy)continue;let p=s.players[b.heldBy];
  if(!p||p.dead||p.hp<=0||p.heldRubble!==b.id||p.grabbedBy){delete b.heldBy;b.sleep=0;changed=true;continue}
  if(b.frozen||p.freeze)continue;
  let distance=1.0+Math.min(1.5,Math.max(b.sx,b.sz)*.50),x=p.x+Math.sin(p.yaw)*distance,z=p.z-Math.cos(p.yaw)*distance,y=p.y+Math.max(.95,Math.min(b.sy*.5,1.65));
  if(block(s,x,z,y)||terrain(x,z,s)>y-.1){dropRubble(s,p);changed=true;continue}
  b.x=x;b.y=y;b.z=z;b.vx=b.vy=b.vz=0;b.rx=b.wood?Math.PI*.46:0;b.rz=0;changed=true
 }
 for(let p of Object.values(s.players))if(p.heldRubble&&!s.debris.some(b=>b.id===p.heldRubble&&b.heldBy===p.id))p.heldRubble=null;
 if(changed)rebuildRubbleIndex(s)
}
function effect(s,p,type){s.fx.push({id:s.nextObject++,x:p.x,y:p.y||0,z:p.z,t:s.time,type,yaw:p.yaw||0,actor:p.id||null,size:p.size||0,energy:p.energy||0,range:p.range||0,...(type==='弾幕着弾'&&abilities[p.type]?.fxColor?{color:abilities[p.type].fxColor}:{})});if(s.fx.length>48)s.fx.shift()}
export function visible(s,p,q,d){for(let k=.35;k<d;k+=1){let f=k/d,b=block(s,p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f,p.y+(q.y-p.y)*f+.8);if(b||treeAt(s,p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f,p.y+(q.y-p.y)*f+.8)||walkTerrain(p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f,s,p.y+(q.y-p.y)*f)>p.y+(q.y-p.y)*f+.8||rubbleAt(s,p.x+(q.x-p.x)*f,p.y+(q.y-p.y)*f+.8,p.z+(q.z-p.z)*f,.03,.7))return false}return true}
const attackData={殴る:[1.65,33,8,12],蹴る:[2.15,53,13,16],投げ:[1.8,57,24,18],衝撃波:[30,80,12,22],引力:[30,-28,6,8],斥力:[220,78,11,25],合成弾:[380,110,15,55],念動力:[25,14,4,20],超強打:[4,72,13,45],重力波:[35,30,19,22],時間停止:[30,0,0,0],突進:[12,20,4,23],星弾:[150,36,9,22],扇状弾幕:[120,24,6,14],螺旋弾幕:[145,27,8,16],直線光線:[260,39,14,40],拳銃:[120,3,1,15],連射銃:[130,2,1,8],散弾銃:[38,5,2,7],追尾弾:[130,30,8,22],円環弾幕:[125,23,7,14],星雨:[100,32,11,20],氷結:[28,0,0,8],時空斬撃:[45,18,4,32],転位:[75,0,0,0],浮遊結界:[18,0,0,0],稲妻:[105,13,2,30],分裂弾:[155,28,9,18],地裂波:[72,24,12,16],旋風:[70,18,18,15],圧縮弾:[195,64,19,34],雷柱:[100,30,16,30],隕石:[110,65,25,50],氷嵐:[135,24,9,18],天衝砲:[320,95,18,65],流星群:[135,85,25,53],震天波:[72,95,21,48],雷嵐:[125,45,17,36],真空断層:[190,70,16,52],星冠弾:[170,58,14,36]}
function release(s,p,q){if(q)q.grabbedBy='';p.holding='';p.holdUntil=0}
function shove(s,p,q,v,up,damage,dx,dz){if(!q||q.dead||q.shield>0||!s.rules.pvp)return;q.healAt=s.time+9;if(p?.id)q.lastAttacker=p.id
// Lift low-impulse hits while preserving high-power attacks and pulls.
if(v>0&&damage>0){
 if(v<80)v=38+v*.525;
 if(up>=0)up=Math.max(up,Math.min(12,6+v*.075));
 damage*=1.12+.55*clamp((45-damage)/40,0,1);
 if(Math.hypot(dx,dz)<.001){dx=q.x-p.x;dz=q.z-p.z;if(Math.hypot(dx,dz)<.001){dx=Math.sin(p.yaw);dz=-Math.cos(p.yaw)}}
}
if(p?.bot){const k=.48+.52*p.bot.difficulty/100;v*=k;up*=k;damage*=k;}
let d=Math.hypot(dx,dz)||1,front=q.guard&&(-dx/d*Math.sin(q.yaw)+dz/d*Math.cos(q.yaw))>.35,guardFactor=front?clamp(.25+Math.abs(v)/100,.32,.78):1,f=guardFactor*s.rules.force*((p?.move||0)>18?1.25:1)
if(q.grabbedBy){let h=s.players[q.grabbedBy];if(h)release(s,h,q);else q.grabbedBy=''}
if(q.holding)release(s,q,s.players[q.holding]);if(q.heldRubble)dropRubble(s,q)
Object.assign(q,{vx:dx/d*clamp(v*f,-150,150),vz:dz/d*clamp(v*f,-150,150),vy:clamp(up*f,-35,35),stun:front?.15:Math.min(2.1,.34+Math.abs(v)*.005),impact:1,fly:0,dash:null,hp:Math.max(0,q.hp-Math.round(damage*guardFactor*s.rules.damage))});q.hitDir={x:dx/d,z:dz/d,at:s.time};if(!front&&Math.abs(v)>22){q.recoverUntil=s.time+1.25;}effect(s,q,'命中')
}
export function crater(s,x,z,r,depth,attackImpact=false){
 if(!s.rules.destruction||Object.keys(s.craters).length>6500)return;
 let cCount=Object.keys(s.craters).length,mCount=Object.keys(s.mounds||{}).length,step=s.craterStep||2,radius=r*4+2,cx=Math.round(x/step),cz=Math.round(z/step),n=Math.ceil(radius/step),volume=0;
 depth=Math.min(depth,162);s.mounds??={};const before=terrain(x,z,s);
 for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){let xx=(cx+i)*step,zz=(cz+j)*step,d=Math.hypot(xx-x,zz-z)/radius;if(d>=1)continue;
  const key=(cx+i)+','+(cz+j),old=s.craters[key]||0;if(!old&&cCount>=6500)continue;if(!old)cCount++;let next=Math.min(450,old+depth*(1-d*d)**2);s.craters[key]=next;volume+=(next-old)*step*step;if(s.mounds[key])delete s.mounds[key]
 }
 // Soil accumulates as a jagged raised lip; excavation is not merely a hole.
 for(let i=-n-2;i<=n+2;i++)for(let j=-n-2;j<=n+2;j++){
  let xx=(cx+i)*step,zz=(cz+j)*step,d=Math.hypot(xx-x,zz-z)/radius;if(d<.83||d>1.29)continue;let key=(cx+i)+','+(cz+j);if(mCount>=6000&&!s.mounds[key])continue;if(!s.mounds[key])mCount++;
  let a=Math.max(0,1-Math.abs(d-1.04)/.22);s.mounds[key]=Math.min(2.8,(s.mounds[key]||0)+a*Math.min(1.5,depth*.25)*(.6+hash(cx+i,cz+j)*.65))
 }
 s.revision++;for(let d of s.debris)if(Math.hypot(d.x-x,d.z-z)<radius+1){d.sleep=0;d.quiet=0}
 const count=attackImpact||radius>45?4:8,chunk=Math.min(1.75,Math.max(.28,Math.cbrt(volume/Math.max(1,count))*.47));
 for(let k=0;k<count;k++){
  let a=hash(k,cx,cz)*Math.PI*2,rad=Math.sqrt(hash(k,cz,cx))*radius*.96,xx=x+Math.cos(a)*rad,zz=z+Math.sin(a)*rad,sz=chunk*(.48+hash(k,cx+1,cz)*.8);
  // Release clods near the pre-impact ground surface, not buried in the new crater.
  fragment(s,xx,Math.max(before-.15,terrain(xx,zz,s)+sz*.6),zz,sz,Math.cos(a)*(2.2+depth*.85),1.5+depth*.46+hash(k,cz)*2,Math.sin(a)*(2.2+depth*.85),false,[sz,sz*.65,sz*.84],2)
 }
 // Excavation that removes foundations also removes their ability to carry load.
 for(let i=Math.floor((x-radius)/48);i<=Math.floor((x+radius)/48);i++)for(let j=Math.floor((z-radius)/48);j<=Math.floor((z+radius)/48);j++){
  let b=building(i,j);if(!b.h)continue;
  if(attackImpact||radius>45||depth>18){
   // Check support across the footprint once, without spawning 32 wall bodies.
   if(s.collapsed[b.id]===0||Math.hypot(b.x-x,b.z-z)>radius+b.w*1.42)continue;
   let unsupported=0;
   for(const dx of [-b.w,0,b.w])for(const dz of [-b.w,0,b.w])
    if(b.base-terrain(b.x+dx,b.z+dz,s)>1.15)unsupported++;
   if(unsupported>=6){
    const q=s.collapseQueue.find(q=>q.id===b.id);
    if(q){q.f=0;q.whole=true;}
    else s.collapseQueue.push({id:b.id,f:0,whole:true,at:s.time+.12,leanX:(x-b.x)/radius,leanZ:(z-b.z)/radius});
   }
   continue
  }
  for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++)for(let [use,kind] of [[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']])if(use){
   let step=b.w*2/GRID,px=b.x-b.w+(ix+.5)*step,pz=b.z-b.w+(iz+.5)*step,part=piece(b,px,pz,b.base+.5,kind);if(b.base-terrain(part.px,part.pz,s)>1.15)breakAt(s,part,1,null)
  }
 }
}
function fractureVolume(s,x,y,z,radius,force,limit=40,power=1){
 if(!s.rules.destruction)return;let candidates=[],trees=[];
 for(let i=Math.floor((x-radius)/48);i<=Math.floor((x+radius)/48);i++)for(let j=Math.floor((z-radius)/48);j<=Math.floor((z+radius)/48);j++){
 let b=building(i,j);if(b.h){let lo=Math.max(0,Math.floor((y-radius-b.base)/3)),hi=Math.min(Math.ceil(b.h/3)-1,Math.floor((y+radius-b.base)/3));
 for(let f=lo;f<=hi;f++)for(let ix=0;ix<GRID;ix++)for(let iz=0;iz<GRID;iz++){
 let step=b.w*2/GRID,px=b.x-b.w+(ix+.5)*step,pz=b.z-b.w+(iz+.5)*step,py=b.base+f*3+1.5;
 for(let [use,kind] of [[true,'slab'],[ix===0||ix===GRID-1,'wallX'],[iz===0||iz===GRID-1,'wallZ']])if(use&&!brokenPiece(s,b,ix,iz,f,kind)){
 let part=piece(b,px,pz,py,kind),d=Math.hypot(part.px-x,part.py-y,part.pz-z);if(d<=radius+Math.max(step,3)*.75)candidates.push({d,b:part})
 }
 }
 }else for(let k=0;k<7;k++){let t=tree(i,j,k);if(t&&!s.broken[t.id]&&Math.hypot(t.x-x,t.y+t.h*.4-y,t.z-z)<radius+t.h*.3)trees.push(t)}
 }
 candidates.sort((a,b)=>a.d-b.d);for(let q of candidates.slice(0,Math.min(limit,power>1?96:50)))breakAt(s,q.b,force,{x,y,z},radius);
 for(let t of trees)breakTree(s,t,(t.x-x)*force*.2,(t.z-z)*force*.2)
 for(const d of s.debris.filter(d=>!d.removed&&d.size>.4&&Math.hypot(d.x-x,d.y-y,d.z-z)<radius+Math.min(d.size*.5,8)).sort((a,b)=>Math.hypot(a.x-x,a.y-y,a.z-z)-Math.hypot(b.x-x,b.y-y,b.z-z)).slice(0,18))damageRubble(s,d,Math.abs(force)*22*power,{x,y,z},force*2.5)

}
function damageWall(s,b,amount,origin){if(!b||!s.rules.destruction)return;let material=panelMaterial(b,origin),glass=material==='glass',key=b.key+(glass?':glass':''),threshold=glass?18:100,n=(s.damage[key]||0)+amount;
 if(n>=threshold){delete s.damage[key];breakAt(s,b,Math.max(1,amount/20),origin||{x:b.px,y:b.py,z:b.pz},glass?Math.min(.9,.35+amount*.01):null,material)}else if(Object.keys(s.damage).length<7000)s.damage[key]=n
}
// High-speed body collisions use the same continuous fracture geometry as
// projectiles. A body has a finite kinetic-energy budget, not a teleport or
// a fixed damage radius. Every wall reduces the remaining speed.
const BODY_MASS=70,bodyEnergy=(vx,vy,vz)=>.5*BODY_MASS*(vx*vx+vy*vy+vz*vz);
function bodyContacts(s,p,x,y,z,vx,vz){
 const n=Math.hypot(vx,vz)||1,ux=-vz/n,uz=vx/n,h=clamp(p.look?.height||1,.75,1.25),hits=new Map();
 for(let a of [.19,.79,1.42])for(let lateral of [-.28,0,.28]){
  let px=x+ux*lateral,pz=z+uz*lateral,py=y+a*h,b=block(s,px,pz,py);if(!b)continue;
  let contact=hits.get(b.key);if(!contact){contact={b,material:'glass',x:0,z:0,n:0};hits.set(b.key,contact)}
  contact.x+=px;contact.z+=pz;contact.n++;if(panelMaterial(b,{x:px,y:py,z:pz})!=='glass')contact.material='concrete';
 }
 return [...hits.values()].map(c=>({...c,x:c.x/c.n,y:y+.80*h,z:c.z/c.n}))
}
function releaseImpactPieces(s,p,from,vx,vy,vz,speed){
 let d=Math.hypot(vx,vy,vz)||1;
 for(let b of s.debris.slice(from)){if(b.removed||b.heldBy)continue;const v=clamp(speed*.32*Math.sqrt(150/Math.max(30,rubbleMass(b))),3,32);
  b.sleep=0;b.quiet=0;b.vx+=vx/d*v;b.vy+=vy/d*v+.55;b.vz+=vz/d*v;b.passageActor=p.id;b.passageUntil=s.time+.35;
 }
}
function collisionEffect(s,p,energy,lost,pass,vx,vz,dash){
 if(s.time<(p.wallHitAt||0))return;
 p.wallHitAt=s.time+.12;
 const damage=pass?Math.min(dash?4:7,Math.max(1,lost/12000)):Math.min(dash?12:30,Math.max(1,energy/12000));
 p.hp=Math.max(0,p.hp-Math.round(damage)*s.rules.damage);p.healAt=s.time+9;
 let n=Math.hypot(vx,vz)||1;p.hitDir={x:-vx/n,z:-vz/n,at:s.time};p.recoverUntil=s.time+(pass?.30:.85);
 effect(s,{...p,energy:Math.max(lost,energy*.05)},'命中');
}
function bodyWallPass(s,p,x,y,z,vx,vy,vz,dash=false){
 let hits=bodyContacts(s,p,x,y,z,vx,vz);if(!hits.length)return {pass:true,scale:1};
 const energy=bodyEnergy(vx,vy,vz);let available=energy;
 if(s.rules.destruction){
  for(let round=0;round<2&&hits.length;round++){
   let changed=false;
   for(let c of hits){const b=c.b,normal=b.kind==='wallX'?Math.abs(vx):b.kind==='wallZ'?Math.abs(vz):Math.max(Math.abs(vy),Math.hypot(vx,vz)*.75);
    const normalEnergy=.5*BODY_MASS*normal**2*(available/Math.max(1,energy));
    // Glass is much easier to perforate than a structural wall/floor.
    const work=c.material==='glass'?2600:b.kind==='slab'?24000:15500;
    if(normalEnergy<work||available<work){if(normalEnergy>800)damageWall(s,b,Math.min(65,normalEnergy/work*65),c);continue}
    const origin={x:c.x,y:b.kind==='slab'?b.py:c.y,z:c.z},radius=1.16+Math.min(.40,Math.sqrt(normalEnergy/180000)*.28),from=s.debris.length;
    if(breakAt(s,b,Math.min(16,normalEnergy/7000),origin,dash?radius*panelScale:radius,c.material)){
     // Defer the surrounding shock until the dash ends so it cannot clear
     // the next collision before it consumes momentum.
     if(dash&&p.dash){
      let wake=dashWakes.get(p.dash);
      if(!wake)dashWakes.set(p.dash,wake=new Map());
      wake.set(b.id,{...origin,r:radius*panelScale})
     }
     available-=work;changed=true;releaseImpactPieces(s,p,from,vx,vy,vz,Math.sqrt(2*available/BODY_MASS));
    }
   }
   if(!changed)break;hits=bodyContacts(s,p,x,y,z,vx,vz);
  }
 }
 const pass=hits.length===0,loss=energy-available;
 collisionEffect(s,p,energy,loss,pass,vx,vz,dash);
 return {pass,scale:pass?Math.sqrt(Math.max(0,available)/Math.max(1,energy)):0};
}
function rubbleBodyPass(s,p,b,vx,vy,vz,dash=false){
 if(!b||b.removed||b.passageActor===p.id&&b.passageUntil>s.time)return {pass:true,scale:1};
 const energy=bodyEnergy(vx,vy,vz),mass=rubbleMass(b),cost=clamp(700+mass*(b.kind===4?4:b.wood?8:13),800,230000);
 if(!s.rules.destruction||b.frozen||energy<cost)return {pass:false,scale:0};
 const from=s.debris.length,dir=Math.hypot(vx,vy,vz)||1;
 damageRubble(s,b,Math.min(200,energy/900),{x:p.x,y:p.y+.75,z:p.z},Math.min(25,dir*.3));
 if(b.removed)releaseImpactPieces(s,p,from,vx,vy,vz,dir);
 else if(mass<850&&!b.structure){let speed=clamp(dir*BODY_MASS/(BODY_MASS+mass)*1.8,3,25);b.sleep=0;b.vx+=vx/dir*speed;b.vy+=vy/dir*speed+.5;b.vz+=vz/dir*speed;b.passageActor=p.id;b.passageUntil=s.time+.30}
 else return {pass:false,scale:0};
 return {pass:true,scale:Math.sqrt(Math.max(0,energy-cost)/Math.max(1,energy))};
}
// Keep combat contact, knockback and incidental collision damage independent.
// The detailed fracture budget is local. Sample the facing facade of every
// intersected tile independently so nearby towers cannot absorb the entire blast.
function spreadImpact(s,x,y,z,radius,volume=false){
 const R=volume?radius:radius*MATERIAL_RADIUS;
 if(!s.rules.destruction)return;
 const R2=R*R;
 if(volume){
  blastSections(s,x,y,z,R);
  // Keep fragments crossing the blast boundary, clear fully engulfed solids.
  for(const d of s.debris){
   if(d.removed||d.structure||d.heldBy||d.frozen)continue;
   const reach=R-.5*Math.hypot(d.sx||d.size,d.sy||d.size,d.sz||d.size);
   if(reach>0&&(d.x-x)**2+(d.y-y)**2+(d.z-z)**2<=reach*reach)d.removed=true
  }
 }
 let trunks=6,remaining=14000-Object.keys(s.broken).length;
 for(let i=Math.floor((x-R)/48);i<=Math.floor((x+R)/48)&&remaining>0;i++)
 for(let j=Math.floor((z-R)/48);j<=Math.floor((z+R)/48)&&remaining>0;j++){
  const b=building(i,j);
  if(!b.h){
   for(let k=0;k<7&&remaining>0;k++){
    const t=tree(i,j,k);if(!t||s.broken[t.id])continue;
    if((t.x-x)**2+(t.z-z)**2+(clamp(y,t.y,t.y+t.h)-y)**2>R2)continue;
    if((t.x-x)**2+(t.z-z)**2>90**2||trunks--<=0||!breakTree(s,t,t.x-x,t.z-z)){s.broken[t.id]=1;s.revision++}
    remaining--
   }
   continue
  }
  const top=s.collapsed[b.id]??Math.ceil(b.h/3);
  if(!top||s.broken[b.id])continue;
  if(volume){blastFloors(s,b,0,top,x-b.x,y-b.base,z-b.z,R,false);continue}
  const dx=x-b.x,dz=z-b.z,axis=Math.abs(dx)>Math.abs(dz),kind=axis?'wallX':'wallZ';
  const step=b.w*2/GRID,mid=clamp(Math.floor(((axis?dz:dx)+b.w)/step),0,GRID-1);
  const f=clamp(Math.floor((y-b.base)/3),0,top-1);
  let changed=false;
  for(let h=Math.max(0,f-1);h<=Math.min(top-1,f+1);h++)
  for(let k=Math.max(0,mid-1);k<=Math.min(GRID-1,mid+1)&&remaining>0;k++){
   const ix=axis?(dx<0?0:GRID-1):k,iz=axis?k:(dz<0?0:GRID-1);
   const key=b.id+':'+kind+','+ix+','+iz+','+h;
   if(s.broken[key])continue;
   const normal=Math.abs(Math.abs(axis?dx:dz)-(b.w-.22));
   const tangent=Math.max(0,Math.abs((axis?dz:dx)+b.w-(k+.5)*step)-step/2);
   const vertical=Math.max(0,Math.abs(y-b.base-h*3-1.5)-1.5);
   if(normal**2+tangent**2+vertical**2>R2)continue;
   s.broken[key]=1;delete s.cuts[key];remaining--;changed=true
  }
  if(changed)s.revision++
 }
}
function attackBreak(s,b,force,origin,radius,material){
 const hit=breakAt(s,b,force,origin,radius,material);
 if(hit)spreadImpact(s,origin.x,origin.y,origin.z,radius*MATERIAL_RADIUS/3,true);
 return hit
}
function attackWall(s,b,amount,origin){
 const power=amount*MATERIAL_POWER,glass=panelMaterial(b,origin)==='glass';
 damageWall(s,b,power,origin);
 if(power>=(glass?18:100))spreadImpact(s,origin.x,origin.y,origin.z,glass?Math.min(.9,.35+power*.01):Math.min(3.8,.38+Math.max(1,power/20)*.52))
}
function attackTree(s,t,amount,vx,vz){chipTree(s,t,amount*MATERIAL_POWER,vx,vz);if(s.broken[t.id])spreadImpact(s,t.x,t.y+1,t.z,t.r)}
function attackRubble(s,b,amount,origin,impulse){damageRubble(s,b,amount*MATERIAL_POWER,origin,impulse)}
// One world-space radius for walls, trees and the ground under the blast.
function materialBlast(s,x,y,z,r,depth,force=3,dig=true){
 if(!s.rules.destruction)return;
 const h=Math.min(18,depth*blastScale);
 const radius=(r*4+2)*Math.sqrt(MATERIAL_POWER*depth/Math.max(.001,h))*MATERIAL_RADIUS/3;
 const altitude=Math.max(0,y-terrain(x,z,s)-2);
 fractureVolume(s,x,y,z,Math.min(radius,10),force,12,MATERIAL_POWER);
 spreadImpact(s,x,y,z,radius,true);
 if(!dig||altitude>=radius)return;
 const section=Math.sqrt(1-(altitude/radius)**2);
 // Coarsen the height field only once, preserving existing save coordinates.
 const step=s.craterStep||2;
 if(step<6){
  for(const name of ['craters','mounds']){
   const map={};
   for(const [key,value] of Object.entries(s[name]||{})){
    const cell=key.split(',').map(v=>Math.round(Number(v)*step/6)).join(',');
    map[cell]=Math.max(map[cell]||0,value)
   }
   s[name]=map
  }
  s.craterStep=6;s.revision++
 }
 crater(s,x,z,(radius*section-2)/4,h*3.6*section,true)
}
function attackVolume(s,x,y,z,radius,force,limit=40){
 fractureVolume(s,x,y,z,radius*blastScale,force,Math.min(32,limit*MATERIAL_POWER),MATERIAL_POWER);
 spreadImpact(s,x,y,z,radius*blastScale*MATERIAL_RADIUS/3,true)
}
function smash(s,x,y,z,vx,vz,strength=1){if(!s.rules.destruction)return;let d=rubbleAt(s,x,y,z,.35);if(d)attackRubble(s,d,strength*25,{x:x-vx,y,z:z-vz},strength*3);let b=block(s,x,z,y);if(b)attackBreak(s,b,strength,{x,y,z},(.38+strength*.52)*panelScale);let t=treeAt(s,x,z,y);if(t)attackTree(s,t,65,vx,vz)}
const shotSpecs={合成弾:[88,6.2],斥力:[55,1.8],圧縮弾:[49,2.8],分裂弾:[45,.78],星弾:[48,1.15],扇状弾幕:[40,.88],螺旋弾幕:[37,.92],直線光線:[150,1.05],拳銃:[155,.35],連射銃:[170,.35],散弾銃:[125,.48],追尾弾:[33,.78],円環弾幕:[32,.82],星雨:[30,.95],時空斬撃:[65,1.5],氷嵐:[44,.83],真空断層:[102,3.5],星冠弾:[52,1.65]};
function projectile(s,p,a,dx,dy,dz,phase=0,powerOverride=null){if(s.shots.length>=240)return;let n=s.nextObject=(s.nextObject||0)+1,[fast,r]=shotSpecs[a]||[110,2],power=powerOverride??(1+(p.lastCastPower===a?(p.lastCharge||0)*.45:0)),range=attackData[a][0]*(1+(power-1)*.45),offset=weapons.includes(a)?0.65:Math.min(2,r+.5);s.shots.push({id:n,owner:p.id,type:a,x:p.x+dx*offset,y:p.y+1.18+dy*offset,z:p.z+dz*offset,vx:dx*fast,vy:dy*fast,vz:dz*fast,life:range/fast,r:r*(barrageTypes.has(a)?.56+.44*power:.76+.24*power),power,hit:{},phase})}
const barrageTypes=new Set(['星弾','扇状弾幕','螺旋弾幕','追尾弾','円環弾幕','星雨','分裂弾','氷嵐']);
const energyTypes=['合成弾','斥力','星弾','扇状弾幕','螺旋弾幕','直線光線','追尾弾','円環弾幕','時空斬撃','圧縮弾','分裂弾','氷嵐','真空断層','星冠弾',...weapons];
function firePattern(s,p,a,pitch){
let yaw=p.yaw,shotIndex=0,fan=(offset,angle=pitch,phase=0)=>{if(p.bot&&p.bot.difficulty<55&&(barrageTypes.has(a)&&a!=='分裂弾'||a==='星冠弾')&&shotIndex++%2)return;let c=Math.cos(angle);projectile(s,p,a,Math.sin(yaw+offset)*c,-Math.sin(angle),-Math.cos(yaw+offset)*c,phase)};
if(a==='扇状弾幕'){for(let i=-7;i<=7;i++)fan(i*.092,pitch);for(let i=-3;i<=3;i++)fan(i*.17,pitch-.12);return}
if(a==='追尾弾'){for(let i=-3;i<=3;i++)fan(i*.18,pitch-(i%2)*.06,i);return}
if(a==='円環弾幕'){for(let i=0;i<24;i++)fan(i*Math.PI/12,0,i);for(let i=0;i<8;i++)fan((i+.5)*Math.PI/4,-.20,i);return}
if(a==='時空斬撃'){for(let i=-1;i<=1;i++)fan(i*.055,pitch,i);return}
if(a==='螺旋弾幕'){if(s.openWorld){if(s.volleys.length<8)s.volleys.push({owner:p.id,yaw:p.yaw,pitch,at:s.time,wave:0,power:1+(p.lastCharge||0)*.45});for(let i=0;i<4;i++)fan(i*Math.PI/2,pitch*.4,i);return}for(let i=0;i<12;i++)fan(i*Math.PI/6,pitch*.4,i);return}
if(a==='星弾'){for(let i=-2;i<=2;i++)fan(i*.115,pitch-(i===0?.07:0),i);return}
if(a==='氷嵐'){for(let i=-6;i<=6;i++)fan(i*.095,pitch+(i%2)*.09,i);return}
if(a==='星冠弾'){for(let i=-4;i<=4;i++)fan(i*.125,pitch-(1-Math.abs(i)/4)*.14,i);return}
if(a==='真空断層'){fan(0,pitch);return}
if(a==='分裂弾'){fan(0);return}
if(a==='散弾銃'){for(let i=-2;i<=2;i++)fan(i*.045,pitch+(i%2)*.04);return}
if(a==='直線光線'){beamAttack(s,p,pitch);return}fan(0);
}
// Obstacles can take damage but never consume range or stop a ray.
function traceRay(s,start,dx,dy,dz,range,width){
 const seen=new Set(),end={...start};
 for(let i=0,n=Math.ceil(range/.22);i<=n;i++){
  const t=Math.min(range,i*.22),x=start.x+dx*t,y=start.y+dy*t,z=start.z+dz*t;
  if(Math.abs(x)>=4999||Math.abs(z)>=4999||y>5000||y< -500)break;
  end.x=x;end.y=y;end.z=z;
  if(y<=walkTerrain(x,z,s,y)+.08){end.ground=true;break}
  if(!s.rules.destruction)continue;
  const b=block(s,x,z,y);
  if(b&&!seen.has(b.key)){
   seen.add(b.key);
   const hit={x,y,z};
   breakAt(s,b,6,hit,width,panelMaterial(b,hit));
   if(block(s,x,z,y)?.key===b.key)breakAt(s,b,6)
  }
  const tree=treeAt(s,x,z,y);
  if(tree&&!seen.has(tree.id)){seen.add(tree.id);breakTree(s,tree,dx*10,dz*10)}
  if(s.debris.length){
   const d=rubbleAt(s,x,y,z,Math.min(.8,width*.3));
   if(d&&!seen.has('r'+d.id)){seen.add('r'+d.id);attackRubble(s,d,170,start,18)}
  }
 }
 return end
}
function beamAttack(s,p,pitch,type='直線光線',charge=p.lastCastPower===type?(p.lastCharge||0):0){
 const heavy=type==='天衝砲',electric=type==='稲妻',boost=1+charge*.45;
 const dx=Math.sin(p.yaw)*Math.cos(pitch),dy=-Math.sin(pitch),dz=-Math.cos(p.yaw)*Math.cos(pitch);
 const width=heavy?2+charge*1.5:1.2,range=heavy?280+charge*85:(electric?105:260)*(1+charge*.2);
 const offset=heavy?1.3:.8,start={x:p.x+dx*offset,y:p.y+(heavy?1.35:1.24)+dy*offset,z:p.z+dz*offset};
 const end=traceRay(s,start,dx,dy,dz,range,width);
 if(end.ground&&heavy)materialBlast(s,end.x,end.y,end.z,1.5,2.8+2*charge);
 const len=Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z);
 for(const q of Object.values(s.players)){
  if(q===p||q.dead)continue;
  const x=q.x-start.x,y=q.y+(heavy?.8:.9)-start.y,z=q.z-start.z;
  const t=clamp(x*dx+y*dy+z*dz,0,len);
  if(Math.hypot(x-t*dx,Math.max(0,Math.abs(y-t*dy)-(heavy?0:.68)),z-t*dz)>=(heavy?width+.6:.66))continue;
  if(heavy)shove(s,p,q,95*(1+charge*.4),18,65*(1+charge*.35),dx,dz);
  else shove(s,p,q,(electric?27:39)*boost,8*boost,(electric?32:40)*boost,dx,dz);
  if(electric&&s.rules.pvp&&!q.shield)q.stun=.75
 }
 s.beams.push({id:s.nextObject++,type,...start,ex:end.x,ey:end.y,ez:end.z,life:heavy?.82:.27,...(heavy?{r:width}:{})});
 if(s.beams.length>16)s.beams.shift();
 effect(s,{...end,range:width*2},heavy?'天衝着弾':'着弾')
}
function lightningStrike(s,p,spot,boost,r,type){
 const {x,z}=spot,b=building(Math.floor(x/48),Math.floor(z/48)),ground=terrain(x,z,s);
 const top=Math.min(4999,Math.max(spot.y+90,b.base+b.h+2)),isStorm=type==='雷嵐';
 const width=isStorm?.7:1.1;
 traceRay(s,{x,y:top,z},0,-1,0,top-ground,width);
 s.beams.push({id:s.nextObject++,type,x,y:top,z,ex:x,ey:ground,ez:z,life:.60,r:width});if(s.beams.length>16)s.beams.shift();
 area(s,p,x,spot.y,z,r,isStorm?45*boost:30*boost,16*boost,isStorm?34*boost:30*boost,type);
 materialBlast(s,x,ground,z,isStorm?.9:1.1,1.9*boost,3.1);
 effect(s,{...spot,range:r},isStorm?'雷嵐着弾':'雷柱着弾');
}
function area(s,p,x,y,z,range,v,up,damage,type){if(s.openWorld&&type!=='時間停止')for(let b of s.debris){let dx=b.x-x,dy=b.y-y,dz=b.z-z,d=Math.hypot(dx,dy,dz);if(d>=range||d<.1||b.frozen||b.heldBy)continue;let a=(1-d/range)*v*.18/Math.sqrt(Math.max(.45,b.size));b.sleep=0;b.vx+=dx/d*a;b.vz+=dz/d*a;b.vy+=Math.max(0,dy/d*a)+up*.08}
if(['斥力','重力波','衝撃波','合成弾'].includes(type))for(let a of s.shots){if(a.owner===p.id||stopped(s,a))continue;let dx=a.x-x,dy=a.y-y,dz=a.z-z,d=Math.hypot(dx,dy,dz);if(d<range&&d>.2){let push=Math.abs(v)*.75*(1-d/range);a.vx+=dx/d*push;a.vy+=dy/d*push;a.vz+=dz/d*push}}
for(let q of Object.values(s.players)){if(q===p||q.dead||q.shield>0)continue;let dx=q.x-x,dz=q.z-z,d=Math.hypot(dx,q.y-y,dz);if(d>range)continue;if(type==='時間停止'){if(s.rules.pvp)q.freeze=3;continue}let f=type==='衝撃波'?1-Math.max(0,d-8)/Math.max(1,range-8)*.38:1-d/range*.6;shove(s,p,q,v*f,up*f,damage*f,dx,dz)}}
function aimPoint(s,p,max){let dx=Math.sin(p.yaw)*Math.cos(p.pitch||0),dz=-Math.cos(p.yaw)*Math.cos(p.pitch||0),dy=-Math.sin(p.pitch||0),x=p.x,z=p.z,y=p.y+1.4;
 for(let t=1;t<=max;t+=.75){x=clamp(p.x+dx*t,-4999,4999);z=clamp(p.z+dz*t,-4999,4999);y=p.y+1.4+dy*t;if(block(s,x,z,y)||y<terrain(x,z,s)+.65){x-=dx*.8;z-=dz*.8;y-=dy*.8;break}}
 return {x,y:Math.max(terrain(x,z,s)+.85,y),z}
}
function stopped(s,o,except=''){return (s.stops||[]).some(f=>f.until>s.time&&f.owner!==except&&Math.hypot(o.x-f.x,o.y-f.y,o.z-f.z)<f.r)}
export function startCast(s,p,a){
 if(!p||!abilities[a]||!p.bag[a]||p.dash||p.dead||p.freeze>0||p.stun>.08||p.grabbedBy||p.cool>.08)return false;
 if(p.cast?.power!==a){p.cast={power:a,at:s.time};p.castPower=a;p.castStart=s.time}
 return true
}
export function cancelCast(p){if(p){p.cast=null;p.castPower='';p.castStart=0}}
export const DASH_DISTANCE=192,DASH_SPEED=100,DASH_COOLDOWN=3.5;
const counterTargets=new WeakMap()
export function prepareCounter(bot,target){
 if(target)counterTargets.set(bot,target)
 else counterTargets.delete(bot)
}
function beginDash(s,p,preferred){
 if(p.bot)return false;
 if(p.dead||p.hp<=0||p.freeze>0||p.stun>.08||p.grabbedBy||p.dash||s.time<(p.dashReady||0))return false;
 const eligible=q=>q&&q!==p&&!q.dead&&q.hp>0&&dist(p,q)<=DASH_DISTANCE;
 let q=s.rules.pvp&&eligible(s.players[preferred])?s.players[preferred]:null;
 if(!q&&s.rules.pvp&&!p.bot)q=Object.values(s.players).filter(eligible).sort((a,b)=>dist(p,a)-dist(p,b))[0];
 let x=q?q.x-p.x:Math.sin(p.yaw),z=q?q.z-p.z:-Math.cos(p.yaw),y=q?clamp(q.y-p.y,-Math.hypot(x,z)*.8,Math.hypot(x,z)*.8):p.air?-Math.sin(p.pitch||0):0;
 if(Math.hypot(x,y,z)<.01){x=Math.sin(p.yaw);z=-Math.cos(p.yaw);y=0}
 let n=Math.hypot(x,y,z)||1;cancelCast(p);if(p.heldRubble)dropRubble(s,p);if(p.holding)release(s,p,s.players[p.holding]);
 const speed=DASH_SPEED;
 p.dash={x:x/n,y:y/n,z:z/n,remaining:DASH_DISTANCE,target:q?.id||'',travel:0,speed};p.dashReady=s.time+DASH_COOLDOWN;
 p.yaw=Math.atan2(x,-z);p.pitch=-Math.atan2(y,Math.hypot(x,z));p.act='突進';p.animDuration=.38;p.anim=.38;p.impact=0;p.vx=p.dash.x*speed;p.vz=p.dash.z*speed;p.vy=p.dash.y*speed;effect(s,p,'突進');return true
}
const dashWakes=new WeakMap();
function finishDash(s,p,hit=false){let d=p.dash;if(!d)return;
 for(const a of dashWakes.get(d)?.values()||[])spreadImpact(s,a.x,a.y,a.z,a.r);
 dashWakes.delete(d);p.dash=null;p.impact=0;p.vx=d.x*(hit?0:4);p.vz=d.z*(hit?0:4);p.vy=0;p.anim=.20;p.cool=Math.max(p.cool,.18)}
function advanceDash(s,p,dt){
 let d=p.dash;if(!d)return;
 if(p.stun>.08||p.grabbedBy){finishDash(s,p,true);return}
 let q=s.players[d.target];
 // Face the selected opponent, and gently steer towards their new position.
 if(q&&!q.dead&&q.hp>0&&s.rules.pvp){let x=q.x-p.x,z=q.z-p.z,h=Math.hypot(x,z),y=clamp(q.y-p.y,-h*.8,h*.8),n=Math.hypot(x,y,z);
  if(n>.04){let f=1-Math.exp(-dt*6);d.x+=(x/n-d.x)*f;d.y+=(y/n-d.y)*f;d.z+=(z/n-d.z)*f;let k=Math.hypot(d.x,d.y,d.z)||1;d.x/=k;d.y/=k;d.z/=k}
 }
 d.speed=Number.isFinite(d.speed)?d.speed:DASH_SPEED;
 const steps=Math.max(1,Math.ceil(Math.min(d.remaining,d.speed*dt)/.25)),t=dt/steps;
 p.yaw=Math.atan2(d.x,-d.z);p.pitch=-Math.atan2(d.y,Math.hypot(d.x,d.z));p.move=Math.min(22,d.speed);p.anim=Math.max(p.anim,.22);
 for(let i=0;i<steps&&p.hp>0;i++){
  const step=Math.min(d.remaining,d.speed*t);p.vx=d.x*d.speed;p.vy=d.y*d.speed;p.vz=d.z*d.speed;
  let x=clamp(p.x+d.x*step,-4999,4999),z=clamp(p.z+d.z*step,-4999,4999),y=clamp(p.y+d.y*step,-500,5000),ground=walkTerrain(x,z,s,p.y);
  if(ground>p.y+.6&&ground>y+.15){finishDash(s,p,true);break}y=Math.max(y,ground);
  let wall=bodyWallPass(s,p,x,y,z,p.vx,p.vy,p.vz,true);if(!wall.pass){finishDash(s,p,true);break}
  d.speed*=wall.scale;
  let tree=treeAt(s,x,z,y+.8);if(tree){if(s.rules.destruction&&d.speed>21){breakTree(s,tree,d.x*d.speed*.3,d.z*d.speed*.3);d.speed*=.94}if(treeAt(s,x,z,y+.8)){finishDash(s,p,true);break}}
  let b=rubbleAt(s,x,y+.75,z,.12,.4);
  if(b){let hit=rubbleBodyPass(s,p,b,d.x*d.speed,d.y*d.speed,d.z*d.speed,true);if(!hit.pass){finishDash(s,p,true);break}d.speed*=hit.scale}
  if(d.speed<15||p.hp<=0){finishDash(s,p,true);break}
  let travel=Math.hypot(x-p.x,y-p.y,z-p.z);if(travel<1e-5){finishDash(s,p,true);break}
  p.x=x;p.y=y;p.z=z;d.remaining=Math.max(0,d.remaining-step);d.travel+=travel;p.vx=d.x*d.speed;p.vy=d.y*d.speed;p.vz=d.z*d.speed;
  if(s.rules.pvp){let enemy=Object.values(s.players).find(q=>q!==p&&!q.dead&&q.hp>0&&Math.hypot(q.x-x,q.z-z)<1.6&&Math.abs(q.y-y)<1.5);
   if(enemy?.bot&&counterTargets.get(enemy)===p&&!p.shield&&!enemy.cool&&!enemy.stun&&!enemy.freeze&&!enemy.grabbedBy&&!enemy.cast){
    counterTargets.delete(enemy);
    finishDash(s,p,true);
    enemy.cool=.9;enemy.act='蹴る';enemy.animDuration=enemy.anim=.38;
    shove(s,enemy,p,53,13,16,-d.x,-d.z);break
   }
   if(enemy){shove(s,p,enemy,64,10,23,d.x,d.z);finishDash(s,p,true);effect(s,p,'命中');break}}
  if(d.remaining<1e-5){finishDash(s,p);break}
 }
}
export function attack(s,p,a,preferred){
 if(!p)return false;
 if(a==='突進')return beginDash(s,p,preferred);
 if(p.dash)return false;
 const power=abilities[a],charge=p.cast?.power===a?chargeFactor(a,s.time-p.cast.at):0;
 cancelCast(p);
 if(p.cool>0||p.dead||p.freeze>0||p.stun>.08||p.grabbedBy)return false;
 let special=powers.includes(a),[reach,v,up,damage]=attackData[a]||[0,0,0,0],gun=weapons.includes(a);
 if(gun){if(p.bot||!s.openWorld||p.weapon!==a)return false;p.weaponUntil=s.time+3}
 else if(special){if(!p.bag[a])return false;if((a==='旋風'||a==='引力')&&s.fields.length>=12||['地裂波','震天波','雷嵐'].includes(a)&&s.storms.length>=10||['隕石','圧縮弾','分裂弾','流星群','星冠弾'].includes(a)&&s.shots.length>=220)return false;if(--p.bag[a]<=0)delete p.bag[a]}
 else if(!reach)return false;
 let boost=special?1+charge*.45:1;reach*=special?1+charge*.20:1;v*=boost;up*=boost;damage*=boost;
 p.lastCharge=charge;p.lastCastPower=a;
let dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw),pitch=clamp(p.pitch||0,-1.25,1.25),dy=-Math.sin(pitch),cp=Math.cos(pitch)
p.cool=gun?({拳銃:.33,連射銃:.13,散弾銃:.78}[a]):special?.72:.38;p.act=a;p.animDuration=special?(power?.anim||.65):.38;p.anim=p.animDuration;if(['天衝砲','流星群','震天波','雷嵐','真空断層','星冠弾'].includes(a))p.cool=p.bot?2.8:1.35;effect(s,{...p,range:special?Math.min(80,reach||4):0},a)
if(a==='飛行'){p.fly=p.fly>0?0:35;return}
if(a==='浮遊結界'){p.fly=14;p.shield=5;return}
if(a==='氷結'){for(let q of Object.values(s.players))if(q!==p&&!q.dead&&s.rules.pvp&&dist(p,q)<28){if(q.shield>0)continue;shove(s,p,q,31,10,18,q.x-p.x,q.z-p.z);q.freeze=2.5}return}
if(a==='転位'){let target=Object.values(s.players).filter(q=>q!==p&&!q.dead&&dist(p,q)<75).sort((a,b)=>dist(p,a)-dist(p,b))[0];if(target&&s.rules.pvp){for(let k of ['x','y','z']){let v=p[k];p[k]=target[k];target[k]=v}}return}
if(a==='稲妻'){beamAttack(s,p,pitch,'稲妻');return}
if(a==='天衝砲'){beamAttack(s,p,pitch,'天衝砲',charge);return}
if(a==='流星群'){
 const point=aimPoint(s,p,80+charge*55),n=p.bot&&p.bot.difficulty<55?3:5+Math.round(charge*2);
 for(let i=0;i<n&&s.shots.length<220;i++){let theta=i*2.399+hash(i,s.nextObject)*.3,rad=i===0?0:9+hash(i,31)*19,x=point.x+Math.sin(theta)*rad,z=point.z+Math.cos(theta)*rad,y=Math.min(4950,Math.max(point.y,terrain(x,z,s))+65+i*11);
  s.shots.push({id:s.nextObject++,owner:p.id,type:a,x,y,z,vx:0,vy:-44-charge*15,vz:0,life:3.7,r:2.1+charge*.8,power:boost,hit:{}})}
 effect(s,{...point,range:29+charge*10},'流星予兆');return
}
if(a==='雷嵐'){
 const spot=aimPoint(s,p,75+charge*50);s.storms.push({type:a,owner:p.id,...spot,at:s.time,step:0,total:p.bot&&p.bot.difficulty<55?3:5+Math.round(charge*2),power:boost,hit:{}});effect(s,{...spot,range:22+charge*8},'雷嵐予兆');return
}
if(a==='震天波'){
 s.storms.push({type:a,owner:p.id,x:p.x,y:p.y,z:p.z,at:s.time,step:0,total:12,power:boost,range:65+charge*18,hit:{}});
 effect(s,{...p,range:65+charge*18},'震天波展開');return
}
if(a==='隕石'){
 const point=aimPoint(s,p,65+charge*45);if(s.shots.length>=220)return;
 const y=Math.min(4950,point.y+56+charge*30);s.shots.push({id:s.nextObject++,owner:p.id,type:a,x:point.x,y,z:point.z,vx:0,vy:-42-charge*16,vz:0,life:3,r:2.3+charge*1.4,power:boost,hit:{}});
 effect(s,{...point,range:14+charge*7},'隕石予兆');return
}
if(a==='雷柱'){const spot=aimPoint(s,p,62+charge*38);lightningStrike(s,p,spot,boost,10+charge*6,a);return}
if(a==='地裂波'){
 if(s.storms.length>=10)return;
 s.storms.push({owner:p.id,x:p.x,z:p.z,dx,dz,at:s.time,step:0,total:6+Math.round(charge*3),power:boost,hit:{}});
 return
}
if(a==='旋風'){
 const spot=aimPoint(s,p,32+charge*30);if(s.fields.length<12)s.fields.push({id:s.nextObject++,owner:p.id,type:a,...spot,life:4.2+charge,r:16+charge*10,power:boost,fractureAt:0});
 effect(s,{...spot,range:16+charge*10},'旋風中心');return
}
if(a==='星雨'){let point=aimPoint(s,p,45+charge*55),x=point.x,z=point.z,y=Math.max(terrain(x,z,s)+27,point.y+27);for(let i=0;i<(p.bot&&p.bot.difficulty<55?16:28);i++){if(s.shots.length>=240)break;let a=hash(i,s.time)*Math.PI*2,r=3+hash(i,9)*21;s.shots.push({id:s.nextObject++,owner:p.id,type:'星雨',x:x+Math.cos(a)*r,y:y+hash(i,7)*18,z:z+Math.sin(a)*r,vx:dx*2,vy:-34,vz:dz*2,r:.88+charge*.25,life:3,power:boost,hit:{}})}return}
if(a==='障壁'){p.shield=10;return}
if(a==='回復'){p.hp=Math.min(MAX_HP,p.hp+30);return}
if(a==='修復'){s.revision++;s.collapseQueue=(s.collapseQueue||[]).filter(q=>{let [i,j]=q.id.split(',').map(Number);return Math.hypot(i*48+24-p.x,j*48+24-p.z)>=120});for(let k of Object.keys(s.collapsed||{})){let [x,z]=k.split(',').map(Number);if(Math.hypot(x*48+24-p.x,z*48+24-p.z)<120)delete s.collapsed[k]}for(let map of [s.broken,s.cuts||{}])for(let k of Object.keys(map)){let [x,z]=k.split(':')[0].split(',').map(Number);if(Math.hypot(x*48+24-p.x,z*48+24-p.z)<120)delete map[k]}for(let k of Object.keys(s.craters||{})){let [x,z]=k.split(',').map(Number);if(Math.hypot(x*(s.craterStep||24)-p.x,z*(s.craterStep||24)-p.z)<120)delete s.craters[k]}for(let k of Object.keys(s.mounds||{})){let [x,z]=k.split(',').map(Number);if(Math.hypot(x*(s.craterStep||24)-p.x,z*(s.craterStep||24)-p.z)<120)delete s.mounds[k]}s.debris=s.debris.filter(d=>Math.hypot(d.x-p.x,d.z-p.z)>120);return}
if(a==='瞬間移動'){for(let k=45+40*charge;k>0;k-=1){let x=clamp(p.x+dx*cp*k,-4999,4999),z=clamp(p.z+dz*cp*k,-4999,4999),y=clamp(p.y+dy*k,-500,5000);if(!block(s,x,z,y+.8)&&(!caveAt(p.x,p.z)||p.y>=-450||caveAt(x,z))){p.x=x;p.z=z;p.y=Math.max(walkTerrain(x,z,s,y),y);p.vx=p.vy=p.vz=0;break}}return}
if(energyTypes.includes(a)){firePattern(s,p,a,pitch);return}
if(a==='引力'){let n=s.nextObject++,point=aimPoint(s,p,18+charge*26);s.fields.push({id:n,owner:p.id,type:a,...point,life:2.6+charge,r:26+charge*13,power:boost,fractureAt:0});return}
if(a==='時間停止'){s.stops??=[];s.stops.push({id:s.nextObject++,owner:p.id,x:p.x,y:p.y+1,z:p.z,r:30+charge*13,until:s.time+2.3+charge*1.7});if(s.stops.length>5)s.stops.shift();return}
if(a==='念動力'){let point=aimPoint(s,p,12+charge*20);area(s,p,point.x,point.y,point.z,10+charge*6,37*boost,11*boost,28*boost,a);if(s.rules.destruction)attackVolume(s,point.x,point.y,point.z,2+charge*2,1.2*boost,10);effect(s,point,'念動力');return}
if(['衝撃波','重力波'].includes(a)){area(s,p,p.x,p.y,p.z,reach,v,up,damage,a);if(s.rules.destruction){if(a==='衝撃波')materialBlast(s,p.x,p.y+1,p.z,1,1.3,3*boost);else attackVolume(s,p.x,p.y+1,p.z,10+charge*5,3*boost,50)}return}
if(a==='投げ'&&p.heldRubble){dropRubble(s,p,true);p.anim=.5;return}
if(a==='投げ'&&p.holding){let q=s.players[p.holding];release(s,p,q);shove(s,p,q,76,22,18,dx,dz);p.anim=.5;return}
let targets=Object.values(s.players).filter(q=>{let d=dist(p,q);return q!==p&&!q.dead&&!q.grabbedBy&&!q.shield&&d<=reach&&((q.x-p.x)*dx+(q.z-p.z)*dz)>=d*.42&&(special||visible(s,p,q,d))}).sort((a,b)=>dist(p,a)-dist(p,b))
if(a==='投げ'&&targets[0]&&s.rules.pvp&&!targets[0].guard){let q=targets[0];if(q.holding)release(s,q,s.players[q.holding]);if(q.heldRubble)dropRubble(s,q);p.holding=q.id;p.holdUntil=s.time+2.2;q.grabbedBy=p.id;q.vx=q.vy=q.vz=0;q.anim=.4;p.cool=.22;return}
if(a==='投げ'&&s.rules.destruction){let h=reachRubble(s,p,2.35);if(h&&grabRubble(s,p,h.d))return;
 let dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw);for(let k=.65;k<2.4;k+=.35){let x=p.x+dx*k,z=p.z+dz*k;if(block(s,x,z,p.y+.75))break;let t=treeAt(s,x,z,p.y+.8);if(t){let d=breakTree(s,t,dx*3,dz*3);if(d)grabRubble(s,p,d);return}}
}
if(s.rules.destruction&&['殴る','蹴る','超強打'].includes(a)){let h=reachRubble(s,p,reach);if(h){
 if(h.d.structure)spreadImpact(s,h.x,h.y,h.z,(.38+(special?5:1)*.52)*panelScale*MATERIAL_RADIUS/3,true);
 else pushRubble(s,p,h,a,boost);
 return
}}
let q=targets[0];if(q){let combo=a==='殴る'?(p.combo=(s.time-(p.lastHit||0)<1.3?(p.combo||0)+1:1)):0;p.lastHit=s.time;shove(s,p,q,v*(combo%3===0&&combo?1.9:1),up,damage,q.x-p.x,q.z-p.z)}
if(s.rules.destruction&&['超強打','蹴る','殴る'].includes(a))for(let k=.5;k<=reach+.4;k+=special?1:.35)smash(s,p.x+k*dx,p.y+.8,p.z+k*dz,dx*v*.2,dz*v*.2,special?5:1)
}
function blastProjectile(s,p,a){
 const meteor=a.type==='隕石',shower=a.type==='流星群',crown=a.type==='星冠弾',boost=a.power||1,r=(meteor?16:shower?12:crown?7.2:12)*boost;
 if(s.rules.destruction){
   materialBlast(s,a.x,a.y,a.z,meteor?2.4:shower?1.2:crown?.65:1.6,meteor?6*boost:shower?3.8*boost:crown?1.5*boost:3*boost,meteor?4:shower?3.3:crown?2.5:3.2);
 }
 area(s,p,a.x,a.y,a.z,r,meteor?65:shower?65:crown?43:48,meteor?22:shower?21:16,meteor?48:shower?35:crown?23:31,a.type);
 a.detonated=true;effect(s,{...a,range:r},meteor?'隕石着弾':shower?'流星着弾':crown?'星冠爆発':'圧縮爆発');a.life=0;
}
function barrageImpact(s,p,a,b=null,tr=null,ground=false){
 const power=a.power||1,r=a.r||.8,strong=a.type==='星弾'||a.type==='星雨'||a.type==='氷嵐';
 if(s.rules.destruction){
  if(a.type!=='星雨'&&(b||!ground&&!tr)){const force=(strong?105:74)*power,radius=Math.min(2.2,r*(strong?1.65:1.35))*panelScale;
   if(b)breakAt(s,b,force/23,a,radius,panelMaterial(b,a));
   spreadImpact(s,a.x,a.y,a.z,radius*MATERIAL_RADIUS,true)
  }
  if(tr)attackTree(s,tr,(strong?95:62)*power,a.vx*.10,a.vz*.10);
  if(a.type==='星雨'){const dig=s.time>=(s._rainDigAt||0);if(dig)s._rainDigAt=s.time+.13;materialBlast(s,a.x,a.y,a.z,.36,.65*power,3,dig)}
 }
 // The impact impulse is local; one nearby player receives the blast rather
 // than a global player scan repeated for every pellet along its trajectory.
 if(b||ground||tr)area(s,p,a.x,a.y,a.z,2.4+r,12*power,4,5*power,a.type);
 effect(s,{...a,range:Math.max(2,r*2.2)},'弾幕着弾');a.life=0
}
function tickObjects(s,dt){
for(let f of s.storms||[]){const p=s.players[f.owner];if(!p){f.step=f.total;continue}if(f.step>=f.total||s.time<f.at+f.step*(f.type==='雷嵐'?.21:.12))continue;
 if(f.type==='雷嵐'){
  let i=f.step++,theta=i*2.399,rad=i===0?0:8+hash(i,13)*15,x=f.x+Math.sin(theta)*rad,z=f.z+Math.cos(theta)*rad,y=Math.max(terrain(x,z,s)+.85,f.y);
  lightningStrike(s,p,{x,y,z},f.power,10*f.power,'雷嵐');continue
 }
 if(f.type==='震天波'){
  let i=++f.step,r=f.range*i/f.total,prev=f.range*(i-1)/f.total;
  for(let q of Object.values(s.players))if(q!==p&&!q.dead&&!f.hit[q.id]){let d=Math.hypot(q.x-f.x,q.y-f.y,q.z-f.z);if(d>=Math.max(0,prev-5)&&d<=r+3){f.hit[q.id]=1;shove(s,p,q,95*f.power*(1-.35*d/f.range),20,45*f.power,q.x-f.x,q.z-f.z)}}
  if(s.rules.destruction){let theta=i*2.399,x=f.x+Math.cos(theta)*r,z=f.z+Math.sin(theta)*r,y=terrain(x,z,s);materialBlast(s,x,y+1,z,.58,1.2*f.power,2.5,i%2===0);effect(s,{x,y,z,range:7},'震天衝突')}
  continue
 }
 const x=f.x+f.dx*(f.step+1)*7,z=f.z+f.dz*(f.step+1)*7,y=terrain(x,z,s),r=5.5*f.power;f.step++;
 if(s.rules.destruction){materialBlast(s,x,y+1,z,.40,.8*f.power,1.8)}
 for(let q of Object.values(s.players))if(q!==p&&!q.dead&&!f.hit[q.id]&&Math.hypot(q.x-x,q.y-y,q.z-z)<r){f.hit[q.id]=1;shove(s,p,q,36*f.power,12,24,q.x-x,q.z-z)}
 effect(s,{x,y,z,range:r},'地裂衝突');
}s.storms=(s.storms||[]).filter(f=>f.step<f.total);

s.stops=(s.stops||[]).filter(f=>f.until>s.time);for(let b of s.debris)b.frozen=stopped(s,b);
for(let b of s.beams||[])b.life-=dt;s.beams=(s.beams||[]).filter(b=>b.life>0);
for(let v of s.volleys||[]){let p=s.players[v.owner];if(!p||p.dead){v.wave=4;continue}if(s.time>=v.at+(v.wave+1)*.20&&v.wave<4){v.wave++;for(let i=0;i<4;i+=p.bot&&p.bot.difficulty<55?2:1){let yaw=v.yaw+i*Math.PI/2+v.wave*.33,angle=v.pitch*.4-(v.wave%2)*.10,cp=Math.cos(angle);projectile(s,p,'螺旋弾幕',Math.sin(yaw)*cp,-Math.sin(angle),-Math.cos(yaw)*cp,v.wave,v.power)}}}s.volleys=(s.volleys||[]).filter(v=>v.wave<4)
let rubbleCount=s.debris.length;advanceCollapse(s);if(s.debris.length!==rubbleCount)rebuildRubbleIndex(s);for(let f of s.fields){if(stopped(s,f))continue;f.life-=dt;let p=s.players[f.owner];if(!p)continue;
if(f.type==='旋風'&&f.life<=0){
 area(s,p,f.x,f.y,f.z,f.r*1.15,55*f.power,18,26*f.power,'旋風');
 effect(s,{x:f.x,y:f.y,z:f.z,range:f.r},'衝撃波');continue
}
for(let q of Object.values(s.players)){if(q===p||q.dead||q.shield||!s.rules.pvp)continue;let x=f.x-q.x,z=f.z-q.z,y=f.y-q.y,d=Math.hypot(x,y,z);if(d>f.r||d<1)continue;let a=56*(f.power||1)*(1-d/f.r)*(p.bot?.66:1);if(f.type==='旋風'){q.vx+=(x*.36-z*.80)/d*a*dt;q.vz+=(z*.36+x*.80)/d*a*dt;q.vy+=Math.max(1,16*(1-d/f.r))*dt}else{q.vx+=x/d*a*dt;q.vz+=z/d*a*dt;q.vy+=y/d*a*dt;}q.stun=Math.max(.14,q.stun);q.impact=1}
if(s.rules.destruction){for(let b of s.debris){let x=f.x-b.x,y=f.y-b.y,z=f.z-b.z,d=Math.hypot(x,y,z);if(d>f.r||d<1||b.frozen||b.heldBy)continue;let a=55*(f.power||1)*(1-d/f.r)*dt;b.sleep=0;if(f.type==='旋風'){b.vx+=(x*.30-z*.85)/d*a;b.vz+=(z*.30+x*.85)/d*a;b.vy+=a*.55}else{b.vx+=x/d*a;b.vy+=y/d*a;b.vz+=z/d*a}}
if(s.time>=(f.fractureAt||0)){f.fractureAt=s.time+(f.type==='旋風'?.55:.38);attackVolume(s,f.x,f.y,f.z,f.type==='旋風'?7:12,-2.2,8)}}}
s.fields=s.fields.filter(f=>f.life>0)
for(let a of s.shots){if(stopped(s,a))continue;a.life-=dt;let p=s.players[a.owner];if(!p){a.life=0;continue}if(a.type==='分裂弾'&&!a.split){a.age=(a.age||0)+dt;if(a.age>.62){let angle=Math.atan2(a.vx,-a.vz),speed=Math.hypot(a.vx,a.vy,a.vz),n=0;for(let i=-2;i<=2&&s.shots.length<220;i++){let yaw=angle+i*.18;s.shots.push({...a,id:s.nextObject++,vx:Math.sin(yaw)*speed*1.15,vy:a.vy+(i%2)*2,vz:-Math.cos(yaw)*speed*1.15,split:1,r:.63,life:2.9,hit:{}});n++}if(n){effect(s,{...a,range:5},'分裂');a.life=0;continue}}}
if(a.type==='追尾弾'){let q=Object.values(s.players).filter(q=>q!==p&&!q.dead&&dist(q,a)<45).sort((q,r)=>dist(q,a)-dist(r,a))[0];if(q){let x=q.x-a.x,y=q.y+.85-a.y,z=q.z-a.z,n=Math.hypot(x,y,z)||1,k=Math.min(1,dt*2.6);a.vx+=(x/n*33-a.vx)*k;a.vy+=(y/n*33-a.vy)*k;a.vz+=(z/n*33-a.vz)*k}}for(let f of s.fields){if(f.type!=='引力'||f.life<=0||stopped(s,f)||a.type==='斥力'||a.type==='合成弾')continue;let x=f.x-a.x,y=f.y-a.y,z=f.z-a.z,d=Math.hypot(x,y,z);if(d>1&&d<f.r){let strength=28*(1-d/f.r)*dt*(f.power||1);a.vx+=x/d*strength;a.vy+=y/d*strength;a.vz+=z/d*strength}}let speed=Math.hypot(a.vx,a.vy,a.vz),steps=Math.max(1,Math.ceil(speed*dt/(weapons.includes(a.type)?.38:.78)));for(let k=0;k<steps&&a.life>0;k++){let t=dt/steps;a.x+=a.vx*t;a.y+=a.vy*t;a.z+=a.vz*t
if(Math.abs(a.x)>5000||Math.abs(a.z)>5000||a.y>5000||a.y< -500){a.life=0;break}
if(a.type==='斥力'){let f=s.fields.find(f=>f.type==='引力'&&f.life>0&&Math.hypot(f.x-a.x,f.y-a.y,f.z-a.z)<4.5);if(f){f.life=0;a.type='合成弾';a.r=6.2;a.life=attackData.合成弾[0]/78;let k=78/(speed||1);a.vx*=k;a.vy*=k;a.vz*=k;effect(s,a,'合成弾')}}
let explosive=['隕石','圧縮弾','流星群','星冠弾'].includes(a.type),piercing=['合成弾','真空断層'].includes(a.type),strong=piercing||a.type==='斥力',barrage=barrageTypes.has(a.type);if(explosive){let target=Object.values(s.players).some(q=>q!==p&&!q.dead&&s.rules.pvp&&Math.hypot(q.x-a.x,Math.max(0,Math.abs(q.y+.9-a.y)-.68),q.z-a.z)<a.r+.35);if(target||a.y<=walkTerrain(a.x,a.z,s,a.y)+a.r*.65||block(s,a.x,a.z,a.y)||treeAt(s,a.x,a.z,a.y)||rubbleAt(s,a.x,a.y,a.z,.6)){blastProjectile(s,p,a);break}}if(['時空斬撃','真空断層'].includes(a.type)&&(!a.nextFracture||a.nextFracture<s.time)){a.nextFracture=s.time+(a.type==='真空断層'?.14:.09);if(a.type==='真空断層')materialBlast(s,a.x,a.y,a.z,1.1,2,3.7,false);else attackVolume(s,a.x,a.y,a.z,1.7,2,4)}if(s.openWorld&&a.type==='合成弾'&&(!a.nextDig||a.nextDig<s.time)){a.nextDig=s.time+.28;let h=terrain(a.x,a.z,s);if(h>a.y-a.r&&h<a.y+1){materialBlast(s,a.x,a.y,a.z,1,Math.min(2.5,(h-a.y+a.r)*.45))}}if(s.openWorld&&a.type==='合成弾'&&(a.nextFracture===undefined||a.nextFracture<s.time)){a.nextFracture=s.time+.12;materialBlast(s,a.x,a.y,a.z,3,9,3,false)}let ground=walkTerrain(a.x,a.z,s,a.y);if(a.y<ground+(strong?.6:.08)){if(barrage){barrageImpact(s,p,a,null,null,true);break}if(!strong){effect(s,a,'着弾');a.life=0;break}if(a.type==='真空断層'){materialBlast(s,a.x,a.y,a.z,1.1,2);effect(s,{...a,range:7},'断層着弾');a.life=0;break}materialBlast(s,a.x,a.y,a.z,a.type==='合成弾'?3:1,a.type==='合成弾'?9:2.8);area(s,p,a.x,a.y,a.z,a.type==='合成弾'?20:16,a.type==='合成弾'?45:30,12,45,a.type);effect(s,a,a.type==='合成弾'?'紫の爆発':'赤の爆発');a.life=0;break}
let obstacle=rubbleAt(s,a.x,a.y,a.z,Math.min(a.r*.25,1.0));if(obstacle&&!a.hit['r:'+obstacle.id]){
a.hit['r:'+obstacle.id]=1;if(!obstacle.structure||(!strong&&!barrage))attackRubble(s,obstacle,(strong?180:barrage?95:weapons.includes(a.type)?18:35)*(a.power||1),{x:a.x-a.vx*.05,y:a.y-a.vy*.05,z:a.z-a.vz*.05},strong?22:barrage?8:3);
if(!piercing){if(barrage){barrageImpact(s,p,a);break}if(strong){materialBlast(s,a.x,a.y,a.z,1,2.8);area(s,p,a.x,a.y,a.z,16,30,8,30,a.type);effect(s,a,'赤の爆発')}else effect(s,a,'着弾');a.life=0;break}}
let b=block(s,a.x,a.z,a.y),tr=treeAt(s,a.x,a.z,a.y);if(b||tr){if(barrage){barrageImpact(s,p,a,b,tr);break}if(!s.rules.destruction){a.life=0;break}if(!strong){if(b)attackWall(s,b,a.type==='直線光線'?80:weapons.includes(a.type)?8:18,a);if(tr)attackTree(s,tr,a.type==='直線光線'?65:weapons.includes(a.type)?11:19,a.vx*.03,a.vz*.03);effect(s,a,'着弾');a.life=0;break}if(piercing){
 if(a.type==='真空断層')materialBlast(s,a.x,a.y,a.z,1.1,2,3.7,false);
 else materialBlast(s,a.x,a.y,a.z,3,9,3,false)
}if(a.type==='斥力'){materialBlast(s,a.x,a.y,a.z,1,2.8);area(s,p,a.x,a.y,a.z,16,30,8,30,a.type);effect(s,a,'赤の爆発');a.life=0;break}}
for(let q of Object.values(s.players)){if(q===p||q.dead||a.hit[q.id]||!s.rules.pvp||Math.hypot(q.x-a.x,Math.max(0,Math.abs(q.y+.9-a.y)-.68),q.z-a.z)>a.r+.35)continue;a.hit[q.id]=1;if(q.shield){if(!strong&&a.reflected!==q.id){a.owner=q.id;a.reflected=q.id;a.vx*=-.78;a.vy*=-.78;a.vz*=-.78;a.hit={};a.hit[q.id]=1;effect(s,q,'障壁');break}a.life=0;break}let data=attackData[a.type];shove(s,p,q,data[1]*(a.power||1),data[2],data[3]*(a.power||1),a.vx,a.vz);if(a.type==='氷嵐')q.freeze=Math.max(q.freeze||0,1.1);if(!piercing){if(a.type==='斥力'){materialBlast(s,a.x,a.y,a.z,1,2.8);for(let b of s.debris){let dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz);if(d<12&&d>.1&&!b.heldBy&&!b.frozen){b.sleep=0;b.vx+=dx/d*10*(1-d/12);b.vy+=dy/d*10*(1-d/12);b.vz+=dz/d*10*(1-d/12)}}}a.life=0;effect(s,a,a.type==='斥力'?'赤の爆発':barrage?'弾幕着弾':'着弾');break}}
}}
for(let a of s.shots)if(a.life<=0&&!a.detonated&&a.type==='圧縮弾'&&s.players[a.owner]&&Math.abs(a.x)<5000&&Math.abs(a.z)<5000&&a.y<5000&&a.y>-500){a.detonated=true;blastProjectile(s,s.players[a.owner],a)}
s.shots=s.shots.filter(a=>a.life>0)
stepRubble(s,dt,floorAt,block,(a,b,v,p)=>rubbleImpact(s,a,b,v,p),(a,b,v,p)=>rubbleWallImpact(s,a,b,v,p))
}

export function tick(s,inputs,dt,elapsed=dt){
s.time+=elapsed;heldRubbleStep(s);tickObjects(s,dt);s.fx=s.fx.filter(e=>e.t>s.time-1.1)
for(let [k,t] of Object.entries(s.taken))if(t<=s.time)delete s.taken[k]
for(let p of Object.values(s.players)){
let u=inputs[p.id]||{};p.talk=Math.max(0,(p.talk||0)-dt*2)
if(p.bot&&(p.dead||p.hp<=0)){
 dropRubble(s,p);
 for(const q of Object.values(s.players)){
  if(q.holding===p.id)q.holding='';
  if(q.grabbedBy===p.id)q.grabbedBy='';
 }
 delete inputs[p.id];delete s.players[p.id];
 continue
}
if(p.dead){if(s.time>=p.dead){if(s.openWorld)spawn(p,0,0,s);else spawn(p)}continue}
if(p.hp<=0){p.dash=null;dropRubble(s,p);if(p.holding)release(s,p,s.players[p.holding]);if(p.grabbedBy&&s.players[p.grabbedBy])release(s,s.players[p.grabbedBy],p);p.dead=s.time+s.rules.respawn;continue}
if(s.openWorld&&p.hp<MAX_HP&&s.time>(p.healAt||0))p.hp=Math.min(MAX_HP,p.hp+6*dt)
for(let k of ['cool','stun','freeze','fly','shield','anim'])p[k]=Math.max(0,(p[k]||0)-elapsed);if(s.rules.pvp&&stopped(s,{x:p.x,y:p.y+.8,z:p.z},p.id))p.freeze=Math.max(p.freeze,Math.min(.15,elapsed+.08));if(p.cast&&(!p.bag[p.cast.power]||p.freeze||p.stun>.08||s.time-p.cast.at>12))cancelCast(p)
if(p.grabbedBy){let h=s.players[p.grabbedBy];if(h&&!h.dead&&h.holding===p.id&&h.holdUntil>s.time){p.x=h.x+Math.sin(h.yaw)*1.1;p.z=h.z-Math.cos(h.yaw)*1.1;p.y=h.y+.5;p.yaw=h.yaw+Math.PI;p.vx=p.vy=p.vz=0;continue}if(h)release(s,h,p);p.grabbedBy=''}if(p.holding&&p.holdUntil<s.time){let q=s.players[p.holding];release(s,p,q);shove(s,p,q,27,12,8,Math.sin(p.yaw),-Math.cos(p.yaw))}if(p.freeze>0)continue
let dx=clamp(+u.x||0,-1,1),dz=clamp(+u.z||0,-1,1),speed=s.rules.speed
p.yaw=Number.isFinite(u.yaw)?u.yaw:p.yaw;p.pitch=Number.isFinite(u.pitch)?u.pitch:0;p.guard=!!u.guard;p.near=!!u.near;p.mic=!!u.mic;p.pose=['座る','手を振る','寝る'].includes(u.pose)?u.pose:''
let target=s.players[u.target]
if(target&&target!==p&&!target.dead){let x=target.x-p.x,z=target.z-p.z,d=Math.hypot(x,z);if(u.aim)p.yaw=Math.atan2(x,-z);if(u.follow&&d>1.1){dx=x/d;dz=z/d;speed=s.rules.speed}if(u.autoGuard&&target.anim&&dist(p,target)<3)p.guard=true}
let inputMagnitude=Math.hypot(dx,dz);if(inputMagnitude>1){dx/=inputMagnitude;dz/=inputMagnitude}
let ground=Math.max(floorAt(s,p.x,p.z,p.y),rubbleFloor(s,p.x,p.z,p.y+.05)),air=p.y>ground+.06
p.air=air;p.move=Math.min(22,Math.hypot(p.vx,p.vz))
if(p.dash){advanceDash(s,p,dt);continue}
if(!p.stun){if((!air&&!p.impact)||p.fly){let a=1-Math.exp(-dt*(inputMagnitude<.08?15:12));p.vx+=(dx*speed-p.vx)*a;p.vz+=(dz*speed-p.vz)*a}else if(!p.impact){let a=1-Math.exp(-dt*4.3);p.vx+=(dx*speed-p.vx)*a;p.vz+=(dz*speed-p.vz)*a}else if(u.recover){p.vx*=.92;p.vz*=.92;p.vy=Math.max(-15,p.vy);p.impact=0}
if(p.fly)p.vy+=( (u.jump?15:u.guard?-15:0)-p.vy)*Math.min(1,dt*6)
else if(!air&&u.jump&&!p.jumpHeld){p.vy=Math.sqrt(2*3.6*s.rules.gravity);p.impact=0}p.jumpHeld=!!u.jump
if((u.auto||u.counter&&target?.anim)&&Object.values(s.players).some(q=>q!==p&&!q.dead&&dist(p,q)<1.65&&(q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw)>0))attack(s,p,p.holding?'投げ':u.combo&&p.combo%3===2?'蹴る':'殴る')}
let steps=Math.min(70,Math.ceil(Math.hypot(p.vx,p.vz)*dt/(p.impact?.32:.65))+1)
for(let i=0;i<steps&&p.hp>0;i++){
let t=dt/steps,x=clamp(p.x+p.vx*t,-4999,4999),z=clamp(p.z+p.vz*t,-4999,4999),v=Math.hypot(p.vx,p.vz),fastImpact=(p.impact||p.stun&&air)&&v>9;
if(fastImpact){
 let hit=bodyWallPass(s,p,x,p.y,z,p.vx,p.vy,p.vz);
 if(!hit.pass){x=p.x;z=p.z;p.vx*=-.12;p.vz*=-.12}
 else{p.vx*=hit.scale;p.vy*=hit.scale;p.vz*=hit.scale;
  let debris=rubbleAt(s,x,p.y+.8,z,.05,.6);if(debris){let hit=rubbleBodyPass(s,p,debris,p.vx,p.vy,p.vz);if(!hit.pass){x=p.x;z=p.z;p.vx*=-.12;p.vz*=-.12}else{p.vx*=hit.scale;p.vy*=hit.scale;p.vz*=hit.scale}}
 }
}else{
 let obstacle=rubbleAt(s,x,p.y+.8,z,.05,1.0);
 if(obstacle&&!obstacle.removed&&!(obstacle.passageActor===p.id&&obstacle.passageUntil>s.time)){x=p.x;z=p.z;p.vx*=.2;p.vz*=.2}
 if(block(s,x,z,p.y+.75)){x=p.x;z=p.z;if(p.impact){p.vx*=-.12;p.vz*=-.12}}
}let tr=treeAt(s,x,z,p.y+.8);if(tr){if(s.rules.destruction&&v>18){breakTree(s,tr,p.vx*.22,p.vz*.22);p.vx*=.86;p.vz*=.86}else{x=p.x;z=p.z}}if(p.y< -450&&caveAt(p.x,p.z)&&!caveAt(x,z)&&terrain(x,z,s)>p.y+2){x=p.x;z=p.z;p.vx*=.25;p.vz*=.25}
let h=walkTerrain(x,z,s,p.y);if(h>p.y+.55){if(p.impact&&v>70&&s.rules.destruction&&p.y>-440){crater(s,x,z,1,Math.min(24,v*.12));p.vx*=.78;p.vz*=.78}else{p.vx*=p.impact?-.12:.15;p.vz*=p.impact?-.12:.15}x=p.x;z=p.z}let ca=caveAt(x,z);if(ca&&p.y< -450&&terrain(x,z,s)>-470&&p.y+p.vy*t>-500+ca.h-2){p.y=-500+ca.h-2;p.vy=Math.min(0,p.vy)}
p.x=x;p.z=z;let old=p.y
if(!p.fly)p.vy-=s.rules.gravity*t
let next=clamp(p.y+p.vy*t,-500,5000),g=Math.max(floorAt(s,x,z,old+.08),rubbleFloor(s,x,z,old+.09));if(p.vy>0){let b=block(s,x,z);if(b){let ceiling=b.base+Math.ceil((old+1.65-b.base)/3)*3,slab=piece(b,x,z,ceiling-.1);if(ceiling<=b.base+b.h&&next+1.65>=ceiling&&!brokenPiece(s,b,slab.ix,slab.iz,slab.f)&&materialAt(s,slab,x,ceiling,z)){if(p.vy>35&&s.rules.destruction)breakAt(s,slab,p.vy*.1,{x,y:ceiling,z});else{next=Math.max(old,ceiling-1.65);p.vy=-p.vy*.08}}}}
if(next<=g){if(p.vy<-14){effect(s,p,'命中');p.hp=Math.max(0,p.hp-Math.min(65,Math.floor(((-p.vy)**2-14**2)/27))*s.rules.damage);p.healAt=s.time+9;if(s.rules.destruction&&p.vy<-75&&p.y>-440)crater(s,x,z,1,Math.min(10,-p.vy*.06));p.vy*=-.22;p.vx*=.66;p.vz*=.66;p.stun=.25}else{p.vy=0;if(p.impact){p.vx*=Math.pow(.2,t);p.vz*=Math.pow(.2,t);if(v<2)p.impact=0}}p.y=g}else p.y=next
}
let debrisContact=rubbleAt(s,p.x,p.y+.78,p.z,.30,.25);
if(!debrisContact)for(let d of s.debris){if(d.sleep||d.removed||d.frozen||d.heldBy||d.passageActor===p.id&&d.passageUntil>s.time||d._prevAt!==s.time||Math.hypot(d.vx,d.vy,d.vz)<6)continue;let ax=d._prevX,ay=d._prevY,az=d._prevZ,vx=d.x-ax,vy=d.y-ay,vz=d.z-az,len=vx*vx+vy*vy+vz*vz;if(len<.2)continue;let f=clamp(((p.x-ax)*vx+(p.y+.82-ay)*vy+(p.z-az)*vz)/len,0,1),r=.35+Math.min(1.5,Math.max(.25,Math.min(d.sx,d.sy,d.sz)*.5));if(Math.hypot(p.x-ax-vx*f,p.y+.82-ay-vy*f,p.z-az-vz*f)<r){debrisContact=d;break}}

if(debrisContact&&!(debrisContact.passageActor===p.id&&debrisContact.passageUntil>s.time)){let d=debrisContact,dx=p.x-d.x,dz=p.z-d.z,n=Math.hypot(dx,dz)||1,v=Math.hypot(d.vx,d.vy,d.vz);
 if(d.sleep&&!d.frozen&&p.move>2&&d.size<1.2){d.sleep=0;d.quiet=0;d.vx=-dx/n*p.move*.45;d.vz=-dz/n*p.move*.45;d.vy=.7}
 if(!d.sleep&&!d.frozen&&!d.heldBy&&v>4.5&&p.stun<.08&&!(d.thrownBy===p.id&&s.time-d.thrownAt<.6)){let relative=(d.vx-p.vx)**2+(d.vy-p.vy)**2+(d.vz-p.vz)**2;p.vx+=d.vx*.23+dx/n*Math.min(8,v*.25);p.vz+=d.vz*.23+dz/n*Math.min(8,v*.25);p.vy=Math.max(p.vy,Math.min(5,v*.1));p.stun=.26;p.impact=1;p.hp=Math.max(0,p.hp-Math.min(55,Math.max(1,Math.round(.5*70*rubbleMass(d)/(70+rubbleMass(d))*relative/190)))*s.rules.damage);p.healAt=s.time+9;p.hitDir={x:dx/n,z:dz/n,at:s.time};p.recoverUntil=s.time+.75;dropRubble(s,p);effect(s,p,'命中')}
}

const i0=Math.round(p.x/48),j0=Math.round(p.z/48);
for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++){
 let c=cube(i,j);if(s.taken[c.id]||Math.hypot(p.x-c.x,p.z-c.z)>2.4)continue;c.y=terrain(c.x,c.z,s)+1;
 if(Math.abs(p.y+.8-c.y)>2.1)continue;let keys=Object.keys(p.bag),reward=cubeReward(i,j,s.cubeCycles?.[c.id]||0),a=reward.power;if(!p.bag[a]&&keys.length>=(s.rules.capacity||POWER_CAPACITY))continue;
 p.bag[a]=Math.min(99,(p.bag[a]||0)+s.rules.uses);s.taken[c.id]=s.time+s.rules.delay;s.cubeCycles??={};s.cubeCycles[c.id]=(s.cubeCycles[c.id]||0)+1;p.lastLoot={power:a,rarity:reward.rarity,at:s.time};effect(s,p,'取得');
}
}
heldRubbleStep(s)
}
