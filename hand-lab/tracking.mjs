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
// v2: independent observation/pose quality, camera-ray fallback, stable identity,
// adaptive smoothing and anatomical length constraints. All times are milliseconds.
export const TRACKING={holdMs:180,expireMs:450,maxDepthSpeed:1.8,maxRootSpeed:3.0,depthOutlier:.28,collisionResidual:18,calibrationFrames:24};
const PARENTS=[-1,0,1,2,3,0,5,6,7,0,9,10,11,0,13,14,15,0,17,18,19];
const PALM_EDGES=[[0,5],[0,9],[0,13],[0,17],[5,17],[5,13],[9,17]];
const nominal=syntheticHand(0,0,0,1,0);
const nominalWidth=dist(nominal[5],nominal[17]);
const med=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)];};
const xyValid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const len2=(a,b,K)=>Math.hypot((a.x-b.x)*K.w/K.fx,(a.y-b.y)*K.h/K.fy);
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)});
const rootLimit=(a,b,max)=>{const d=dist(a,b);return d>max?mix(a,b,max/d):b;};
function lengths(points){return PARENTS.map((p,i)=>p<0?0:dist(points[p],points[i]));}
export function constrainBones(points,reference,previous){
 const out=[{...points[0]}];
 for(let i=1;i<21;i++){
  const p=PARENTS[i],a=points[p],b=points[i],l=dist(a,b);
  let dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=l;
  if(d<1e-7&&previous){dx=previous[i].x-previous[p].x;dy=previous[i].y-previous[p].y;dz=previous[i].z-previous[p].z;d=Math.hypot(dx,dy,dz);}
  if(d<1e-7){dx=nominal[i].x-nominal[p].x;dy=nominal[i].y-nominal[p].y;dz=0;d=Math.hypot(dx,dy)||1;}
  const k=reference[i]/d;
  out.push({x:out[p].x+dx*k,y:out[p].y+dy*k,z:out[p].z+dz*k});
 }
 return out;
}
function boneReference(world,width,old,good){
 const base=lengths(nominal).map(x=>x*width/nominalWidth);
 const span=world?.length===21&&world.every(finite)?dist(world[5],world[17]):0;
 if(!good||span<.015)return old||base;
 const actual=lengths(world).map((x,i)=>clamp(x*width/span,base[i]*.55,base[i]*1.55));
 return old?old.map((x,i)=>lerp(x,actual[i],.08)):actual;
}
function observation(image,world,K,width,prev){
 const size=med(PALM_EDGES.map(([a,b])=>len2(image[a],image[b],K)).filter(v=>v>.004));
 const normalized=image.map(p=>({x:p.x,y:p.y,z:Number.isFinite(p.z)?p.z:0}));
 const pose=solvePose(normalized,world,K,width);
 const modelOK=world?.length===21&&world.every(finite)&&dist(world[5],world[17])>.015;
 const span=modelOK?dist(world[5],world[17]):0;
 const ratioDepth=prev&&size&&prev.size?prev.rootDepth*clamp(prev.size/size,.83,1.2):null;
 const approx=width*.95/Math.max(.015,size||.1);
 let depth=pose?.valid?-pose.points[0].z:(ratioDepth??approx);
 let source=pose?.valid?'fit':'ray';
 let reason=pose?.valid?'ok':pose?'reprojection':'world-or-depth';
 if(prev&&source==='fit'&&Math.abs(depth-prev.rootDepth)>Math.max(TRACKING.depthOutlier,prev.rootDepth*.4)&&ratioDepth&&Math.abs(depth-ratioDepth)>.14){
  source='ray';reason='depth-outlier';depth=ratioDepth;
 }
 depth=clamp(depth,LIMITS.minDepth,LIMITS.maxDepth);
 // Both fit and fallback are anchored to the actual image rays. Fit provides
 // relative depth; fallback uses the image model's relative z, not absolute z.
 const p=normalized.map((v,i)=>{
  let dz;
  if(source==='fit')dz=-pose.points[i].z+pose.points[0].z;
  else if(modelOK)dz=(world[i].z-world[0].z)*width/span;
  else dz=(v.z-normalized[0].z)*depth*K.w/K.fx;
  dz=clamp(dz,-width*1.7,width*1.7);
  const z=clamp(depth+dz,.075,3);
  return {x:(v.x*K.w-K.cx)/K.fx*z,y:-(v.y*K.h-K.cy)/K.fy*z,z:-z};
 });
 return {points:p,depth,size,source,reason,residualPx:pose?.residualPx??null,modelOK};
}
function stats(){return {frames:0,detected:0,world:0,fit:0,ray:0,held:0,invalid:0,missing:0,depthOutliers:0,maxStepMm:0,sumStep2:0,steps:0,maxBoneErrorMm:0};}
export function collisionEligible(hand){return hand?.collisionOK!==false;}
export class HandEngine{
 constructor(){this.config={palmWidth:.075,hfov:65,tau:.028,mirror:false};this.reset();}
 reset(){this.tracks=new Map();this.sequence=0;this.stats=stats();this.frame={timestamp:0,hands:[],diagnostics:{detected:0,world:0,fit:0,ray:0,held:0,missing:0,stats:{...this.stats}}};}
 expire(t){
  const hands=[];
  for(const [id,track] of this.tracks){
   if(t-track.t>TRACKING.expireMs){this.tracks.delete(id);continue;}
   if(t-track.t<=TRACKING.holdMs)hands.push({...track,state:'held',collisionOK:false,ageMs:t-track.t,velocity:null});
  }
  return hands;
 }
 update(result,w,h,t){
  const K=intrinsics(w,h,this.config.hfov),next=[],used=new Set();
  const d={detected:result.landmarks?.length||0,world:0,fit:0,ray:0,held:0,invalid:0,missing:0,depthOutliers:0};
  const detections=[];
  for(let i=0;i<d.detected;i++){
   const image=result.landmarks[i],world=result.worldLandmarks?.[i];
   if(world?.length===21&&world.every(finite))d.world++;
   if(image?.length!==21||!image.every(xyValid)){d.invalid++;continue;}
   const tag=(result.handedness||result.handednesses||[])[i]?.[0];
   detections.push({image,world,label:tag?.categoryName||'Unknown',score:tag?.score??0});
  }
  // Match in image space, not unreliable absolute depth. Exhaustive assignment
  // for the two hands avoids greedy identity swaps when result order changes.
  const old=[...this.tracks.values()].filter(v=>t-v.t<=TRACKING.expireMs);
  let best=Infinity,assignment=[];
  function match(i,ids,cost){
   if(i===detections.length){if(cost<best){best=cost;assignment=ids;}return;}
   const cur=detections[i];
   match(i+1,[...ids,null],cost+.27);
   for(const prev of old){
    if(ids.includes(prev.id))continue;
    const p=prev.image[0],q=cur.image[0],gap=Math.hypot(p.x-q.x,p.y-q.y);
    if(gap>.55)continue;
    const penalty=cur.score>.75&&prev.label!==cur.label&&cur.label!=='Unknown'?.10:0;
    match(i+1,[...ids,prev.id],cost+gap+penalty);
   }
  }
  match(0,[],0);
  for(let i=0;i<detections.length;i++){
   const {image,world,label,score}=detections[i];
   const id=assignment[i]??'hand-'+(++this.sequence),prev=this.tracks.get(id);
   const obs=observation(image,world,K,this.config.palmWidth,prev);
   d[obs.source]++;if(obs.reason==='depth-outlier')d.depthOutliers++;
   const raw=obs.points.map(p=>({...p,x:p.x*(this.config.mirror?-1:1)}));
   const dt=prev?clamp((t-prev.t)/1000,.001,.18):0;
   const age=prev?t-prev.t:0,good=obs.source==='fit'&&obs.residualPx<=TRACKING.collisionResidual;
   const stable=prev?.calibrationSamples??0;
   const ref=boneReference(world,this.config.palmWidth,prev?.reference,good&&stable<TRACKING.calibrationFrames);
   let filtered=raw;
   if(prev){
    // Depth is rate-limited independently; a noisy depth estimate cannot drag
    // the entire hand across the room. Fast coherent movement reduces smoothing.
    const root=raw[0],p=prev.points[0],goal={...root,z:clamp(root.z,p.z-TRACKING.maxDepthSpeed*dt,p.z+TRACKING.maxDepthSpeed*dt)};
    const limited=rootLimit(p,goal,TRACKING.maxRootSpeed*dt);
    const speed=dist(p,limited)/dt;
    const tau=clamp(this.config.tau*(1+1.4/(1+speed*7)),.007,.22);
    const a=1-Math.exp(-dt/(tau/(1+speed*2.5))),b=1-Math.exp(-dt/Math.max(.008,this.config.tau/(1+speed*2)));
    const sm=mix(p,limited,a);
    filtered=raw.map((q,j)=>{
      const oldRel={x:prev.points[j].x-p.x,y:prev.points[j].y-p.y,z:prev.points[j].z-p.z};
      const rel={x:q.x-root.x,y:q.y-root.y,z:q.z-root.z};
      const v=mix(oldRel,rel,b);return {x:sm.x+v.x,y:sm.y+v.y,z:sm.z+v.z};
    });
   }
   let points=constrainBones(filtered,ref,prev?.points);
   // Keep all joints in front of the camera, including under close-up clipping.
   const maxZ=Math.max(...points.map(p=>p.z));if(maxZ>-.055)points=points.map(p=>({...p,z:p.z-maxZ-.055}));
   const step=prev?dist(prev.points[0],points[0]):0;
   if(prev){this.stats.steps++;this.stats.sumStep2+=step*step;this.stats.maxStepMm=Math.max(this.stats.maxStepMm,step*1000);}
   this.stats.maxBoneErrorMm=Math.max(this.stats.maxBoneErrorMm,...lengths(points).map((x,j)=>Math.abs(x-ref[j])*1000));
   const collisionOK=good&&age<=TRACKING.holdMs&&(!prev||dist(prev.points[0],raw[0])<.16);
   const hand={id,label:label==='Unknown'?(prev?.label||label):label,score,depth:obs.depth,rootDepth:-points[0].z,size:obs.size,residualPx:obs.residualPx,raw,points,velocity:prev&&age<TRACKING.holdMs?step/dt:null,normal:palmNormal(points),image,t,reference:ref,calibrationSamples:stable+(good?1:0),state:obs.source,reason:obs.reason,collisionOK,ageMs:0};
   this.tracks.set(id,hand);used.add(id);next.push(hand);
  }
  for(const [id,v] of this.tracks)if(!used.has(id)){
   if(t-v.t>TRACKING.expireMs){this.tracks.delete(id);continue;}
   if(next.length<2&&t-v.t<=TRACKING.holdMs){next.push({...v,state:'held',collisionOK:false,ageMs:t-v.t,velocity:null});d.held++;}
  }
  d.missing=Math.max(0,d.detected-d.fit-d.ray);
  this.stats.frames++;for(const k of ['detected','world','fit','ray','held','invalid','missing','depthOutliers'])this.stats[k]+=d[k];
  this.frame={timestamp:t,hands:next,diagnostics:{...d,stats:{...this.stats}}};return this.frame;
 }
}
