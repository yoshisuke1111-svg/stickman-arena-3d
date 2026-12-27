import {intrinsics,solvePose,dist,sphereContact,sweepSphere,syntheticHand,smoothPoints} from './tracking.mjs';
export function runQA(count=10000){
  count=Math.max(1,Math.min(1000000,Math.floor(count)||1));
  let seed=0x5ad01,mismatches=0,maxPose=0,maxReprojection=0,sweeps=0,sweepFailed=0;
  let worst=null;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const center={x:0,y:0,z:-.6};
  // Independent geometric oracle: construct exact radial positions just inside/outside.
  for(let i=0;i<count;i++){
    const z=2*rnd()-1,phi=rnd()*2*Math.PI,r=Math.sqrt(1-z*z);
    const d=.062+(i%2?1:-1)*(1e-6+rnd()*.025);
    const p={x:d*r*Math.cos(phi),y:d*r*Math.sin(phi),z:center.z+d*z};
    if(sphereContact(p,center).hit!==(i%2===0)){mismatches++;worst={type:'point',p};}
    const a={x:-.2,y:(i%2?.08:0),z:-.6},b={x:.2,y:a.y,z:a.z};
    if(sweepSphere(a,b,center).hit!==(i%2===0)){sweepFailed++;worst={type:'sweep',a,b};}
    sweeps++;
  }
  let poseFailed=0;
  const K=intrinsics(640,480,65),n=Math.min(1000,count);
  for(let i=0;i<n;i++){
    const target={x:(rnd()-.5)*.3,y:(rnd()-.5)*.2,z:.3+rnd()*.7};
    const model=syntheticHand(0,0,0,1,rnd()*.4).map(p=>({x:p.x,y:-p.y,z:-p.z}));
    const width=dist(model[5],model[17]);
    const img=model.map(p=>({x:(K.cx+K.fx*(p.x+target.x)/(p.z+target.z))/K.w,y:(K.cy+K.fy*(p.y+target.y)/(p.z+target.z))/K.h,z:0}));
    const pose=solvePose(img,model,K,width);
    if(!pose){poseFailed++;continue;}
    const expected=model.map(p=>({x:p.x+target.x,y:-(p.y+target.y),z:-(p.z+target.z)}));
    const err=Math.max(...expected.map((p,j)=>dist(p,pose.points[j])));
    maxPose=Math.max(maxPose,err);maxReprojection=Math.max(maxReprojection,pose.residualPx);
    if(err>1e-7)poseFailed++;
  }
  const f=smoothPoints([{x:0,y:0,z:0}],[{x:1,y:1,z:1}],.03,.03)[0].x;
  const rows=[{name:'接触境界',tests:count,failed:mismatches},{name:'高速すり抜け（連続判定）',tests:sweeps,failed:sweepFailed},{name:'既知投影からの位置復元',tests:n,failed:poseFailed},{name:'平滑化',tests:1,failed:Math.abs(f-(1-Math.exp(-1)))>1e-10?1:0}];
  return {schema:1,seed:'0x5ad01',cases:rows.reduce((s,r)=>s+r.tests,0),failed:rows.reduce((s,r)=>s+r.failed,0),rows,maxPoseErrorMm:maxPose*1000,maxReprojectionPx:maxReprojection,worst,note:'合成入力のみ。カメラ実測精度・実機遅延は未検証。'};
}
