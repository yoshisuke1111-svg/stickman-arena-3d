// Rigid bodies used by the open world: oriented geometry for ray hits and
// ground contact, mass-weighted impulses, friction, and supported sleep.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const size=(d)=>[d.sx||d.size,d.sy||d.size,d.sz||d.size];
const density=d=>d.wood?620:d.kind===2?1500:d.structure?280:d.kind===4?2500:2250;
export const rubbleMass=d=>Math.max(.1,density(d)*(d.sx||d.size)*(d.sy||d.size)*(d.sz||d.size)*.72);
const inv=d=>1/rubbleMass(d);
const wake=d=>{d.sleep=0;d.quiet=0};
export function rotateBody(d,x,y,z){
  const cx=Math.cos(d.rx||0),sx=Math.sin(d.rx||0),cz=Math.cos(d.rz||0),sz=Math.sin(d.rz||0);
  const a=x*cz-y*sz,b=x*sz+y*cz;
  return [a,b*cx-z*sx,b*sx+z*cx];
}
function axes(d){return [rotateBody(d,1,0,0),rotateBody(d,0,1,0),rotateBody(d,0,0,1)]}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export function inverse(d,x,y,z){
  const cx=Math.cos(d.rx||0),sx=Math.sin(d.rx||0),cz=Math.cos(d.rz||0),sz=Math.sin(d.rz||0);
  const b=y*cx+z*sx,c=-y*sx+z*cx;
  return [x*cz+b*sz,-x*sz+b*cz,c];
}
export function extents(d){
  const [a,b,c]=size(d).map(n=>n*.5),[ax,ay,az]=rotateBody(d,a,0,0),[bx,by,bz]=rotateBody(d,0,b,0),[cx,cy,cz]=rotateBody(d,0,0,c);
  return [Math.abs(ax)+Math.abs(bx)+Math.abs(cx),Math.abs(ay)+Math.abs(by)+Math.abs(cy),Math.abs(az)+Math.abs(bz)+Math.abs(cz)];
}
export function pointInBody(d,x,y,z,pad=0){
  const p=inverse(d,x-d.x,y-d.y,z-d.z),s=size(d);
  return p.every((v,i)=>Math.abs(v)<=s[i]*.5+pad);
}
// Ray parallel to world Y, intersecting an oriented rubble box. Used for
// walking onto large settled debris, not for the rubble's own ground solver.
function verticalRange(d,x,z){
  const p=inverse(d,x-d.x,0,z-d.z),dir=inverse(d,0,1,0),half=size(d).map(n=>n*.5);
  let lo=-Infinity,hi=Infinity;
  for(let i=0;i<3;i++){
    if(Math.abs(dir[i])<1e-8){if(Math.abs(p[i])>half[i])return null;continue}
    let a=(-half[i]-p[i])/dir[i],b=(half[i]-p[i])/dir[i];
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return null;
  }
  return [d.y+lo,d.y+hi];
}
const indexes=new WeakMap(),CELL=5,cell=n=>Math.floor(n/CELL),key=(x,z)=>x+','+z;
export function rebuildRubbleIndex(s){
  const cells=new Map(),volumes=new Map(),giants=[],giant3=[];
  for(const d of s.debris||[]){
    if(d.removed||d.heldBy)continue;
    if(!d._extent||d._rx!==d.rx||d._rz!==d.rz||d._sx!==d.sx||d._sy!==d.sy||d._sz!==d.sz){d._extent=extents(d);d._axes=axes(d);d._half=size(d).map(x=>x*.5);d._rx=d.rx;d._rz=d.rz;d._sx=d.sx;d._sy=d.sy;d._sz=d.sz}
    const e=d._extent,x0=cell(d.x-e[0]),x1=cell(d.x+e[0]),z0=cell(d.z-e[2]),z1=cell(d.z+e[2]);d._giant=(x1-x0+1)*(z1-z0+1)>160;
    if(d._giant)giants.push(d);
    else for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(d)}
    const y0=cell(d.y-e[1]),y1=cell(d.y+e[1]);
    d._giant3=(x1-x0+1)*(y1-y0+1)*(z1-z0+1)>240;
    if(d._giant3)giant3.push(d);
    else for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++)for(let k=y0;k<=y1;k++){const q=i+','+j+','+k;let a=volumes.get(q);if(!a){a=[];volumes.set(q,a)}a.push(d)}
  }
  const index={cells,giants,volumes,giant3};indexes.set(s,index);return index;
}
function nearby(s,x,z,dx=0,dz=dx){
 const index=indexes.get(s)||rebuildRubbleIndex(s);
 const x0=cell(x-dx-.04),x1=cell(x+dx+.04),z0=cell(z-dz-.04),z1=cell(z+dz+.04);
 if((x1-x0+1)*(z1-z0+1)>160)return s.debris;
 if(x0===x1&&z0===z1&&!index.giants.length)return index.cells.get(key(x0,z0))||[];
 let out=new Set(index.giants);
 for(let a=x0;a<=x1;a++)for(let b=z0;b<=z1;b++)for(let d of index.cells.get(key(a,b))||[])out.add(d);
 return out;
}
function nearby3(s,index,a){
 const e=a._extent;
 if(a._giant3)return s.debris;
 const x0=cell(a.x-e[0]-.025),x1=cell(a.x+e[0]+.025),z0=cell(a.z-e[2]-.025),z1=cell(a.z+e[2]+.025),y0=cell(a.y-e[1]-.025),y1=cell(a.y+e[1]+.025);
 if(x0===x1&&z0===z1&&y0===y1&&!index.giant3.length)return index.volumes.get(x0+','+z0+','+y0)||[];
 let out=new Set(index.giant3);
 for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++)for(let k=y0;k<=y1;k++)for(const b of index.volumes.get(i+','+j+','+k)||[])out.add(b);
 return out;
}
export function rubbleAt(s,x,y,z,pad=0,minSize=.22){
  let best=null,dist=Infinity;
  for(const a of nearby(s,x,z,pad)){
    if(a.removed||a.heldBy||a.size<minSize||!pointInBody(a,x,y,z,pad))continue;
    const d=Math.hypot(x-a.x,y-a.y,z-a.z);if(d<dist){dist=d;best=a}
  }return best;
}
export function rubbleFloor(s,x,z,y){
  let h=-Infinity;for(const d of nearby(s,x,z)){if(d.removed||d.heldBy||d.size<.4||Math.abs(d.vy)>3)continue;const r=verticalRange(d,x,z);if(r&&r[1]<=y+.12&&r[1]>h)h=r[1]}return h;
}
function contact(a,b,nx,ny,nz,overlap,point,onImpact){
  if(a.removed||a.heldBy||a.frozen||b?.removed||b?.heldBy)return;
  const vx=a.vx-(b?.frozen?0:b?.vx||0),vy=a.vy-(b?.frozen?0:b?.vy||0),vz=a.vz-(b?.frozen?0:b?.vz||0);
  const speed=vx*nx+vy*ny+vz*nz,impact=Math.max(0,-speed);
  if(b?.sleep&&!b.frozen&&impact>.85)wake(b);
  const ia=inv(a),ib=b&&!b.sleep&&!b.frozen?inv(b):0,fa=ia/(ia+ib),fb=1-fa,push=b?Math.min(b.structure||a.structure?1.0:b.size>.9?.45:.25,Math.max(0,overlap-.002)):Math.max(0,overlap-.002);
  a.x+=nx*push*fa;a.y+=ny*push*fa;a.z+=nz*push*fa;
  if(ib){b.x-=nx*push*fb;b.y-=ny*push*fb;b.z-=nz*push*fb}
  if(ny>.55)a.support=true;if(b&&ny<-.55)b.support=true;if(speed>=0)return;
  const e=a.wood?.20:a.kind===4?.29:a.kind===2?.035:.09,j=impact*(1+(impact>.8?e:0));
  const tx=vx-nx*speed,ty=vy-ny*speed,tz=vz-nz*speed,mu=a.wood?.48:a.kind===4?.28:a.kind===2?.86:.66;
  const f=Math.min(1,j*mu/Math.max(.00001,Math.hypot(tx,ty,tz)));
  const ix=j*nx-tx*f,iy=j*ny-ty*f,iz=j*nz-tz*f;
  a.vx+=ix*fa;a.vy+=iy*fa;a.vz+=iz*fa;if(ib){b.vx-=ix*fb;b.vy-=iy*fb;b.vz-=iz*fb}
  const dims=size(a),rx=point.x-a.x,ry=point.y-a.y,rz=point.z-a.z;
  // Off-centre impacts also change angular velocity, allowing a falling body
  // to rotate rather than simply slide or vanish.
  a.spinX=clamp((a.spinX||0)+(ry*iz-rz*iy)*fa*2.8/Math.max(.1,dims[1]**2+dims[2]**2),-8,8);
  a.spinZ=clamp((a.spinZ||0)+(rx*iy-ry*ix)*fa*2.8/Math.max(.1,dims[0]**2+dims[1]**2),-8,8);
  const angX=-a.spinZ*ry,angY=a.spinZ*rx-a.spinX*rz,angZ=a.spinX*ry;
  const pointImpact=a.structure||a.wood&&a.size>3?Math.max(impact,Math.min(40,impact-(angX*nx+angY*ny+angZ*nz))):impact;if(pointImpact>1.8)onImpact?.(a,b,pointImpact,point);
}
function groundContact(s,a,old,floor,wall,onImpact,onWall){
  const dim=size(a),points=[];
  if(a.size>3){for(let i of [-1,1])for(let j of [-1,1])for(let k of [-1,1])points.push([i*dim[0]*.5,j*dim[1]*.5,k*dim[2]*.5])}
  else points.push([0,-extents(a)[1],0]);
  let best=null;
  for(const v of points){
    const q=a.size>3?rotateBody(a,...v):v,o=a.size>3?rotateBody(old,...v):v;
    const x=a.x+q[0],y=a.y+q[1],z=a.z+q[2],prior=old.y+o[1];
    // Use the old contact point so that falling slabs cannot teleport through
    // an intact floor or snap to floors lying above the body.
    const g=floor(s,x,z,prior+.10),pen=g-y;
    if(pen>0&&(!best||pen>best.pen))best={x,y:g,z,pen,surface:"ground"};
  }
  if(best){contact(a,null,0,1,0,best.pen,best,onImpact);if(a.removed)return
    if(a.size>1&&a.vy<.15)a.vy=Math.max(0,a.vy);
  }
  const speed=Math.hypot(a.vx,a.vy,a.vz);
  if(speed>.35&&!a.removed){
    const dx=a.x-old.x,dy=a.y-old.y,dz=a.z-old.z,travel=Math.hypot(dx,dy,dz),n=Math.max(1,Math.min(24,Math.ceil(travel/.32))),e=extents(a);
    const horizontal=Math.hypot(dx,dz),nx=horizontal?dx/horizontal:0,nz=horizontal?dz/horizontal:0;
    const edge=Math.min(a.structure?4:1.6,Math.abs(nx)*e[0]+Math.abs(nz)*e[2]);
    let hit=null,point=null,fraction=1;
    for(let i=1;i<=n&&!hit;i++){
      let f=i/n,x=old.x+dx*f,y=old.y+dy*f,z=old.z+dz*f;
      for(const off of (speed>3&&horizontal>.04&&a.size>.35?[edge,0]:[0])){
        let q={x:x+nx*off,y,z:z+nz*off,surface:'wall'},b=wall(s,q.x,q.z,q.y);
        if(b){hit=b;point=q;fraction=Math.max(0,(i-1)/n);break}
      }
    }
    if(hit){
      let normalSpeed=hit.kind==='wallX'?Math.abs(a.vx):hit.kind==='wallZ'?Math.abs(a.vz):Math.abs(a.vy);
      if(normalSpeed>2.6&&a.size>.35)onWall?.(a,hit,normalSpeed,point);
      if(!a.removed&&wall(s,point.x,point.z,point.y)){
        a.x=old.x+dx*fraction;a.z=old.z+dz*fraction;
        if(hit.kind==='wallX')a.vx*= -.18;else if(hit.kind==='wallZ')a.vz*= -.18;
        else{a.y=old.y;a.vy*= -.12}
        a.vx*=.82;a.vz*=.82;
      }
    }
    if(a.structure&&speed>3&&!a.removed){for(const [dx,dz] of [[e[0]*.8,0],[-e[0]*.8,0],[0,e[2]*.8],[0,-e[2]*.8]]){let p={x:a.x+dx,y:a.y,z:a.z+dz,surface:'wall'},b=wall(s,p.x,p.z,p.y);if(b)onWall?.(a,b,speed,p);if(a.removed)break}}
  }
}
function orientedContact(a,b){
 const A=a._axes||axes(a),B=b._axes||axes(b),ah=a._half||size(a).map(x=>x*.5),bh=b._half||size(b).map(x=>x*.5),d=[a.x-b.x,a.y-b.y,a.z-b.z];
 let min=Infinity,normal=null;
 function test(n){
  let len=Math.hypot(...n);if(len<1e-6)return true;
  if(Math.abs(len-1)>.0001)n=n.map(x=>x/len);
  let c=dot(d,n),ra=0,rb=0;
  for(let i=0;i<3;i++){ra+=Math.abs(dot(A[i],n))*ah[i];rb+=Math.abs(dot(B[i],n))*bh[i]}
  let pen=ra+rb-Math.abs(c);if(pen<=0)return false;
  if(pen<min){min=pen;normal=c>=0?n:n.map(x=>-x)}return true;
 }
 for(const n of A)if(!test(n))return null;
 for(const n of B)if(!test(n))return null;
 for(const u of A)for(const v of B){const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(!test(n))return null}
 return normal?{normal,overlap:min}:null;
}
function pair(s,a,b,onImpact,cheap){
  if(a===b||a.removed||b.removed||a.heldBy||b.heldBy||(!b.sleep&&!b.frozen&&b.id<=a.id))return;
  if(a.structure&&b.structure&&a.structure.source===b.structure.source&&s.time-Math.max(a.bornAt||0,b.bornAt||0)<.32)return;
  const A=a._extent||extents(a),B=b._extent||extents(b),dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z;
  const x=A[0]+B[0]-Math.abs(dx),y=A[1]+B[1]-Math.abs(dy),z=A[2]+B[2]-Math.abs(dz);
  if(x<=0||y<=0||z<=0)return;
  // A whole falling floor section cannot be held in the air by a handful
  // of lightweight fragments. Scatter/crush the smaller rubble instead.
  const tall=a.structure&&!b.structure?a:b.structure&&!a.structure?b:null,small=tall===a?b:a;
  if(tall&&!tall.frozen&&!small.frozen&&small.size<tall.size*.38){
    if(tall.vy<-.3||Math.abs(tall.spinX)+Math.abs(tall.spinZ)>.15){
      wake(small);let px=small.x-tall.x,pz=small.z-tall.z,L=Math.hypot(px,pz)||1;
      small.vx+=px/L*.40;small.vz+=pz/L*.40;
      if(Math.abs(tall.vy)>3&&small.size>1.2)onImpact?.(small,tall,Math.abs(tall.vy),{x:small.x,y:small.y,z:small.z});
    }
    return;
  }
  const point={x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,z:(a.z+b.z)*.5};
  if(a.structure||b.structure||(!cheap&&(a.size>1.7||b.size>1.7))){let c=orientedContact(a,b);if(c)contact(a,b,...c.normal,c.overlap,point,onImpact);return}
  if(y<=x&&y<=z)contact(a,b,0,Math.sign(dy)||1,0,y,point,onImpact);
  else if(x<=z)contact(a,b,Math.sign(dx)||1,0,0,x,point,onImpact);
  else contact(a,b,0,0,Math.sign(dz)||1,z,point,onImpact);
}
const rubbleClocks=new WeakMap();
export function stepRubble(s,dt,floor,wall,onImpact,onWall){
  const active=s.debris.reduce((n,d)=>n+(!d.sleep&&!d.removed&&!d.frozen&&!d.heldBy),0);
  let acc=(rubbleClocks.get(s)||0)+dt;
  if(active>150&&acc<(active>300?.095:.064)){rubbleClocks.set(s,acc);return}
  dt=acc;rubbleClocks.set(s,0);
  const n=active>120?1:Math.min(2,Math.max(1,Math.ceil(dt*60))),t=dt/n;
  for(let a of s.debris)if(!a.sleep&&!a.frozen&&!a.heldBy&&!a.removed){a._prevX=a.x;a._prevY=a.y;a._prevZ=a.z;a._prevAt=s.time}
  for(let sub=0;sub<n;sub++){
    for(const a of s.debris.slice()){if(a.removed||a.sleep||a.frozen||a.heldBy)continue;a.support=false;
      const old={x:a.x,y:a.y,z:a.z,rx:a.rx,rz:a.rz};
      a.vy=clamp(a.vy-s.rules.gravity*t,-90,90);
      a.x=clamp(a.x+a.vx*t,-4999,4999);a.z=clamp(a.z+a.vz*t,-4999,4999);a.y=clamp(a.y+a.vy*t,-500,5000);
      a.rx+=(a.spinX||0)*t;a.rz+=(a.spinZ||0)*t;
      groundContact(s,a,old,floor,wall,onImpact,onWall);
    }
    const index=rebuildRubbleIndex(s);
    for(const a of s.debris){if(a.sleep||a.removed||a.frozen||a.heldBy)continue;
      if(!a._extent)continue;
      const candidates=nearby3(s,index,a);
      for(const b of candidates)pair(s,a,b,onImpact,active>125);
    }
    for(const a of s.debris){if(a.sleep||a.removed||a.frozen||a.heldBy)continue;
      if(active>100&&a.size<1.5&&s.time-(a.bornAt||0)>1.3&&Math.hypot(a.vx,a.vy,a.vz)<1.0&&a.y<floor(s,a.x,a.z,a.y+.15)+(a._extent||extents(a))[1]+.18){a.sleep=1;a.vx=a.vy=a.vz=a.spinX=a.spinZ=0;continue}
      if(a.support){
        const tallTree=a.wood&&a.kind===1&&a.sy>3&&a.sy>Math.max(a.sx,a.sz)*2.5&&Math.abs(Math.cos(a.rx)*Math.cos(a.rz))>.38;
        if(tallTree){let h=Math.hypot(a.spinX,a.spinZ)||.001;a.spinX+=a.spinX/h*(.6+s.rules.gravity/a.sy)*t;a.spinZ+=a.spinZ/h*(.6+s.rules.gravity/a.sy)*t;a.quiet=0;continue}
        if(a.structure&&s.time-(a.bornAt||0)>1.7&&!a.supportFractured){a.supportFractured=true;onImpact?.(a,null,3.5,{x:a.x,y:a.y-extents(a)[1],z:a.z});if(a.removed)continue}
        const damp=Math.exp(-t*7);a.spinX=(a.spinX||0)*damp;a.spinZ=(a.spinZ||0)*damp;
        if(Math.hypot(a.vx,a.vy,a.vz)<.58&&Math.abs(a.spinX)+Math.abs(a.spinZ)<1.0){a.quiet=(a.quiet||0)+t;if(a.quiet>.36){a.sleep=1;a.vx=a.vy=a.vz=a.spinX=a.spinZ=0}continue}}
      a.quiet=0;
    }
    if(s.debris.some(d=>d.removed))s.debris=s.debris.filter(d=>!d.removed);
  }
  rebuildRubbleIndex(s);
}
