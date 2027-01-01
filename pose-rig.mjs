import * as T from 'three';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Rotate a joint by matching its actual world-space child direction. This is
// independent of whether a VRM's bone-local X/Y/Z axes point along the limb.
function aimJoint(bone,child,target){
  const start=bone.getWorldPosition(V()),from=child.getWorldPosition(V()).sub(start),to=target.clone().sub(start);
  if(from.lengthSq()<1e-10||to.lengthSq()<1e-10)return;
  const world=bone.getWorldQuaternion(new T.Quaternion());
  const delta=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
  const parent=bone.parent.getWorldQuaternion(new T.Quaternion());
  bone.quaternion.copy(parent.invert().multiply(delta.multiply(world)));
  bone.updateWorldMatrix(true,true);
}
export function bendLimb(upper,lower,tip,target,pole){
  if(!upper||!lower||!tip)return false;
  const shoulder=upper.getWorldPosition(V()),elbow=lower.getWorldPosition(V()),hand=tip.getWorldPosition(V());
  const a=elbow.distanceTo(shoulder),b=hand.distanceTo(elbow);
  if(a<.008||b<.008)return false;
  let dir=target.clone().sub(shoulder),d=dir.length();
  if(d<.0001)return false;
  dir.divideScalar(d);d=clamp(d,Math.abs(a-b)+.003,(a+b)*.996);
  const along=(a*a-b*b+d*d)/(2*d),perp=Math.sqrt(Math.max(0,a*a-along*along));
  let bend=pole.clone().sub(shoulder);bend.addScaledVector(dir,-bend.dot(dir));
  if(bend.lengthSq()<.0001)bend=V(0,-1,0).addScaledVector(dir,dir.y);
  if(bend.lengthSq()<.0001)bend=V(1,0,0).addScaledVector(dir,-dir.x);
  bend.normalize();
  const joint=shoulder.clone().addScaledVector(dir,along).addScaledVector(bend,perp);
  const end=shoulder.clone().addScaledVector(dir,d);
  aimJoint(upper,lower,joint);aimJoint(lower,tip,end);return true;
}
function orientHand(m,body,side,sign,hand,open,aimPitch,fp){
 const b=m.bones,middle=b[side+'MiddleProximal']?.bone,index=b[side+'IndexProximal']?.bone,little=b[side+'LittleProximal']?.bone;
 if(!middle||!index||!little)return;
 const rootQ=body.getWorldQuaternion(new T.Quaternion()),dir=(x,y,z)=>V(x,y,z).applyQuaternion(rootQ);
 const wrist=hand.getWorldPosition(V()),fwd=middle.getWorldPosition(V()).sub(wrist).normalize();
 let lateral=index.getWorldPosition(V()).sub(little.getWorldPosition(V()));lateral.addScaledVector(fwd,-lateral.dot(fwd)).normalize();
 if(lateral.lengthSq()<.1)return;
 let normal=fwd.clone().cross(lateral).normalize();
 // Loose combat fist: thumbs up, hands directed forwards; open-palm casts
 // rotate the wrist up. Match the actual hand axes rather than local Euler guesses.
 if(fp||open<.55){
  let fy=open>.62?.70:.14,fz=open>.62?.69:.98;
  const c=Math.cos(aimPitch),sn=Math.sin(aimPitch),desired=dir(sign*.04,fy*c-fz*sn,fy*sn+fz*c).normalize();
  let up=open>.62?dir(-sign,0,0):dir(0,1,0);up.addScaledVector(desired,-up.dot(desired)).normalize();
  if(up.lengthSq()>.1){
   const cross=desired.clone().cross(up).normalize();
   const cur=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(lateral,normal,fwd)),dst=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(up,cross,desired));
   const world=hand.getWorldQuaternion(new T.Quaternion()),parent=hand.parent.getWorldQuaternion(new T.Quaternion());
   hand.quaternion.copy(parent.invert().multiply(dst.multiply(cur.invert()).multiply(world)));hand.updateWorldMatrix(true,true);
   fwd.copy(middle.getWorldPosition(V()).sub(hand.getWorldPosition(V())).normalize());
   lateral.copy(index.getWorldPosition(V()).sub(little.getWorldPosition(V())));lateral.addScaledVector(fwd,-lateral.dot(fwd)).normalize();normal.copy(fwd).cross(lateral).normalize();
  }
 }
 const curl=(1-open)*1.28,palm=normal.multiplyScalar(sign);
 for(let finger of ['Index','Middle','Ring','Little']){
  const a=b[side+finger+'Proximal']?.bone,c=b[side+finger+'Intermediate']?.bone,d=b[side+finger+'Distal']?.bone;if(!a||!c||!d)continue;
  let pa=a.getWorldPosition(V()),vc=c.getWorldPosition(V()).sub(pa).normalize(),target=vc.multiplyScalar(Math.cos(curl)).addScaledVector(palm,Math.sin(curl));
  aimJoint(a,c,pa.clone().add(target));
  let pc=c.getWorldPosition(V()),vd=d.getWorldPosition(V()).sub(pc).normalize(),next=vd.multiplyScalar(Math.cos(curl*.72)).addScaledVector(palm,Math.sin(curl*.72));
  aimJoint(c,d,pc.add(next));
 }
}
const powers=new Set(['衝撃波','引力','斥力','合成弾','念動力','障壁','重力波','時間停止','直線光線','追尾弾','円環弾幕','扇状弾幕','螺旋弾幕','星弾','星雨','氷結','時空斬撃','転位','浮遊結界','稲妻','修復','回復']);
const guns=new Set(['拳銃','連射銃','散弾銃']);
export function poseLimbs(m,body,q,walk,hit,fp=false,aimPitch=0){
  const b=m.bones;if(!fp&&b.spine){let lean=q.stun?-.20:q.air?-.10:Math.min(.16,(q.move||0)*.012);b.spine.bone.quaternion.copy(b.spine.rest).multiply(new T.Quaternion().setFromEuler(new T.Euler(lean,0,-(q.motionLean||0))))}for(const [name,o] of Object.entries(b))if(/Hand$|(?:Thumb|Index|Middle|Ring|Little)(?:Proximal|Intermediate|Distal|Metacarpal)$/.test(name))o.bone.quaternion.copy(o.rest);m.root.updateWorldMatrix(true,true);const rootQ=body.getWorldQuaternion(new T.Quaternion());
  const dir=(x,y,z)=>V(x,y,z).applyQuaternion(rootQ);
  const active=(q.anim||0)>.015,casting=!!q.castPower,shoot=!casting&&guns.has(q.weapon)&&q.weaponUntil>0;
  const punch=active&&(q.act==='殴る'||q.act==='超強打'||q.act==='投げ'),ability=active&&powers.has(q.act);
  for(const [side,fallbackSign] of [['left',-1],['right',1]]){
    const arm=b[side+'UpperArm']?.bone,fore=b[side+'LowerArm']?.bone,hand=b[side+'Hand']?.bone;
    if(arm&&fore&&hand){
      const base=arm.getWorldPosition(V()),sign=Math.sign(body.worldToLocal(base.clone()).x)||fallbackSign,len=base.distanceTo(fore.getWorldPosition(V()))+fore.getWorldPosition(V()).distanceTo(hand.getWorldPosition(V()));
      // Actual elbow pole is below and outside the shoulder, not a fake straight limb.
      let x=sign*.07,y=-.87,z=-sign*walk*.6+.16;
      if(fp){x=sign*.23;y=-.29+sign*walk*.13;z=.60-sign*walk*.22}
      if(q.dash){x=sign*.15;y=-.65;z=-.28}
      if(q.air&&!q.fly&&!active&&!q.dash){x=sign*.29;y=-.36;z=.45+(q.vy>0?.16:0)}
      if(q.guard||q.holding||q.heldRubble){x=-sign*.08;y=fp?.07:-.22;z=.69}
      if(punch){const attacking=(q.combo||1)%2?side==='right':side==='left';if(attacking||q.act==='超強打'||q.act==='投げ'){x=-sign*(.02+.13*hit);y=-.09+.23*hit;z=.58+.39*hit}else{x=sign*.14;y=fp?-.06:-.31;z=.65}}
      if(ability){const both=['合成弾','衝撃波','円環弾幕','障壁','重力波','時空斬撃'].includes(q.act);if(both||side==='right'){x=sign*(.13-.13*hit);y=-.14+.36*hit;z=.65+.29*hit}else if(fp){x=sign*.17;y=-.08;z=.62}}
      if(casting){const t=q.castProgress||0;x=sign*(.22+.09*t);y=-.15+.30*t;z=.48+.20*t}
      if(shoot){x=side==='right'?-.25:.38;y=-.14+(side==='right'?.13*hit:0);z=side==='right'?.90-.16*hit:.66}
      if(q.pose==='手を振る'&&side==='right'){x=.56;y=.53;z=.36+Math.sin((q.anim||0)*12)*.14}
      if(q.stun){const t=Math.min(1,q.stun*1.8);x=sign*(.34+.16*t);y=-.60+.25*t;z=.14+Math.min(.6,Math.hypot(q.vx||0,q.vz||0)*.012);if(q.air)y+=.18}
      if(fp){const c=Math.cos(aimPitch),s=Math.sin(aimPitch),yy=y*c-z*s;z=y*s+z*c;y=yy}
      const goal=base.clone().addScaledVector(dir(x,y,z),len),pole=base.clone().addScaledVector(dir(sign*.68,-.63,-.10),len);
      bendLimb(arm,fore,hand,goal,pole);
      if(fp||punch||ability||casting||shoot||q.guard||q.heldRubble)orientHand(m,body,side,sign,hand,(ability||casting)?.90:shoot?.28:punch?.05:q.guard?.12:q.heldRubble?.65:.18,fp?aimPitch:0,fp);
    }
    // Knee IK uses forward-facing knee and a planted/swinging foot target.
    const thigh=b[side+'UpperLeg']?.bone,shin=b[side+'LowerLeg']?.bone,foot=b[side+'Foot']?.bone;
    if(!fp&&thigh&&shin&&foot){
      let h=thigh.getWorldPosition(V()),sign=Math.sign(body.worldToLocal(h.clone()).x)||fallbackSign,k=shin.getWorldPosition(V()),f=foot.getWorldPosition(V()),len=h.distanceTo(k)+k.distanceTo(f);
      let stride=sign*walk*.53,up=Math.max(0,sign*walk)*.30,y=-.976+up,z=stride+.05;
      if(q.pose==='座る'){y=-.65;z=.68}
      if(q.pose==='寝る'){y=-.95;z=.05}
      if(q.dash){y=-.80;z=sign*.45}else if(q.stun&&q.air){y=-.65;z=.15+sign*.31}else if(q.fly){y=-.89;z=-.12+sign*.12}else if(q.air){y=-.72+(q.vy>0?.05:0);z=side==='right'?.27:-.15}
      if(active&&q.act==='蹴る'&&side==='right'){y=-.87+.76*hit;z=.05+.91*hit}
      let goal=h.clone().addScaledVector(dir(sign*.035,y,z),len),pole=h.clone().addScaledVector(dir(sign*.07,-.1,1),len);
      bendLimb(thigh,shin,foot,goal,pole);
    }
  }
}
// Select only triangles primarily influenced by arm/hand bones. Materials,
// bone bindings and original textures remain the avatar's, not proxy arms.
export function showOnlyArms(m,on){
  if(!m)return false;
  if(!on){if(m.armOnly){for(const e of m.armMasks||[]){e.mesh.geometry=e.original;e.mesh.visible=e.visible}m.armOnly=false}return true}
  if(!m.armMasks){
    const armBones=new Set();
    for(const side of ['left','right'])m.bones[side+'UpperArm']?.bone.traverse(n=>{if(n.isBone)armBones.add(n)});
    m.armMasks=[];m.hasArmGeo=false;
    m.root.traverse(mesh=>{
      if(!mesh.isMesh)return;const original=mesh.geometry,e={mesh,original,visible:mesh.visible,masked:null};m.armMasks.push(e);
      const si=original?.getAttribute('skinIndex'),sw=original?.getAttribute('skinWeight');
      if(!mesh.isSkinnedMesh||!si||!sw||!armBones.size)return;
      const allowed=mesh.skeleton.bones.map(b=>armBones.has(b)),weights=new Float32Array(si.count);
      for(let i=0;i<si.count;i++)for(let k=0;k<4;k++)if(allowed[si.getComponent(i,k)])weights[i]+=sw.getComponent(i,k);
      const idx=original.index,read=i=>idx?idx.getX(i):i,n=idx?idx.count:original.getAttribute('position').count;
      const list=[],g=new T.BufferGeometry();
      for(const [name,attr] of Object.entries(original.attributes))g.setAttribute(name,attr);
      g.morphAttributes=original.morphAttributes;g.morphTargetsRelative=original.morphTargetsRelative;
      const groups=original.groups.length?original.groups:[{start:0,count:n,materialIndex:0}];
      for(const gr of groups){const start=list.length,end=Math.min(n,gr.start+gr.count);
        for(let i=gr.start;i+2<end;i+=3){const a=read(i),b=read(i+1),c=read(i+2);if((weights[a]+weights[b]+weights[c])/3>=.57&&Math.max(weights[a],weights[b],weights[c])>.72)list.push(a,b,c)}
        if(list.length>start)g.addGroup(start,list.length-start,gr.materialIndex);
      }
      if(list.length){g.setIndex(list);g.boundingBox=original.boundingBox?.clone()||null;g.boundingSphere=original.boundingSphere?.clone()||null;e.masked=g;m.hasArmGeo=true}
      else g.dispose();
    });
  }
  for(const e of m.armMasks){e.mesh.visible=e.visible&&!!e.masked;if(e.masked)e.mesh.geometry=e.masked}
  m.armOnly=true;return m.hasArmGeo;
}
