import {models,heads,assemble} from './assemble.mjs'
import {parts,coiffure,garment,printDress} from './wardrobe.mjs'
// Model bytes stay in this origin. Only load single-file VRMs with embedded resources.
export const preset={base:0,suit:0,person:0,style:0,dress:0,build:50,tilt:50,jaw:50,eyeWidth:55,bangs:45,tailLength:68,volume:53,hem:61,height:164,hair:'#643f76',iris:'#36b9d0',outfit:'#895170',boots:'#51395f',tint:78,eyes:15,brows:12,lip:30,smile:7,gaze:45,locks:70,fabric:56,damping:55}
export function settings(data){
 let o={...preset}
 for(const [k,v] of Object.entries(o)){
  const x=data?.[k]
  if(typeof v==='string'){if(typeof x==='string'&&/^#[a-f0-9]{6}$/i.test(x))o[k]=x}
  else if(Number.isFinite(x))o[k]=Math.max(k==='height'?130:0,Math.min(k==='height'?205:100,x))
 }
 for(const k of ["person","style","dress"])o[k]=Math.min(20,Math.round(o[k]))
 o.base=Math.min(heads.length-1,Math.round(o.base))
 o.suit=Math.min(models.length-1,Math.round(o.suit))
 return o
}
export function saved(){
 try{return JSON.parse(localStorage.getItem('hana-vrm-1'))||{}}catch{return {}}
}
export async function storage(file){
 const db=await new Promise((ok,fail)=>{
  const q=indexedDB.open('hana-model',1)
  q.onupgradeneeded=()=>q.result.createObjectStore('files')
  q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error)
 })
 try{return await new Promise((ok,fail)=>{
  const tx=db.transaction('files',file?'readwrite':'readonly'),store=tx.objectStore('files')
  const req=file?store.put(file,'current'):store.get('current')
  tx.oncomplete=()=>ok(req.result);tx.onabort=()=>fail(tx.error)
 })}finally{db.close()}
}
const cache=new Map()
async function sample(i){
 if(!cache.has(i)){
  const response=await fetch(new URL('../models/'+models[i]+'.vrm.gz',import.meta.url))
  if(!response.ok)throw Error('モデルがありません')
  const bytes=await response.arrayBuffer()
  if(cache.size>=2)cache.delete(cache.keys().next().value)
  cache.set(i,new Uint8Array(bytes)[0]===31?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes)
 }
 return cache.get(i)
}
const classify=name=>/hair|髪|眉|brow/i.test(name)?'hair':/iris|瞳/i.test(name)?'iris':/shoe|boot|靴/i.test(name)?'boots':/cloth|tops|dress|skirt|服/i.test(name)?'outfit':null
export async function loadVRM(T,src,config,file){
 const custom=src==='file'
 if(custom&&!file)file=await storage()
 if(custom&&(!file||file.size>48*1024*1024))throw Error('48MB 以下の VRM を選んでください')
 const {base,suit}=settings(config),hanaFace=!custom&&base===0,hanaDress=!custom&&suit===0
 const bytes=custom?await file.arrayBuffer():base===suit?await sample(base):assemble(...await Promise.all([sample(base),sample(suit)]))
 const header=new DataView(bytes)
 if(header.getUint32(0,true)!==0x46546c67)throw Error('VRM 形式を確認してください')
 const len=header.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,len)))
 if(!(json.extensions?.VRM||json.extensions?.VRMC_vrm)||[...json.buffers,...(json.images||[])].some(o=>o.uri))throw Error('外部ファイル不要の VRM を選んでください')
 const [{GLTFLoader},{VRMLoaderPlugin,VRMUtils}]=await Promise.all([import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js'),import('https://cdn.jsdelivr.net/npm/@pixiv/three-vrm@2.1.2/lib/three-vrm.module.min.js')])
 const manager=new T.LoadingManager()
 manager.setURLModifier(url=>{if(!url.startsWith('blob:'))throw Error('外部参照は無効です');return url})
 const gltf=await new GLTFLoader(manager).register(p=>new VRMLoaderPlugin(p)).parseAsync(bytes,'')
 const vrm=gltf.userData.vrm
 if(!vrm)throw Error('骨格を読み込めませんでした')
 const root=new T.Group(),model=vrm.scene
 root.add(model);VRMUtils.rotateVRM0(vrm)
 const node=k=>vrm.humanoid.getNormalizedBoneNode(k)
 const zero=vrm.meta.metaVersion==='0',sign=zero?-1:1
 const hips=node('hips'),rest=hips.position.clone()
 const palette=new Map(),mats=new Set()
 model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;for(const mat of [].concat(o.material))mats.add(mat)}})
 for(const m of mats){
  const group=classify(m.name)
  if(!group||!m.map?.image)continue
  const orig=m.map
  if(!palette.has(orig)){
   const c=document.createElement('canvas'),image=orig.image,scale=Math.min(1,1024/Math.max(image.width,image.height))
   c.width=image.width*scale;c.height=image.height*scale
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,c.width,c.height)
   const output=ctx.getImageData(0,0,c.width,c.height),input=output.data.slice(),tex=orig.clone()
   tex.source=new T.Source(c);tex.needsUpdate=true
   palette.set(orig,{ctx,output,input,tex,group,key:''})
  }
  const tex=palette.get(orig).tex
  m.map=tex;if(m.shadeMultiplyTexture===orig||m.shadeMultiplyTexture?.image===orig.image)m.shadeMultiplyTexture=tex
 }
 // Authored against HairSample_Female's bind pose in metres, never an arbitrary upload.
 const surfaces=new Map(),labels=[null,hanaDress&&parts(json,bytes,len+28,1),hanaFace&&parts(json,bytes,len+28,2)]
 if(!custom)model.traverse(o=>{
  const id=gltf.parser.associations.get(o)?.meshes,attr=o.geometry?.attributes.position
  if(!(id===1?hanaDress:hanaFace&&id<=2)||!attr||id==null||surfaces.has(attr))return
  const source=json.meshes[id].primitives[0].attributes.POSITION
  if(attr.count===json.accessors[source].count)surfaces.set(attr,{id,source,base:attr.array.slice()})
 })
 let shapeKey=''
 function shape(){
  const key=[a.style,a.dress,a.build,a.tilt,a.jaw,a.eyeWidth,a.bangs,a.tailLength,a.volume,a.hem].join('/')
  if(key===shapeKey)return
  shapeKey=key
  const f=(lo,hi,x)=>T.MathUtils.smoothstep(x,lo,hi)
  for(const [attr,{id,base}] of surfaces){
   for(let i=0;i<attr.count;i++){
    const x=base[3*i],y=base[3*i+1],z=base[3*i+2],w=Math.abs(x)
    let X=x,Y=y,Z=z
    if(id===2){
     ;[X,Y,Z]=coiffure(a,f,labels[2][i],x,y,z)
    }else if(id===0){
     X*=1+(a.jaw-50)*.0021*(1-f(y,1.423,1.469))
     const eye=Math.exp(-(((y-1.479)/.032)**2+((w-.043)/.037)**2))
     X+=(x-Math.sign(x)*.042)*eye*(a.eyeWidth-50)*.006
     Y+=(a.tilt-50)*.0036*(w-.04)*eye
    }else if(id===1){
     ;[X,Y,Z]=garment(a,f,labels[1][i],x,y,z)
    }
    attr.setXYZ(i,X,Y,Z)
   }
   attr.needsUpdate=true
  }
 }
 const expressions=[]
 if(!custom)model.traverse(o=>{
  if(!o.morphTargetDictionary)return
  for(const [k,i] of Object.entries(o.morphTargetDictionary))for(const [suffix,key] of [['EYE_Surprised','eyes'],['BRW_Fun','brows'],['MTH_Up','lip']])if(k.endsWith(suffix))expressions.push({o,i,key})
 })
 const joints=[...(vrm.springBoneManager?.joints||[])].map(j=>{
  const part=/hood|skirt|sleeve|cloth|裾|袖|スカート/i.test(j.bone.name)?'fabric':/hair|髪|tail/i.test(j.bone.name)?'locks':null
  return {j,part,restQ:j.bone.quaternion.clone(),shown:j.bone.quaternion.clone(),stiff:j.settings.stiffness,drag:j.settings.dragForce}
 })
 model.updateMatrixWorld(true)
 const at=k=>node(k).getWorldPosition(new T.Vector3()).y
 const floor=Math.min(at('leftFoot'),at('rightFoot'))-.072,head=at('head')
 const size=Math.max(.3,head-floor+.145)
 let a,last=null,turn=0,prevYaw=0,phase=0,pace=0,lift=0,waving=0,prev=new T.Vector3(),restart=true
 function apply(val){
  a=settings(val);shape();const k=a.height/100/size;model.scale.set(k*(1+(a.build-50)*.003),k,k);model.position.y=-floor*k
  for(const p of palette.values()){
   const {ctx,input,output,group,tex}=p,key=a[group]+a.tint+"/"+a.dress
   if(p.key===key)continue
   p.key=key
   const color=[1,3,5].map(i=>parseInt(a[group].slice(i,i+2),16)),t=a.tint/100
   for(let i=0;i<input.length;i+=4){
    const L=(input[i]*.3+input[i+1]*.55+input[i+2]*.15)/255
    const y=group==='hair'?Math.min(1,L*1.82):group==='outfit'||group==='boots'?L*.63:L
    for(let n=0;n<3;n++){
     const c=color[n],v=y<.5?c*y*2:c+(255-c)*(y*2-1)
     output.data[i+n]=input[i+n]*(1-t)+v*t
    }
   }
   ctx.putImageData(output,0,0);if(hanaDress&&group==="outfit")printDress(ctx,a);tex.needsUpdate=true
  }
  for(const {j,part,stiff,drag} of joints)if(part){
   j.settings.stiffness=Math.max(.1,stiff)*(2.8-2.32*a[part]/100)
   j.settings.dragForce=T.MathUtils.clamp(drag*.48+.0038*a.damping+.09,.1,.86)
  }
  restart=true
 }
 apply(config)
 const rotate=(k,x,y,z)=>node(k)?.rotation.set(x,y,z,'YXZ')
 function update(t,action,voice=0){
  let dt=last===null?0:t-last
  if(dt>.19||dt<0||prev.distanceTo(root.position)>1.2){restart=true;dt=0}
  const yaw=root.rotation.y,delta=Math.atan2(Math.sin(yaw-prevYaw),Math.cos(yaw-prevYaw))
  if(Math.abs(delta)>.85)restart=true
  turn=restart?0:T.MathUtils.lerp(turn,T.MathUtils.clamp(delta/Math.max(.01,dt),-3,3),1-Math.exp(-9*dt))
  prev.copy(root.position);prevYaw=yaw;last=t
  const blend=1-Math.exp(-10*dt),run=action==='走行',walk=action==='歩行'
  pace+=((run?1:walk?.56:0)-pace)*blend;lift+=((action==='着席'?1:0)-lift)*blend;waving+=((action==='手振り'?1:0)-waving)*blend
  phase+=dt*(5.1+4.3*pace)
  const step=Math.sin(phase)*pace,breath=Math.sin(t*2.22),sway=Math.sin(t*1.4)
  hips.position.copy(rest);hips.position.y+=size*(.018*Math.abs(step)+.002*breath-.254*lift);hips.position.x+=size*(.017*step+.003*sway)
  rotate('hips',0,step*.11,-step*.042);rotate('spine',sign*(pace*.1+breath*.013),-step*.22,.02*sway)
  rotate('head',sign*(.025*breath-.05*pace),.066*Math.sin(t*1.13)-turn*.078,.045*sway+.13*waving)
  for(const s of [-1,1]){
   const side=s===1?'left':'right',arm=s===1?waving:0,bend=Math.max(0,-s*Math.cos(phase))*pace*.88,sideSign=sign*s
   rotate(side+'UpperLeg',sign*(-.65*step*s-.4*bend-1.45*lift),0,.037*sideSign)
   rotate(side+'LowerLeg',sign*(bend+1.46*lift+.035),0,0)
   rotate(side+'Foot',sign*(.38*step*s-bend*.46),0,0)
   rotate(side+'UpperArm',sign*(step*s*.55-.85*lift),0,sideSign*(-1.32+.02*breath+arm*1.26))
   rotate(side+'LowerArm',0,-s*(.17+.55*pace+.21*arm),sideSign*(1.39+.26*Math.sin(8*t))*arm)
   rotate(side+'Hand',0,0,sideSign*.21*arm*Math.sin(8*t))
  }
  const em=vrm.expressionManager,blink=Math.exp(-(((t%4.38-2.2)/.073)**2))+Math.exp(-(((t%7.77-5.3)/.088)**2))
  if(em){
   em.setValue('blink',Math.min(1,blink));em.setValue('aa',Math.min(1,voice*1.1));em.setValue('happy',a.smile/100)
   em.setValue('relaxed',a.smile/260)
  }
  if(vrm.lookAt){vrm.lookAt.autoUpdate=false;vrm.lookAt.yaw=(turn*3+Math.sin(t*.93)*4)*a.gaze/100;vrm.lookAt.pitch=2*Math.cos(t*1.1)*a.gaze/100}
  for(const {o,i,key} of expressions)o.morphTargetInfluences[i]=a[key]*.007
  root.updateMatrixWorld(true)
  if(restart){vrm.humanoid.update();root.updateMatrixWorld(true);vrm.springBoneManager?.reset();restart=false}
  const count=Math.min(10,Math.max(1,Math.ceil(dt*55)))
  for(let i=0;i<count;i++)vrm.update(Math.max(.0001,dt/count))
  // Limit rendered deflection separately from the simulator's tail position.
  for(const {j,part,restQ,shown} of joints)if(part){
   const q=j.bone.quaternion
   const limit=(part==='fabric'?.68:.91)*a[part]/100
   if(!Number.isFinite(q.lengthSq())){q.copy(restQ);restart=true}
   if(!dt)shown.copy(restQ)
   const angle=q.angleTo(restQ)
   if(angle>limit)q.slerp(restQ,1-limit/angle)
   shown.rotateTowards(q,Math.min(.30,dt*(part==='fabric'?6:8)))
   q.copy(shown)
  }
  model.updateMatrixWorld(true)
 }
 async function download(){
  if(custom)throw Error('持ち込みモデルは設定のみ保存できます')
  const j=structuredClone(json),data=bytes.slice(28+len),views=j.bufferViews
  for(const [attr,{source}] of surfaces){
   const acc=j.accessors[source],view=views[acc.bufferView]
   new Float32Array(data,(view.byteOffset||0)+(acc.byteOffset||0),attr.array.length).set(attr.array)
   attr.needsUpdate=true
   const box=new T.Box3().setFromBufferAttribute(attr)
   acc.min=box.min.toArray();acc.max=box.max.toArray()
  }
  const replacements=new Map()
  for(const [tex,{ctx}] of palette){
   const index=gltf.parser.associations.get(tex)?.textures
   if(index==null)continue
   const img=j.images[j.textures[index].source]
   const blob=await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
   if(!blob)throw Error('色の保存に失敗')
   replacements.set(img.bufferView,blob);img.mimeType='image/png'
  }
  if(!replacements.size)throw Error('テクスチャの参照を確認できません')
  let size=0,parts=[]
  for(const [i,v] of views.entries()){
   const from=v.byteOffset||0,b=replacements.get(i)||new Blob([data.slice(from,from+v.byteLength)])
   v.byteOffset=size;v.byteLength=b.size
   const pad=(4-b.size%4)%4;parts.push(b,new Uint8Array(pad));size+=b.size+pad
  }
  j.buffers[0].byteLength=size
  const ext=j.extensions.VRM
  ext.meta.title='Hanagasumi / '+models[base]+' + '+models[suit]
  for(const g of ext.secondaryAnimation.boneGroups){
   if(g.comment==='Bust')continue
   const part=g.comment?'fabric':'locks'
   g.stiffiness=Math.max(.1,g.stiffiness)*(2.8-2.32*a[part]/100)
   g.dragForce=T.MathUtils.clamp(g.dragForce*.48+.0038*a.damping+.09,.1,.86)
  }
  const enc=new TextEncoder(),raw=enc.encode(JSON.stringify(j)),n=raw.length+((4-raw.length%4)%4)
  return new Blob([new Uint32Array([0x46546c67,2,28+n+size,n,0x4e4f534a]),raw,new Uint8Array(n-raw.length).fill(32),new Uint32Array([size,0x004e4942]),...parts],{type:'model/gltf-binary'})
 }
 return {root,download,apply,update,vrm,joints,focus:(head-floor+.05)/size,dispose(){root.removeFromParent();VRMUtils.deepDispose(model);for(const m of palette.keys())m.dispose()}}
}
