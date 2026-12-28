// No recording or network. Permissions are requested only from the button.
export function voiceInput(button){
 let stream,audio,analyser,data,value=0,token=0
 function stop(){
  token++;stream?.getTracks().forEach(track=>track.stop());stream=null
  audio?.close().catch(()=>{});audio=analyser=null;value=0;button.textContent='口パク ON にする'
 }
 addEventListener('pagehide',stop)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 button.onclick=async()=>{
  if(audio){stop();return}
  const id=++token
  try{
   audio=new (window.AudioContext||window.webkitAudioContext)()
   button.textContent='マイク許可待ち'
   const input=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
   if(id!==token){input.getTracks().forEach(t=>t.stop());return}
   stream=input;analyser=audio.createAnalyser();analyser.fftSize=512
   data=new Float32Array(512);audio.createMediaStreamSource(stream).connect(analyser)
   button.textContent='口パク OFF にする'
  }catch{if(id===token){stop();button.textContent='マイク再試行'}}
 }
 return ()=>{if(!analyser)return 0;analyser.getFloatTimeDomainData(data)
  let sum=0;for(const x of data)sum+=x*x
  const target=Math.max(0,Math.min(1,(Math.sqrt(sum/data.length)-.008)*13))
  value+=(target-value)*(target>value?.65:.23);return value
 }
}
