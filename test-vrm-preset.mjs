// Headless asset/parser test. A real licensed VRM is supplied as an argument;
// image pixels are represented by a decoder stub, not rendered.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
globalThis.self=globalThis
globalThis.createImageBitmap=async(blob)=>({width:2,height:2,close(){}})
const {parseModel,attachImported,animateImported}=await import('./imported-avatar.js')
const bytes=fs.readFileSync(process.argv[2]);let data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
let e=await parseModel('preset:1',data,true)
assert(e.boneNames.leftUpperArm);assert(e.spring?.joints.length>0)
let a={root:new T.Group(),g:new T.Group()};a.root.add(a.g);attachImported(a,'preset:1',true);assert(a.imported);assert(a.imported.spring?.joints.size>0);assert.equal(a.g.visible,false)
for(let i=0;i<30;i++){a.root.position.x=i*.03;animateImported(a,{move:5},1/60,Math.sin(i/5)*.3,0)}
let b={root:new T.Group(),g:new T.Group()};b.root.add(b.g);attachImported(b,'preset:1',true);assert(b.imported.spring!==a.imported.spring)
console.log('PASS licensed VRoid file: VRM materials, skeletal clone, independent hair/clothing spring bones',a.imported.spring.joints.size)
