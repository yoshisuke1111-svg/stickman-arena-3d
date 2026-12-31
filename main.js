import {hairNames,clothesNames,faceNames,lowerNames,shoes,accessories} from './avatar.js'
import {createVoice} from './voice.js'
import {initial,spawn,player,attack,tick,block,clamp,dist,cube,powers,terrain,zone} from './sim.mjs'
import {draw} from './render.js'
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn,panel=$('panel'),esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
let s=initial(),id='solo',code='',host=true,started=false,editing=false,peer,server,links=new Map(),inputs={},yaw=0,pitch=.32,mode=0,held='',keys={},sx=0,sz=0,fast=false,guard=false,jump=false,near=true,stream,mic=false,audios=new Map(),calls=new Map(),pose='',chosen='',timer,seq=0
let resumeKey='',resumeAttempts=0,leaving=false,online=false,socket,autoFollow=false,autoAim=false,autoGuard=false,autoCounter=false,autoCombo=false,firstPerson=false,cameraDistance=5.1,target='',voiceKit=createVoice(()=>({socket,s,id,near,volumes}));
let look={name:'名無し',hair:'#242039',skin:'#ffcfb5',coat:'#d93b32',pants:'#27334e',trim:'#ffce67',eye:'#4a8baa',style:1,outfit:1,width:1,height:1,face:0,eyes:1,brow:1,hairLength:1,lower:0,shoe:0,body:0,accessory:0,...JSON.parse(localStorage.getItem('winter.look')||'{}')}
function msg(x){clearTimeout(timer);$('msg').textContent=x;timer=setTimeout(()=>$('msg').textContent='',2800)}
function modal(t,html){$('title').textContent=t;$('body').innerHTML=html;$('err').textContent='';panel.showModal()}
on('close',()=>panel.close());panel.onclose=()=>{editing=false;panel.className='';$('home').hidden=started;keys={};sx=sz=0}
function save(){localStorage.setItem('winter.look',JSON.stringify(look))}
on('custom',()=>{editing=true;$('home').hidden=true;panel.className='avatar'
const select=(k,l,options)=>'<label>'+l+'<select id="'+k+'">'+options.map((v,j)=>'<option value="'+j+'">'+v+'</option>').join('')+'</select></label>'
const field=(k,l,min,max,step)=>'<label>'+l+'<input id="'+k+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+look[k]+'"></label>'
modal('着替える','<label>名前<input id="name" maxlength="12" value="'+esc(look.name)+'"></label>'+select('face','顔の輪郭',faceNames)+select('body','体格',['標準','細身','がっしり','小柄','大柄','長身','華奢','広い肩','すらっと','中肉'])+select('style','髪型',hairNames)+field('hairLength','髪の長さ',.5,1.7,.01)+select('outfit','上着',clothesNames)+select('lower','ボトム',lowerNames)+select('shoe','靴',shoes)+select('accessory','小物',accessories)+field('eyes','目の形',0,4,1)+field('brow','眉',0,4,1)+Object.entries({hair:'髪色',eye:'瞳色',skin:'肌',coat:'上着色',pants:'ボトム色',trim:'小物色'}).map(([k,l])=>'<label>'+l+'<input id="'+k+'" type="color" value="'+look[k]+'"></label>').join('')+field('width','肩幅',.75,1.25,.01)+field('height','身長',.75,1.25,.01)+'<button class="main" id="done">決定</button>')
for(let k in look){if(!$(k))continue;$(k).value=look[k];$(k).oninput=()=>{look[k]=typeof look[k]==='number'?+$(k).value:$(k).value;save()}}
on('done',()=>{if(online&&socket?.readyState===1)socket.send(JSON.stringify({look}));else if(started)s.players[id].look={...look};panel.close()})})
on('help',()=>modal('遊び方','<p>左のスティックで移動、右側をドラッグして視点を変更。スマホは横向きがおすすめ。</p><p>水色のキューブに触れると能力を取得。近くの相手に向かって殴るか蹴る。空中では防御で減速。飛行中は跳ぶ／防御で上昇・下降。</p><p>PCは WASD・ドラッグ・Space。Shift で高速、J/K/L で殴る・蹴る・投げ、F で防御、1〜3 で能力。</p><p>部屋主が退出しても他の参加者が世界管理を引き継ぎます。</p>'))
function begin(){started=true;resumeAttempts=0;panel.close();$('home').hidden=true;$('hud').hidden=false;$('world').hidden=!host;$('invite').hidden=!code;$('mic').hidden=$('voice').hidden=$('chat').hidden=!code}
function add(pid,a){let p=player(pid,a);s.players[pid]=p;if(pid===id)spawn(p,0,0);else{let me=s.players[id];spawn(p,me.x+Math.random()*4-2,me.z-2);if(block(s,p.x,p.z))spawn(p)}}
on('solo',()=>{host=true;code='';id='solo';add(id,look);add('bot',{...look,name:'練習相手',coat:'#3158aa',hair:'#f9f5ee',style:0});spawn(s.players.bot,0,-1.26);begin();msg('正面の練習相手を殴ってみよう')})
function connect(create){modal(create?'部屋をつくる':'部屋に入る','<label>名前<input id="nick" maxlength="12" value="'+esc(look.name)+'"></label>'+(create?'':'<label>部屋コード<input id="code" maxlength="8" value="'+esc(location.hash.slice(1,9))+'"></label>')+'<button id="go" class="main">'+(create?'作成':'参加')+'</button>')
on('go',()=>{resumeKey='';resumeAttempts=0;sessionStorage.removeItem('winter.resume');voiceKit.enable().catch(()=>{});look.name=$('nick').value.trim()||'名無し';save();host=create;code=create?Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join(''):$('code').value.toUpperCase().trim()
if(!/^[A-Z2-9]{8}$/.test(code))return $('err').textContent='8文字の部屋コードを入力'
$('go').disabled=true;$('err').textContent='接続中…';return onlineConnect(create)})}
on('create',()=>connect(true));on('join',()=>connect(false))
on('invite',()=>{let url=location.protocol==='file:'?code:location.href.split('#')[0]+'#'+code;modal('友達を招待','<h2>'+code+'</h2><button id="copy">招待リンクをコピー</button><p>部屋コードは友達にだけ共有してください。'+ '音声はマイクを許可してから送信します。'+'</p>');on('copy',async()=>{try{await navigator.clipboard.writeText(url);$('copy').textContent='コピー済み'}catch{$('err').textContent=url}})})
let volumes={}
function stopVoice(){mic=false;voiceKit.stop();$('mic').textContent='マイク切'}
on('mic',async()=>{if(mic)return stopVoice();try{await voiceKit.start();mic=true;$('mic').textContent='マイク入'}catch{msg('マイクを使用できません')}})
on('voice',()=>{near=!near;$('voice').textContent=near?'近距離':'全体';voiceKit.enable().catch(()=>{})})
let chatLast='',chatSeen=0
function showChat(){if(!$('chatLog'))return;$('chatLog').innerHTML=(s.chat||[]).slice(-30).map(m=>'<div><b>'+esc(m.from)+'</b> '+esc(m.text)+'</div>').join('');$('chatLog').scrollTop=$('chatLog').scrollHeight}
on('chat',()=>{modal('チャット','<div id="chatLog"></div><form id="chatForm"><input id="chatText" maxlength="140" placeholder="メッセージ" autocomplete="off"><button>送信</button></form>');showChat();$('chatForm').onsubmit=e=>{e.preventDefault();let text=$('chatText').value.trim();if(text&&socket?.readyState===1){socket.send(JSON.stringify({chat:text}));$('chatText').value=''}}})
function hit(a){if(!started||panel.open)return;if(online){if(socket?.readyState===1)socket.send(JSON.stringify({attack:a,u:input()}));return}if(host)attack(s,s.players[id],a);else if(server.open)server.send({attack:a})}
for(let [b,a] of Object.entries({punch:'殴る',kick:'蹴る',grab:'投げ'})){$(b).onpointerdown=e=>{held=a;hit(a);$(b).setPointerCapture(e.pointerId)};$(b).onlostpointercapture=()=>held=''}
for(let b of ['guard','jump']){$(b).onpointerdown=e=>{$(b).setPointerCapture(e.pointerId);if(b==='guard')guard=true;else jump=true};$(b).onlostpointercapture=()=>{if(b==='guard')guard=false;else jump=false}}
on('run',()=>{$('run').classList.toggle('active',fast=!fast)})
let drag,stick
$('stick').onpointerdown=e=>{stick=e.pointerId;$('stick').setPointerCapture(stick);joystick(e)}
function joystick(e){let r=$('stick').getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2,m=Math.max(39,Math.hypot(x,y));sx=x/m;sz=y/m;$('knob').style.transform='translate('+sx*36+'px,'+sz*36+'px)'}
$('stick').onpointermove=e=>{if(stick===e.pointerId)joystick(e)};$('stick').onlostpointercapture=()=>{sx=sz=0;stick=null;$('knob').style.transform=''}
$('view').onpointerdown=e=>{drag=e;$('view').setPointerCapture(e.pointerId);voiceKit.enable().catch(()=>{})}
$('view').onpointermove=e=>{if(e.pointerId===drag?.pointerId){yaw+=(e.clientX-drag.clientX)*.006;pitch=clamp(pitch+(e.clientY-drag.clientY)*.005,-1.25,1.25);drag=e}}
$('view').onlostpointercapture=()=>drag=null
window.onkeydown=e=>{if(panel.open||!started)return;keys[e.code]=true;if(!e.repeat){let a=({KeyJ:'殴る',KeyK:'蹴る',KeyL:'投げ'})[e.code]||Object.keys(s.players[id]?.bag||{})[Number(e.key)-1];if(a)hit(a)}}
window.onkeyup=e=>keys[e.code]=false;window.onblur=()=>{keys={};sx=sz=0;held='';guard=jump=false}
function input(){if(panel.open)return {x:0,z:0,yaw,pitch,near,mic,pose};let x=sx+(+!!keys.KeyD)-(+!!keys.KeyA),z=sz+(+!!keys.KeyS)-(+!!keys.KeyW),l=Math.max(1,Math.hypot(x,z)),c=Math.cos(yaw),b=Math.sin(yaw)
if(x||z)pose='';if(autoAim&&target&&s.players[target]&&s.players[id]){let a=s.players[target],b=s.players[id];yaw=Math.atan2(a.x-b.x,b.z-a.z)}return {target,follow:autoFollow,aim:autoAim,autoGuard,counter:autoCounter,combo:autoCombo,pitch,x:(x*c-z*b)/l,z:(x*b+z*c)/l,yaw,fast:fast||keys.ShiftLeft,guard:guard||keys.KeyF,jump:jump||keys.Space,recover:guard||keys.KeyF,near,mic,auto:mode===2,pose}}
on('settings',()=>{modal('設定','<label>攻撃<select id="mode"><option>手動</option><option>長押しで連打</option><option>オート</option></select></label><div class="row">'+['座る','寝る','手を振る'].map(a=>'<button data-pose="'+a+'">'+a+'</button>').join('')+'</div>'+Object.values(s.players).filter(p=>p.id!==id).map(p=>'<label>'+esc(p.look.name)+'<input type=range min=0 max=1 step=.05 data-vol="'+esc(p.id)+'" value="'+(volumes[p.id]??1)+'"></label>').join('')+'<div class="row"><button id="full">全画面</button><button id="how">遊び方</button><button id="exit">退出</button></div>'+(host?'<button id="dev">開発者画面</button>':''))
$('mode').selectedIndex=mode;$('mode').onchange=e=>mode=e.target.selectedIndex
for(let b of document.querySelectorAll('[data-pose]'))b.onclick=()=>{pose=b.dataset.pose;panel.close()}
for(let v of document.querySelectorAll('[data-vol]'))v.oninput=()=>volumes[v.dataset.vol]=+v.value
on('full',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.());on('how',()=>$('help').click());on('exit',()=>{if(confirm('退出しますか？')){leaving=true;sessionStorage.removeItem('winter.resume');if(online&&socket?.readyState===1)socket.send(JSON.stringify({leave:true}));setTimeout(()=>location.reload(),160)}});if(host)on('dev',dev);let change=document.createElement('button');change.textContent='着替える';change.onclick=()=>$('custom').click();$('body').append(change);let auto=document.createElement('div');auto.innerHTML='<label>ロックオン<select id="lock"><option value="">なし</option>'+Object.values(s.players).filter(p=>p.id!==id).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.look.name)+'</option>').join('')+'</select></label><label>自動追尾<input id="af" type="checkbox"></label><label>自動で向く<input id="aa" type="checkbox"></label><label>自動防御<input id="ag" type="checkbox"></label><label>自動反撃<input id="ac" type="checkbox"></label><label>連続攻撃<input id="co" type="checkbox"></label><label>一人称視点<input id="fp" type="checkbox"></label><label>カメラ距離<input type="range" id="cd" min="3" max="12" step=".5"></label>'; $('body').append(auto);$('lock').value=target;$('lock').onchange=e=>target=e.target.value;for(let [k,v] of [['af',autoFollow],['aa',autoAim],['ag',autoGuard]])$(k).checked=v;$('af').onchange=e=>autoFollow=e.target.checked;$('aa').onchange=e=>autoAim=e.target.checked;$('ag').onchange=e=>autoGuard=e.target.checked;$('ac').checked=autoCounter;$('co').checked=autoCombo;$('fp').checked=firstPerson;$('cd').value=cameraDistance;$('ac').onchange=e=>autoCounter=e.target.checked;$('co').onchange=e=>autoCombo=e.target.checked;$('fp').onchange=e=>firstPerson=e.target.checked;$('cd').oninput=e=>cameraDistance=+e.target.value})
const labels={gravity:'重力',force:'吹っ飛び倍率',speed:'移動速度',uses:'キューブ使用回数',delay:'再出現までの秒数',respawn:'復活までの秒数',range:'声が届く距離',night:'夜（0か1）',snow:'降雪（0か1）',pvp:'対人戦（0か1）',destruction:'破壊（0か1）',damage:'ダメージ倍率',capacity:'能力の最大種類数'}
const limits=[[2,100],[.1,3],[2,60],[1,99],[1,600],[1,60],[2,500],[0,1],[0,1],[0,1],[0,1],[0,3],[1,3]]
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
on('world',()=>{if(!host)return;let me=s.players[id];targetX=me.x;targetZ=me.z;targetAltitude=null;
modal('世界管理','<div id="map"></div><div class=row><button id="zoom">全域／周辺</button><button id="here">自分の位置</button><button id="pit">地下通路</button><button id="city">街の中心</button><button id="lake">湖</button><button id="sky">上空</button></div>'+Object.values(s.players).map(p=>'<label>'+esc(p.look.name)+'<input type=checkbox checked data-p="'+esc(p.id)+'"></label>').join('')+'<div class=row><button id="gather" class="main">選択した人を集合</button><button id="scatter">ランダム復活</button><button id="heal">回復</button></div><div class=row><button id="fix">全体修復</button><button id="save">世界を保存</button><button id="load">復元</button><button id="exportWorld">書き出す</button><button id="importWorld">読み込む</button><input id="worldFile" type="file" accept="application/json,.json" hidden></div>'+Object.entries(labels).map(([k,v],i)=>'<label>'+v+'<input id="r'+k+'" type=number min="'+limits[i][0]+'" max="'+limits[i][1]+'" step="any" value="'+s.rules[k]+'"></label>').join('')+'<button id="update">設定を反映</button><div class=row><select id="grantPower">'+powers.map(a=>'<option>'+a+'</option>').join('')+'</select><button id="givePower">能力を与える</button><button id="clearBag">能力を消す</button></div>')
map();on('pit',()=>{targetX=-1248;targetZ=-768;targetAltitude=-500;map()});on('city',()=>{targetX=0;targetZ=0;targetAltitude=null;map()});on('lake',()=>{targetX=-1100;targetZ=-1920;targetAltitude=null;map()});on('sky',()=>{targetX=me.x;targetZ=me.z;targetAltitude=4800;map()});on('zoom',()=>{zoom=zoom===10000?240:10000;map()});on('here',()=>{targetX=me.x;targetZ=me.z;targetAltitude=me.y;map()})
for(let n of ['gather','scatter'])on(n,()=>{if(online){admin({ids:[...document.querySelectorAll('[data-p]:checked')].map(b=>b.dataset.p),gather:n==='gather',scatter:n==='scatter',x:targetX,z:targetZ,y:targetAltitude});panel.close();return}let j=0;for(let b of document.querySelectorAll('[data-p]:checked')){let p=s.players[b.dataset.p];if(!p)continue;if(n==='scatter')spawn(p);else{let x=clamp(targetX+2*(j%3-1),-4999,4999),z=clamp(targetZ+2*Math.floor(j/3),-4999,4999);spawn(p,x,z);p.y=targetAltitude??(block(s,x,z)?.h??terrain(x,z,s));j++}}panel.close()})
on('heal',()=>{let ids=[...document.querySelectorAll('[data-p]:checked')].map(b=>b.dataset.p);if(online)admin({recover:true,ids});else for(let k of ids)if(s.players[k])s.players[k].hp=100;panel.close()});on('fix',()=>{if(online)admin({fix:true});s.broken={};s.collapsed={};s.craters={};s.taken={};s.debris=[];s.shots=[];s.fields=[];panel.close()});function worldSnapshot(){return {version:2,broken:s.broken,craters:s.craters,debris:s.debris,rules:s.rules}}
function restore(r){if(!r||typeof r.broken!=='object'||!r.rules)throw Error();r.rules=valid({...initial().rules,...r.rules});if(online)admin({load:r});else{s.broken=r.broken;s.craters=r.craters||{};s.debris=r.debris||[];s.collapsed={};for(let k of Object.keys(s.broken))if(k.includes(':collapse,')){let [b,f]=k.split(':collapse,');s.collapsed[b]=Math.min(s.collapsed[b]??Infinity,+f)}}apply(r.rules);panel.close()}
on('save',()=>{try{localStorage.setItem('winter.save',JSON.stringify(worldSnapshot()));$('err').textContent='保存しました'}catch{$('err').textContent='保存容量が不足しています。書き出しを使用してください'}})
on('load',()=>{try{restore(JSON.parse(localStorage.getItem('winter.save')))}catch{$('err').textContent='保存データがありません、または破損しています'}})
on('exportWorld',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(worldSnapshot())],{type:'application/json'}));a.download='年末の暇つぶし-世界.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)})
on('importWorld',()=>$('worldFile').click());$('worldFile').onchange=async()=>{try{let f=$('worldFile').files[0];if(!f||f.size>250000)throw Error();restore(JSON.parse(await f.text()))}catch{$('err').textContent='読み込めないファイルです'}}
let selected=()=>[...document.querySelectorAll('[data-p]:checked')].map(b=>b.dataset.p)
on('givePower',()=>{let power=$('grantPower').value,ids=selected();if(online)admin({power,ids});else for(let k of ids){let p=s.players[k];if(p&&(p.bag[power]||Object.keys(p.bag).length<s.rules.capacity))p.bag[power]=(p.bag[power]||0)+s.rules.uses}$('err').textContent='反映しました'})
on('clearBag',()=>{let ids=selected();if(online)admin({clearBag:true,ids});else for(let k of ids)if(s.players[k])s.players[k].bag={};$('err').textContent='反映しました'})

on('update',()=>{try{apply(Object.fromEntries(Object.keys(labels).map(k=>[k,+$('r'+k).value])));panel.close()}catch{$('err').textContent='設定値が範囲外です'}})})
setInterval(()=>{if(!started)return;let u=input();if(online){if(socket?.readyState===1&&socket.bufferedAmount<16000)socket.send(JSON.stringify({u}));}else if(host){inputs[id]=u;tick(s,inputs,1/30);if(++seq%2===0)for(let c of links.values())if(c.open&&c.bufferSize<3)c.send(s)}else if(server?.open&&server.bufferSize<3)server.send({u})
if(mode===1&&(held||keys.KeyJ))hit(held||'殴る')
if(++seq%10===0&&panel.open)map()},1000/30)
let last=0,bag=''
function frame(t){let dt=Math.min(.1,(t-last)/1000);last=t
if(started||editing){try{draw(s,id,yaw,pitch,editing?look:null,dt,firstPerson,cameraDistance)}catch(e){console.error(e);$('home').hidden=false;msg('3D表示エラー '+e.message);return}}
if(started&&s.players[id]){let p=s.players[id],k=JSON.stringify(p.bag)
$('status').textContent=(code||'ひとり')+'　'+(code?Object.keys(s.players).length+'人':'練習')+'　'+p.hp+' HP'
$('hp').value=p.hp;$('grab').textContent=p.holding?'投げる':'掴む';let c=cube(Math.round(p.x/48),Math.ceil(p.z/48));$('pos').textContent=p.dead?'復活まで '+Math.ceil(p.dead-s.time)+'秒':p.freeze?'時間停止':p.fly?'飛行 '+Math.ceil(p.fly)+'秒':p.shield?'障壁 '+Math.ceil(p.shield)+'秒':'高度 '+Math.round(p.y)+' m　'+(s.taken[c.id]?'':'◇ '+Math.round(dist(p,c))+' m')
if(k!==bag){bag=k;$('skills').innerHTML='';for(let [a,n] of Object.entries(p.bag)){let b=document.createElement('button');b.textContent=a+' ×'+n;b.onclick=()=>hit(a);$('skills').append(b)}}}
requestAnimationFrame(frame)}
requestAnimationFrame(frame);if(location.hash.length===9)$('join').click();else{try{let r=JSON.parse(sessionStorage.getItem('winter.resume'));if(r?.token&&r.code){code=r.code;resumeKey=r.token;modal('再接続','<button id="rejoin">前の部屋に戻る</button><button id="newGame">タイトルへ</button>');on('rejoin',()=>onlineConnect(false,true));on('newGame',()=>{sessionStorage.removeItem('winter.resume');resumeKey='';panel.close()})}}catch{}}

function admin(a){if(online&&host&&socket?.readyState===1)socket.send(JSON.stringify({admin:a}))}
function onlineConnect(create,resuming=false){
let base=window.onlineServer?location.host:'nenmatsu-2026-online.onrender.com',proto=location.protocol==='http:'&&window.onlineServer?'ws:':'wss:';
let finished=false,fall=false,sock,timeout,baseURL=(proto==='ws:'?'http:':'https:')+'//'+base
function attach(w){socket=sock=w;w.onmessage=e=>{let d=JSON.parse(e.data)
if(d.id){id=d.id;host=d.host;online=true;resumeKey=d.resume||resumeKey;if(resumeKey)sessionStorage.setItem('winter.resume',JSON.stringify({code,token:resumeKey}));w.send(JSON.stringify({join:look,rules:s.rules}));return}
if(d.voice){voiceKit.receive(d);return}
if(d.promoted){host=true;$('world').hidden=false;msg('世界管理を引き継ぎました');return}
if(!d.state?.players?.[id])return;s=d.state;let newest=s.chat?.at(-1);if(newest&&newest.id!==chatLast){chatLast=newest.id;showChat();if(started&&!$('chatLog'))msg(newest.from+'：'+newest.text)}
if(!finished){finished=true;clearTimeout(timeout);begin();voiceKit.enable().catch(()=>{});if(create&&!resuming)$('invite').click();if(resuming)msg('再接続しました')}
}
w.onclose=()=>{if(w!==sock||leaving)return;if(!finished&&!fall){fallback();return}clearTimeout(timeout);online=false;stopVoice();if(resumeKey&&(finished||resuming)&&resumeAttempts<5){started=false;$('hud').hidden=true;resumeAttempts++;if(panel.open)panel.close();modal('再接続中','<p>通信を再開しています（'+resumeAttempts+'/5）</p><button onclick="sessionStorage.removeItem(&quot;winter.resume&quot;);location.reload()">タイトルへ</button>');setTimeout(()=>onlineConnect(false,true),1500+resumeAttempts*800);return}if($('go')){$('go').disabled=false;$('err').textContent='接続できません。部屋コードとサーバーを確認してください。'}else{started=false;$('hud').hidden=true;if(panel.open)panel.close();modal('接続終了','<button onclick="sessionStorage.removeItem(&quot;winter.resume&quot;);location.reload()">タイトルへ</button>')}}
}
function fallback(){if(fall||finished)return;fall=true;let old=sock;attach(httpSocket(baseURL,resuming?'resume':create?'host':'join',code,resumeKey));try{old.close()}catch{}}
attach(new WebSocket(proto+'//'+base+'/'+(resuming?'resume':create?'host':'join')+'/'+code+(resuming?'?token='+encodeURIComponent(resumeKey):'')))
timeout=setTimeout(()=>{if(!finished)fallback()},9000)
on('close',()=>{if(!started){fall=true;sock.close()}panel.close()})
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

const sourceFiles=['sim.mjs','render.js','avatar.js','main.js','voice.js','server.mjs','index.html']
async function sourceEditor(){
modal('コード編集','<label>ファイル<select id="filePick">'+sourceFiles.map(f=>'<option>'+f+'</option>').join('')+'</select></label><textarea id="codeText" style="height:42vh" spellcheck="false"></textarea><label>置換する文字列<textarea style="height:8vh" id="oldCode"></textarea></label><label>置換後<textarea style="height:8vh" id="newCode"></textarea></label><div class=row><button id="replacePart">部分置換</button><button id="verifyCode">構文確認</button><button id="copyCode">コピー</button><button id="undoCode">元に戻す</button><button id="commitCode">GitHubで反映</button></div><small>公開反映はGitHubにログインしてコミットしてください。部屋参加者には公開コードの編集権限を与えません。</small>')
let original='',dir=window.onlineServer?location.origin:'https://nenmatsu-2026-online.onrender.com'
async function openFile(){let file=$('filePick').value;try{let r=await fetch(dir+'/source/'+file);if(!r.ok)throw Error();original=await r.text();$('codeText').value=localStorage.getItem('winter.draft.'+file)||original}catch{$('err').textContent='取得失敗。GitHubで直接開いてください。'}}
$('filePick').onchange=openFile;await openFile()
$('codeText').oninput=()=>localStorage.setItem('winter.draft.'+$('filePick').value,$('codeText').value)
on('replacePart',()=>{let a=$('oldCode').value;if(!a||!$('codeText').value.includes(a))return $('err').textContent='対象文字列なし';$('codeText').value=$('codeText').value.replaceAll(a,$('newCode').value);$('codeText').oninput();$('err').textContent='置換しました'})
on('undoCode',()=>{$('codeText').value=original;$('codeText').oninput()})
on('copyCode',async()=>{await navigator.clipboard.writeText($('codeText').value);$('err').textContent='コピーしました'})
on('verifyCode',async()=>{try{let r=await fetch(dir+'/api/check-source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({file:$('filePick').value,source:$('codeText').value})}),d=await r.json();$('err').textContent=d.ok?'構文に問題は見つかりませんでした':d.error}catch{$('err').textContent='検証に接続できませんでした'}})
on('commitCode',()=>window.open('https://github.com/yoshisuke1111-svg/stickman-arena-3d/edit/nenmatsu-2026/'+$('filePick').value,'_blank','noopener'))
}
