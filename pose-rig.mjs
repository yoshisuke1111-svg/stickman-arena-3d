import * as T from 'three';
import {abilities} from './abilities.mjs';
import {techniqueHand} from './technique-motion.mjs';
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
  bone.updateWorldMatrix(true,false);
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
  const fore=b[side+'LowerArm']?.bone,along=fore?wrist.clone().sub(fore.getWorldPosition(V())).normalize():dir(0,0,1);
  let desired=along.clone();
  if(open>.62){let upright=dir(sign*.10,.92,.35).normalize();desired.lerp(upright,.68).normalize()}
  else desired.lerp(dir(0,.12,1),.18).normalize();
  // Keep wrist extension bounded relative to the forearm. A relaxed fist is
  // aligned with the forearm; an open casting hand tilts up, not backwards.
  let angle=along.angleTo(desired);if(angle>1.0)desired.lerp(along,1-1/angle).normalize();
  let up=open>.62?dir(-sign*.92,.32,0):dir(0,1,0);up.addScaledVector(desired,-up.dot(desired)).normalize();
  if(up.lengthSq()>.1){
   const cross=desired.clone().cross(up).normalize();
   const cur=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(lateral,normal,fwd)),dst=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(up,cross,desired));
   const world=hand.getWorldQuaternion(new T.Quaternion()),parent=hand.parent.getWorldQuaternion(new T.Quaternion());
   hand.quaternion.copy(parent.invert().multiply(dst.multiply(cur.invert()).multiply(world)));hand.updateWorldMatrix(true,false);
   fwd.copy(middle.getWorldPosition(V()).sub(hand.getWorldPosition(V())).normalize());
   lateral.copy(index.getWorldPosition(V()).sub(little.getWorldPosition(V())));lateral.addScaledVector(fwd,-lateral.dot(fwd)).normalize();normal.copy(fwd).cross(lateral).normalize();
  }
 }
 const curl=(1-open)*1.40;
 // VRM0 models orient the two hand bases differently. Infer the palm-facing
 // side from the thumb's real offset instead of mirroring an arbitrary axis.
 const thumbMid=b[side+'ThumbIntermediate']?.bone||b[side+'ThumbProximal']?.bone;
 const thumbSide=thumbMid?Math.sign(thumbMid.getWorldPosition(V()).sub(wrist).dot(normal))||-sign:-sign;
 const palm=normal.clone().multiplyScalar(thumbSide);
 for(let finger of ['Index','Middle','Ring','Little']){
  const a=b[side+finger+'Proximal']?.bone,c=b[side+finger+'Intermediate']?.bone,d=b[side+finger+'Distal']?.bone;if(!a||!c||!d)continue;
  let pa=a.getWorldPosition(V()),vc=c.getWorldPosition(V()).sub(pa).normalize(),axis=vc.clone().cross(palm).normalize();
  if(axis.lengthSq()<.01)continue;
  // Rotate successive segments around the same hinge axis, accumulating
  // the bend so intermediate/distal segments actually fold into the palm.
  aimJoint(a,c,pa.clone().add(vc.applyAxisAngle(axis,curl)));
  let pc=c.getWorldPosition(V()),vd=d.getWorldPosition(V()).sub(pc).normalize();
  aimJoint(c,d,pc.add(vd.applyAxisAngle(axis,curl*.82)));
  if(curl>.1){let local=axis.clone().applyQuaternion(d.getWorldQuaternion(new T.Quaternion()).invert());d.quaternion.multiply(new T.Quaternion().setFromAxisAngle(local,curl*.55));d.updateWorldMatrix(true,false)}
 }
 const ta=b[side+'ThumbMetacarpal']?.bone||b[side+'ThumbProximal']?.bone,tb=b[side+'ThumbMetacarpal']?b[side+'ThumbProximal']?.bone:b[side+'ThumbIntermediate']?.bone,tc=b[side+'ThumbDistal']?.bone;
 if(open<.72&&ta&&tb&&tc){let a=ta.getWorldPosition(V()),c=tc.getWorldPosition(V()),len=a.distanceTo(tb.getWorldPosition(V()))+tb.getWorldPosition(V()).distanceTo(c);
  let wrap=index.getWorldPosition(V()).addScaledVector(palm,len*.28).addScaledVector(lateral,-len*.10);
  let target=c.clone().lerp(wrap,Math.min(.95,(1-open)*1.15));
  bendLimb(ta,tb,tc,target,a.clone().addScaledVector(lateral,len*.7).addScaledVector(palm,len*.5));
 }

}
const powers=new Set(Object.keys(abilities));
const guns=new Set(['拳銃','連射銃','散弾銃']);
export function poseLimbs(m,body,q,walk,hit,fp=false,aimPitch=0){
  const b=m.bones;if(!fp&&b.spine){let lean=q.stun?-.20:q.air?-.10:Math.min(.16,(q.move||0)*.012);b.spine.bone.quaternion.copy(b.spine.rest).multiply(new T.Quaternion().setFromEuler(new T.Euler(lean,0,-(q.motionLean||0))))}for(const [name,o] of Object.entries(b))if(/Hand$|(?:Thumb|Index|Middle|Ring|Little)(?:Proximal|Intermediate|Distal|Metacarpal)$/.test(name))o.bone.quaternion.copy(o.rest);m.root.updateWorldMatrix(true,false);const rootQ=body.getWorldQuaternion(new T.Quaternion());
  const dir=(x,y,z)=>V(x,y,z).applyQuaternion(rootQ);
  const active=(q.anim||0)>.015,casting=!!q.castPower;
  const punch=active&&(q.act==='殴る'||q.act==='超強打'||q.act==='投げ'),ability=active&&powers.has(q.act),shoot=!casting&&!ability&&guns.has(q.weapon)&&q.weaponUntil>0;
  for(const [side,fallbackSign] of [['left',-1],['right',1]]){
    const arm=b[side+'UpperArm']?.bone,fore=b[side+'LowerArm']?.bone,hand=b[side+'Hand']?.bone;
    if(arm&&fore&&hand){
      const base=arm.getWorldPosition(V()),sign=Math.sign(body.worldToLocal(base.clone()).x)||fallbackSign,len=base.distanceTo(fore.getWorldPosition(V()))+fore.getWorldPosition(V()).distanceTo(hand.getWorldPosition(V()));
      // Actual elbow pole is below and outside the shoulder, not a fake straight limb.
      let x=sign*.07,y=-.87,z=-sign*walk*.6+.16;
      if(fp){
       const swing=sign*walk,breath=q.breath||0;
       x=sign*(.225+.024*walk*walk)+.018*walk;
       y=-.185+.057*swing+.032*sign*(q.step||0)+breath;
       z=.73-.105*swing+.022*sign;
      }
      if(q.dash){x=sign*.13;y=fp?-.39:-.70;z=fp?.32:-.32}
      if(q.air&&!q.fly&&!active&&!q.dash){x=sign*.23;y=fp?-.08:-.42;z=(fp?.73:.48)+(q.vy>0?.12:0)}
      if(q.guard||q.holding||q.heldRubble){x=-sign*.08;y=fp?.07:-.22;z=.69}
      if(punch){const attacking=(q.combo||1)%2?side==='right':side==='left';if(attacking||q.act==='超強打'||q.act==='投げ'){x=-sign*(.02+.10*hit);y=-.18+.20*hit;z=.45+.53*hit}else{x=sign*.19;y=fp?-.05:-.31;z=fp?.70:.57}}
      let actionOpen=null;
      if(ability||casting){let name=casting?q.castPower:q.act,t=casting?q.castProgress||0:q.actionPhase??(1-q.anim/(q.animDuration||.78)),pose=techniqueHand(name,side,sign,fp,casting,t);
       if(pose){[x,y,z,actionOpen]=pose}}
      if(shoot){x=side==='right'?-.25:.38;y=-.14+(side==='right'?.13*hit:0);z=side==='right'?.90-.16*hit:.66}
      if(q.pose==='手を振る'&&side==='right'){x=.56;y=.53;z=.36+Math.sin((q.anim||0)*12)*.14}
      if(q.stun){const t=Math.min(1,q.stun*1.8);x=sign*(.34+.16*t);y=-.60+.25*t;z=.14+Math.min(.6,Math.hypot(q.vx||0,q.vz||0)*.012);if(q.air)y+=.18}
      
      // Blend pose transitions in shoulder space, preserving the two bone lengths.
      // Faster blends for punch/recoil; softer blends for running and jumping.
      if(m.wasFP!==fp){m.armGoals={};m.wasFP=fp}
      if(q.poseDt){m.armGoals??={};let prev=m.armGoals[side],goal=V(x,y,z);if(!prev)m.armGoals[side]=prev=goal.clone();else prev.lerp(goal,1-Math.exp(-q.poseDt*(active?29:17)));x=prev.x;y=prev.y;z=prev.z}
      // Apply pitch after the pose blend so vertical aim does not drag the wrists.
      let py=-.84,pz=-.14;
      if(fp){
       const c=Math.cos(aimPitch),s=Math.sin(aimPitch),yy=y*c-z*s;
       z=y*s+z*c;y=yy;
       py=-.84*c+.14*s;pz=-.84*s-.14*c;
      }
      const goal=base.clone().addScaledVector(dir(x,y,z),len),pole=base.clone().addScaledVector(dir(sign*.56,py,pz),len);
      bendLimb(arm,fore,hand,goal,pole);
      if(fp||punch||ability||casting||shoot||q.guard||q.heldRubble)orientHand(m,body,side,sign,hand,actionOpen??(shoot?.24:punch?.02:q.guard?.07:q.heldRubble?.65:.10),fp?aimPitch:0,fp);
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
  if(on&&m.armOnly)return m.hasArmGeo;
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
