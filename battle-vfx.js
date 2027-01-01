import * as T from 'three';
import {uploadUsedInstances} from './visual-performance.mjs';
import {abilities} from './abilities.mjs';
// Bounded visual-only batches. The server sends positions/types of real impacts;
// smoke, glow and rings are generated locally and never enter the physics/network.
const profiles={
 '弾幕着弾':[2.6,.65,7,.5], '天衝砲':[10,.9,0,1.1], '天衝着弾':[9,1.1,31,1.1],
 '流星予兆':[30,1.7,0,.35], '流星着弾':[16,1.65,44,1.3], '震天波展開':[82,1.6,12,.8], '震天衝突':[7,.95,18,.65],
 '雷嵐予兆':[24,1.3,0,.4], '雷嵐着弾':[13,1.2,27,1.2], '断層着弾':[8,1,24,.8], '星冠爆発':[10,1.05,22,1.1],
 '衝撃波':[30,1.4,14,.7], '重力波':[35,1.5,10,.7], '超強打':[5,.75,6,.6],
 '赤の爆発':[16,1.1,28,1], '紫の爆発':[20,1.4,40,1.2], '圧縮爆発':[14,1.15,31,1],
 '隕石着弾':[22,1.85,55,1.6], '雷柱着弾':[15,1.2,33,1.1], '地裂衝突':[7,.9,18,.6],
 '建物崩落':[8,1,34,.25], '崩壊':[5,.65,24,.15], '木の倒壊':[4,.55,13,.1], 'ガラス破砕':[2,.5,5,.10],
 '隕石予兆':[15,1.2,0,.25], '旋風中心':[20,1.4,8,.25], '分裂':[4,.6,0,.4],
 '雷柱':[3,.5,0,.3], '合成弾':[7,.75,0,1.2], '圧縮弾':[5,.75,0,.65], '時間停止':[35,1.6,0,.7],
 '引力':[7,.85,0,.7], '斥力':[4,.6,0,.7], '取得':[1,.5,0,.1], '突進':[2,.45,4,.15],
 '命中':[1.4,.32,1.4,.1], '着弾':[.9,.25,1.6,.1]
};
const extraColors={'弾幕着弾':'#ffe6a2','天衝着弾':'#fff2ba','流星予兆':'#ffb25c','流星着弾':'#ffac51','震天波展開':'#fff0bc','震天衝突':'#e6cd9f','雷嵐予兆':'#cfdbff','雷嵐着弾':'#d9e7ff','断層着弾':'#d5bbff','星冠爆発':'#ffc05e','赤の爆発':'#ff513e','紫の爆発':'#c47bff','圧縮爆発':'#71ffd1','隕石着弾':'#ffb254','隕石予兆':'#ffb254','雷柱着弾':'#fff6b5','地裂衝突':'#e9aa6f','旋風中心':'#dbf6ff','分裂':'#7dfbf0','建物崩落':'#b2a194','崩壊':'#a69e93','木の倒壊':'#987c5f','ガラス破砕':'#b9e6f9','命中':'#ffcc85','着弾':'#ffe2b0','突進':'#e6edff','取得':'#55fdf6'};
const h=(x,y)=>{let n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)}
export class CombatVFX{
 constructor(scene,mobile){
  this.scene=scene;this.mobile=mobile;this.events=[];this.seen=new Map();this.last=-1;this.max=mobile?192:336;this.dummy=new T.Object3D();this.color=new T.Color();
  let g=new T.BufferGeometry();this.attrs={};for(let [name,n] of [['position',3],['tint',3],['diameter',1],['opacity',1],['glow',1]]){let a=new T.BufferAttribute(new Float32Array(this.max*n),n);a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);this.attrs[name]=a}
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixelScale:{value:300}},vertexShader:`attribute vec3 tint;attribute float diameter,opacity,glow;uniform float pixelScale;varying vec3 col;varying float a,g;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;col=tint;a=opacity;g=glow;gl_PointSize=clamp(diameter*pixelScale/max(1.,-mv.z),1.,112.);}`,fragmentShader:`varying vec3 col;varying float a,g;void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float soft=pow(max(0.,1.-r*r),2.5);float n=.84+.16*sin(p.x*36.+p.y*21.)*sin(p.y*29.-p.x*13.);vec3 c=mix(col,col+vec3(.56),g*max(0.,1.-r*1.7));gl_FragColor=vec4(c,soft*a*mix(n,1.,g));}`});
  this.points=new T.Points(g,mat);this.points.frustumCulled=false;scene.add(this.points);
  this.rings=new T.InstancedMesh(new T.TorusGeometry(1,.013,5,36),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.52,depthWrite:false,side:T.DoubleSide,toneMapped:false}),28);this.rings.count=0;this.rings.frustumCulled=false;scene.add(this.rings);
  this.spikes=new T.InstancedMesh(new T.CylinderGeometry(.04,.52,1,9,1,true),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:T.AdditiveBlending}),10);this.spikes.count=0;this.spikes.frustumCulled=false;scene.add(this.spikes)
 }
 update(s,p,dt,pixelHeight){
  if(s.time+1<this.last){this.seen.clear();this.events=[]}this.last=s.time;
  for(let e of s.fx||[]){let id=e.id??[e.t,e.type,e.x,e.z].join(':');if(this.seen.has(id)||s.time-e.t>1.1)continue;this.seen.set(id,e.t);let d=Math.hypot(e.x-p.x,e.z-p.z);if(d>850)continue;
   let prof=profiles[e.type]??(abilities[e.type]?[3,.55,0,.4]:null);if(!prof)continue;
   let [range,duration,height,glow]=prof;const intensity=e.energy>0?Math.max(.45,Math.min(1.6,Math.sqrt(e.energy/16000))):1;height*=intensity;if(e.range&&['隕石着弾','圧縮爆発','雷柱着弾','地裂衝突','隕石予兆','旋風中心','天衝着弾','流星予兆','流星着弾','震天波展開','雷嵐予兆','雷嵐着弾','星冠爆発','弾幕着弾'].includes(e.type))range=e.type==='震天波展開'?e.range:Math.max(range,e.range);
   // Coalesce repetitive small strikes instead of allocating hundreds of meshes.
   if(height>0&&this.events.some(v=>v.type===e.type&&v.age<.22&&Math.hypot(e.x-v.x,e.z-v.z)<6))continue;
   let color=new T.Color(e.color||extraColors[e.type]||abilities[e.type]?.fxColor||abilities[e.type]?.color||'#e4e8ee');this.events.push({x:e.x,y:e.y,z:e.z,type:e.type,age:Math.max(0,s.time-e.t),range,duration,height,glow,color,id:typeof id==='number'?id:12,life:height>0?Math.min(4.4,1.45+height*.055):duration});
   if(this.events.length>36){let ix=this.events.findIndex(v=>v.height<5);this.events.splice(ix<0?0:ix,1)}
  }
  for(let [id,t] of this.seen)if(t<s.time-2)this.seen.delete(id);
  this.events=this.events.filter(e=>(e.age+=dt)<e.life);
  // Heavy effects retain their silhouette under the same fixed mobile particle budget.
  this.events.sort((a,b)=>(b.height+b.range*.2)-(a.height+a.range*.2));
  let n=0;this.rings.count=this.spikes.count=0;const set=(x,y,z,sz,alpha,c,g)=>{if(n>=this.max||alpha<=0)return;this.attrs.position.setXYZ(n,x,y,z);this.attrs.tint.setXYZ(n,c.r,c.g,c.b);this.attrs.diameter.setX(n,sz);this.attrs.opacity.setX(n,alpha);this.attrs.glow.setX(n,g);n++};
  const dust=this.color;
  for(let e of this.events){let f=e.age/e.life,flash=e.age/e.duration,d=Math.hypot(e.x-p.x,e.z-p.z),near=d<150;
   if(flash<1&&this.rings.count<28&&e.range>1){let r=e.type==='震天波展開'?Math.max(.5,Math.min(1,e.age/1.44)*e.range):(.18+.82*Math.min(1,flash*1.6))*e.range;this.dummy.position.set(e.x,e.y+.30+Math.min(1.5,e.height*.03),e.z);this.dummy.rotation.set(-Math.PI/2,0,0);this.dummy.scale.set(r,r,Math.max(.3,r*.55));this.dummy.updateMatrix();let k=this.rings.count++;this.rings.setMatrixAt(k,this.dummy.matrix);this.rings.setColorAt(k,e.color.clone().multiplyScalar(Math.max(.22,1-flash*.68)))}
   if(e.glow>.5&&flash<.65){set(e.x,e.y+1.9+e.height*.14,e.z,Math.max(3,e.range*.8)*(1+flash*.9),.86*(1-flash/.65),e.color,1)
    if(e.height>15&&flash<.4&&this.spikes.count<10){let h=e.height*(.6+flash*.5);this.dummy.position.set(e.x,e.y+h/2,e.z);this.dummy.rotation.set(0,0,0);this.dummy.scale.set(e.range*.19,h,e.range*.19);this.dummy.updateMatrix();let k=this.spikes.count++;this.spikes.setMatrixAt(k,this.dummy.matrix);this.spikes.setColorAt(k,e.color.clone().multiplyScalar(Math.max(.15,1-flash/.75)))}
   }
   if(e.height>0){let count=near?Math.min(this.mobile?12:18,Math.max(3,Math.round(3+e.height*.22))):Math.min(7,Math.max(2,Math.round(2+e.height*.10)));dust.set(e.type==='ガラス破砕'?0x9bb6be:0xa39786);
    for(let i=0;i<count;i++){let theta=h(i,e.id)*Math.PI*2,rad=(.16+Math.sqrt(h(e.id,i+31))*.83)*e.range*(.22+f*.69),up=e.height*(.1+.9*h(i+9,e.id))*Math.min(1,f*1.35);
     let sz=Math.max(.7,e.range*.40)*(1+f*1.6)*(.68+h(i+50,e.id)*.70),alpha=(near?.52:.66)*Math.min(1,e.age*8)*(1-f)**.72;
     set(e.x+Math.cos(theta)*rad,e.y+.75+up,e.z+Math.sin(theta)*rad,sz,alpha,dust,0)}
   }
   if(near&&flash<.55&&e.glow>.1)for(let i=0;i<3;i++){let a=h(i+30,e.id)*Math.PI*2,r=e.range*flash*.6;set(e.x+Math.cos(a)*r,e.y+1+Math.sin(flash*Math.PI)*e.range*.28,e.z+Math.sin(a)*r,.35+e.range*.04,.65*(1-flash),e.color,1)}
  }
  if(n)for(let a of Object.values(this.attrs)){a.clearUpdateRanges();a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true}this.points.geometry.setDrawRange(0,n);this.points.material.uniforms.pixelScale.value=pixelHeight*.8;
  for(let m of [this.rings,this.spikes])uploadUsedInstances(m)
 }
}
