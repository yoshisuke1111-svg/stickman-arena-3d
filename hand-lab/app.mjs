import {BONES,TIPS,HandEngine,syntheticHand,dist,sphereContact,sweepSphere,clamp,palmNormal,LIMITS,intrinsics,collisionEligible} from './tracking.mjs?v=2';
import {runQA} from './qa.mjs?v=2';
const $=id=>document.getElementById(id);
const world=$('world'),ctx=world.getContext('2d'),video=$('video'),feed=$('feed'),fc=feed.getContext('2d');
const engine=new HandEngine();let mode='demo',hands=[],stream=null,tracker=null,starting=false,generation=0,lastVideo=-1,lastInfer=0,inferMs=0,hz=0,fps=0,lastFrame=performance.now(),lastUI=0,prevHands=[],recording=false,record=[],recordStart=0,playStart=0,playIndex=0,lastCapture=0,qaReport=null;
let yaw=.65,pitch=.27,view='front',pointer=null,contact={hits:[],swept:[],depth:0},targetTime=new Map();
const palette=['#79e5c5','#85b8ff'],tipsColor='#fff5bd';
function status(text,bad=false){$('status').textContent=text;$('status').className='status'+(bad?' error':'');}
function switchMode(m){mode=m;$('mode').textContent={live:'LIVE',demo:'DEMO',stop:'STOP',replay:'REPLAY',loading:'LOADING'}[m];$('start').disabled=m==='loading'||m==='live';$('stop').disabled=m==='stop';$('camera').disabled=m==='live'||m==='loading';$('demo').disabled=m==='demo';$('cameraBox').classList.toggle('on',m==='live'&&$('preview').checked);prevHands=[];hands=[];targetTime.clear();lastCapture=0;}
function closeCamera(){generation++;stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause();video.srcObject=null;engine.reset();lastVideo=-1;lastInfer=0;hz=0;inferMs=0;starting=false;}
async function model(){
 if(tracker)return tracker;
 const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
 const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs');
 const files=await FilesetResolver.forVisionTasks(base+'/wasm');
 const options={baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.55};
 try{tracker=await HandLandmarker.createFromOptions(files,{...options,baseOptions:{...options.baseOptions,delegate:'GPU'}});}catch(e){tracker=await HandLandmarker.createFromOptions(files,{...options,baseOptions:{...options.baseOptions,delegate:'CPU'}});}
 return tracker;
}
async function start(){
 if(starting)return;closeCamera();const token=generation;starting=true;switchMode('loading');status('カメラの許可と認識モデルを準備中…');
 let opened=null;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('HTTPSのSafariまたはChromeで開いてください。');
  opened=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:$('camera').value},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}});
  if(token!==generation){opened.getTracks().forEach(t=>t.stop());return;}
  stream=opened;video.srcObject=stream;await video.play();
  await model();
  if(token!==generation)return;
  starting=false;switchMode('live');status('手をカメラの前に出してください。手のひら幅を校正すると奥行きが改善します。');
 }catch(e){if(token!==generation){opened?.getTracks().forEach(t=>t.stop());return;}closeCamera();switchMode('stop');status('開始できません：'+(e?.message||e)+'。カメラ許可・通信・ブラウザを確認してください。',true);}
}
$('start').onclick=start;$('demo').onclick=()=>{closeCamera();switchMode('demo');status('合成入力のデモ。実際の認識ではありません。');};$('stop').onclick=()=>{closeCamera();switchMode('stop');status('停止しました。');};
$('preview').onchange=()=>{$('cameraBox').classList.toggle('on',mode==='live'&&$('preview').checked);};$('mirror').onchange=()=>{engine.config.mirror=$('mirror').checked;engine.reset();prevHands=[];};
$('width').onchange=()=>{engine.config.palmWidth=clamp(Number($('width').value)||7.5,3,14)/100;$('width').value=(engine.config.palmWidth*100).toFixed(1);engine.reset();prevHands=[];};
$('fov').oninput=()=>{engine.config.hfov=Number($('fov').value);$('fovVal').textContent=engine.config.hfov+'°';engine.reset();prevHands=[];};
$('smooth').oninput=()=>{engine.config.tau=Number($('smooth').value)/1000;$('smoothVal').textContent=$('smooth').value+'ms';};
$('depth').oninput=()=>{$('depthVal').textContent=$('depth').value+'cm';prevHands=[];targetTime.clear();};
$('calibrate').onclick=()=>{
 const h=hands[0];if(mode!=='live'||!h||h.state!=='fit'||!h.collisionOK){status('実際の手を認識してから校正してください。',true);return;}
 const desired=clamp(Number($('known').value)||50,15,150)/100;
 const fov=2*Math.atan(Math.tan(engine.config.hfov*Math.PI/360)*h.rootDepth/desired)*180/Math.PI;
 $('fov').value=clamp(fov,40,100);$('fov').oninput();status('画角を更新しました。既知距離との誤差を再確認してください。');
};
$('frontView').onclick=()=>{view='front';};$('orbitView').onclick=()=>{view='orbit';};
$('full').onclick=async()=>{const el=document.querySelector('.scene');try{if(document.fullscreenElement)await document.exitFullscreen();else await el.requestFullscreen();}catch{status('全画面非対応の端末です。横向きでも確認できます。',true);}};
world.addEventListener('pointerdown',e=>{view='orbit';pointer={x:e.clientX,y:e.clientY};world.setPointerCapture(e.pointerId);});
world.addEventListener('pointermove',e=>{if(!pointer)return;yaw+=(e.clientX-pointer.x)*.007;pitch=clamp(pitch+(e.clientY-pointer.y)*.006,-.7,.85);pointer={x:e.clientX,y:e.clientY};});
for(const ev of ['pointerup','pointercancel'])world.addEventListener(ev,()=>{pointer=null;});
function download(obj,name){const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function endRecord(){recording=false;$('rec').textContent='記録開始';$('rec').classList.remove('recording');$('replay').disabled=!record.length;$('save').disabled=!record.length;$('recordInfo').textContent=record.length+' フレーム（関節座標のみ）';}
$('rec').onclick=()=>{if(recording){endRecord();return;}record=[];recordStart=performance.now();lastCapture=0;recording=true;$('rec').textContent='記録停止';$('rec').classList.add('recording');$('replay').disabled=true;$('save').disabled=true;};
$('save').onclick=()=>download({schema:1,units:'metres; camera relative: +x right,+y up,-z forward',config:engine.config,frames:record},'hand-lab-recording.json');
$('replay').onclick=()=>{if(!record.length)return;if(recording)endRecord();closeCamera();switchMode('replay');playStart=performance.now();playIndex=0;status('記録した関節座標を再生中。');};
$('load').onchange=async e=>{try{const f=e.target.files[0];if(!f||f.size>50e6)throw new Error('50MB以下のJSONを選択してください');const obj=JSON.parse(await f.text());if(obj.schema!==1||!Array.isArray(obj.frames)||obj.frames.length>18000||!obj.frames.length)throw new Error('記録形式が違います');let last=-1;for(const frame of obj.frames){if(!Number.isFinite(frame.t)||frame.t<last||!Array.isArray(frame.hands)||frame.hands.length>2)throw new Error('不正な記録');last=frame.t;for(const h of frame.hands){if(!Array.isArray(h.points)||h.points.length!==21||!h.points.every(p=>[p.x,p.y,p.z].every(Number.isFinite)))throw new Error('座標が不正');}}record=obj.frames;endRecord();$('replay').click();}catch(err){status('読込失敗：'+err.message,true);}e.target.value='';};
$('qa').onclick=()=>{$('qa').disabled=true;$('report').textContent='計算中…';setTimeout(()=>{const t=performance.now();try{qaReport=runQA(Number($('qaCount').value));$('report').textContent=qaReport.cases.toLocaleString()+' 件 / 失敗 '+qaReport.failed+' 件\n'+qaReport.rows.map(r=>r.name+'：'+(r.tests-r.failed).toLocaleString()+'/'+r.tests.toLocaleString()).join('\n')+'\n'+(qaReport.trackingSummary||'')+'\n時間 '+(performance.now()-t).toFixed(0)+' ms\n'+qaReport.note;$('qaSave').disabled=false;}catch(e){$('report').textContent=e.message;}$('qa').disabled=false;},30);};
$('qaSave').onclick=()=>download(qaReport,'hand-lab-qa.json');
function recordFrame(t){if(!recording||t-lastCapture<32)return;lastCapture=t;if(record.length>=18000){endRecord();return;}record.push({t:Math.round(t-recordStart),mode,inferMs,diagnostics:mode==='live'?engine.frame.diagnostics:null,hands:hands.map(h=>({id:h.id,label:h.label,score:h.score,depth:h.depth,residualPx:h.residualPx,velocity:h.velocity,points:h.points,raw:h.raw,normal:h.normal,state:h.state,reason:h.reason,collisionOK:h.collisionOK,image:h.image,ageMs:h.ageMs}))});}
function demo(t){const phase=t/1000;return [0,1].map((i)=>{const x=i===0?-.16:.16;const p=syntheticHand(x+.045*Math.sin(phase*1.2+i),-.08+.055*Math.sin(phase+i),-.49-.12*Math.sin(phase*.9+i*1.5),i===0?1:-1,.5+.5*Math.sin(phase*1.6+i));return {id:'demo'+i,label:i===0?'Left':'Right',score:1,depth:-p[0].z,points:p,raw:p,normal:palmNormal(p),residualPx:null,velocity:null};});}
function cam(t){
 if(!tracker||video.readyState<2||video.currentTime===lastVideo){if(lastInfer&&t-lastInfer>100){hands=engine.expire(t);prevHands=[];}return;}
 lastVideo=video.currentTime;const begin=performance.now();
 try{const res=tracker.detectForVideo(video,t);inferMs=performance.now()-begin;if(lastInfer){const v=1000/(t-lastInfer);hz=hz?hz*.85+v*.15:v;}lastInfer=t;
 hands=engine.update(res,video.videoWidth,video.videoHeight,t).hands;
 if($('preview').checked){
 const w=video.videoWidth,h=video.videoHeight;feed.width=320;feed.height=Math.round(320*h/w);fc.save();if(engine.config.mirror){fc.translate(feed.width,0);fc.scale(-1,1);}fc.drawImage(video,0,0,feed.width,feed.height);(res.landmarks||[]).forEach((points,i)=>{fc.strokeStyle=palette[i%2];fc.fillStyle=palette[i%2];fc.lineWidth=1.8;for(const [a,b] of BONES){fc.beginPath();fc.moveTo(points[a].x*feed.width,points[a].y*feed.height);fc.lineTo(points[b].x*feed.width,points[b].y*feed.height);fc.stroke();}for(const p of points){fc.beginPath();fc.arc(p.x*feed.width,p.y*feed.height,2,0,Math.PI*2);fc.fill();}});fc.restore();}
 }catch(e){hands=[];closeCamera();switchMode('stop');status('認識エラー：'+e.message,true);}
}
function targets(){const d=Number($('depth').value)/100;return [{id:'A',x:-.15,y:.015,z:-d,r:.05},{id:'B',x:.15,y:.015,z:-d,r:.05},{id:'C',x:0,y:-.10,z:-d-.18,r:.05}];}
function collisions(t,ts){const hits=[],swept=[];let depth=0;for(const h of hands){if(!collisionEligible(h))continue;const prev=prevHands.find(p=>p.id===h.id);for(const i of TIPS)for(const ball of ts){
 const hit=sphereContact(h.points[i],ball,LIMITS.fingertipRadius,ball.r);
 if(hit.hit){hits.push(ball.id);depth=Math.max(depth,hit.penetration);targetTime.set(ball.id,t+150);}
 else if(prev&&t-prev.time<150&&dist(prev.points[i],h.points[i])<.35&&sweepSphere(prev.points[i],h.points[i],ball,LIMITS.fingertipRadius,ball.r).hit){swept.push(ball.id);targetTime.set(ball.id,t+150);}
 }}
 prevHands=hands.filter(collisionEligible).map(h=>({id:h.id,points:h.points,time:t}));return {hits:[...new Set(hits)],swept:[...new Set(swept)],depth};
}
function render(t,ts){
 const rect=world.getBoundingClientRect(),w=rect.width,h=rect.height,dpr=Math.min(devicePixelRatio||1,2);if(world.width!==Math.round(w*dpr)||world.height!==Math.round(h*dpr)){world.width=Math.round(w*dpr);world.height=Math.round(h*dpr);}ctx.setTransform(dpr,0,0,dpr,0,0);
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#142534');bg.addColorStop(1,'#1a3038');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const vw=video.videoWidth||640,vh=video.videoHeight||480,K=intrinsics(vw,vh,engine.config.hfov);
 // Match the physical camera image aspect and field of view instead of cropping on tall screens.
 const f=view==='front'?Math.min(w/vw,h/vh)*K.fx:Math.min(w*.78,h*1.15),cx=w/2,cy=h/2;
 function proj(p){let x=p.x,y=p.y,z=p.z;
 if(view==='orbit'){z+=.6;const a=x*Math.cos(yaw)-z*Math.sin(yaw);z=x*Math.sin(yaw)+z*Math.cos(yaw);x=a;const b=y*Math.cos(pitch)-z*Math.sin(pitch);z=y*Math.sin(pitch)+z*Math.cos(pitch);y=b;z-=1.0;}
 const dep=-z;if(dep<.045)return null;return {x:cx+f*x/dep,y:cy-f*y/dep,s:f/dep,dep};}
 function line(a,b,color,width=1){const A=proj(a),B=proj(b);if(!A||!B)return;ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();}
 function ring(p,r,color){const P=proj(p);if(!P)return;ctx.beginPath();ctx.arc(P.x,P.y,Math.max(1,r*P.s),0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();}
 for(let i=-6;i<=6;i++)line({x:i*.1,y:-.32,z:-.08},{x:i*.1,y:-.32,z:-1.6},i===0?'#658d96':'#314f60');
 for(let i=1;i<=16;i++)line({x:-.6,y:-.32,z:-.1*i},{x:.6,y:-.32,z:-.1*i},i%5===0?'#668894':'#314f60');
 for(let i=1;i<=16;i++)line({x:-.6,y:-.32,z:-.1*i},{x:-.6,y:.45,z:-.1*i},'#294454');
 for(let j=-3;j<=4;j++)line({x:-.6,y:j*.1,z:-.08},{x:-.6,y:j*.1,z:-1.6},'#294454');
 const items=[];
 for(const b of ts){const p=proj(b);if(!p)continue;items.push({dep:p.dep,draw(){const active=(targetTime.get(b.id)||0)>t,rr=p.s*b.r;const gr=ctx.createRadialGradient(p.x-rr*.3,p.y-rr*.4,rr*.05,p.x,p.y,rr);gr.addColorStop(0,active?'#dcffb1':'#f9c78c');gr.addColorStop(.65,active?'#65dbad':'#bd7749');gr.addColorStop(1,active?'#17634d':'#70432b');ctx.fillStyle=gr;ctx.beginPath();ctx.arc(p.x,p.y,rr,0,Math.PI*2);ctx.fill();ctx.strokeStyle=active?'#b5ffce':'#face9b';ctx.lineWidth=1.5;ctx.stroke();ring(b,b.r+.012,active?'#80f5ab99':'#ffd09d50');ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.fillStyle='#deeaf3';ctx.fillText(b.id+' / '+Math.round(-b.z*100)+'cm',p.x,p.y+rr+17);}});}
 hands.forEach((hand,i)=>{const ps=hand.points,col=hand.state==='held'?'#81909e':hand.state==='ray'?'#e7b765':palette[(Number(hand.id?.split('-').pop())||i)%2];const palm=[0,5,9,13,17].map(j=>proj(ps[j]));if(palm.every(Boolean))items.push({dep:palm.reduce((s,p)=>s+p.dep,0)/palm.length,draw(){ctx.beginPath();palm.forEach((p,j)=>j?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=col+'55';ctx.fill();ctx.strokeStyle=col+'bb';ctx.lineWidth=2;ctx.stroke();}});
 for(const [a,b] of BONES){const A=proj(ps[a]),B=proj(ps[b]);if(A&&B)items.push({dep:(A.dep+B.dep)/2,draw(){line(ps[a],ps[b],col,clamp((A.s+B.s)*.005,2,14));}});}
 for(let j=0;j<ps.length;j++){const p=proj(ps[j]);if(!p)continue;items.push({dep:p.dep-.002,draw(){ctx.beginPath();ctx.arc(p.x,p.y,clamp(p.s*(TIPS.includes(j)?.008:.005),2,9),0,Math.PI*2);ctx.fillStyle=TIPS.includes(j)?tipsColor:col;ctx.fill();if(TIPS.includes(j))ring(ps[j],LIMITS.fingertipRadius,col+'aa');}});}});
 items.sort((a,b)=>b.dep-a.dep);items.forEach(x=>x.draw());
 // Mark estimated or held hands, so their lack of collision feedback is explicit.
 for(const hand of hands){if(hand.state!=='ray'&&hand.state!=='held')continue;const p=proj(hand.points[0]);if(!p)continue;ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.fillStyle=hand.state==='held'?'#c0c6ce':'#ffd08a';ctx.fillText(hand.state==='held'?'一時保持':'奥行き推定',p.x,p.y+22);}
 if(!hands.length){ctx.textAlign='center';ctx.fillStyle='#a5bdcb';ctx.font='15px system-ui';ctx.fillText(mode==='live'?'手を認識していません':mode==='loading'?'モデルを読み込み中…':'カメラ開始 または デモ',cx,cy-60);}
}
function updateUI(){
 $('fps').textContent=fps?Math.round(fps):'—';$('hz').textContent=mode==='live'&&hz?hz.toFixed(1):'—';$('ms').textContent=mode==='live'&&inferMs?inferMs.toFixed(1)+'ms':'—';$('num').textContent=hands.length;
 $('hands').textContent=hands.map(h=>{const p=h.points[0];return (h.label==='Left'?'左':h.label==='Right'?'右':h.label)+'｜手首 X '+(p.x*100).toFixed(1)+' Y '+(p.y*100).toFixed(1)+' Z '+(-p.z*100).toFixed(1)+'cm / 再投影 '+(Number.isFinite(h.residualPx)?h.residualPx.toFixed(1)+'px':'—')+' / 分類信頼 '+(h.score*100).toFixed(0)+'%';}).join('\n')||'手が認識されていません';
 $('hands').style.whiteSpace='pre-line';
 $('contact').textContent=contact.hits.length?'接触：'+contact.hits.join(', ')+'（侵入 '+(contact.depth*1000).toFixed(1)+'mm）':contact.swept.length?'連続判定：'+contact.swept.join(', '):'接触：なし';
 $('pinch').textContent='親指～人差し指：'+(hands.length?hands.map(h=>(dist(h.points[4],h.points[8])*100).toFixed(1)+'cm').join(' / '):'—');
 const d=engine.frame.diagnostics,st=d.stats;
 const shown=hands.length,fit=hands.filter(h=>h.state==='fit').length,ray=hands.filter(h=>h.state==='ray').length,held=hands.filter(h=>h.state==='held').length;
 $('diag').textContent=mode==='live'?'2D認識 '+d.detected+' / 3Dモデル '+d.world+' / 画面表示 '+shown+'（通常 '+fit+'・推定 '+ray+'・保持 '+held+'） / 接触有効 '+hands.filter(collisionEligible).length:'—';
 $('diagStats').textContent=mode==='live'?'変換欠落 '+st.missing+'/'+st.detected+' ｜ 奥行き外れ値 '+st.depthOutliers+' ｜ 手首移動 RMS '+(st.steps?Math.sqrt(st.sumStep2/st.steps)*1000:0).toFixed(1)+' mm/更新 ｜ 最大 '+st.maxStepMm.toFixed(1)+' mm ｜ 骨長制約誤差 '+st.maxBoneErrorMm.toFixed(2)+' mm':'—';
 $('diagReasons').textContent=mode==='live'?hands.map(h=>h.id+'：'+({'ok':'通常','reprojection':'再投影誤差','world-or-depth':'3Dモデル/距離不正','depth-outlier':'奥行き外れ値'}[h.reason]||h.reason||'—')+(h.state==='held'?'（保持）':'')+(h.collisionOK?'':'／接触無効')).join(' / '):'—';
 if(recording)$('recordInfo').textContent=record.length+' フレーム記録中';
}
function loop(t){
 const frameTime=t-lastFrame;if(frameTime>0)fps=fps?.92*fps+.08*1000/frameTime:1000/frameTime;lastFrame=t;
 if(mode==='live')cam(t);else if(mode==='demo')hands=demo(t);else if(mode==='replay'){
  const elapsed=t-playStart;while(playIndex+1<record.length&&record[playIndex+1].t<=elapsed)playIndex++;
  hands=record[playIndex]?.hands||[];
  if(playIndex===record.length-1&&elapsed>record[playIndex].t+500){playStart=t;playIndex=0;prevHands=[];}
 }
 const ts=targets();contact=collisions(t,ts);recordFrame(t);render(t,ts);
 if(t-lastUI>170){updateUI();lastUI=t;}
 requestAnimationFrame(loop);
}
window.addEventListener('pagehide',()=>{closeCamera();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&(mode==='live'||mode==='loading')){closeCamera();switchMode('stop');status('バックグラウンドでカメラを停止しました。');}});
window.HandLab={version:2,engine,getFrame:()=>({mode,timestamp:performance.now(),hands,contact,diagnostics:engine.frame.diagnostics}),runQA};
requestAnimationFrame(loop);
