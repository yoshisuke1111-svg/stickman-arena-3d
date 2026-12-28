import {intrinsics,solvePose,dist,sphereContact,sweepSphere,syntheticHand,smoothPoints,HandEngine,collisionEligible,TRACKING} from './tracking.mjs?v=2';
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
  const tracking=trackingQA();
  rows.push(...tracking.rows);
  return {trackingSummary:tracking.summary,trackingMetrics:tracking.metrics,schema:2,seed:'0x5ad01',cases:rows.reduce((s,r)=>s+r.tests,0),failed:rows.reduce((s,r)=>s+r.failed,0),rows,maxPoseErrorMm:maxPose*1000,maxReprojectionPx:maxReprojection,worst,note:'合成入力のみ。カメラ実測精度・実機遅延は未検証。'};
}

// Deterministic input sequences with known physical positions and falsified model
// data. Judge output state/collision independently of the engine's fit score.
export function trackingQA(){
 const K=intrinsics(640,480,65),model=syntheticHand(0,0,0,1,0).map(p=>({x:p.x,y:-p.y,z:-p.z}));
 const width=dist(model[5],model[17]),eng=new HandEngine();eng.config.palmWidth=width;
 const rows=[],metrics={};let t=0,seed=67665;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const make=(x=0,z=.55,noise=0,opts={})=>{
  const image=model.map(p=>({x:(K.cx+K.fx*(p.x+x)/(p.z+z)+(rnd()-.5)*noise)/K.w,y:(K.cy+K.fy*p.y/(p.z+z)+(rnd()-.5)*noise)/K.h,z:p.z}));
  let world=model.map(p=>({...p}));
  if(opts.bad)world=world.map(p=>({x:-p.x,y:-p.y,z:p.z}));
  if(opts.none)world=undefined;
  return {landmarks:[image],worldLandmarks:[world],handedness:[[{categoryName:opts.label||'Left',score:opts.score??.99}]]};
 };
 const advance=r=>eng.update(r,640,480,t+=33);
 const row=(name,tests,failed)=>rows.push({name,tests,failed});
 let raw2=0,filtered2=0,rawStep=0,smStep=0,boneMax=0,fail=0,prev=null;
 const ref={x:0,y:-model[0].y,z:-(model[0].z+.55)};
 for(let i=0;i<360;i++){
  const f=advance(make(0,.55,4)),h=f.hands[0];
  if(!h){fail++;continue;}
  if(i>=30){raw2+=dist(h.raw[0],ref)**2;filtered2+=dist(h.points[0],ref)**2;
   if(prev){rawStep+=dist(h.raw[0],prev.raw[0])**2;smStep+=dist(h.points[0],prev.points[0])**2;}}
  boneMax=Math.max(boneMax,f.diagnostics.stats.maxBoneErrorMm);prev=h;
 }
 metrics.stationaryRawRmsMm=Math.sqrt(raw2/330)*1000;
 metrics.stationaryFilteredRmsMm=Math.sqrt(filtered2/330)*1000;
 metrics.rawStepRmsMm=Math.sqrt(rawStep/330)*1000;
 metrics.filteredStepRmsMm=Math.sqrt(smStep/330)*1000;
 metrics.maxBoneErrorMm=boneMax;
 row('静止ノイズ・表示継続',360,fail);
 row('静止時の揺れ低減',1,metrics.filteredStepRmsMm<metrics.rawStepRmsMm?0:1);
 row('骨長制約（0.01mm以内）',1,boneMax<=.01?0:1);
 const before=prev.id;
 let fallbackFail=0;
 for(let i=0;i<20;i++){
  const f=advance(make(0,.55,0,{bad:i%2===0,none:i%2===1,score:.2})),h=f.hands[0];
  if(!h||h.id!==before||h.state!=='ray'||collisionEligible(h)||f.diagnostics.missing)fallbackFail++;
 }
 row('3Dモデル異常／低分類信頼でも表示（接触無効）',20,fallbackFail);
 const empty={landmarks:[],worldLandmarks:[]};
 let holdFail=0;
 for(let i=1;i<=5;i++){const f=advance(empty),h=f.hands[0];if(!h||h.state!=='held'||collisionEligible(h))holdFail++;}
 row('短時間遮蔽中の保持と接触無効',5,holdFail);
 const recovered=advance(make());
 row('再認識時のID継続',1,recovered.hands[0]?.id===before?0:1);
 let expired;
 for(let i=0;i<15;i++)expired=advance(empty);
 row('長時間遮蔽で消去',1,expired.hands.length===0?0:1);
 // Reacquire then move at 0.6 m/s, assess error rather than claiming
 // smoothing alone is an improvement.
 eng.reset();t=0;for(let i=0;i<25;i++)advance(make());
 let movingMax=0,moveSq=0;
 for(let i=1;i<=20;i++){const x=.0198*i,h=advance(make(x,.55,0)).hands[0];const e=Math.abs(h.points[0].x-x)*1000;movingMax=Math.max(movingMax,e);moveSq+=e*e;}
 metrics.movingMaxLagMm=movingMax;metrics.movingRmsMm=Math.sqrt(moveSq/20);
 row('移動追従（0.6m/s、最大30mm以内）',20,movingMax<=30?0:1);
 // Camera image remains stable although model geometry changes drastically.
 let jump=0;eng.reset();t=0;for(let i=0;i<30;i++)prev=advance(make()).hands[0];
 for(let i=0;i<40;i++){
  const r=make();r.worldLandmarks[0]=r.worldLandmarks[0].map(p=>({x:p.x,y:p.y*4,z:p.z}));
  const h=advance(r).hands[0];jump=Math.max(jump,dist(h.points[0],prev.points[0])*1000);prev=h;
 }
 metrics.outlierMaxStepMm=jump;
 row('奥行き外れ値の急変抑制',40,jump<=TRACKING.maxRootSpeed*33+3?0:1);
 eng.reset();t=0;
 const both=(reverse=false)=>{const a=make(-.12,.55,0,{label:'Left'}),b=make(.12,.55,0,{label:'Right'});return {landmarks:[...a.landmarks,...b.landmarks],worldLandmarks:[...a.worldLandmarks,...b.worldLandmarks],handedness:[...a.handedness,...b.handedness]};};
 let f=advance(both()),left=f.hands.find(h=>h.label==='Left').id,right=f.hands.find(h=>h.label==='Right').id,swap=0;
 for(let i=0;i<60;i++){const r=both();if(i%2)for(const k of ['landmarks','worldLandmarks','handedness'])r[k].reverse();f=advance(r);if(f.hands.find(h=>h.label==='Left')?.id!==left||f.hands.find(h=>h.label==='Right')?.id!==right)swap++;}
 row('両手の入力順序入替え',60,swap);
 const summary='静止時フレーム間揺れ RMS '+metrics.rawStepRmsMm.toFixed(2)+'→'+metrics.filteredStepRmsMm.toFixed(2)+'mm / 移動時最大誤差 '+metrics.movingMaxLagMm.toFixed(1)+'mm / 骨長誤差 '+metrics.maxBoneErrorMm.toFixed(4)+'mm';
 return {rows,metrics,summary};
}
