// Visual-only first-person motion; never changes the authoritative aim or physics.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const deg=Math.PI/180, TAU=2*Math.PI;
const smooth=(a,b,dt,k)=>a+(b-a)*(1-Math.exp(-dt*k));
const ZERO=Object.freeze({x:0,y:0,pitch:0,yaw:0,roll:0,fov:0,walk:0});
// [strength, audible/visible shock radius]. Range from charged abilities extends the radius.
export const blastProfiles={
 '木の衝突':[.22,15],'ガラスの衝突':[.12,10],'土の衝突':[.17,14],'瓦礫の衝突':[.38,24],
 '衝撃波':[.78,65],'重力波':[.72,70],'赤の爆発':[.86,75],'紫の爆発':[1,95],
 '建物崩落':[.68,70],'木の倒壊':[.26,25],'崩壊':[.22,18],'稲妻':[.46,35],'着弾':[.18,15],
 '弾幕着弾':[.27,25],'天衝着弾':[.87,90],'流星着弾':[1,115],'震天波展開':[.92,125],
 '震天衝突':[.62,60],'雷嵐着弾':[.87,90],'断層着弾':[.72,70],'星冠爆発':[.92,95],
 '圧縮爆発':[.86,80],'隕石着弾':[1,120],'雷柱着弾':[.88,90],'地裂衝突':[.65,65],
 '超強打':[.50,40],'旋風中心':[.42,45],'突進':[.09,12]
};
const attackKick={'殴る':.17,'蹴る':.29,'投げ':.34,'超強打':.58,'突進':.34,'拳銃':.22,'連射銃':.15,'散弾銃':.48,'引力':.28,'斥力':.52,'合成弾':.76,'衝撃波':.62,'重力波':.57,'直線光線':.47,'時空斬撃':.48,'稲妻':.50,'円環弾幕':.22,'星雨':.27,'念動力':.21,'星弾':.14,'扇状弾幕':.22,'螺旋弾幕':.22,'追尾弾':.15,'氷結':.27,'天衝砲':.68,'流星群':.55,'震天波':.75,'雷嵐':.56,'真空断層':.55,'星冠弾':.64};
export function blastStrength(e,p){
 const profile=blastProfiles[e.type];if(!profile)return 0;
 const [base,radius]=profile,range=Math.max(radius,Math.min(180,(e.range||0)*2.2));
 const d=Math.hypot(p.x-e.x,p.y-(e.y||0),p.z-e.z);
 if(d>=range)return 0;
 const energy=e.energy>0?clamp(Math.sqrt(e.energy/16000),.25,1.6):1;
 return clamp(base*energy*(1-d/range)**1.55,0,1);
}
export class CameraMotion {
 constructor(){this.reset()}
 reset(){this.id=null;this.prev=null;this.phase=0;this.amp=0;this.trauma=0;this.side=0;this.clock=0;this.lean=0;this.acceleration=0;this.brake=0;this.land=0;this.landV=0;this.fov=0;this.seen=new Map()}
 update(p,fx,dt,ground,worldTime,enabled,viewYaw=p?.yaw||0,lookStrength=1,moveSpeed=16){
  const valid=p?.id&&!p.dead&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
  if(!enabled||!valid){this.reset();return ZERO}
  dt=clamp(Number.isFinite(dt)?dt:0,0,.1);
  const vx=p.vx||0,vz=p.vz||0,v=Math.hypot(vx,vz);
  const grounded=!p.fly&&!p.grabbedBy&&p.y<=ground+.19&&Math.abs(p.vy||0)<1.6;
  const snapshot={x:p.x,y:p.y,z:p.z,hp:p.hp,vy:p.vy||0,v,grounded,act:p.act,anim:p.anim||0,time:worldTime,yaw:viewYaw};
  const key=e=>e.id??[e.t,e.type,e.x,e.y,e.z].join(':');
  if(this.id!==p.id||!this.prev||worldTime<this.prev.time||Math.hypot(p.x-this.prev.x,p.y-this.prev.y,p.z-this.prev.z)>18){
   this.reset();this.id=p.id;this.prev=snapshot;
   for(const e of fx||[])this.seen.set(key(e),e.t);
   return ZERO;
  }
  const last=this.prev;let impulse=0;this.clock+=dt;
  const ratio=clamp(v/Math.max(2,moveSpeed),0,1),moving=grounded&&!p.freeze&&!p.stun&&!p.pose&&!p.dash;
  this.amp=smooth(this.amp,moving?ratio:0,dt,11);
  // One left-right cycle is two footfalls, independent of rendering frame rate.
  if(moving&&v>.12)this.phase=(this.phase+TAU*(.65+1.25*ratio)*dt) % TAU;
  const lateral=clamp((vx*Math.cos(viewYaw)+vz*Math.sin(viewYaw))/Math.max(2,moveSpeed),-1,1);
  const turn=Math.atan2(Math.sin(viewYaw-last.yaw),Math.cos(viewYaw-last.yaw));
  this.lean=smooth(this.lean,clamp(-lateral*.85-turn/Math.max(.012,dt)*.13,-1.6,1.6),dt,11);
  const speedChange=worldTime>last.time?clamp((v-last.v)/Math.max(.02,worldTime-last.time),-30,30):0;
  if(worldTime>last.time)this.acceleration=speedChange;
  this.brake=smooth(this.brake,(this.acceleration||0)*.014,dt,8);
  if(!last.grounded&&grounded&&last.vy<-1.3){this.landV-=clamp(-last.vy*.32,.55,3.2);impulse=Math.max(impulse,clamp(-last.vy*.035,.08,.65))}
  // Damped spring: a single soft downward dip and rebound after landing.
  for(let remaining=dt;remaining>0;){let t=Math.min(remaining,1/120);this.landV+=(-105*this.land-18*this.landV)*t;this.land=clamp(this.land+this.landV*t,-.19,.12);remaining-=t}
  if(last.hp>p.hp){impulse=Math.max(impulse,clamp(.20+(last.hp-p.hp)*.026,.20,1));if(p.hitDir)this.side=clamp(p.hitDir.x*Math.cos(viewYaw)+p.hitDir.z*Math.sin(viewYaw),-1,1)}
  if(p.anim>.03&&(p.act!==last.act||p.anim>last.anim+.075))impulse=Math.max(impulse,attackKick[p.act]||.045);
  for(const e of fx||[]){
   if(!Number.isFinite(e.t)||e.t<worldTime-1.25)continue;
   const k=key(e);if(this.seen.has(k))continue;this.seen.set(k,e.t);
   const strength=blastStrength(e,p);if(strength<=0)continue;
   const d=Math.hypot(p.x-e.x,p.y-(e.y||0),p.z-e.z);
   if(strength>impulse&&d>.5)this.side=clamp(((p.x-e.x)*Math.cos(viewYaw)+(p.z-e.z)*Math.sin(viewYaw))/d,-1,1)*strength;
   impulse=Math.max(impulse,strength)
  }
  for(const [k,t] of this.seen)if(t<worldTime-2)this.seen.delete(k);
  this.trauma=Math.min(1,this.trauma*Math.exp(-dt*5.8)+impulse);this.side*=Math.exp(-dt*6.5);
  this.fov=smooth(this.fov,p.dash?10:!p.stun&&!p.freeze?ratio*5.5:0,dt,8);
  const j=this.trauma**1.5,t=this.clock,a=this.amp,f=this.phase,k=clamp(lookStrength,0,1.5);
  this.prev=snapshot;
  return {
   x:k*(Math.sin(f)*a*.018+this.side*.05+Math.sin(t*47)*j*.043),
   y:k*(-Math.cos(2*f)*a*.024+this.land+(Math.cos(t*41)+.3*Math.cos(t*73))*j*.055),
   pitch:k*(Math.sin(2*f)*a*.21+this.brake+this.land*6+(Math.sin(t*39)+.32*Math.sin(t*75))*j*3.5)*deg,
   yaw:k*(Math.sin(f)*a*.09+Math.cos(t*35)*j*2.6)*deg,
   roll:k*(Math.sin(f)*a*.36+this.lean+this.side*2.7+(Math.sin(t*44)+.3*Math.cos(t*83))*j*2.8)*deg,
   fov:k*this.fov,walk:Math.sin(f)*a,step:Math.cos(f)*a
  }
 }
}

// Clamp instead of returning to the last snapshot during a brief network stall.
export function cameraLead(p,age){
 if(p.freeze||p.grabbedBy||p.dead||!Number.isFinite(age))return 0;
 const speed=Math.hypot(p.vx||0,p.vz||0,p.vy||0);
 return Math.min(Math.max(0,age),.078,6/Math.max(1,speed));
}
