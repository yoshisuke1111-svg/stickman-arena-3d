import {normalize} from './avatar.mjs?v=3'

// Coordinates in thousandths of standing height. Bake all parts into a single skin.
export function createAvatar(T,settings){
 const a=normalize(settings),unit=a.height/100000,F=a.build/100,H=465*a.legs/100,L=(H-46)/2,A=167*a.arms/100
 const root=new T.Group(),bones=[],joints={},positions=[],colors=[],indices=[],weights=[],ids=[]
 const V=(...p)=>new T.Vector3(...p),color=(c,k)=>new T.Color(c).multiplyScalar(k)
 function bone(name,parent,x,y,z){
  const b=new T.Bone();b.name=name;b.position.set(x*unit,y*unit,z*unit);(parent||root).add(b)
  joints[name]=b;bones.push(b);return b
 }
 const hips=bone('Hips',null,0,H,0),chest=bone('Spine',hips,0,570-H,0),neck=bone('Neck',chest,0,222,0),head=bone('Head',neck,0,105,0)
 function add(b,g,c){
  const base=positions.length/3,idx=bones.indexOf(b),rgb=new T.Color(c)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
   positions.push(p.getX(i),p.getY(i),p.getZ(i));colors.push(rgb.r,rgb.g,rgb.b)
   ids.push(idx,0,0,0);weights.push(1,0,0,0)
  }
  for(const i of g.index.array)indices.push(base+i)
  g.dispose()
 }
 function oval(b,c,x,y,z,w,h,d,rz=0,ry=0,n=14){
  add(b,new T.SphereGeometry(1,n,Math.max(6,n/2|0)).scale(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z),c)
 }
 function cord(b,c,r,...pts){
  add(b,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>V(...p))),Math.max(6,pts.length*3),r,6,false),c)
 }
 // Ascending rings: y, width, depth, centre x/z, pleat amplitude.
 function loft(b,c,rows,n=24){
  const p=[],ix=[]
  rows.forEach(([y,w,d,x=0,z=0,fold=0],j)=>{
   for(let i=0;i<n;i++){
    const t=2*Math.PI*i/n,k=1+fold*Math.cos(t*16)
    p.push(x+w*Math.sin(t)*k,y,z+d*Math.cos(t)*k)
    if(j){let u=(j-1)*n+i,v=(j-1)*n+(i+1)%n;ix.push(u,v,u+n,v,v+n,u+n)}
   }
  })
  const end=p.length/3-n
  for(let i=1;i<n-1;i++)ix.push(0,i+1,i,end,end+i,end+i+1)
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);add(b,g,c)
 }
 const {skin,hairColor:hair,cloth,coat}=a,gold=a.trim,ivory='#fff3dc',ink='#301e31',rose=a.accent,dark=color(coat,.55),light=color(hair,1.65)
 const robe=a.top==='羽織',wide=a.bottom==='袴',skirt=a.bottom!=='長ズボン'
 loft(chest,coat,[[-54,85*F,55],[10,68*F,48],[57,76*F,53],[127,102*F,66],[175,115*F,54],[203,93*F,43],[216,42,37]])
 oval(neck,skin,0,5,0,28,48,28)
 const sash=bone('Sash',hips,0,570-H,0)
 loft(sash,robe?dark:cloth,[[-37,89*F,61],[8,76*F,55],[20,76*F,54]])
 loft(sash,gold,[[-11,83*F,59],[-5,82*F,58]])
 const startCloth=ids.length/4
 if(skirt){
  const length=570-H+(wide?L*1.56:L*.72)
  const hem=wide?154:161
  loft(sash,cloth,[[-length,hem*F,hem*.84,0,0,.044],[-length+26,(hem-4)*F,hem*.82,0,0,.044],...Array.from({length:9},(_,i)=>{
    let f=(i+1)/10;return [-length+26+(length-58)*f,(hem-4-(hem-90)*f)*F,hem*.82-(hem*.82-60)*f,0,0,.04*(1-f)]
   }),[-32,86*F,57]],64)
  for(let i of [5,17])loft(sash,i===5?gold:ivory,[[-length+i,hem*F+2,hem*.84+1,0,0,.044],[-length+i+4,hem*F+2,hem*.84+1,0,0,.044]],64)
 }
 const endCloth=ids.length/4
 for(let s of [-1,1]){
  const side=s>0?'Left':'Right',leg=bone(side+'UpperLeg',hips,s*48*F,0,0),shin=bone(side+'LowerLeg',leg,0,-L,0),foot=bone(side+'Foot',shin,0,-L,0)
  if(!wide)loft(leg,skirt?skin:cloth,[[-L-13,27,28],[-L+17,31,33],[-65,43*F,46],[0,44*F,49],[40,39*F,45]])
  if(wide)loft(shin,'#322d43',[[-L-12,21,23],[-L+45,20,20],[-L*.42,29,30]])
  else
  loft(shin,skirt?'#322d43':cloth,[[-L-12,21,23],[-L+45,20,20],[-L*.42,31,34],[1,27,29],[23,24,24]])
  oval(foot,a.shoes,0,-16,18,33,27,62);oval(foot,'#261f2a',0,-35,18,34,11,63)
  cord(foot,gold,3,[-26,-9,33],[0,7,37],[26,-9,33])
  const arm=bone(side+'UpperArm',chest,s*109*F,182,0),fore=bone(side+'LowerArm',arm,0,-A,0),hand=bone(side+'Hand',fore,0,-A,0)
  loft(arm,coat,[[-A-9,31,34],[-A+12,33,33],[-42,42,43],[1,39,39],[23,29,29],[29,15,18]])
  const w=robe?60:31
  loft(fore,a.top==='シャツ'?skin:coat,[[-A, w, w],[-A+18,w,w],[-A*.45,robe?45:33,robe?45:33],[5,31,32],[21,24,24]])
  if(a.top!=='シャツ'){
   loft(fore,dark,[[-A-5,w+1,w+1],[-A+16,w+1,w+1]])
   loft(fore,gold,[[-A+8,w+2,w+2],[-A+12,w+2,w+2]])
  }
  oval(hand,skin,0,-17,0,16,31,24)
  for(let i=0;i<4;i++)oval(hand,skin,0,-45,i*10-15,7,19+Math.sin(i)*5,6)
  oval(hand,skin,-s*10,-23,21,9,20,9,s*.32)
  if(robe){
   cord(chest,ivory,10,[s*39,213,15],[s*47,180,53],[0,122,68],[-s*35,64,53],[-s*52,16,36])
   cord(chest,gold,2.5,[s*50,210,12],[s*58,177,51],[s*12,120,74],[-s*25,63,60],[-s*42,16,48])
   oval(sash,rose,s*35,-6,-65,40,24,16,s*.25)
   cord(sash,rose,12,[s*11,-13,-70],[s*33,-63,-85],[s*55,-115,-97])
  }else{
   cord(chest,ivory,5,[s*41,211,14],[s*45,178,51],[0,161,61])
   if(a.top==='パーカー')cord(chest,ivory,2.5,[s*21,169,62],[s*20,136,70],[s*25,91,68])
  }
 }
 if(a.top==='パーカー')oval(chest,coat,0,170,-48,95,54,49)
 oval(sash,gold,0,-5,-78,18,19,13);oval(sash,rose,0,-8,59,16,15,8);oval(sash,gold,0,-8,67,8,8,4)
 oval(chest,gold,0,122,78,11,14,6);oval(chest,cloth,0,122,83,7,9,4)
 // Sculpted cheek, jaw, crown. Face detail follows the curved surface.
 loft(head,skin,[[-83,9,20,0,30],[-77,29,39,0,22],[-62,52,54,0,13],[-41,71,68,0,6],[-19,78,77,0,3],[5,81,80,0,1],[40,77,74],[68,56,56],[82,20,24]],40)
 oval(head,hair,0,21,-18,92,82,88,0,0,32)
 oval(head,hair,0,54,7,85,46,78,0,0,28)
 for(let s of [-1,1]){
  oval(head,skin,78*s,-23,0,12,21,13)
  oval(head,gold,81*s,-44,5,5,10,5)
  const eye=bone(s>0?'LeftEye':'RightEye',head,s*.33*a.eyeSpace,-19,71-(a.eyeSpace-100)*.13)
  eye.rotation.y=s*.38
  oval(eye,'#fffaf6',0,0,0,21,15,5)
  oval(eye,ink,-s*2,0,3,13.3,15.4,3.3)
  oval(eye,a.eyes,-s*2,-1,6,11.6,13.3,3)
  oval(eye,color(a.eyes,2.6),-s*2,-7,8,9,6,1.9)
  oval(eye,ink,-s*2,2,9,6.6,10,1.6)
  oval(eye,'#ffffff',-s*2-5,7,11,4.2,4.4,1.4)
  oval(eye,'#ffffff',-s*2+5,-6,11,2,2,1)
  cord(eye,ink,2.8,[-s*20,6,3],[-s*10,14,6],[s*6,16,6],[s*19,12,3],[s*25,16,1])
  cord(head,hair,2.2,[s*16,11,80],[s*35,16,74],[s*54,14,61])
  oval(head,'#f49b91',s*46,-39,59,12,4,2,0,s*.64)
  if(a.glasses){
   add(head,new T.TorusGeometry(24,1.6,6,32).rotateY(s*.29).translate(s*34,-18,89),ink)
   cord(head,ink,1.4,[s*57,-13,83],[s*82,-5,44],[s*82,-12,-9])
  }
 }
 if(a.glasses)cord(head,ink,1.6,[-11,-17,96],[0,-14,98],[11,-17,96])
 oval(head,'#efaf93',0,-37,76,2,2,2)
 const mouth=bone('Jaw',head,0,-55,71)
 oval(mouth,'#8d374b',0,0,0,9,6,2)
 cord(head,'#9b4853',1.3,[-11,a.face==='笑顔'?-52:-55,70],[0,-56,71],[11,a.face==='笑顔'?-52:-55,70])
 // Individually tapered locks, swept from the crown.
 for(let i=-3;i<=3;i++){
  const x=i*20,z=86-i*i*2.95,y=9+Math.abs(i)*3+(i%2)*7
  loft(head,i%2?hair:color(hair,1.16),[[y,1,1,x-8,z],[y+16,10,6,x,z],[48,17,10,x+4,z-5],[71,20,12,x*.76,z*.75],[91,11,8,x*.47,z*.39]],14)
  oval(head,light,x+3,50,z+5,6,1.7,1,-.14)
 }
 const long=a.hair==='ロング',short=a.hair==='ショート'
 for(let s of [-1,1]){
  let len=short?52:long?168:99
  loft(head,hair,[[-len,1,2,s*66,46],[-len+27,12,15,s*77,41],[-14,16,32,s*77,34],[37,16,35,s*73,28],[77,12,16,s*53,19]])
  cord(head,light,1.6,[s*75,32,61],[s*83,-14,62],[s*78,-len+22,54])
 }
 const back=bone('Hair',head,0,13,-33)
 for(let i=-4;i<=4;i++){
  let x=18*i,z=-51+i*i*2.2,y=(long?-342:short?-83:a.hair==='ボブ'?-146:-102)+Math.sin(i*7)*10
  loft(back,i%2?hair:color(hair,1.14),[[y,2,2,x*1.05,z-12],[y+31,18,19,x*1.1,z-8],[-42,23,27,x,z],[17,22,24,x*.97,z+4],[57,15,13,x*.65,z+21]],12)
 }
 if(a.hair==='ポニーテール'){
  oval(back,rose,0,25,-69,32,32,24)
  loft(back,hair,[[-285,1,1,20,-123],[-225,30,31,7,-121],[-92,38,43,0,-114],[8,41,43,0,-97],[46,25,27,0,-85],[56,8,9,0,-81]])
 }
 if(a.accessory==='ベレー帽')oval(head,coat,0,86,-3,101,37,98,-.16)
 if(a.accessory==='花飾り'){
  for(let i=0;i<5;i++){let t=i*2*Math.PI/5;oval(head,'#ffbcca',74+15*Math.sin(t),17+15*Math.cos(t),62,10,15,6,-t)}
  oval(head,gold,74,17,69,9,9,6)
  for(let i=0;i<2;i++)cord(head,gold,1.5,[85+i*6,12,52],[93+i*8,-16,49],[93+i*8,-50-i*16,43])
 }
 root.updateMatrixWorld(true)
 const v=V(),p=new T.Float32BufferAttribute(positions,3)
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i).multiplyScalar(unit).applyMatrix4(bones[ids[i*4]].matrixWorld)
  p.setXYZ(i,v.x,v.y,v.z)
  if(i>=startCloth&&i<endCloth){
   const h=H-v.y/unit,left=T.MathUtils.smoothstep(v.x/unit,-58*F,58*F)
   const follow=T.MathUtils.smoothstep(h,-25,64),bend=T.MathUtils.smoothstep(h,L-54,L+54)
   const list=bend>0?['LeftLowerLeg','RightLowerLeg','LeftUpperLeg','RightUpperLeg']:['LeftUpperLeg','RightUpperLeg','Sash','Sash']
   const f=bend>0?bend:follow
   for(let k=0;k<4;k++){
    ids[4*i+k]=bones.indexOf(joints[list[k]])
    weights[4*i+k]=(k%2?1-left:left)*(k>=2?1-f:f)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',p);g.setIndex(indices);g.computeVertexNormals()
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide})
 const skinMesh=new T.SkinnedMesh(g,mat),skeleton=new T.Skeleton(bones)
 skinMesh.name='Hana';skinMesh.frustumCulled=false
 root.add(skinMesh);skinMesh.add(hips);skinMesh.bind(skeleton)
 function update(t,action='待機',voice=0){
  const run=action==='走行',sit=action==='着席',wave=action==='手振り',stride=run?.81:action==='歩行'?.5:0
  const phase=t*(run?10:6.5),step=Math.sin(phase)*stride*(wide?.68:1),breath=Math.sin(t*2.3)
  hips.position.y=(H+(sit?-L:0)-Math.abs(step)*L*.19)*unit
  chest.rotation.set(run?.13:breath*.016,-step*.18,0)
  head.rotation.set(breath*.026,Math.sin(t*1.5)*.065,wave?.12:0)
  back.rotation.set(-.04-.04*breath-.15*stride,0,step*.09)
  mouth.scale.y=Math.max(a.face==='驚き'?1:.08,Math.min(1,voice)*1.6)
  const blink=Math.max(.045,Math.min(1,Math.abs((t+1.2)%3.7-1.85)*11))
  sash.rotation.x=0
  for(let s of [-1,1]){
   let side=s>0?'Left':'Right',b=k=>joints[side+k]
   b('Eye').scale.setScalar(a.eyeSize/100);b('Eye').scale.y*=blink
   const bend=sit?Math.PI/2:Math.max(0,-Math.cos(phase)*s)*stride*1.25
   b('UpperLeg').rotation.x=sit?-Math.PI/2:-step*s-bend*.35
   b('LowerLeg').rotation.x=bend
   b('Foot').rotation.x=sit?0:step*s-bend*.48
   let waving=wave&&s===1
   b('UpperArm').rotation.set(sit?-.84:step*s,0,s*(waving?1.4:.23+breath*.018))
   b('LowerArm').rotation.set(waving?-.22:run?-1.05:-.18,0,waving?1.36+Math.sin(t*8)*.27:0)
   b('Hand').rotation.z=waving?Math.sin(t*8)*.2:0
  }
 }
 function clips(){
  return ['待機','歩行','走行','手振り','着席'].map((name,i)=>{
   const duration=[3.7,2*Math.PI/6.5,2*Math.PI/10,Math.PI/2,3.7][i],times=[],records=bones.map(()=>({quaternion:[],position:[],scale:[]}))
   for(let k=0;k<=40;k++){
    times.push(k*duration/40);update(k===40?0:times[k],name)
    bones.forEach((b,j)=>{for(let key in records[j])records[j][key].push(...b[key].toArray())})
   }
   const tracks=[]
   bones.forEach((b,j)=>{for(let [key,data] of Object.entries(records[j])){
    const Track=key==='quaternion'?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack
    tracks.push(new Track(b.name+'.'+key,times,data).optimize())
   }})
   return new T.AnimationClip(name,duration,tracks)
  })
 }
 update(0)
 return {root,joints,update,clips,dispose(){root.removeFromParent();g.dispose();mat.dispose();skeleton.dispose()}}
}
