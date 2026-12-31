import {Peer} from 'peerjs'
import {initial,spawn,player,attack,tick,block,clamp,dist,cube,powers} from './sim.mjs'
import {draw} from './render.js'
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn,panel=$('panel'),esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
let s=initial(),id='solo',code='',host=true,started=false,editing=false,peer,server,links=new Map(),inputs={},yaw=0,pitch=.32,mode=1,held='',keys={},sx=0,sz=0,fast=false,guard=false,jump=false,near=true,stream,mic=false,audios=new Map(),calls=new Map(),pose='',chosen='',timer,seq=0
let look={name:'名無し',hair:'#242039',skin:'#ffcfb5',coat:'#d93b32',pants:'#27334e',trim:'#ffce67',eye:'#4a8baa',style:1,outfit:1,width:1,height:1,...JSON.parse(localStorage.getItem('winter.look')||'{}')}
function msg(x){clearTimeout(timer);$('msg').textContent=x;timer=setTimeout(()=>$('msg').textContent='',2800)}
function modal(t,html){$('title').textContent=t;$('body').innerHTML=html;$('err').textContent='';panel.showModal()}
on('close',()=>panel.close());panel.onclose=()=>{editing=false;panel.className='';$('home').hidden=started;keys={};sx=sz=0}
function save(){localStorage.setItem('winter.look',JSON.stringify(look))}
on('custom',()=>{editing=true;$('home').hidden=true;panel.className='avatar'
modal('着替える','<label>名前<input id="name" maxlength="12" value="'+esc(look.name)+'"></label>'+['髪型','服装'].map((l,i)=>'<label>'+l+'<select id="'+(i?'outfit':'style')+'">'+(i?['ジャケット','スカート','コート']:['ショート','ポニーテール','ツインテール','ロング']).map((v,j)=>'<option value="'+j+'">'+v+'</option>').join('')+'</select></label>').join('')+Object.entries({hair:'髪',eye:'瞳',skin:'肌',coat:'上着',pants:'ボトム',trim:'マフラー',width:'肩幅',height:'身長'}).map(([k,l])=>'<label>'+l+'<input id="'+k+'" type="'+(typeof look[k]==='number'?'range" min=".75" max="1.25" step=".01':'color')+'" value="'+look[k]+'"></label>').join('')+'<button class="main" id="done">決定</button>')
for(let k in look){$(k).value=look[k];$(k).oninput=()=>{look[k]=typeof look[k]==='number'?+$(k).value:$(k).value;save()}}
on('done',()=>panel.close())})
on('help',()=>modal('遊び方','<p>左のスティックで移動、右側をドラッグして視点を変更。スマホは横向きがおすすめ。</p><p>水色のキューブに触れると能力を取得。近くの相手に向かって殴るか蹴る。空中では防御で減速。飛行中は跳ぶ／防御で上昇・下降。</p><p>PCは WASD・ドラッグ・Space。Shift で高速、J/K/L で殴る・蹴る・投げ、F で防御、1〜3 で能力。</p><p>部屋主が退出すると終了。部屋コードは友達だけに共有してね。</p>'))
function begin(){started=true;panel.close();$('home').hidden=true;$('hud').hidden=false;$('world').hidden=!host;$('invite').hidden=!code;$('mic').hidden=$('voice').hidden=!code||window.localRelay===true}
function add(pid,a){let p=player(pid,a);s.players[pid]=p;if(pid===id)spawn(p,0,0);else{let me=s.players[id];spawn(p,me.x+Math.random()*4-2,me.z-2);if(block(s,p.x,p.z))spawn(p)}}
on('solo',()=>{host=true;code='';id='solo';add(id,look);add('bot',{...look,name:'練習相手',coat:'#3158aa',hair:'#f9f5ee',style:0});spawn(s.players.bot,0,-1.26);begin();msg('正面の練習相手を殴ってみよう')})
function connect(create){modal(create?'部屋をつくる':'部屋に入る','<label>名前<input id="nick" maxlength="12" value="'+esc(look.name)+'"></label>'+(create?'':'<label>部屋コード<input id="code" maxlength="8" value="'+esc(location.hash.slice(1,9))+'"></label>')+'<button id="go" class="main">'+(create?'作成':'参加')+'</button>')
on('go',()=>{look.name=$('nick').value.trim()||'名無し';save();host=create;code=create?Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join(''):$('code').value.toUpperCase().trim()
if(!/^[A-Z2-9]{8}$/.test(code))return $('err').textContent='8文字の部屋コードを入力'
$('go').disabled=true;$('err').textContent='接続中…';if(window.localRelay)return relay(create);let target='nen2026-'+code,client=peer=new Peer(create?target:undefined),timeout=setTimeout(()=>fail('接続できません。通信環境とコードを確認してください。'),18000)
function fail(x){if(started||client!==peer)return;clearTimeout(timeout);peer=null;client.destroy();$('err').textContent=x;if($('go'))$('go').disabled=false}
panel.oncancel=()=>fail('キャンセル');on('close',()=>{fail('キャンセル');panel.close()})
client.on('error',e=>{if(!started)fail('接続失敗 '+e.type);else msg('通信エラー '+e.type)})
client.on('open',pid=>{id=pid;if(create){clearTimeout(timeout);add(id,look);begin();$('invite').click()}else{server=client.connect(target,{reliable:true});server.on('open',()=>server.send({join:look}));server.on('data',d=>{if(!d.players?.[id])return;s=d;if(!started){clearTimeout(timeout);begin()}});server.on('close',()=>{if(started){stopVoice();modal('部屋との接続が切れました','<button onclick="location.reload()">タイトルへ</button>')}else fail('参加できませんでした')})}})
client.on('connection',c=>{if(!host||links.size>=8)return c.close();let k=c.peer;if(!/^[\w-]+$/.test(k)||k in s.players)return c.close()
c.on('data',d=>{if(!d)return;if(d.join&&!links.has(k)){let a={...look};for(let name in a){let v=d.join[name];if(name==='name')a.name=String(v).slice(0,12);else if(typeof a[name]==='number')a[name]=clamp(+v||0,0,3);else if(/^#[a-f0-9]{6}$/i.test(v))a[name]=v}links.set(k,c);add(k,a)}
if(links.get(k)!==c)return;if(d.u&&typeof d.u==='object')inputs[k]={...d.u,x:Number.isFinite(d.u.x)?d.u.x:0,z:Number.isFinite(d.u.z)?d.u.z:0};if(typeof d.attack==='string')attack(s,s.players[k],d.attack)})
c.on('close',()=>{if(links.get(k)===c){links.delete(k);delete s.players[k];delete inputs[k]}})})
client.on('call',c=>{if(!Object.hasOwn(s.players,c.peer)||!mic||near&&dist(s.players[id],s.players[c.peer])>=s.rules.range)return c.close();bindCall(c);c.answer(stream)})
})}
on('create',()=>connect(true));on('join',()=>connect(false))
on('invite',()=>{let url=location.protocol==='file:'?code:location.href.split('#')[0]+'#'+code;modal('友達を招待','<h2>'+code+'</h2><button id="copy">招待リンクをコピー</button><p>部屋主はこの画面を開いたままにしてください。'+(window.localRelay?'LAN版では通話は使えません。':'通話はマイクをオンにした人同士でつながります。')+'</p>');on('copy',async()=>{try{await navigator.clipboard.writeText(url);$('copy').textContent='コピー済み'}catch{$('err').textContent=url}})})
function bindCall(c){let k=c.peer;calls.set(k,c);c.on('stream',st=>{let a=audios.get(k)||new Audio();a.srcObject=st;a.autoplay=true;audios.set(k,a);a.play().catch(()=>msg('画面タップで音声再生'))});c.on('close',()=>{if(calls.get(k)===c){calls.delete(k);audios.get(k)?.pause();audios.delete(k)}})}
function stopVoice(){mic=false;stream?.getTracks().forEach(t=>t.stop());for(let c of calls.values())c.close();$('mic').textContent='マイク切'}
on('mic',async()=>{if(mic)return stopVoice();try{stream=await navigator.mediaDevices.getUserMedia({audio:true});mic=true;$('mic').textContent='マイク入'}catch{msg('マイクを使用できません')}})
on('voice',()=>{near=!near;$('voice').textContent=near?'近距離':'全体'})
let volumes={}
setInterval(()=>{if(!mic)return;let p=s.players[id];for(let q of Object.values(s.players)){let k=q.id;if(k===id)continue
let gain=(q.near?clamp(1-dist(p,q)/s.rules.range,0,1):1)*(volumes[k]??1)
if(!q.mic||((near||q.near)&&dist(p,q)>=s.rules.range)){calls.get(k)?.close();continue}
if(!calls.has(k)&&id<k&&(!near&&!q.near||dist(p,q)<s.rules.range))bindCall(peer.call(k,stream))
if(audios.has(k)){audios.get(k).muted=!gain;audios.get(k).volume=gain}}
for(let k of calls.keys())if(!s.players[k])calls.get(k).close()},300)
function hit(a){if(!started||panel.open)return;if(host)attack(s,s.players[id],a);else if(server.open)server.send({attack:a})}
for(let [b,a] of Object.entries({punch:'殴る',kick:'蹴る',grab:'投げ'})){$(b).onpointerdown=e=>{held=a;hit(a);$(b).setPointerCapture(e.pointerId)};$(b).onlostpointercapture=()=>held=''}
for(let b of ['guard','jump']){$(b).onpointerdown=e=>{$(b).setPointerCapture(e.pointerId);if(b==='guard')guard=true;else jump=true};$(b).onlostpointercapture=()=>{if(b==='guard')guard=false;else jump=false}}
on('run',()=>{$('run').classList.toggle('active',fast=!fast)})
let drag,stick
$('stick').onpointerdown=e=>{stick=e.pointerId;$('stick').setPointerCapture(stick);joystick(e)}
function joystick(e){let r=$('stick').getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2,m=Math.max(39,Math.hypot(x,y));sx=x/m;sz=y/m;$('knob').style.transform='translate('+sx*36+'px,'+sz*36+'px)'}
$('stick').onpointermove=e=>{if(stick===e.pointerId)joystick(e)};$('stick').onlostpointercapture=()=>{sx=sz=0;stick=null;$('knob').style.transform=''}
$('view').onpointerdown=e=>{drag=e;$('view').setPointerCapture(e.pointerId);for(let a of audios.values())a.play().catch(()=>{})}
$('view').onpointermove=e=>{if(e.pointerId===drag?.pointerId){yaw+=(e.clientX-drag.clientX)*.006;pitch=clamp(pitch+(e.clientY-drag.clientY)*.005,-.18,1.55);drag=e}}
$('view').onlostpointercapture=()=>drag=null
window.onkeydown=e=>{if(panel.open||!started)return;keys[e.code]=true;if(!e.repeat){let a=({KeyJ:'殴る',KeyK:'蹴る',KeyL:'投げ'})[e.code]||Object.keys(s.players[id].bag)[Number(e.key)-1];if(a)hit(a)}}
window.onkeyup=e=>keys[e.code]=false;window.onblur=()=>{keys={};sx=sz=0;held='';guard=jump=false}
function input(){let x=sx+(+!!keys.KeyD)-(+!!keys.KeyA),z=sz+(+!!keys.KeyS)-(+!!keys.KeyW),l=Math.max(1,Math.hypot(x,z)),c=Math.cos(yaw),b=Math.sin(yaw)
if(x||z)pose='';return {x:(x*c-z*b)/l,z:(x*b+z*c)/l,yaw,fast:fast||keys.ShiftLeft,guard:guard||keys.KeyF,jump:jump||keys.Space,recover:guard||keys.KeyF,near,mic,auto:mode===2,pose}}
on('settings',()=>{modal('設定','<label>攻撃<select id="mode"><option>手動</option><option>長押しで連打</option><option>オート</option></select></label><div class="row">'+['座る','寝る','手を振る'].map(a=>'<button data-pose="'+a+'">'+a+'</button>').join('')+'</div>'+Object.values(s.players).filter(p=>p.id!==id).map(p=>'<label>'+esc(p.look.name)+'<input type=range min=0 max=1 step=.05 data-vol="'+esc(p.id)+'" value="'+(volumes[p.id]??1)+'"></label>').join('')+'<div class="row"><button id="full">全画面</button><button id="how">遊び方</button><button id="exit">退出</button></div>'+(host?'<button id="dev">開発者画面</button>':''))
$('mode').selectedIndex=mode;$('mode').onchange=e=>mode=e.target.selectedIndex
for(let b of document.querySelectorAll('[data-pose]'))b.onclick=()=>{pose=b.dataset.pose;panel.close()}
for(let v of document.querySelectorAll('[data-vol]'))v.oninput=()=>volumes[v.dataset.vol]=+v.value
on('full',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.());on('how',()=>$('help').click());on('exit',()=>{if(confirm('退出しますか？'+(host?' 部屋も終了します。':'')))location.reload()});if(host)on('dev',dev)})
const labels={gravity:'重力',force:'吹っ飛び倍率',speed:'移動速度',uses:'キューブ使用回数',delay:'再出現までの秒数',respawn:'復活までの秒数',range:'声が届く距離',night:'夜（0か1）'}
const limits=[[2,100],[.1,3],[2,60],[1,99],[1,600],[1,60],[2,500],[0,1]]
function valid(r){if(!r||Object.keys(r).length!==8)throw Error();Object.keys(labels).forEach((k,i)=>{let v=r[k];if(!Number.isFinite(v)||v<limits[i][0]||v>limits[i][1]||i>=3&&!Number.isInteger(v))throw Error()});return r}
function apply(r){valid(r);let h=JSON.parse(localStorage.getItem('winter.hist')||'[]');h.unshift(s.rules);localStorage.setItem('winter.hist',JSON.stringify(h.slice(0,10)));s.rules=r;localStorage.setItem('winter.rules',JSON.stringify(r))}
try{s.rules=valid(JSON.parse(localStorage.getItem('winter.rules')))}catch{}
function dev(){if(!host)return;let h=JSON.parse(localStorage.getItem('winter.hist')||'[]')
modal('開発者画面','<p>この端末の部屋設定を一括編集</p><textarea id="src" spellcheck="false">'+JSON.stringify(s.rules,null,2)+'</textarea><div class=row><button id="test">検証</button><button id="apply">反映</button><button id="reset">初期値</button></div><div class=row>'+h.map((_,i)=>'<button data-h="'+i+'">'+(i+1)+'回前</button>').join('')+'</div><small>履歴を選び、反映で復元。ゲームのコードは専用ブランチで編集できます。</small><p><a style="color:#aef" href="https://github.com/yoshisuke1111-svg/stickman-arena-3d/tree/nenmatsu-2026" target="_blank" rel="noopener">ソースを開く</a></p>')
for(let n of ['test','apply'])on(n,()=>{try{let r=valid(JSON.parse($('src').value));if(n==='apply')apply(r);$('err').textContent=n==='test'?'設定は有効です':'反映しました'}catch{$('err').textContent='JSONの形式、項目、数値の範囲を確認してください'}})
on('reset',()=>$('src').value=JSON.stringify(initial().rules,null,2));for(let b of document.querySelectorAll('[data-h]'))b.onclick=()=>$('src').value=JSON.stringify(h[b.dataset.h],null,2)}
let targetX=0,targetZ=0,zoom=10000
function map(){if(!$('map'))return;let me=s.players[id],ox=zoom===10000?0:me.x,oz=zoom===10000?0:me.z
$('map').innerHTML=[...Object.values(s.players),{x:targetX,z:targetZ}].map(p=>'<b style="left:'+((p.x-ox)/zoom*100+50)+'%;top:'+((p.z-oz)/zoom*100+50)+'%">'+(p.look?'● '+esc(p.look.name):'✕')+'</b>').join('')
$('map').onclick=e=>{let r=$('map').getBoundingClientRect();targetX=Math.round(ox+zoom*((e.clientX-r.x)/r.width-.5));targetZ=Math.round(oz+zoom*((e.clientY-r.y)/r.height-.5));map()}}
on('world',()=>{if(!host)return;let me=s.players[id];targetX=me.x;targetZ=me.z
modal('世界管理','<div id="map"></div><div class=row><button id="zoom">全域／周辺</button><button id="here">自分の位置</button></div>'+Object.values(s.players).map(p=>'<label>'+esc(p.look.name)+'<input type=checkbox checked data-p="'+esc(p.id)+'"></label>').join('')+'<div class=row><button id="gather" class="main">選択した人を集合</button><button id="scatter">ランダム復活</button></div><div class=row><button id="fix">全体修復</button><button id="save">世界を保存</button><button id="load">復元</button></div>'+Object.entries(labels).map(([k,v],i)=>'<label>'+v+'<input id="r'+k+'" type=number min="'+limits[i][0]+'" max="'+limits[i][1]+'" step="any" value="'+s.rules[k]+'"></label>').join('')+'<button id="update">設定を反映</button>')
map();on('zoom',()=>{zoom=zoom===10000?240:10000;map()});on('here',()=>{targetX=me.x;targetZ=me.z;map()})
for(let n of ['gather','scatter'])on(n,()=>{let j=0;for(let b of document.querySelectorAll('[data-p]:checked')){let p=s.players[b.dataset.p];if(!p)continue;if(n==='scatter')spawn(p);else{let x=clamp(targetX+2*(j%3-1),-4999,4999),z=clamp(targetZ+2*Math.floor(j/3),-4999,4999);spawn(p,x,z);p.y=block(s,x,z)?.h||0;j++}}panel.close()})
on('fix',()=>{s.broken={};s.taken={};panel.close()});on('save',()=>{localStorage.setItem('winter.save',JSON.stringify({broken:s.broken,rules:s.rules}));$('err').textContent='破壊状態と設定をこの端末に保存しました'});on('load',()=>{let r=JSON.parse(localStorage.getItem('winter.save'));if(!r)return $('err').textContent='保存なし';s.broken=r.broken;apply(r.rules);panel.close()})
on('update',()=>{try{apply(Object.fromEntries(Object.keys(labels).map(k=>[k,+$('r'+k).value])));panel.close()}catch{$('err').textContent='設定値が範囲外です'}})})
setInterval(()=>{if(!started)return;let u=input();if(host){inputs[id]=u;tick(s,inputs,1/30);if(++seq%2===0)for(let c of links.values())if(c.open&&c.bufferSize<3)c.send(s)}else if(server?.open&&server.bufferSize<3)server.send({u})
if(mode===1&&(held||keys.KeyJ))hit(held||'殴る')
if(seq%10===0&&panel.open)map()},1000/30)
let last=0,bag=''
function frame(t){let dt=Math.min(.1,(t-last)/1000);last=t
if(started||editing){try{draw(s,id,yaw,pitch,editing?look:null,dt)}catch(e){console.error(e);$('home').hidden=false;msg('3D表示エラー '+e.message);return}}
if(started){let p=s.players[id],k=JSON.stringify(p.bag)
$('status').textContent=(code||'ひとり')+'　'+(code?Object.keys(s.players).length+'人':'練習')+'　'+p.hp+' HP'
$('hp').value=p.hp;let c=cube(Math.round(p.x/48),Math.ceil(p.z/48));$('pos').textContent=p.dead?'復活まで '+Math.ceil(p.dead-s.time)+'秒':p.freeze?'時間停止':p.fly?'飛行 '+Math.ceil(p.fly)+'秒':p.shield?'障壁 '+Math.ceil(p.shield)+'秒':'高度 '+Math.round(p.y)+' m　'+(s.taken[c.id]?'':'◇ '+Math.round(dist(p,c))+' m')
if(k!==bag){bag=k;$('skills').innerHTML='';for(let [a,n] of Object.entries(p.bag)){let b=document.createElement('button');b.textContent=a+' ×'+n;b.onclick=()=>hit(a);$('skills').append(b)}}}
requestAnimationFrame(frame)}
requestAnimationFrame(frame);if(location.hash.length===9)$('join').click()
function relay(create){
const sock=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/'+(create?'host':'join')+'/'+code)
let sent=false
on('close',()=>{if(!started)sock.close();panel.close()})
sock.onclose=()=>{if(!started){if($('go'))$('go').disabled=false;$('err').textContent='部屋コードと接続を確認してください'}else modal('接続終了','<button onclick="location.reload()">タイトルへ</button>')}
sock.onmessage=e=>{let d=JSON.parse(e.data)
if(!sent){sent=true;id=d.id
if(create){add(id,look);begin();$('invite').click();setInterval(()=>{if(sock.readyState===1&&sock.bufferedAmount<200000)sock.send(JSON.stringify(s))},66)}
else{server={open:true,bufferSize:0,send:data=>{if(sock.readyState===1&&sock.bufferedAmount<4096)sock.send(JSON.stringify(data))}};server.send({join:look})}
return}
if(!create){if(!d.players?.[id])return;s=d;if(!started)begin();return}
let k=d.id;if(d.left){delete s.players[k];delete inputs[k];return}
let m=d.data;if(!m)return
if(m.join&&!s.players[k]){let a={...look};for(let key in a){let v=m.join[key];if(key==='name')a.name=String(v).slice(0,12);else if(typeof a[key]==='number')a[key]=clamp(+v||0,0,3);else if(/^#[a-f0-9]{6}$/i.test(v))a[key]=v}add(k,a)}
if(!s.players[k])return;if(m.u)inputs[k]={...m.u,x:Number.isFinite(m.u.x)?m.u.x:0,z:Number.isFinite(m.u.z)?m.u.z:0};if(typeof m.attack==='string')attack(s,s.players[k],m.attack)}
}
