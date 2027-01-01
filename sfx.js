// Original non-musical synthesized game effects. Local playback only:
// distance attenuation, stereo direction and wall low-pass filtering.
import {block,terrain} from './sim.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function createSFX(){
 let ctx,master,noise,enabled=localStorage.getItem('winter.sfx')!=='off',seen=new Map(),steps=new Map(),lastTime=-1,active=0;
 function enable(){try{if(!enabled)return;if(!ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;ctx=new Audio();master=ctx.createGain();master.gain.value=.36;master.connect(ctx.destination);noise=ctx.createBuffer(1,ctx.sampleRate*1.2|0,ctx.sampleRate);let a=noise.getChannelData(0),r=98291;for(let i=0;i<a.length;i++){r=(Math.imul(r,1664525)+1013904223)>>>0;a[i]=(r/4294967296)*2-1}}if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{}}
 function setEnabled(v){enabled=!!v;localStorage.setItem('winter.sfx',enabled?'on':'off');if(master)master.gain.value=enabled?.36:0;if(enabled)enable()}
 function occluded(s,p,q,d){if(d<3)return false;for(let i=2;i<d-1;i+=Math.max(2.5,d/18)){let k=i/d,x=p.x+(q.x-p.x)*k,z=p.z+(q.z-p.z)*k,y=p.y+1.25+(q.y-p.y-1.25)*k;if(block(s,x,z,y)||terrain(x,z,s)>y+.2)return true}return false}
 function play(s,p,yaw,q,type,scale=1){
  if(!enabled||!ctx||ctx.state!=='running'||active>=18)return;
  let dx=q.x-p.x,dz=q.z-p.z,dy=q.y-p.y-1.2,d=Math.hypot(dx,dz,dy),far=type==='爆発'||type==='建物崩落'?220:type==='足音'?22:55;if(d>far)return;
  let profile=type==='木の衝突'?[.20,105,1100,.49]:type==='ガラスの衝突'?[.14,720,7000,.54]:type==='土の衝突'?[.23,54,390,.36]:type==='瓦礫の衝突'?[.26,68,690,.70]:type==='足音'?[.12,125,900,.23]:type==='ガラス破砕'?[.22,450,5900,.6]:type==='銃'?[.14,86,2200,.85]:type==='爆発'?[.7,46,760,1]:type==='建物崩落'?[.88,35,460,.9]:type==='崩壊'?[.29,65,750,.45]:type==='取得'?[.21,520,2800,.24]:type==='着地'?[.18,72,550,.45]:type==='命中'?[.17,90,1050,.6]:[.28,150,1350,.42];
  let [duration,freq,cut,gain]=profile,wall=occluded(s,p,q,d),t=ctx.currentTime,volume=gain*scale/(1+(d/8)**1.55)*(wall?.30:1);
  let envelope=ctx.createGain(),filter=ctx.createBiquadFilter(),pan=ctx.createStereoPanner?.(),src=ctx.createBufferSource(),osc=ctx.createOscillator(),tone=ctx.createGain();
  src.buffer=noise;filter.type='lowpass';filter.frequency.value=wall?Math.min(380,cut):cut;src.connect(filter);filter.connect(envelope);osc.type='sine';osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(Math.max(24,freq*.38),t+duration);osc.connect(tone);tone.gain.value=type==='取得'?.45:.26;tone.connect(envelope);
  envelope.gain.setValueAtTime(.0001,t);envelope.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+.006);envelope.gain.exponentialRampToValueAtTime(.0001,t+duration);
  if(pan){pan.pan.value=clamp((dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(1,d),-1,1);envelope.connect(pan);pan.connect(master)}else envelope.connect(master);
  active++;src.start(t,Math.random()*.22);src.stop(t+duration);osc.start(t);osc.stop(t+duration);src.onended=()=>{active=Math.max(0,active-1);for(let n of [src,osc,tone,filter,envelope,pan])try{n?.disconnect()}catch{}};
 }
 function update(s,p,yaw,dt){
  if(!enabled||!ctx||ctx.state!=='running'||!p)return;
  if(s.time<lastTime){seen.clear();steps.clear()}lastTime=s.time;
  let count=0;for(let e of s.fx||[]){let id=e.id??e.t+'|'+e.type+'|'+e.x;if(seen.has(id))continue;seen.set(id,e.t);if(e.t<s.time-.9||count>=5)continue;let kind=['拳銃','連射銃','散弾銃'].includes(e.type)?'銃':['赤の爆発','紫の爆発','衝撃波','重力波','合成弾','圧縮爆発','雷柱着弾','隕石着弾','地裂衝突','天衝着弾','流星着弾','震天衝突','震天波展開','雷嵐着弾','断層着弾','星冠爆発'].includes(e.type)?'爆発':e.type;play(s,p,yaw,e,kind,e.energy?clamp(Math.sqrt(e.energy/14000),.3,1.55):1);count++}
  for(let [k,t] of seen)if(t<s.time-3)seen.delete(k);
  for(let q of Object.values(s.players||{})){if(q.dead||Math.hypot(q.x-p.x,q.z-p.z)>25)continue;let prior=steps.get(q.id)||{x:q.x,z:q.z,phase:0,air:q.air};let move=Math.hypot(q.x-prior.x,q.z-prior.z);if(!q.air&&!q.fly&&!q.freeze&&move<3){prior.phase+=move;if(prior.phase>1.7){prior.phase%=1.7;play(s,p,yaw,{x:q.x,y:q.y,z:q.z},'足音',Math.min(1.4,.65+(q.move||0)*.045))}}if(prior.air&&!q.air&&!q.fly)play(s,p,yaw,{x:q.x,y:q.y,z:q.z},'着地',.65);prior.x=q.x;prior.z=q.z;prior.air=q.air;steps.set(q.id,prior)}
  for(let id of steps.keys())if(!s.players[id])steps.delete(id)
 }
 return {enable,setEnabled,update,get enabled(){return enabled}}
}
