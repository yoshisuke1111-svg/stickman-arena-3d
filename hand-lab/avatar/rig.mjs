import {normalize} from './avatar.mjs?v=4'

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
 const {skin,hairColor:hair,cloth,coat}=a,gold=a.trim,ivory=a.collar,ink='#301e31',rose=a.accent,dark=color(coat,.55),light=color(hair,1.65)
 const C=c=>new T.Color(c),mix=(c,d,t)=>C(c).lerp(C(d),T.MathUtils.clamp(t,0,1)),{sin,cos,PI,exp,sqrt,abs}=Math
 // Parametric surfaces carry their own pigment, also used by GLB.
 function patch(b,n,m,fn){
  const base=positions.length/3,idx=bones.indexOf(b)
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   let [x,y,z,c]=fn(i/n,j/m),rgb=C(c)
   positions.push(x,y,z);colors.push(rgb.r,rgb.g,rgb.b);ids.push(idx,0,0,0);weights.push(1,0,0,0)
   const k=base+j*(n+1)+i
   if(i&&j)indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
  }
 }
 function stroke(b,c,r,pts){const curve=new T.CatmullRomCurve3(pts.map(v=>V(...v)))
  patch(b,6,16,(u,t)=>{let p=curve.getPoint(t),q=curve.getTangent(t),w=r*(.04+.96*sin(t*PI)**.65)
   return [p.x-q.y*w*cos(2*PI*u),p.y+q.x*w*cos(2*PI*u),p.z+w*sin(2*PI*u),c]})
 }
 const dress=a.top==='ドレス'
 const robe=a.top==='羽織',wide=a.bottom==='袴',skirt=a.bottom!=='長ズボン'
 loft(chest,coat,[[-54,85*F,55],[10,68*F,48],[57,76*F,53],[127,102*F,66],[175,115*F,54],[203,93*F,43],[212,42,37]])
 oval(neck,skin,0,5,0,28,48,28)
 const sash=bone('Sash',hips,0,570-H,0)
 loft(sash,robe?dark:cloth,[[-37,89*F,61],[8,76*F,55],[20,76*F,54]])
 loft(sash,gold,[[-11,83*F,59],[-5,82*F,58]])
  function jewel(b,x,y,z,size,gem){
  oval(b,gold,x,y,z,size,size*1.26,size*.45,0,0,12)
  oval(b,gem,x,y,z+size*.31,size*.73,size*.99,size*.42,0,0,12)
  oval(b,'white',x-size*.22,y+size*.38,z+size*.68,size*.14,size*.19,size*.08,0,0,8)
 }
 function bow(b,x,y,z,k){
  for(let s of [-1,1]){
   patch(b,14,9,(u,v)=>{
    const t=u*PI*2
    return [x+s*k*(5+v*36+sin(t)*v*3),y+k*(7*v+cos(t)*(6+14*v)),z+k*(sin(t)*(4+6*v)+6*sin(v*PI)),color(rose,.66+.4*sin(t)**2+.24*sin(4*v))]
   })
   patch(b,5,10,(u,v)=>[x+s*k*(7+v*20+15*(u-.5)),y-k*(3+52*v-6*v**5*abs(2*u-1)),z+k*(8*v+3*sin(u*PI)),u===0?gold:rose])
  }
  jewel(b,x,y,z+9,9*k,a.eyes)
 }
 if(dress){
  // Gathered shirt yoke, layered collar, fitted bodice and cross lacing.
  loft(chest,ivory,[[103,99*F,65],[145,108*F,67],[173,114*F,58],[197,94*F,49],[217,46,42]])
  loft(chest,cloth,[[12,76*F,55],[63,83*F,60],[102,98*F,69],[112,98*F,68]])
  loft(chest,gold,[[105,99*F,70],[109,100*F,71]])
  for(let s of [-1,1]){
   patch(chest,6,12,(u,v)=>[s*(u*(65*F-35*v)+5+18*v),208-58*v+20*u*v,45+28*v-13*u*u, u>.84?gold:coat])
   cord(chest,gold,1.8,[s*59*F,108,57],[s*49*F,68,52],[s*44*F,15,48])
   for(let i=0;i<4;i++){
    const h=98-i*20,z=70-i*3.4
    oval(chest,gold,s*15,h,z,3,3,3,0,0,8)
    cord(chest,rose,2,[s*15,h,z],[0,h-9,z+1],[-s*15,h-19,z-3])
   }
  }
 }
 loft(neck,coat,[[-3,31,31],[11,30,30]])
 loft(neck,gold,[[6,31,31],[9,31,31]])
 jewel(neck,0,1,32,5,rose)
 if(a.ribbon==='胸リボン')bow(chest,0,160,71,1.07)
 if(a.ribbon==='ループタイ'){
  for(let s of [-1,1])cord(chest,gold,2,[s*28,205,41],[s*13,158,71],[s*5,107,76])
  jewel(chest,0,151,74,11,a.eyes)
 }
 if(dress||robe)bow(sash,0,-5,-86,1.4)
 const startCloth=ids.length/4
 if(skirt){
  const length=570-H+(wide?L*1.56:L*.87)*a.hemLength*.01
  const hem=(wide?154:168)*a.hemWidth*.01,fold=a.pleats*.0013
  loft(sash,cloth,[[-length,hem*F,hem*.84,0,0,fold],[-length+26,(hem-4)*F,hem*.82,0,0,fold],...Array.from({length:9},(_,i)=>{
    let f=(i+1)/10;return [-length+26+(length-58)*f,(hem-4-(hem-90)*f)*F,hem*.82-(hem*.82-60)*f,0,0,fold*(1-f)]
   }),[-32,86*F,57]],64)
  for(let i of [5,17])loft(sash,i===5?gold:ivory,[[-length+i,hem*F+2,hem*.84+1,0,0,fold],[-length+i+4,hem*F+2,hem*.84+1,0,0,fold]],64)
  if(a.lace)patch(sash,192,4,(u,v)=>{
   const t=u*PI*2,k=(1+fold*cos(t*16))*(.94+.1*v+.018*cos(40*t))
   return [hem*F*sin(t)*k,-length+9-v*(18+5*cos(40*t)),hem*.84*cos(t)*k,v===1?gold:ivory]
  })
  if(a.pattern!=='無地')for(let i=0;i<16;i++){
   let t=i*PI/8,h=34+(i%2)*13,k=1+fold
   let x=(hem-4)*F*sin(t)*k,z=hem*.84*cos(t)*k
   if(a.pattern==='星空'){
    for(let j=0;j<2;j++)oval(sash,gold,x,-length+h,z,j?6:1.5,j?1.6:10,2,0,t,8)
   }else for(let j=0;j<5;j++){
    let q=j*PI*.4
    oval(sash,rose,x+5*cos(t)*sin(q),-length+h+5*cos(q),z-5*sin(t)*sin(q),3,5,2,-q,t,8)
   }
  }
 }
 const endCloth=ids.length/4
 for(let s of [-1,1]){
  const side=s>0?'Left':'Right',leg=bone(side+'UpperLeg',hips,s*48*F,0,0),shin=bone(side+'LowerLeg',leg,0,-L,0),foot=bone(side+'Foot',shin,0,-L,0)
  if(!wide)loft(leg,skirt?skin:cloth,[[-L-13,27,28],[-L+17,31,33],[-65,43*F,46],[0,44*F,49],[40,39*F,45]])
  if(wide)loft(shin,a.socks,[[-L-12,21,23],[-L+45,20,20],[-L*.42,29,30]])
  else
  loft(shin,skirt?a.socks:cloth,[[-L-12,21,23],[-L+45,20,20],[-L*.42,31,34],[1,27,29],[23,24,24]])
  oval(foot,a.shoes,0,-16,18,33,27,62);oval(foot,'#261f2a',0,-35,18,34,11,63)
  cord(foot,gold,3,[-26,-9,33],[0,7,37],[26,-9,33])
  if(skirt&&!wide){
   loft(shin,gold,[[8,28,30],[12,28,30]])
   loft(shin,a.socks,[[14,29,30],[29,29,30]])
   loft(shin,gold,[[25,30,31],[28,30,31]])
  }
  loft(foot,a.shoes,[[-17,33,41],[9,29,29],[37,25,28]])
  loft(foot,gold,[[31,26,29],[35,26,29]])
  jewel(foot,0,16,32,6,rose)
  const arm=bone(side+'UpperArm',chest,s*109*F,182,0),fore=bone(side+'LowerArm',arm,0,-A,0),hand=bone(side+'Hand',fore,0,-A,0)
  loft(arm,coat,[[-A-9,31,34],[-A+12,33,33],[-42,42,43],[1,37,37],[23,29,29],[24,15,18]])
  if(dress){
   loft(arm,ivory,[[-89,33,35],[-67,49,49,0,0,.06],[-30,55,55,0,0,.07],[7,45,45,0,0,.05],[26,31,31],[32,17,17]],48)
   loft(arm,coat,[[-106,35,36],[-81,39,40]])
   loft(arm,gold,[[-101,37,38],[-97,37,38]])
  }
  const w=(robe?60:dress?42:31)*a.sleeves/100
  loft(fore,a.top==='シャツ'?skin:coat,[[-A, w, w],[-A+18,w,w],[-A*.45,robe?45:33,robe?45:33],[5,31,32],[21,24,24]])
  if(a.top!=='シャツ'){
   loft(fore,dark,[[-A-5,w+1,w+1],[-A+16,w+1,w+1]])
   loft(fore,gold,[[-A+8,w+2,w+2],[-A+12,w+2,w+2]])
  }
  if(dress&&a.lace)loft(fore,ivory,[[-A-19,w+6,w+6,0,0,.08],[-A-6,w,w]],48)
  if(dress||robe)jewel(fore,0,-A+16,w+2,6,rose)
  oval(hand,skin,0,-17,0,16,31,24)
  for(let i=0;i<4;i++)oval(hand,skin,0,-45,i*10-15,7,19+Math.sin(i)*5,6)
  oval(hand,skin,-s*10,-23,21,9,20,9,s*.32)
  if(robe){
   cord(chest,ivory,10,[s*39,213,15],[s*47,180,53],[0,122,68],[-s*35,64,53],[-s*52,16,36])
   cord(chest,gold,2.5,[s*50,210,12],[s*58,177,51],[s*12,120,74],[-s*25,63,60],[-s*42,16,48])
   oval(sash,rose,s*35,-6,-65,40,24,16,s*.25)
   cord(sash,rose,12,[s*11,-13,-70],[s*33,-63,-85],[s*55,-115,-97])
  }else if(!dress){
   cord(chest,ivory,5,[s*41,211,14],[s*45,178,51],[0,161,61])
   if(a.top==='パーカー')cord(chest,ivory,2.5,[s*21,169,62],[s*20,136,70],[s*25,91,68])
  }
 }
 if(a.top==='パーカー')oval(chest,coat,0,170,-48,95,54,49)
 oval(sash,gold,0,-5,-78,18,19,13);oval(sash,rose,0,-8,59,16,15,8);oval(sash,gold,0,-8,67,8,8,4)

 const shape=[[-82-a.chin,4,16,39],[-76-a.chin*.8,24*a.jaw/100,36,26],[-61,51*a.jaw/100,55,14],[-42,70*a.jaw/100,68,6],[-19,78,77,3],[4,81,80,1],[40,77,74,0],[68,56,56,0],[82,20,24,0]]
 const outline=new T.CatmullRomCurve3(shape.map(([y,w,d])=>V(w,y,d)))
 patch(head,88,48,(u,v)=>{
  const p=outline.getPoint(v),t=(u-.5)*2*PI,x=sin(t)*p.x,y=p.y
  const j=Math.min(7,Math.floor(v*8)),z=cos(t)*p.z+T.MathUtils.lerp(shape[j][3],shape[j+1][3],v*8-j)
  const cheek=exp(-(((abs(x)-44)/20)**2+((y+38)/10)**2))*a.blush/135
  let c=mix(skin,'#ff627d',cos(t)>0?cheek:0)
  c=mix(c,'#ba6374',.18*(1-cos(t))+.13*T.MathUtils.smoothstep(y,-1,20))
  return [x,y,z+Math.max(0,cos(t))*5*exp(-((x/5)**2+((y+35)/8)**2)),c]
 })
 const back=bone('Hair',head,0,13,-33)
 for(let s of [-1,1]){
  oval(head,skin,78*s,-23,0,12,21,13)
  if(a.earring){
   cord(head,gold,1.3,[s*82,-32,12],[s*85,-58,17],[s*83,-75,19])
   oval(head,gold,s*82,-39,13,5,5,4);oval(head,a.lightEye,s*83,-75,19,4,10,4)
  }
  const eye=bone(s>0?'LeftEye':'RightEye',head,s*.325*a.eyeSpace,-18+a.eyeY,73-(a.eyeSpace-100)*.14+a.eyeY*.25)
  eye.rotation.y=s*.42;eye.rotation.z=s*a.eyeTilt*PI/180
  const Z=(x,y)=>4.65-x*x*.0063-y*y*.005
  patch(eye,32,10,(u,v)=>{
   const t=u*2-1,x=t*22,arc=Math.pow(Math.max(0,1-t*t),.71),y=arc*(v*27-12)
   return [x,y,Z(x,y),mix('#fff9f6','#ae809f',.5*v**6+.16*t**4)]
  })
  const radius=a.iris*.124
  patch(eye,44,18,(u,v)=>{
   const t=u*2*PI,x=radius*sin(t)*v,y=radius*1.025*cos(t)*v+1.05
   let c=mix(a.eyes,a.lightEye,(.44-.60*cos(t))*v)
   c=mix(c,ink,.82*T.MathUtils.smoothstep(y,-1,12)+.93*T.MathUtils.smoothstep(v,.82,1))
   c=mix(c,ink,1-T.MathUtils.smoothstep(v,.36*a.pupil/100,.45*a.pupil/100))
   if(v>.54&&v<.81)c=mix(c,a.lightEye,.22*(1-cos(t))*sin(t*12)**8)
   return [x,y,Z(x,y)+.62,c]
  })
  oval(eye,'#fffdf6',-5,6,5.5,3.7,3.3,.7)
  oval(eye,'white',6,-6,5.3,1.35,1.35,.6)
  oval(eye,'#ffffff',-8,-2,5.1,.8,.8,.55)
  for(let d of [1,-1])oval(eye,'#fffce4',3,4,5.7,d===1?.6:2.2,d===1?2.6:.58,.4)
  const line=(x,y)=>[s*x,y,Z(x,y)+1.3]
  stroke(eye,ink,2.7*a.lash/100,[line(-22,1),line(-13,12),line(2,15),line(16,11),line(22,4),line(26,10)])
  stroke(eye,ink,1.4*a.lash/100,[line(12,11),line(20,10),line(24,15)])
  stroke(eye,ink,.83,[line(-14,-9),line(0,-12),line(13,-10),line(21,-3)])
  stroke(eye,'#ae6271',.6,[line(-16,13),line(-4,19),line(9,18)])
  const by=15+a.browY,tilt=(a.browTilt+(a.face==='きりっと'?10:0))*.62
  stroke(head,mix(hair,ink,.35),1.85,[[s*13,by-tilt,81],[s*35,by+4,74],[s*56,by+tilt,59]])
  if(a.glasses){
   add(head,new T.TorusGeometry(24,1.25,6,36).scale(1,.86,1).rotateY(s*.29).translate(s*34,-18,89),ink)
   cord(head,ink,1.4,[s*57,-13,83],[s*82,-5,44],[s*82,-12,-9])
  }
 }
 if(a.glasses)cord(head,ink,1.6,[-11,-17,96],[0,-14,98],[11,-17,96])
 stroke(head,'#d68881',.87,[[-2,-36,80],[0,-38,80],[3,-38,79]])
 const mouth=bone('Jaw',head,0,-55,72),mw=11*a.mouthSize/100
 oval(mouth,a.lip,0,0,0,mw*.83,5,1.5)
 const smile=a.face==='笑顔'?3:a.face==='きりっと'?-2:0
 stroke(head,a.lip,1.1,[[-mw,-55+smile,72],[0,-55.8,73],[mw,-55+smile,72]])
 oval(head,'#fff5ea',0,-60,71,3,.6,.5)
 // Profiled swept locks, with a longitudinal colour gradient and transverse gloss.
 function lock(b,pts,width,depth,k,front=false,blunt=false){
  const curve=new T.CatmullRomCurve3(pts.map(p=>V(...p)))
  patch(b,12,20,(u,t)=>{
   const p=curve.getPoint(t),q=curve.getTangent(t),theta=u*2*PI
   const taper=blunt?(.84+.16*sin(t*PI))*(1-t**32)**.18:(front?Math.min(1,.25+3*t):1)*(1-t**(front?2.1:3))**1.14
   const w=width*taper*sin(theta),d=depth*taper*cos(theta)
   let c=mix(hair,a.tip,a.fade*.01*t**(front?3:2))
   const band=front?.46:.28,delta=t-band-.035*sin(k*4+theta*2)
   c.multiplyScalar(.64+.34*cos(theta)**2+.1*cos(k*3)+.08*sin(theta*7+k))
   c=mix(c,'#ffe1f6',a.shine*.005*(.72*exp(-(delta**2)*330)+.14*exp(-(delta**2)*49)+.25*exp(-((delta-.093)**2)*1300)))
   if(front&&t>.25&&t<.72&&cos(theta)>.85&&cos(6*theta)>.92)c=mix(c,a.tip,.13*a.shine*.01)
   if(abs(sin(theta))>.94)c=mix(c,ink,.32)
   return [p.x+w*(-q.y*.7+.3),p.y+w*q.x*.7,p.z+d,c]
  })
 }
 oval(head,hair,0,16,-14,91,87,90,0,0,36)
 oval(head,hair,0,57,5,84,47,76,0,0,32)
 const vol=a.volume*.01,curl=a.curl*.01,short=a.hair==='ショート',long=a.hair==='ロング',twins=a.hair==='ツインテール'
 const baseLen=(long?385:short?93:a.hair==='ボブ'?149:110)*a.hairLength/100
 loft(back,hair,[[-baseLen*.76,55,10,0,-54],[-baseLen*.56,76,21,0,-44],[-35,84,32,0,-32],[30,80,43,0,-24],[62,53,26,0,-19]])


 for(let i=-6;i<=6;i++){
  let x=i*13,z=-56+i*i*1.24,len=baseLen
  lock(back,[[x*.32,67,-5],[x,31,z+9],[x*vol,-49,z+3],[x*vol*1.11+curl*17*sin(i),-len*.78,z-20],[x*vol*1.18+curl*29*sin(i*3),-len+12*cos(i*2),z-8]],20,21,i)
 }
 if(twins||a.hair==='ポニーテール')for(let s of twins?[-1,1]:[0]){
  const x=s*94,z=s?5:-77,len=325*a.hairLength/100
  oval(back,rose,x,30,z,27,22,26)
  for(let i=-3;i<=3;i++)lock(back,[[x,33,z],[x*1.29+i*10,14,z-17],[x*1.5+i*10,-len*.32,z-43],[x*1.45+i*10+curl*32,-len*.7,z-50],[x*1.62+i*17-curl*30,-len+24*sin(i),z-22]],17,19,i)
 }
 for(let s of [-1,1]){
  let l=(short?73:long?188:117)*a.sideLength/100
  for(let j=0;j<3;j++){
   const x=(72+j*9)*s
   lock(head,[[s*25,91,16],[x*.92,56,42-j*13],[x,-9,44-j*12],[x*vol-s*7,-l*.68,54-j*13],[x*vol+s*curl*32,-l+j*13,36-j*13]],14,17,j)
  }
  lock(head,[[s*26,90,25],[s*61,38,65],[s*67,-7,55],[s*58,-l*.46,73],[s*76,-l*.65,57]],6,6,2,true)
  lock(head,[[s*39,75,36],[s*66,22,56],[s*64,-39,57],[s*73,-l*.79,68],[s*57,-l*.92,62]],4,5,3)
 }
 const flat=a.fringe==='ぱっつん',split=a.fringe==='センター分け',thin=a.fringe==='シースルー'
 for(let i=-5;i<=5;i++){
  const side=i<0?-1:1,k=abs(i),x=i*12.4,part=a.part
  const tipX=split?x*.76+side*23:flat?x:x+(i===0?-11:8)
  const y=(flat?7+cos(i*2):split?29-k*6:6+10*sin(i*1.87)-k*k*.49)-a.bangLength
  const z=88-x*x*.006
  lock(head,[[part*.6+x*.25,97,26],[part*.55+x*.54,79,62-x*x*.002],[x*.87+part*.25,48,z-3],[x+(split?side*10:0),y+14,z+1],[tipX,y,84-tipX*tipX*.0057]],thin?7:flat?10:16,8,i,true,flat)
 }
 lock(head,[[0,94,0],[11,111,6],[34,114,14],[45,104,21],[38,99,26]],3,3,2,true)
 if(a.accessory==='ベレー帽')oval(head,coat,0,91,-3,101,37,98,-.16)
 if(a.accessory==='花飾り'){
  for(let i=0;i<5;i++){let t=i*2*PI/5;oval(head,rose,74+15*sin(t),17+15*cos(t),76,10,15,6,-t)}
  oval(head,gold,74,17,83,9,9,6)
 }
 if(a.accessory==='月と星'){
  stroke(head,gold,4.8,[[79,43,73],[66,38,78],[62,27,80],[72,15,80],[90,16,72],[96,26,66]])
  for(let [x,y,r] of [[81,32,10],[99,11,6],[94,-26,6],[102,-48,4]]){
   for(let s of [-1,1])oval(head,gold,x,y,77,r*.19,r,2,s===1?0:PI/2)
  }
  for(let i=0;i<2;i++)cord(head,gold,.7,[87+i*4,17,73],[94+i*7,-7,76],[94+i*8,-26-i*22,77])
 }
 if(a.accessory==='大リボン'){
  bow(head,77,52,68,.85)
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
 const clothRest=p.array.slice(startCloth*3,endCloth*3)
 let lastTime=null,lastYaw=0,twist=0,omega=0,bendHair=0,bendSpeed=0,fold=0,foldSpeed=0
 function update(t,action='待機',voice=0){
  const run=action==='走行',sit=action==='着席',wave=action==='手振り',stride=run?.81:action==='歩行'?.5:0
  const phase=t*(run?10:6.5),step=Math.sin(phase)*stride*(wide?.68:1),breath=Math.sin(t*2.3)
  hips.position.y=(H+(sit?-L:0)-Math.abs(step)*L*.19)*unit
  chest.rotation.set(run?.13:breath*.016,-step*.18,0)
  head.rotation.set(breath*.026,Math.sin(t*1.5)*.065,wave?.12:0)
  const elapsed=t-lastTime,delta=root.rotation.y-lastYaw
  let dt=elapsed,rot=Math.atan2(Math.sin(delta),Math.cos(delta))
  if(lastTime===null||dt<=0||dt>.2||Math.abs(rot)>1){
   dt=0;twist=omega=bendHair=bendSpeed=fold=foldSpeed=0
  }
  lastTime=t;lastYaw=root.rotation.y
  const n=Math.max(1,Math.ceil(dt*120)),h=dt/n,speed=T.MathUtils.clamp(rot/Math.max(.002,dt),-5,5)
  for(let i=0;i<n;i++){
   omega+=h*(88*(-.085*speed+step*.14-twist)-10*omega);twist+=omega*h
   bendSpeed+=h*(72*(.036+.14*stride+.026*breath+.051*Math.abs(step)-bendHair)-9*bendSpeed);bendHair+=bendSpeed*h
   foldSpeed+=h*(126*(.072*speed-.07*step-fold)-15*foldSpeed);fold+=foldSpeed*h
  }
  back.rotation.set(bendHair,twist,-twist*.33)
  if(skirt){
   for(let i=startCloth;i<endCloth;i++){
    const k=(i-startCloth)*3,x=clothRest[k],y=clothRest[k+1],z=clothRest[k+2]
    const ratio=T.MathUtils.smoothstep(570-y/unit,55,wide?396:264),a=fold*ratio
    const cs=Math.cos(a),sn=Math.sin(a)
    p.setXYZ(i,x*cs+z*sn,y+Math.abs(a)*.03,z*cs-x*sn-ratio*stride*.018)
   }
   p.needsUpdate=true
  }
  mouth.scale.y=Math.max(a.face==='驚き'?1:.08,Math.min(1,voice)*1.6)
  const blink=Math.max(.045,Math.min(1,Math.abs((t+1.2)%3.7-1.85)*11))
  sash.rotation.x=0
  for(let s of [-1,1]){
   let side=s>0?'Left':'Right',b=k=>joints[side+k]
   b('Eye').scale.setScalar(a.eyeSize/100);b('Eye').scale.y*=blink*a.eyeOpen/100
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
