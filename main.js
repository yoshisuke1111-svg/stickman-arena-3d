import {InputCadence} from './visual-performance.mjs'
import {powerLayout} from './hud-layout.mjs'
import {stagePoint,stickVector,cameraDelta} from './touch-controls.mjs'
import {abilities,POWER_CAPACITY} from './abilities.mjs'
import {createSFX} from './sfx.js'
import {MAX_MODEL,inspectModel} from './model-format.mjs'
import {setModelFetcher,parseModel,dropModel,presetNames,preloadPreset} from './imported-avatar.js'
import {createVoice} from './voice.js'
import {MAX_HP,initial,spawn,player,attack,tick,block,clamp,dist,cube,powers,weapons,terrain,zone} from './sim.mjs'
import {draw} from './render.js'
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn,panel=$('panel'),esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const inputCadence=new InputCadence();
let s=initial(),id='',code='WORLD226',host=false,started=false,editing=false,peer,server,links=new Map(),inputs={},yaw=0,pitch=.03,mode=0,held='',keys={},sx=0,sz=0,fast=false,guard=false,jump=false,near=true,stream,mic=false,audios=new Map(),calls=new Map(),pose='',chosen='',timer,seq=0
let resumeKey='',resumeAttempts=0,leaving=false,online=false,socket,autoFollow=false,autoAim=false,autoGuard=false,autoCounter=false,autoCombo=false,firstPerson=localStorage.getItem('winter.view')!=='third',cameraDistance=5.1,target='',voiceKit=createVoice(()=>({socket,s,id,near,volumes}));
const sfx=createSFX();let castUI=null;let shakeEnabled=localStorage.getItem("winter.cameraShake")!=="off";let lookSensitivity=Math.max(.5,Math.min(2,+localStorage.getItem("winter.sensitivity")||1)),motionStrength=Math.max(0,Math.min(1.5,+(localStorage.getItem("winter.motionStrength")??1)||0)),jumpUntil=0;
let modelData=null,modelName='',modelShared='',uploadBusy=false;
let look={name:'名無し',hair:'#242039',skin:'#ffcfb5',coat:'#d93b32',pants:'#27334e',trim:'#ffce67',eye:'#4a8baa',style:1,outfit:1,width:1,height:1,face:0,eyes:1,brow:1,hairLength:1,lower:0,shoe:0,body:0,accessory:0,preset:1,...JSON.parse(localStorage.getItem('winter.look')||'{}')}
delete look.model;look.preset=Math.max(0,Math.min(presetNames.length-1,Math.round(Number(look.preset)||0)));save();preloadPreset(look.preset);
const relayBase=()=>window.onlineServer?location.origin:'https://teiyosan-ukb.onrender.com';setModelFetcher(async key=>{let r=await fetch(relayBase()+'/api/avatar/'+code+'/'+key,{headers:{Authorization:'Bearer '+resumeKey}});if(!r.ok)throw Error('取得失敗');return r.arrayBuffer()});
function msg(x){clearTimeout(timer);$('msg').textContent=x;timer=setTimeout(()=>$('msg').textContent='',2800)}
function modal(t,html){resetControls();$('title').textContent=t;$('body').innerHTML=html;$('err').textContent='';if(!panel.open)panel.showModal()}
on('close',()=>panel.close());panel.onclose=()=>{editing=false;panel.className='';$('home').hidden=started;resetControls()}
function save(){let a={...look};delete a.model;localStorage.setItem('winter.look',JSON.stringify(a))}
async function shareModel(){if(!modelData||!online||!resumeKey||uploadBusy||modelShared&&s.players[id]?.look.model===modelShared&&look.model===modelShared)return;uploadBusy=true;try{let r=await fetch(relayBase()+'/api/avatar/'+code,{method:'POST',headers:{Authorization:'Bearer '+resumeKey,'Content-Type':'application/octet-stream'},body:modelData}),d=await r.json();if(!r.ok)throw Error(d.error||'共有失敗');modelShared=d.key;await parseModel(d.key,modelData);look.model=d.key;msg('モデルを共有しました')}catch(e){msg(e.message||'モデルを共有できません')}finally{uploadBusy=false}}
function customize(){editing=true;$('home').hidden=true;panel.className='avatar'
const select=(k,l,options)=>'<label>'+l+'<select id="'+k+'">'+options.map((v,j)=>'<option value="'+j+'">'+v+'</option>').join('')+'</select></label>'
const field=(k,l,min,max,step)=>'<label>'+l+'<input id="'+k+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+look[k]+'"></label>'
modal('着替える','<label>名前<input id="name" maxlength="12" value="'+esc(look.name)+'"></label>'+select('preset','キャラクター',presetNames)+field('height','身長',.75,1.25,.01)+'<div class=row><button id="pickModel">GLB / VRMを読み込む</button><button id="removeModel">既存モデルに戻す</button><input id="modelFile" type="file" accept=".glb,.vrm" hidden></div><small id="modelInfo">'+esc(modelName||'VRoid Studio サンプル（pixiv Inc.）')+'</small><p><small><a style="color:#bde3ff" href="https://vroid.pixiv.help/hc/ja/articles/4402614652569" target="_blank" rel="noopener">利用条件</a> ・ <a style="color:#bde3ff" href="https://github.com/madjin/vrm-samples" target="_blank" rel="noopener">モデル配布元</a></small></p><button class="main" id="done">決定</button>')
for(let k in look){if(!$(k))continue;$(k).value=look[k];$(k).oninput=()=>{look[k]=typeof look[k]==='number'?+$(k).value:$(k).value;save()}}
$('preset').onchange=()=>{look.preset=+$('preset').value;modelData=null;modelShared='';modelName='';delete look.model;dropModel('local');if(online&&socket?.readyState===1)socket.send(JSON.stringify({removeModel:true}));save()};on('pickModel',()=>$('modelFile').click());$('modelFile').onchange=async()=>{let f=$('modelFile').files[0];if(!f)return;try{if(f.size>MAX_MODEL)throw Error('1.5MB以内にしてください');let data=await f.arrayBuffer();inspectModel(data);await parseModel('local',data);modelData=data;modelShared='';modelName=f.name;look.model='local';$('modelInfo').textContent=f.name+'（参加すると共有されます）'}catch(e){$('modelInfo').textContent=e.message}}
on('removeModel',()=>{modelData=null;modelName='';modelShared='';delete look.model;dropModel('local');if(online&&socket?.readyState===1)socket.send(JSON.stringify({removeModel:true}));$('modelInfo').textContent='既存のVRoidモデルに戻しました'});on('done',()=>{if(online&&socket?.readyState===1){socket.send(JSON.stringify({look}));if(modelData)shareModel()}else if(started)s.players[id].look={...look};panel.close()})}
on('customizeHome',customize);
on('start',()=>{try{if(screen.orientation?.lock)screen.orientation.lock('landscape').catch(()=>{})}catch{};if($('start').disabled)return;leaving=false;resumeAttempts=0;voiceKit.enable().catch(()=>{});sfx.enable();try{let r=JSON.parse(sessionStorage.getItem('winter.resume')||'null');resumeKey=r?.code===code?r.token:''}catch{resumeKey=''}$('start').disabled=true;$('start').textContent='接続中…';onlineConnect(!!resumeKey)})
function begin(){inputCadence.reset();started=true;resumeAttempts=0;if(panel.open)panel.close();$('home').hidden=true;$('hud').hidden=false;$('start').disabled=false;$('start').textContent='スタート';const p=s.players[id];if(p?.weapon)$('weaponSelect').value=p.weapon}
on('invite',()=>{let url='https://teiyosan-ukb.onrender.com/';modal('友達を招待','<button id="copy">ゲームのリンクをコピー</button>');on('copy',async()=>{try{await navigator.clipboard.writeText(url);$('copy').textContent='コピー済み'}catch{$('err').textContent=url}})})
$('weaponSelect').innerHTML=weapons.map(a=>'<option>'+a+'</option>').join('');
$('weaponSelect').onchange=()=>{if(socket?.readyState===1)socket.send(JSON.stringify({equip:{weapon:$('weaponSelect').value}}))};
$('shoot').onpointerdown=e=>{e.preventDefault();held=$('weaponSelect').value;hit(held);$('shoot').setPointerCapture(e.pointerId)};$('shoot').onlostpointercapture=()=>held='';$('shoot').onpointercancel=()=>held='';
function sendCast(data){if(started&&!panel.open&&socket?.readyState===1)socket.send(JSON.stringify({...data,u:input()}))}
function startPower(b,power,e){
 if(!started||panel.open||!s.players[id]?.bag[power]||castUI)return;
 e.preventDefault();e.stopPropagation();sfx.enable();b.setPointerCapture(e.pointerId);
 castUI={power,button:b,pointer:e.pointerId,at:performance.now(),last:logicalPoint(e)};
 b.classList.add('charging');sendCast({castStart:power});
}
function movePower(e){if(castUI?.pointer!==e.pointerId)return;let pt=logicalPoint(e),d=castUI.last;applyLook(pt.x-d.x,pt.y-d.y);castUI.last=pt;}
function finishPower(e,fire){if(!castUI||castUI.pointer!==e.pointerId)return;let old=castUI;castUI=null;old.button.classList.remove('charging');old.button.style.setProperty('--charge','0%');if(fire)hit(old.power);else sendCast({castCancel:true})}
function updatePowerButtons(p){
 let box=$('lootSkills'),all=Object.entries(p?.bag||{}).filter(([a,n])=>abilities[a]&&n>0);

 const stage=$('gameStage'),tray=$('powerTray'),layout=powerLayout(stage.clientWidth,stage.clientHeight,all.length);
 tray.hidden=!all.length;
 box.style.setProperty('--power-cols',layout.cols);
 box.style.setProperty('--power-font',Math.max(8,layout.font)+'px');
 box.style.setProperty('--power-rows',layout.rows);
 box.style.setProperty('--power-w',layout.keyW+'px');
 box.style.setProperty('--power-h',layout.keyH+'px');
 box.style.setProperty('--power-gap',layout.gap+'px');
 box.style.setProperty('--power-display-width',layout.width+'px');
 let entries=all;
 for(let b of [...box.querySelectorAll('button')])if(!entries.some(([a])=>b.dataset.power===a)){if(castUI?.button===b)finishPower({pointerId:castUI.pointer},false);b.remove()}
 for(let [power,n] of entries){let b=[...box.querySelectorAll('button')].find(el=>el.dataset.power===power),meta=abilities[power];if(!b){b=document.createElement('button');b.className='powerKey';b.dataset.power=power;b.dataset.tier=meta.tier;b.style.setProperty('--ability-color',meta.color);let label=document.createElement('span');label.className='powerName';label.textContent=power;let count=document.createElement('b');count.className='powerCount';b.append(label,count);b.title=meta.charge?'タップで発動・長押しで溜め、ドラッグで照準':'タップで発動';b.onpointerdown=e=>startPower(b,power,e);b.onpointermove=movePower;b.onpointerup=e=>finishPower(e,true);b.onpointercancel=e=>finishPower(e,false);b.onlostpointercapture=e=>finishPower(e,false);b.onclick=e=>{if(e.detail===0&&!castUI)hit(power)};box.append(b)}
 const short=layout.font<8;
 b.querySelector('.powerName').textContent=short?power.slice(0,2):power;
 b.querySelector('.powerCount').textContent=short?n:'×'+n;
 b.setAttribute('aria-label',power+' 残り'+n+'回');
 }
}
on('botSwitch',()=>{
 if(started&&s.openWorld&&socket?.readyState===1)socket.send(JSON.stringify({botsEnabled:!Object.values(s.players).some(q=>q.bot)}))
});
window.addEventListener('resize',()=>{if(started)updatePowerButtons(s.players[id])});
// iOS can disregard viewport zoom limits. Keep native zoom gestures off the game
// surface, while preserving scrolling and editing inside settings dialogs.
let lastTap=0,lastTapX=0,lastTapY=0;
const gameSurface=e=>!panel.open&&e.target instanceof Element&&!!e.target.closest('#gameStage');
document.addEventListener('dblclick',e=>{if(gameSurface(e))e.preventDefault()},{passive:false});
document.addEventListener('gesturestart',e=>{if(gameSurface(e))e.preventDefault()},{passive:false});
document.addEventListener('gesturechange',e=>{if(gameSurface(e))e.preventDefault()},{passive:false});
document.addEventListener('touchmove',e=>{if(gameSurface(e)&&e.touches.length>1)e.preventDefault()},{passive:false});
document.addEventListener('touchend',e=>{if(!gameSurface(e)||e.touches.length||!e.changedTouches.length)return;let t=e.changedTouches[0],now=performance.now();if(now-lastTap<320&&Math.hypot(t.clientX-lastTapX,t.clientY-lastTapY)<34)e.preventDefault();lastTap=now;lastTapX=t.clientX;lastTapY=t.clientY},{passive:false});
let volumes={}
function stopVoice(){mic=false;voiceKit.stop();$('mic').textContent='マイク切'}
on('mic',async()=>{if(mic)return stopVoice();try{await voiceKit.start();mic=true;$('mic').textContent='マイク入'}catch{msg('マイクを使用できません')}})
on('voice',()=>{near=!near;$('voice').textContent=near?'近距離':'全体';voiceKit.enable().catch(()=>{})})
let chatLast='',chatSeen=0
function showChat(){if(!$('chatLog'))return;$('chatLog').innerHTML=(s.chat||[]).slice(-30).map(m=>'<div><b>'+esc(m.from)+'</b> '+esc(m.text)+'</div>').join('');$('chatLog').scrollTop=$('chatLog').scrollHeight}
on('chat',()=>{modal('チャット','<div id="chatLog"></div><form id="chatForm"><input id="chatText" maxlength="140" placeholder="メッセージ" autocomplete="off"><button>送信</button></form>');showChat();$('chatForm').onsubmit=e=>{e.preventDefault();let text=$('chatText').value.trim();if(text&&socket?.readyState===1){socket.send(JSON.stringify({chat:text}));$('chatText').value=''}}})
function hit(a){if(!started||panel.open||!a)return;if(socket?.readyState===1)socket.send(JSON.stringify({attack:a,u:input()}))}
for(let [b,a] of Object.entries({punch:'殴る',kick:'蹴る'})){$(b).onpointerdown=e=>{e.preventDefault();held=a;hit(a);$(b).setPointerCapture(e.pointerId)};$(b).onlostpointercapture=()=>held=''}
const releaseButtons=[];
function sendInput(){if(started&&online&&socket?.readyState===1&&socket.bufferedAmount<16000)socket.send(inputCadence.packet(input(),performance.now(),true))}
for(let b of ['jump']){
 let owner=null;const el=$(b);
 el.onpointerdown=e=>{if(owner!==null)return;e.preventDefault();owner=e.pointerId;el.setPointerCapture(owner);el.classList.add('pressed');jump=true;jumpUntil=performance.now()+140;sendInput()};
 const release=e=>{if(owner!==e.pointerId)return;owner=null;el.classList.remove('pressed');jump=false;sendInput()};
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=release;
 releaseButtons.push(()=>{if(owner!==null){const active=owner;owner=null;if(el.hasPointerCapture(active))el.releasePointerCapture(active)}});
}
$('run').onpointerdown=e=>{e.preventDefault();hit('突進')};$('run').onclick=e=>{if(e.detail===0)hit('突進')}
let drag=null,stick=null,stickOrigin=null;
function logicalPoint(e){let g=$('gameStage'),r=g.getBoundingClientRect();return stagePoint(e.clientX,e.clientY,r,matchMedia('(orientation:portrait)').matches)}
function logicalCenter(el){let r=el.getBoundingClientRect();return logicalPoint({clientX:r.x+r.width/2,clientY:r.y+r.height/2})}
function applyLook(dx,dy){let g=$('gameStage'),a=cameraDelta(dx,dy,g.clientWidth,g.clientHeight,lookSensitivity);yaw=Math.atan2(Math.sin(yaw+a.yaw),Math.cos(yaw+a.yaw));pitch=clamp(pitch+a.pitch,-1.22,1.22)}
function clearStick(){sx=sz=0;stick=null;stickOrigin=null;$('knob').style.transform='';$('stick').classList.remove('pressed')}
function resetControls(){keys={};held='';guard=jump=false;jumpUntil=0;if(drag&&$('view').hasPointerCapture(drag.pointerId))$('view').releasePointerCapture(drag.pointerId);drag=null;if(stick!==null&&$('stick').hasPointerCapture(stick))$('stick').releasePointerCapture(stick);clearStick();for(const release of releaseButtons)release();if(castUI)finishPower({pointerId:castUI.pointer},false);for(let e of document.querySelectorAll('.pressed'))e.classList.remove('pressed')}
$('stick').onpointerdown=e=>{if(stick!==null)return;e.preventDefault();stick=e.pointerId;$('stick').setPointerCapture(stick);stickOrigin=logicalCenter($('stick'));$('stick').classList.add('pressed');joystick(e);sendInput()}
function joystick(e){let p=logicalPoint(e),r=$('stick').clientWidth*.34,v=stickVector(p.x-stickOrigin.x,p.y-stickOrigin.y,r);sx=v.x;sz=v.y;$('knob').style.transform='translate('+v.visualX+'px,'+v.visualY+'px)'}
$('stick').onpointermove=e=>{if(stick===e.pointerId)joystick(e)};
$('stick').onpointerup=$('stick').onpointercancel=$('stick').onlostpointercapture=e=>{if(stick===e.pointerId){clearStick();sendInput()}};
$('view').onpointerdown=e=>{if(drag||panel.open||!started)return;e.preventDefault();drag={...logicalPoint(e),pointerId:e.pointerId};$('view').setPointerCapture(e.pointerId);voiceKit.enable().catch(()=>{})}
$('view').onpointermove=e=>{if(e.pointerId===drag?.pointerId){let p=logicalPoint(e);applyLook(p.x-drag.x,p.y-drag.y);drag={...p,pointerId:e.pointerId}}}
$('view').onpointerup=$('view').onpointercancel=$('view').onlostpointercapture=e=>{if(e.pointerId===drag?.pointerId)drag=null};
window.onkeydown=e=>{if(panel.open||!started)return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys[e.code]=true;if(!e.repeat){if(e.code==='Space')jumpUntil=performance.now()+140;let a=({ShiftLeft:'突進',ShiftRight:'突進',KeyJ:'殴る',KeyK:'蹴る',KeyL:'投げ',KeyR:$('weaponSelect').value,KeyE:Object.keys(s.players[id]?.bag||{})[0]})[e.code]||Object.keys(s.players[id]?.bag||{})[Number(e.key)-1];if(a)hit(a);else sendInput()}}
window.onkeyup=e=>{keys[e.code]=false;sendInput()};window.onblur=()=>{resetControls();sendInput()};document.addEventListener('visibilitychange',()=>{if(document.hidden){resetControls();sendInput()}});
function input(){if(panel.open)return {x:0,z:0,yaw,pitch,near,mic,pose};let x=sx+(+!!keys.KeyD)-(+!!keys.KeyA),z=sz+(+!!keys.KeyS)-(+!!keys.KeyW),l=Math.max(1,Math.hypot(x,z));
if(x||z)pose='';if(autoAim&&target&&s.players[target]&&s.players[id]){let a=s.players[target],b=s.players[id];yaw=Math.atan2(a.x-b.x,b.z-a.z)}let c=Math.cos(yaw),b=Math.sin(yaw);return {target,follow:autoFollow,aim:autoAim,autoGuard,counter:autoCounter,combo:autoCombo,pitch,x:(x*c-z*b)/l,z:(x*b+z*c)/l,yaw,fast:false,guard:guard||keys.KeyF,jump:jump||keys.Space||performance.now()<jumpUntil,recover:guard||keys.KeyF,near,mic,auto:mode===2,pose}}
on('settings',()=>{modal('設定','<label>攻撃<select id="mode"><option>手動</option><option>長押しで連打</option><option>オート</option></select></label><div class="row">'+['座る','寝る','手を振る'].map(a=>'<button data-pose="'+a+'">'+a+'</button>').join('')+'</div>'+Object.values(s.players).filter(p=>p.id!==id).map(p=>'<label>'+esc(p.look.name)+'<input type=range min=0 max=1 step=.05 data-vol="'+esc(p.id)+'" value="'+(volumes[p.id]??1)+'"></label>').join('')+'<div class="row"><button id="full">全画面</button><button id="exit">退出</button></div>')
$('mode').selectedIndex=mode;$('mode').onchange=e=>mode=e.target.selectedIndex
for(let b of document.querySelectorAll('[data-pose]'))b.onclick=()=>{pose=b.dataset.pose;panel.close()}
for(let v of document.querySelectorAll('[data-vol]'))v.oninput=()=>volumes[v.dataset.vol]=+v.value
on('full',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.());on('exit',()=>{if(confirm('退出しますか？')){leaving=true;sessionStorage.removeItem('winter.resume');if(online&&socket?.readyState===1)socket.send(JSON.stringify({leave:true}));setTimeout(()=>location.reload(),160)}});let change=document.createElement('button');change.textContent='着替える';change.onclick=customize;$('body').append(change);let auto=document.createElement('div');auto.innerHTML='<label>ロックオン<select id="lock"><option value="">なし</option>'+Object.values(s.players).filter(p=>p.id!==id).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.look.name)+'</option>').join('')+'</select></label><label>自動追尾<input id="af" type="checkbox"></label><label>自動で向く<input id="aa" type="checkbox"></label><label>自動防御<input id="ag" type="checkbox"></label><label>自動反撃<input id="ac" type="checkbox"></label><label>連続攻撃<input id="co" type="checkbox"></label><label>一人称視点<input id="fp" type="checkbox"></label><label>画面の揺れ<input id="shake" type="checkbox"></label><label>揺れの強さ<input id="motionStrength" type="range" min="0" max="1.5" step=".1"></label><label>視点感度<input id="lookSensitivity" type="range" min=".5" max="2" step=".1"></label><label>効果音<input id="sfx" type="checkbox"></label><label>カメラ距離<input type="range" id="cd" min="3" max="12" step=".5"></label>'; $('body').append(auto);$('lock').value=target;$('lock').onchange=e=>target=e.target.value;for(let [k,v] of [['af',autoFollow],['aa',autoAim],['ag',autoGuard]])$(k).checked=v;$('af').onchange=e=>autoFollow=e.target.checked;$('aa').onchange=e=>autoAim=e.target.checked;$('ag').onchange=e=>autoGuard=e.target.checked;$('ac').checked=autoCounter;$('co').checked=autoCombo;$('fp').checked=firstPerson;$('shake').checked=shakeEnabled;$('sfx').checked=sfx.enabled;$('sfx').onchange=e=>sfx.setEnabled(e.target.checked);$('shake').onchange=e=>{shakeEnabled=e.target.checked;localStorage.setItem('winter.cameraShake',shakeEnabled?'on':'off')};$('motionStrength').value=motionStrength;$('motionStrength').oninput=e=>{motionStrength=+e.target.value;localStorage.setItem('winter.motionStrength',motionStrength)};$('lookSensitivity').value=lookSensitivity;$('lookSensitivity').oninput=e=>{lookSensitivity=+e.target.value;localStorage.setItem('winter.sensitivity',lookSensitivity)};$('cd').value=cameraDistance;$('ac').onchange=e=>autoCounter=e.target.checked;$('co').onchange=e=>autoCombo=e.target.checked;$('fp').onchange=e=>{firstPerson=e.target.checked;localStorage.setItem('winter.view',firstPerson?'first':'third')};$('cd').oninput=e=>cameraDistance=+e.target.value})
const labels={gravity:'重力',force:'吹っ飛び倍率',speed:'移動速度',uses:'キューブ使用回数',delay:'再出現までの秒数',respawn:'復活までの秒数',range:'声が届く距離',night:'夜（0か1）',snow:'降雪（0か1）',pvp:'対人戦（0か1）',destruction:'破壊（0か1）',damage:'ダメージ倍率',capacity:'能力の最大種類数'}
const limits=[[2,100],[.1,3],[2,28],[1,99],[1,600],[1,60],[2,500],[0,1],[0,1],[0,1],[0,1],[0,3],[1,POWER_CAPACITY]]
function valid(r){if(!r||Object.keys(r).length!==Object.keys(labels).length)throw Error();Object.keys(labels).forEach((k,i)=>{let v=r[k];if(!Number.isFinite(v)||v<limits[i][0]||v>limits[i][1]||i>=3&&k!=='damage'&&!Number.isInteger(v))throw Error()});return r}
function apply(r){valid(r);if(online)admin({rules:r});let h=JSON.parse(localStorage.getItem('winter.hist')||'[]');h.unshift(s.rules);localStorage.setItem('winter.hist',JSON.stringify(h.slice(0,10)));s.rules=r;localStorage.setItem('winter.rules',JSON.stringify(r))}
try{s.rules=valid({...s.rules,...JSON.parse(localStorage.getItem('winter.rules'))})}catch{}
function dev(){if(!host)return;let h=JSON.parse(localStorage.getItem('winter.hist')||'[]')
modal('開発者画面','<p>この端末の部屋設定を一括編集</p><textarea id="src" spellcheck="false">'+JSON.stringify(s.rules,null,2)+'</textarea><div class=row><button id="test">検証</button><button id="apply">反映</button><button id="reset">初期値</button></div><div class=row>'+h.map((_,i)=>'<button data-h="'+i+'">'+(i+1)+'回前</button>').join('')+'</div><small>履歴を選び、反映で復元。ゲームのコードは専用ブランチで編集できます。</small><p><a style="color:#aef" href="https://github.com/yoshisuke1111-svg/stickman-arena-3d/tree/nenmatsu-2026" target="_blank" rel="noopener">ソースを開く</a></p><button id="sourceEditor">コードの貼り替え・検証</button>')
for(let n of ['test','apply'])on(n,()=>{try{let r=valid(JSON.parse($('src').value));if(n==='apply')apply(r);$('err').textContent=n==='test'?'設定は有効です':'反映しました'}catch{$('err').textContent='JSONの形式、項目、数値の範囲を確認してください'}})
on('sourceEditor',sourceEditor);on('reset',()=>$('src').value=JSON.stringify(initial().rules,null,2));for(let b of document.querySelectorAll('[data-h]'))b.onclick=()=>$('src').value=JSON.stringify(h[b.dataset.h],null,2)}
let targetX=0,targetZ=0,zoom=10000,mapTexture='',mapOrigin='',targetAltitude=null
function map(){if(!$('map'))return;let me=s.players[id];if(!me)return;let ox=zoom===10000?0:me.x,oz=zoom===10000?0:me.z;let mkey=[ox,oz,zoom].join('/');if(mkey!==mapOrigin||!mapTexture){mapOrigin=mkey;let c=document.createElement('canvas');c.width=100;c.height=100;let ctx=c.getContext('2d');for(let x=0;x<100;x++)for(let z=0;z<100;z++){let wx=ox+(x/100-.5)*zoom,wz=oz+(z/100-.5)*zoom,h=terrain(wx,wz),k=zone(wx,wz);ctx.fillStyle=k==='city'?'#9ba5b1':k==='lake'?'#3c7d9c':h>600?'#dae2e9':k==='mountain'?'#718091':'#537a65';ctx.fillRect(x,z,1,1)}mapTexture=c.toDataURL()}$('map').style.backgroundImage='url('+mapTexture+')';$('map').style.backgroundSize='100% 100%'
$('map').innerHTML=[...Object.values(s.players),{x:targetX,z:targetZ}].map(p=>'<b style="left:'+((p.x-ox)/zoom*100+50)+'%;top:'+((p.z-oz)/zoom*100+50)+'%">'+(p.look?'● '+esc(p.look.name):'✕')+'</b>').join('')
$('map').onclick=e=>{let r=$('map').getBoundingClientRect();targetX=Math.round(ox+zoom*((e.clientX-r.x)/r.width-.5));targetZ=Math.round(oz+zoom*((e.clientY-r.y)/r.height-.5));map()}}
setInterval(()=>{if(!started)return;let u=input();if(online){if(socket?.readyState===1&&socket.bufferedAmount<16000){let packet=inputCadence.packet(u,performance.now());if(packet)socket.send(packet)}}else if(host){inputs[id]=u;tick(s,inputs,1/30);if(++seq%2===0)for(let c of links.values())if(c.open&&c.bufferSize<3)c.send(s)}else if(server?.open&&server.bufferSize<3)server.send({u})
if(weapons.includes(held)||keys.KeyR)hit(held||$('weaponSelect').value);else if(mode===1&&(held||keys.KeyJ))hit(held||'殴る')
if(++seq%10===0&&panel.open)map()},1000/30)
let last=0,bag='',lastLoot='',hudAt=0,receivedAt=performance.now(),titleWorld=initial(),titleFailed=false;titleWorld.rules.snow=1;titleWorld.openWorld=true;
function frame(t){let dt=Math.min(.1,(t-last)/1000);last=t
if(!started&&!editing&&!titleFailed){try{titleWorld.time=t/1000;draw(titleWorld,'title',0,0,null,dt,false,5.1,true)}catch(e){titleFailed=true;$('start').disabled=true;$('start').textContent='3D表示に対応していません';console.error('Title render:',e)}}
if(started&&s.players[id]?.dash){const d=s.players[id].dash;yaw=Math.atan2(d.x,-d.z);pitch=clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z)),-1.22,1.22)}
if(started||editing){try{draw(s,id,yaw,pitch,editing?look:null,dt,firstPerson,cameraDistance,false,shakeEnabled,motionStrength,Math.max(0,(performance.now()-receivedAt)/1000))}catch(e){console.error(e);if(!started)$('home').hidden=false;if(!window.renderWarned){window.renderWarned=true;msg('3D表示エラー '+e.message)}requestAnimationFrame(frame);return}}
if(started&&s.players[id]){let p=s.players[id],k=JSON.stringify(p.bag)
if(t-hudAt>=100){hudAt=t;
 const bots=Object.values(s.players).some(q=>q.bot),toggle=$('botSwitch');
 toggle.hidden=!s.openWorld;
 if(toggle.getAttribute('aria-pressed')!==String(bots)){toggle.setAttribute('aria-pressed',String(bots));toggle.textContent=bots?'BOT ON':'BOT OFF'}
 let wait=Math.max(0,(p.dashReady||0)-s.time);$('run').dataset.cooling=wait>0?'1':'0';$('runLabel').textContent=p.dash?'突進中':wait>0?wait.toFixed(1)+'秒':'突進'
$('status').textContent=Object.values(s.players).filter(q=>!q.bot).length+'人'+(Object.values(s.players).some(q=>q.bot)?' + BOT '+Object.values(s.players).filter(q=>q.bot).length:'')+'　'+Math.round(p.hp)+'/'+MAX_HP
$('hp').max=MAX_HP;$('hp').value=p.hp;$('pos').textContent=p.dead?'復活まで '+Math.ceil(p.dead-s.time)+'秒':p.freeze?'時間停止':p.fly?'飛行 '+Math.ceil(p.fly)+'秒':p.shield?'障壁 '+Math.ceil(p.shield)+'秒':'高度 '+Math.round(p.y)+' m';
}if(k!==bag){bag=k;updatePowerButtons(p)}
if(castUI){let t=abilities[castUI.power].charge,f=t?Math.min(1,(performance.now()-castUI.at)/(t*1000)):0;castUI.button.style.setProperty('--charge',Math.round(f*100)+'%');$('aim').classList.toggle('charged',f>=1)}else $('aim').classList.remove('charged');
try{sfx.update(s,p,yaw,dt)}catch(e){console.warn("audio update",e)}
if(p.lastLoot){let token=p.lastLoot.power+'|'+p.lastLoot.at;if(token!==lastLoot){lastLoot=token;msg(p.lastLoot.power+' を取得')}}}
requestAnimationFrame(frame)}
requestAnimationFrame(frame);

function admin(a){if(online&&host&&socket?.readyState===1)socket.send(JSON.stringify({admin:a}))}
function onlineConnect(resuming=false){
let base=window.onlineServer?location.host:'teiyosan-ukb.onrender.com',proto=location.protocol==='http:'&&window.onlineServer?'ws:':'wss:',baseURL=(proto==='ws:'?'http:':'https:')+'//'+base;
let finished=false,fall=false,sock,timeout,accepted=false,ended=false;
function attach(w){socket=sock=w;w.onmessage=e=>{if(w!==sock||ended)return;let d=JSON.parse(e.data)
if(d.id){accepted=true;$('start').textContent='ワールド読み込み中…';id=d.id;s=initial();host=d.host;online=true;resumeKey=d.resume||resumeKey;sessionStorage.setItem('winter.resume',JSON.stringify({code,token:resumeKey}));w.send(JSON.stringify({join:look}));return}
if(d.voice){voiceKit.receive(d);return}
if(d.promoted){host=false;return}
if(!d.state?.players?.[id])return;receivedAt=performance.now();let n=d.state;if(n.openWorld){let {fragments,fragmentDelta,fragmentRemoved}=n;delete n.fragments;delete n.fragmentDelta;delete n.fragmentRemoved;let debris=s.debris;
const unpack=([id,x,y,z,size,rx,rz,wood,sx,sy,sz,kind,structure,sleep,outline,axis,frozen])=>({id,x,y,z,size,rx,rz,wood:!!wood,sx,sy,sz,kind,structure:structure||null,sleep:!!sleep,outline: outline||null,axis,frozen:!!frozen});
if(fragments)debris=fragments.map(unpack);else if(fragmentDelta?.length||fragmentRemoved?.length){let map=new Map(debris.map(d=>[d.id,d]));for(let k of fragmentRemoved||[])map.delete(k);for(let row of fragmentDelta||[])map.set(row[0],unpack(row));debris=[...map.values()]}
s={...s,...n,debris}}else s=n;let newest=s.chat?.at(-1);if(newest&&newest.id!==chatLast){chatLast=newest.id;showChat();if(started&&!$('chatLog'))msg(newest.from+'：'+newest.text)}
if(!finished){finished=true;clearTimeout(timeout);begin();voiceKit.enable().catch(()=>{});if(modelData&&!resuming)shareModel()}
};
w.onclose=()=>{if(w!==sock||leaving||ended)return;resetControls();if(!accepted&&!fall){fallback();return}clearTimeout(timeout);ended=true;online=false;stopVoice();started=false;$('hud').hidden=true;$('home').hidden=false;if(panel.open)panel.close();$('start').disabled=true;$('start').textContent='再接続中…';
if(resuming&&!accepted&&resumeAttempts<5){resumeKey='';sessionStorage.removeItem('winter.resume');resumeAttempts++;setTimeout(()=>onlineConnect(false),500);return}
if(resumeKey&&(accepted||finished)&&resumeAttempts<5){resumeAttempts++;setTimeout(()=>onlineConnect(true),1200+resumeAttempts*500);return}
if(!accepted&&resumeAttempts<4){resumeAttempts++;setTimeout(()=>onlineConnect(false),1800*resumeAttempts);return}
$('start').disabled=false;$('start').textContent='スタート';msg('接続できません。少し待ってもう一度スタートしてください。')
}}
function fallback(){if(fall||accepted||ended)return;clearTimeout(timeout);fall=true;let old=sock;attach(httpSocket(baseURL,resuming?'resume':'world',code,resumeKey));try{old.close()}catch{};timeout=setTimeout(()=>{if(!finished&&!ended)sock.close()},65000)}
attach(new WebSocket(proto+'//'+base+'/'+(resuming?'resume':'world')+'/'+code+(resuming?'?token='+encodeURIComponent(resumeKey):'')));timeout=setTimeout(()=>{if(!accepted)fallback();else if(!finished)sock.close()},16000)
}
function httpSocket(base,type,code,resume){
let token='',queue=[],busy=false,closed=false,timer=0,controller=new AbortController()
let w={readyState:0,bufferedAmount:0,send(raw){if(queue.length<24)queue.push(JSON.parse(raw))},close(){if(closed)return;closed=true;clearTimeout(timer);controller.abort();w.readyState=3;if(token)fetch(base+'/api/leave',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:'{}',keepalive:true}).catch(()=>{});w.onclose?.()}}
async function post(path,body){let r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
function deliver(d){for(let e of d.events||[])w.onmessage?.({data:JSON.stringify(e)})}
async function poll(){if(closed)return;try{deliver(await post('/api/poll',{messages:queue.splice(0)}));timer=setTimeout(poll,85)}catch{w.close()}}
setTimeout(async()=>{try{let d=await post('/api/connect',{type,code,resume});if(closed)return;token=d.token;w.readyState=1;deliver(d);poll()}catch{w.close()}},0)
return w
}

const sourceFiles=['hud-layout.mjs','touch-controls.mjs','sim.mjs','render.js','avatar.js','main.js','voice.js','model-format.mjs','imported-avatar.js','rubble.mjs','pose-rig.mjs','camera-motion.mjs','index.html']
async function sourceEditor(){
modal('コード編集','<label>ファイル<select id="filePick">'+sourceFiles.map(f=>'<option>'+f+'</option>').join('')+'</select></label><textarea id="codeText" style="height:42vh" spellcheck="false"></textarea><label>置換する文字列<textarea style="height:8vh" id="oldCode"></textarea></label><label>置換後<textarea style="height:8vh" id="newCode"></textarea></label><div class=row><button id="replacePart">部分置換</button><button id="verifyCode">構文確認</button><button id="copyCode">コピー</button><button id="undoCode">元に戻す</button><button id="commitCode">GitHubで反映</button><button id="saveCode">履歴に保存</button><button id="exportCode">ファイル保存</button></div><label>保存履歴<select id="codeHistory"></select><button id="restoreCode">復元</button></label><small>公開反映はGitHubにログインしてコミットしてください。部屋参加者には公開コードの編集権限を与えません。</small>')
let original='',dir=window.onlineServer?location.origin:'https://teiyosan-ukb.onrender.com'
function refreshHistory(){let a=JSON.parse(localStorage.getItem('winter.codeHistory.'+$('filePick').value)||'[]');$('codeHistory').innerHTML=a.map((v,i)=>'<option value="'+i+'">'+esc(new Date(v.t).toLocaleString('ja-JP'))+'</option>').join('')}
async function openFile(){let file=$('filePick').value;try{let r=await fetch(dir+'/source/'+file);if(!r.ok)throw Error();original=await r.text();$('codeText').value=localStorage.getItem('winter.draft.'+file)||original;refreshHistory()}catch{$('err').textContent='取得失敗。GitHubで直接開いてください。'}}
$('filePick').onchange=openFile;await openFile()
$('codeText').oninput=()=>localStorage.setItem('winter.draft.'+$('filePick').value,$('codeText').value)
on('replacePart',()=>{let a=$('oldCode').value;if(!a||!$('codeText').value.includes(a))return $('err').textContent='対象文字列なし';let count=$('codeText').value.split(a).length-1;if(count>1)return $('err').textContent='対象が複数あります。前後の行も含めて指定してください。';$('codeText').value=$('codeText').value.replace(a,$('newCode').value);$('codeText').oninput();$('err').textContent='置換しました'})
on('saveCode',()=>{let k='winter.codeHistory.'+$('filePick').value,a=JSON.parse(localStorage.getItem(k)||'[]');a.unshift({t:Date.now(),source:$('codeText').value});try{localStorage.setItem(k,JSON.stringify(a.slice(0,6)));refreshHistory();$('err').textContent='履歴に保存しました'}catch{$('err').textContent='保存容量が不足しています'}});on('restoreCode',()=>{let a=JSON.parse(localStorage.getItem('winter.codeHistory.'+$('filePick').value)||'[]'),v=a[+$('codeHistory').value];if(v){$('codeText').value=v.source;$('codeText').oninput()}});on('exportCode',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([$('codeText').value],{type:'text/plain'}));a.download=$('filePick').value;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)});
on('undoCode',()=>{$('codeText').value=original;$('codeText').oninput()})
on('copyCode',async()=>{await navigator.clipboard.writeText($('codeText').value);$('err').textContent='コピーしました'})
on('verifyCode',async()=>{try{let r=await fetch(dir+'/api/check-source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({file:$('filePick').value,source:$('codeText').value})}),d=await r.json();$('err').textContent=d.ok?'構文に問題は見つかりませんでした':d.error}catch{$('err').textContent='検証に接続できませんでした'}})
on('commitCode',()=>window.open('https://github.com/yoshisuke1111-svg/stickman-arena-3d/edit/nenmatsu-2026/'+$('filePick').value,'_blank','noopener'))
}

