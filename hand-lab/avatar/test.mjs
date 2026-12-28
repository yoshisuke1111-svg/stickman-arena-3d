import {createAvatar} from './rig.mjs'
import {normalize,choices,ranges,defaults} from './avatar.mjs'
import {softwareAvatar} from './software.mjs'
import assert from 'node:assert/strict'
const T=await import(process.argv[2]||'three')
const cam=new T.PerspectiveCamera(30,1,.01,10)
cam.position.set(0,.85,4);cam.lookAt(0,.85,0)
const cpu=softwareAvatar(T)
for(let i=0;i<12;i++){
 const a=normalize({height:i%2?130:205,build:i%2?135:75,arms:i%2?85:115,legs:i%2?115:85,glasses:i%2===0,...Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,v[i%v.length]]))})
 const rig=createAvatar(T,a),mesh=rig.root.children[0]
 assert(mesh.isSkinnedMesh)
 assert.equal(mesh.skeleton.bones.length,21)
 for(const clip of rig.clips()){
  assert(clip.validate())
  for(let t=0;t<15;t++){
   rig.update(t*.1,clip.name,.8)
   rig.root.updateMatrixWorld(true)
   for(const b of mesh.skeleton.bones)assert(b.matrixWorld.elements.every(Number.isFinite))
  }
 }
 rig.update(0);const frames=[]
 for(let angle of [0,Math.PI/2,Math.PI]){
  rig.root.rotation.y=angle
  cpu({canvas:{width:200,height:200},createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),putImageData:({data})=>frames.push(data.slice())},rig,cam)
 }
 for(const f of frames)assert(f.filter((x,j)=>j%4===3&&x).length>500)
 assert.notDeepEqual(frames[0],frames[1]);assert.notDeepEqual(frames[0],frames[2])
 rig.dispose()
}
console.log('12 bodies, 60 clips, 900 poses, 36 rendered views OK')
for(const i of [0,1]){
 const a=normalize(Object.fromEntries(Object.entries(ranges).map(([key,r])=>[key,r[i]])))
 const rig=createAvatar(T,a),g=rig.root.children[0].geometry
 for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite))
 assert.deepEqual(normalize(JSON.parse(JSON.stringify(a))),a)
 rig.dispose()
}
const old=normalize({hair:'ボブ',height:177,glasses:true})
assert.equal(old.height,177)
assert.equal(old.fringe,defaults.fringe)
assert.equal(old.glasses,true)
console.log('Extreme settings and legacy JSON OK')
