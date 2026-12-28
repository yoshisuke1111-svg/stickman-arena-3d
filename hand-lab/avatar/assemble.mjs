// Explicit allowlist. Only these VRoid 0.x assets share the required bind axes,
// metre units and mesh layout. Never combine an imported user file.
export const models=['hana','hair-sample-male','bibi','vita','victoria-rubin','base-male','base-female']
export const heads=['花霞','ハル','ビビ','ヴィータ','ヴィクトリア']
export const suits=['フレア','パーカー','若葉','サイバー','ローズ','スラックス','プリーツ']
function split(bytes){
 const n=new DataView(bytes).getUint32(12,true)
 return [JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,n))),new Uint8Array(bytes,n+28)]
}
export function assemble(face,body){
 const [j,bin]=split(face),[b,data]=split(body)
 const v=j.extensions.VRM,w=b.extensions.VRM
 // Keep the face rig, eye offsets, facial expressions and hair dynamics.
 // Adopt the garment's neutral pose. Head skin matrices keep their original
 // bind origin so the head moves with the new neck without a second offset.
 const core=new Map(j.nodes.map((n,i)=>[n.name,i]))
 const indices=[]
 function bone(i){
  if(indices[i]!=null)return indices[i]
  const n=b.nodes[i]
  let id=core.get(n.name)
  if(id!=null&&(n.name==='Root'||n.name.startsWith('J_Bip_'))){
   j.nodes[id].translation=n.translation
  }else{
   const parent=b.nodes.findIndex(o=>o.children?.includes(i))
   const p=parent<0?core.get('Root'):bone(parent)
   id=j.nodes.push({name:'Wear_'+n.name,translation:n.translation})-1
   ;(j.nodes[p].children??=[]).push(id)
  }
  return indices[i]=id
 }
 const chunks=[bin]
 let length=bin.length
 function copy(key,edit){
  const ids=new Map()
  return i=>{
   if(ids.has(i))return ids.get(i)
   const val=b[key][i];edit(val,i)
   const index=j[key].push(val)-1;ids.set(i,index);return index
  }
 }
 const view=copy('bufferViews',o=>{
  const start=o.byteOffset||0,pad=(4-o.byteLength%4)%4
  chunks.push(data.subarray(start,start+o.byteLength),new Uint8Array(pad))
  o.byteOffset=length;length+=o.byteLength+pad
 })
 const accessor=copy('accessors',o=>{o.bufferView=view(o.bufferView)})
 const image=copy('images',o=>{o.bufferView=view(o.bufferView)})
 const sampler=copy('samplers',()=>{})
 const texture=copy('textures',o=>{o.source=image(o.source);if(o.sampler!=null)o.sampler=sampler(o.sampler)})
 const material=copy('materials',(o,i)=>{
  const prop=w.materialProperties[i]
  prop.name=o.name='Wear_'+o.name
  for(const [k,t] of Object.entries(prop.textureProperties))if(t>=0)prop.textureProperties[k]=texture(t)
  v.materialProperties.push(prop)
  for(const block of [o,o.pbrMetallicRoughness])for(const [k,x] of Object.entries(block||{}))
   if(k.endsWith('Texture')&&x?.index!=null)x.index=texture(x.index)
 })
 const skin=b.skins[1]
 skin.joints=skin.joints.map(bone);skin.skeleton=bone(skin.skeleton)
 skin.inverseBindMatrices=accessor(skin.inverseBindMatrices)
 const hairBack=(asset,p)=>/HairBack/.test(asset.materials[p.material].name)
 const cap=j.meshes[1].primitives.filter(p=>hairBack(j,p))
 if(cap.length){
  const mesh=j.meshes.push({name:'HairCap',primitives:cap})-1
  j.scenes[0].nodes.push(j.nodes.push({name:'HairCap',mesh,skin:1})-1)
 }
 j.nodes.find(n=>n.mesh===1).skin=j.skins.push(skin)-1
 j.meshes[1]=b.meshes[1]
 j.meshes[1].primitives=b.meshes[1].primitives.filter(p=>!hairBack(b,p))
 for(const p of j.meshes[1].primitives){
  p.indices=accessor(p.indices);p.material=material(p.material)
  for(const k in p.attributes)p.attributes[k]=accessor(p.attributes[k])
 }
 const a=v.secondaryAnimation,d=w.secondaryAnimation,offset=a.colliderGroups.length
 a.colliderGroups.push(...d.colliderGroups.map(g=>({...g,node:bone(g.node)})))
 a.boneGroups=a.boneGroups.filter(g=>!g.comment)
 for(const g of d.boneGroups)if(g.comment)a.boneGroups.push({...g,bones:g.bones.map(bone),colliderGroups:(g.colliderGroups||[]).map(i=>i+offset)})
 j.buffers[0].byteLength=length
 const raw=new TextEncoder().encode(JSON.stringify(j)),n=raw.length+(4-raw.length%4)%4
 const result=new Uint8Array(n+28+length)
 result.set(new Uint8Array(new Uint32Array([0x46546c67,2,result.length,n,0x4e4f534a]).buffer))
 result.fill(32,20,20+n);result.set(raw,20)
 result.set(new Uint8Array(new Uint32Array([length,0x004e4942]).buffer),20+n)
 let pos=28+n
 for(const chunk of chunks){result.set(chunk,pos);pos+=chunk.length}
 return result.buffer
}
