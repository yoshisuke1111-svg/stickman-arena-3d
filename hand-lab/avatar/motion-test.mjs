export async function check(){
let T=await import('three'),v=await import('./vmodel.mjs?v=3')
let rig=await v.loadVRM(T,'sample',v.preset);
let q=rig.joints.filter(o=>o.part)
let scores=[]
for(let fps of [24,30,60]){
 for(const {j} of q)j.old=null
 let peaks={locks:0,fabric:0},settled={locks:0,fabric:0}
 for(let i=0;i<fps*6;i++){
  let t=i/fps;rig.root.rotation.y=2.7*T.MathUtils.smoothstep(t,1,1.78)
  rig.root.position.z=Math.min(t,1.8)*2
  rig.update(t,t<1.8?'走行':'待機')
  for(let {part,j} of q){
   const r=j.bone.quaternion
   if(!r.toArray().every(Number.isFinite))throw Error('nonfinite')
   if(j.old){let delta=r.angleTo(j.old);peaks[part]=Math.max(peaks[part],delta);if(t>4)settled[part]=Math.max(settled[part],delta)}
   j.old=r.clone()
  }
 }
 for(const key of ['fabric','locks']){
  if(peaks[key]<.01||peaks[key]>.301||settled[key]>.035)throw Error(JSON.stringify({fps,peaks,settled}))
 }
 scores.push({fps,peaks,settled})
}
rig.apply({...v.preset,tailLength:100,bangs:100})
const file=await rig.download()
const copy=await v.loadVRM(T,'file',{...v.preset,tint:0},file)
const count=copy.joints.length
rig.dispose();copy.dispose()
return {scores,bytes:file.size,count}
}
