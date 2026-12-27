// HAND LAB / Shared camera-coordinate hand tracking core (metres, seconds).
export const BONES=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
export const TIPS=[4,8,12,16,20];
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
export const LIMITS={minDepth:.12,maxDepth:2.5,minScore:.55,maxResidual:22,fingertipRadius:.012};
export function intrinsics(w,h,hfov){
  const f=w/(2*Math.tan(hfov*Math.PI/360));
  return {fx:f,fy:f,cx:w/2,cy:h/2,w,h};
}
// World landmarks are centred on the hand; recover approximate camera translation
// by fitting the known-size hand to the image rays. Camera +x right,+y down,+z forward.
export function solvePose(image,world,K,palmWidth=.075,limits=LIMITS){
  if(image?.length!==21||world?.length!==21||!image.every(finite)||!world.every(finite))return null;
  const span=dist(world[5],world[17]);
  if(span<.015||!Number.isFinite(span)||palmWidth<=0)return null;
  const sc=palmWidth/span;
  const q=world.map(p=>({x:p.x*sc,y:p.y*sc,z:p.z*sc}));
  const rays=image.map(p=>({x:(p.x*K.w-K.cx)/K.fx,y:(p.y*K.h-K.cy)/K.fy}));
  // tx - ax*tz = ax*qz-qx; ty - ay*tz = ay*qz-qy
  const n=q.length;
  const ax=rays.reduce((s,p)=>s+p.x,0)/n, ay=rays.reduce((s,p)=>s+p.y,0)/n;
  const bx=q.map((p,i)=>rays[i].x*p.z-p.x), by=q.map((p,i)=>rays[i].y*p.z-p.y);
  const mx=bx.reduce((a,b)=>a+b,0)/n, my=by.reduce((a,b)=>a+b,0)/n;
  let num=0,den=0;
  for(let i=0;i<n;i++){
    const dx=rays[i].x-ax,dy=rays[i].y-ay;
    num-=dx*(bx[i]-mx)+dy*(by[i]-my);den+=dx*dx+dy*dy;
  }
  if(den<1e-7)return null;
  const z=num/den,x=mx+ax*z,y=my+ay*z;
  if(!Number.isFinite(z)||z<limits.minDepth||z>limits.maxDepth)return null;
  const p=q.map(v=>({x:v.x+x,y:v.y+y,z:v.z+z}));
  if(p.some(v=>v.z<.05))return null;
  const err=Math.sqrt(p.reduce((s,v,i)=>{
    const dx=K.fx*v.x/v.z+K.cx-image[i].x*K.w;
    const dy=K.fy*v.y/v.z+K.cy-image[i].y*K.h;
    return s+dx*dx+dy*dy;
  },0)/n);
  if(!Number.isFinite(err))return null;
  // Standard render coordinate (+Y up, -Z forward).
  return {points:p.map(v=>({x:v.x,y:-v.y,z:-v.z})),depth:z,residualPx:err,valid:err<=limits.maxResidual};
}
export function smoothPoints(prev,raw,dt,tau=.028){
  if(!prev||dt<=0||dt>.25||prev.length!==raw.length)return raw.map(p=>({...p}));
  const alpha=1-Math.exp(-dt/Math.max(.001,tau));
  return raw.map((p,i)=>({x:prev[i].x+alpha*(p.x-prev[i].x),y:prev[i].y+alpha*(p.y-prev[i].y),z:prev[i].z+alpha*(p.z-prev[i].z)}));
}
export function sphereContact(p,c,r=.012,R=.05){
  const d=dist(p,c),gap=d-r-R;
  return {hit:gap<=1e-10, gap, penetration:Math.max(0,-gap)};
}
// Swept sphere vs stationary sphere (continuous collision between two frames).
export function sweepSphere(a,b,c,r=.012,R=.05){
  const vx=b.x-a.x,vy=b.y-a.y,vz=b.z-a.z,wx=a.x-c.x,wy=a.y-c.y,wz=a.z-c.z;
  const A=vx*vx+vy*vy+vz*vz,B=2*(wx*vx+wy*vy+wz*vz),C=wx*wx+wy*wy+wz*wz-(r+R)**2;
  if(C<=1e-10)return {hit:true,t:0};
  const D=B*B-4*A*C;
  if(A<1e-16||D<-1e-12)return {hit:false,t:null};
  const t=(-B-Math.sqrt(Math.max(0,D)))/(2*A);
  return t>=0&&t<=1?{hit:true,t}:{hit:false,t:null};
}
export function palmNormal(points){
  const a=points[5],b=points[17],w=points[0];const u={x:a.x-w.x,y:a.y-w.y,z:a.z-w.z},v={x:b.x-w.x,y:b.y-w.y,z:b.z-w.z};
  const n={x:u.y*v.z-u.z*v.y,y:u.z*v.x-u.x*v.z,z:u.x*v.y-u.y*v.x},l=Math.hypot(n.x,n.y,n.z);
  return l>1e-8?{x:n.x/l,y:n.y/l,z:n.z/l}:null;
}
export function syntheticHand(cx=0,cy=-.08,z=-.55,side=1,curl=0){
  const p=[{x:cx,y:cy-.055,z}];
  const thumb=[[-.035,-.01],[-.057,.006],[-.071,.03],[-.08,.044]];
  for(const [x,y] of thumb)p.push({x:cx+x*side,y:cy+y,z:z+.015*curl});
  const bases=[[-.037,.025,.083],[-.012,.03,.1],[.014,.023,.09],[.037,.009,.07]];
  for(const [x,y,len] of bases) for(let j=0;j<4;j++){
    const t=j/3;p.push({x:cx+(x+Math.sign(x)*.005*t)*side,y:cy+y+len*t*(1-.72*curl),z:z+.065*curl*t*t});
  }
  return p;
}
export class HandEngine{
  constructor(){this.tracks=new Map();this.frame={timestamp:0,hands:[]};this.config={palmWidth:.075,hfov:65,tau:.028,mirror:false};}
  reset(){this.tracks.clear();this.frame={timestamp:0,hands:[]};}
  update(result,w,h,t){
    const K=intrinsics(w,h,this.config.hfov),next=[];
    // Nearest wrist association with handedness preference, robust to changing output order.
    const used=new Set();
    for(let i=0;i<(result.landmarks||[]).length;i++){
      const tag=(result.handedness||result.handednesses||[])[i]?.[0];
      const label=tag?.categoryName||'Unknown',score=tag?.score??0;
      const image=result.landmarks[i],pose=solvePose(image,result.worldLandmarks?.[i],K,this.config.palmWidth);
      if(!pose||!pose.valid||score<LIMITS.minScore)continue;
      const raw=pose.points.map(p=>({...p,x:p.x*(this.config.mirror?-1:1)}));
      let id=null,best=.24;
      for(const [key,old] of this.tracks){
        if(used.has(key)||t-old.t>250)continue;
        const cost=dist(old.raw[0],raw[0]);
        const penalty=old.label!==label ? .035:0;
        if(cost+penalty<best){best=cost+penalty;id=key;}
      }
      if(!id){id=label;let suffix=2;while(used.has(id)||this.tracks.has(id)){id=label+'-'+suffix++;}}
      const prev=this.tracks.get(id),dt=prev?(t-prev.t)/1000:0;
      const points=smoothPoints(prev?.points,raw,dt,this.config.tau);
      const velocity=prev&&dt>0&&dt<.25?dist(prev.points[0],points[0])/dt:null;
      const hand={id,label,score,depth:pose.depth,residualPx:pose.residualPx,raw,points,velocity,normal:palmNormal(points),image,t};
      this.tracks.set(id,hand);used.add(id);next.push(hand);
    }
    for(const [id,v] of this.tracks)if(t-v.t>250)this.tracks.delete(id);
    // Lost hands are not emitted (no ghost collisions).
    this.frame={timestamp:t,hands:next};return this.frame;
  }
}
