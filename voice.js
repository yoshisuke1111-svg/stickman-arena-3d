// 16 kHz 8-bit companded voice, encrypted by HTTPS/WSS; no audio recording or retention.
export function createVoice(get){
let ctx,stream,source,proc,mute,queues=new Map(),pending=[],samples=0
async function enable(){if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')await ctx.resume()}
function stop(){stream?.getTracks().forEach(t=>t.stop());try{source?.disconnect();proc?.disconnect();mute?.disconnect()}catch{};stream=source=proc=null;pending=[];samples=0}
async function start(){await enable();stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});source=ctx.createMediaStreamSource(stream);proc=ctx.createScriptProcessor(2048,1,1);mute=ctx.createGain();mute.gain.value=0;source.connect(proc);proc.connect(mute);mute.connect(ctx.destination)
proc.onaudioprocess=e=>{let {socket}=get();if(socket?.readyState!==1||socket.bufferedAmount>12000)return;let a=e.inputBuffer.getChannelData(0),stride=ctx.sampleRate/16000,bytes=[]
for(let j=0;j<a.length;j+=stride){let x=a[Math.floor(j)],q=Math.sign(x)*Math.log1p(255*Math.min(1,Math.abs(x)))/Math.log(256);bytes.push(String.fromCharCode(Math.round(q*127+128)))}
let rms=Math.sqrt(a.reduce((t,x)=>t+x*x,0)/a.length);socket.send(JSON.stringify({voice:btoa(bytes.join('')),level:Math.min(1,rms*8)}))}}
async function receive({voice,from}){if(!ctx||ctx.state!=='running')return;let {s,id,volumes,near}=get(),p=s.players[id],q=s.players[from];if(!q||!p)return
let distance=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z),gain=(volumes[from]??1)*((near||q.near)?Math.max(0,1-distance/s.rules.range):1);if(!gain)return
let data=atob(voice),b=ctx.createBuffer(1,data.length,16000),a=b.getChannelData(0);for(let i=0;i<a.length;i++){let x=(data.charCodeAt(i)-128)/127;a[i]=Math.sign(x)*(Math.pow(256,Math.abs(x))-1)/255}
let src=ctx.createBufferSource(),g=ctx.createGain(),pan=ctx.createStereoPanner?.();src.buffer=b;g.gain.value=gain;src.connect(g);if(pan){let dx=q.x-p.x,dz=q.z-p.z;pan.pan.value=(near||q.near)?Math.max(-1,Math.min(1,(dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw))/Math.max(1,distance))):0;g.connect(pan);pan.connect(ctx.destination)}else g.connect(ctx.destination)
let t=queues.get(from)||0;if(t<ctx.currentTime)t=ctx.currentTime+.07;if(t>ctx.currentTime+.45)return;src.start(t);queues.set(from,t+b.duration);src.onended=()=>{src.disconnect();g.disconnect();pan?.disconnect()}}
return {enable,start,stop,receive}}
