import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {settings} from './vmodel.mjs'
import {people,hair,clothes,parts,garment,coiffure} from './wardrobe.mjs'
const vrm=gunzipSync(readFileSync(new URL('../models/hana.vrm.gz',import.meta.url)))
const size=vrm.readUInt32LE(12),json=JSON.parse(vrm.subarray(20,20+size)),start=vrm.byteOffset+28+size
function smooth(a,b,x){const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k)}
assert.equal(people.length,21)
assert.equal(new Set(people.map(p=>[p.config.jaw,p.config.eyeWidth,p.config.height].join())).size,21)
for(const [id,catalog,transform] of [[2,hair,coiffure],[1,clothes,garment]]){
 const labels=parts(json,vrm.buffer,start,id),acc=json.accessors[json.meshes[id].primitives[0].attributes.POSITION]
 const original=new Float32Array(vrm.buffer,start+json.bufferViews[acc.bufferView].byteOffset+(acc.byteOffset||0),3*acc.count)
 const unique=new Set()
 for(const [i,{config}] of people.entries()){
  const a=settings(config)
  assert.deepEqual(a,settings(JSON.parse(JSON.stringify(a))))
  assert(catalog[i]?.[0])
  for(const val of [0,50,100]){
   const out=new Float32Array(original.length)
   for(let k=0;k<labels.length;k++)out.set(transform({...a,tailLength:val,bangs:val,volume:val,hem:val},smooth,labels[k],...original.subarray(3*k,3*k+3)),3*k)
   assert(out.every(n=>Number.isFinite(n)&&Math.abs(n)<2))
   if(val===50)unique.add(createHash('sha256').update(out).digest('hex'))
  }
 }
 assert.equal(unique.size,21)
}
console.log('21 character settings, 21 hair shapes and 21 clothing shapes passed')
