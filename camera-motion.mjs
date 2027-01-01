// Local-only first-person camera motion. Never changes aim, simulation or network state.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const deg=Math.PI/180;
const blast={'木の衝突':.24,'ガラスの衝突':.14,'土の衝突':.17,'瓦礫の衝突':.34,'衝撃波':.6,'重力波':.5,'赤の爆発':.92,'紫の爆発':1,'建物崩落':.66,'木の倒壊':.28,'崩壊':.28,'稲妻':.48,'着弾':.2};
const attackKick={'殴る':.19,'蹴る':.31,'投げ':.36,'超強打':.72,'突進':.34,'拳銃':.21,'連射銃':.15,'散弾銃':.58,'引力':.31,'斥力':.62,'合成弾':.93,'衝撃波':.65,'重力波':.57,'直線光線':.47,'時空斬撃':.48,'稲妻':.50,'円環弾幕':.22,'星雨':.27,'念動力':.21,'星弾':.14,'扇状弾幕':.22,'螺旋弾幕':.22,'追尾弾':.15,'氷結':.27};
const ZERO=Object.freeze({x:0,y:0,pitch:0,yaw:0,roll:0});
export class CameraMotion {
  constructor(){this.reset()}
  reset(){this.id=null;this.prev=null;this.phase=0;this.amp=0;this.trauma=0;this.side=0;this.clock=0;this.seen=new Map()}
  update(p,fx,dt,ground,worldTime,enabled){
    const valid=p?.id&&!p.dead&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
    if(!enabled||!valid){this.reset();return ZERO}
    dt=clamp(Number.isFinite(dt)?dt:0,0,.1);
    const v=Math.hypot(p.vx||0,p.vz||0);
    const grounded=!p.fly&&!p.grabbedBy&&p.y<=ground+.14&&Math.abs(p.vy||0)<1.4;
    const snapshot={x:p.x,y:p.y,z:p.z,hp:p.hp,vy:p.vy||0,grounded,act:p.act,anim:p.anim||0,time:worldTime};
    const key=e=>e.id??[e.t,e.type,e.x,e.y,e.z].join(':');
    // Clear state on respawn, teleport, connection change or viewing-mode switch.
    if(this.id!==p.id||!this.prev||worldTime<this.prev.time||Math.hypot(p.x-this.prev.x,p.y-this.prev.y,p.z-this.prev.z)>18){
      this.reset();this.id=p.id;this.prev=snapshot;
      for(const e of fx||[])this.seen.set(key(e),e.t);
      return ZERO;
    }
    const last=this.prev;
    let impulse=0;
    this.clock+=dt;
    // Walk sway uses actual horizontal speed, only while feet are on the ground.
    const locomotion=grounded&&!p.freeze&&!p.stun&&!p.pose&&!p.dash?clamp(v/16,0,1):0;
    this.amp+=(locomotion-this.amp)*(1-Math.exp(-dt*13));
    this.phase=(this.phase+Math.min(16,v)*dt*1.8)%(Math.PI*2);
    if(!last.grounded&&grounded&&last.vy<-1.3)impulse=Math.max(impulse,clamp(-last.vy*.065,.14,.85));
    if(last.hp>p.hp){impulse=Math.max(impulse,clamp(.24+(last.hp-p.hp)*.025,.24,1));if(p.hitDir)this.side=clamp(p.hitDir.x*Math.cos(p.yaw||0)+p.hitDir.z*Math.sin(p.yaw||0),-1,1)}
    if(p.anim>.03&&(p.act!==last.act||p.anim>last.anim+.075))impulse=Math.max(impulse,attackKick[p.act]||.045);
    for(const e of fx||[]){
      if(!Number.isFinite(e.t)||e.t<worldTime-1.25)continue;
      const k=key(e);if(this.seen.has(k))continue;this.seen.set(k,e.t);
      const a=(blast[e.type]||0)*(e.energy?clamp(Math.sqrt(e.energy/16000),.25,1.6):1);if(!a)continue;
      const d=Math.hypot(p.x-e.x,p.y-(e.y||0),p.z-e.z);
      const range=e.type==='建物崩落'?35:e.type==='崩壊'?12:25;
      if(d<range){const strength=a*(1-d/range)**2;if(strength>impulse&&d>.5)this.side=clamp(((p.x-e.x)*Math.cos(p.yaw||0)+(p.z-e.z)*Math.sin(p.yaw||0))/d,-1,1)*strength;impulse=Math.max(impulse,strength)}
    }
    for(const [k,t] of this.seen)if(t<worldTime-2)this.seen.delete(k);
    this.trauma=Math.min(1,this.trauma*Math.exp(-dt*6.5)+impulse);this.side*=Math.exp(-dt*7);
    const j=this.trauma**1.35,t=this.clock,a=this.amp,f=this.phase;
    this.prev=snapshot;
    return {
      x:Math.sin(f)*a*.022+this.side*.065+(Math.sin(t*47)+.35*Math.sin(t*81))*j*.046,
      y:-Math.cos(2*f)*a*.027+(Math.cos(t*41)+.34*Math.cos(t*73))*j*.058,
      pitch:(Math.sin(2*f)*a*.36+(Math.sin(t*39)+.32*Math.sin(t*75))*j*3.3)*deg,
      yaw:(Math.sin(f)*a*.19+(Math.cos(t*35)+.34*Math.sin(t*89))*j*2.8)*deg,
      roll:(Math.sin(f)*a*.56+this.side*3.2+(Math.sin(t*44)+.32*Math.cos(t*83))*j*2.6)*deg
    };
  }
}
