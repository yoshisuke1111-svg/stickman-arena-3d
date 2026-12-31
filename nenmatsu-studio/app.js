'use strict';
const $=id=>document.getElementById(id), state={base:null,files:[],selected:null,original:'',csrf:null,busy:false,canPublish:false}, BRANCH='nenmatsu-2026';
function status(s,error=false){$('status').textContent=s;$('status').className=error?'error':''}
function report(s,error=false){$('progress').textContent=s;$('progress').className=error?'error':''}
async function api(url,body){const r=await fetch('/api/'+url,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json','X-Studio-CSRF':state.csrf||''},body:body===undefined?undefined:JSON.stringify(body)});let j;try{j=await r.json()}catch{throw Error('通信エラー（'+r.status+'）')};if(!r.ok){if(r.status===401||r.status===403)state.canPublish=false;throw Error(j.error||'通信エラー')}return j}
async function task(fn){if(state.busy)return;state.busy=true;try{await fn()}catch(e){status(e.message,true);report(e.message,true)}finally{state.busy=false}}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function button(text,fn){const b=node('button',text);b.type='button';b.onclick=fn;return b}
function draw(){const root=$('tree');root.replaceChildren();const q=$('search').value.trim().toLowerCase();for(const f of state.files.filter(f=>f.path.toLowerCase().includes(q)).sort((a,b)=>a.path.localeCompare(b.path))){const b=button(f.path,()=>task(()=>openFile(f.path)));b.className='file'+(state.selected?.path===f.path?' active':'');b.append(node('small',Math.ceil(f.size/1024)+' KB'));root.append(b)}if(!root.children.length)root.append(node('p','該当するファイルがありません。','muted'))}
function codeStatus(){const t=$('code'),line=t.value.slice(0,t.selectionStart).split('\n').length;$('fileStatus').textContent=line+' 行目 / '+t.value.split('\n').length+' 行'+(state.original!==t.value?' ・ 未登録の編集あり':'')}
function clearFile(){state.selected=null;state.original='';$('editArea').hidden=true;$('copy').disabled=true;$('title').textContent='ファイルを選択';$('filepath').textContent='';$('code').value=''}
function hasLocal(){return state.selected&&!state.selected.deleted&&state.original!==$('code').value}
async function load(){resetReview();const d=await api('files');state.base=d.sha;state.files=d.files;clearFile();$('revision').textContent='最新コミット '+d.sha.slice(0,12);draw()}
async function openFile(p){if(hasLocal()&&!confirm('未登録の編集を破棄しますか？'))return;const d=await api('file?path='+encodeURIComponent(p));if(d.base!==state.base){await load();throw Error('別の更新がありました。最新のファイルを選択してください')}state.selected={path:p,sha:d.sha};state.original=d.content;$('title').textContent=p.split('/').pop();$('filepath').textContent=p;$('code').value=d.content;$('code').readOnly=false;$('copy').disabled=false;$('before').value=$('after').value='';$('editArea').hidden=false;for(const id of ['stageFull','selection','resetCode','deleteFile','stagePartial','findNext','copySelection'])$(id).disabled=false;codeStatus();draw();await showHistory(p)}
async function showHistory(p){$('versions').replaceChildren(node('p','読み込み中…','muted'));const versions=await api('history?path='+encodeURIComponent(p));$('versions').replaceChildren();if(!versions.length)$('versions').append(node('p','履歴がありません。','muted'));for(const v of versions){const row=node('div',undefined,'version'),s=node('span',v.message);s.append(node('small',new Date(v.date).toLocaleString('ja-JP')+' · '+v.sha.slice(0,7)));row.append(s,button('この版に復元',()=>task(()=>inspect({path:p,revision:v.sha}))));$('versions').append(row)}}
$('deletedHistory').onclick=()=>task(async()=>{const p=prompt('削除したファイルのパス');if(!p)return;if(state.files.some(f=>f.path===p))return openFile(p);if(hasLocal()&&!confirm('未登録の編集を破棄しますか？'))return;state.selected={path:p,deleted:true};state.original='';$('title').textContent='削除済みファイル';$('filepath').textContent=p;$('editArea').hidden=false;$('code').value='';$('code').readOnly=true;$('copy').disabled=true;for(const id of ['stageFull','selection','resetCode','deleteFile','stagePartial','findNext','copySelection'])$(id).disabled=true;codeStatus();await showHistory(p)});
$('reload').onclick=()=>task(async()=>{if(hasLocal()&&!confirm('未登録の編集を破棄しますか？'))return;await startSession();await load();status('最新のファイルを読み込みました。修正データは保持しています。')});
$('search').oninput=draw;
function copy(s){if(!s)throw Error('コピーする文字列を選択してください');return navigator.clipboard.writeText(s)}
$('copy').onclick=()=>task(async()=>{await copy($('code').value);status('全体をコピーしました')});
function selection(){const t=$('code');return t.value.slice(t.selectionStart,t.selectionEnd)}
$('copySelection').onclick=()=>task(async()=>{await copy(selection());status('選択範囲をコピーしました')});
$('selection').onclick=()=>{const s=selection();if(s){$('before').value=s;$('after').focus()}else status('コードの範囲を選択してください',true)};
$('code').oninput=codeStatus;$('code').onselect=codeStatus;
$('findNext').onclick=()=>{const t=$('code'),q=$('findCode').value;if(!q)return;let i=t.value.indexOf(q,t.selectionEnd);if(i===-1)i=t.value.indexOf(q);if(i===-1)return status('一致するコードがありません',true);t.focus();t.setSelectionRange(i,i+q.length);codeStatus();status('該当範囲を選択しました')};
$('resetCode').onclick=()=>{if(hasLocal()&&confirm('未登録の編集を破棄しますか？')){$('code').value=state.original;codeStatus()}};
function stage(change){let spec={message:'コード修正',changes:[]};if($('patch').value.trim()){try{spec=JSON.parse($('patch').value);if(!Array.isArray(spec.changes))throw Error()}catch{throw Error('修正データ欄が専用テキスト書式です。先に確認するか、空にしてから追加してください')}}if(spec.changes.some(c=>c.path===change.path&&(['write','create','delete'].includes(c.op)||['write','create','delete'].includes(change.op))))throw Error('同じファイルに全体操作があります。修正データ欄から該当操作を削除してください');spec.changes.push(change);$('patch').value=JSON.stringify(spec,null,2);resetReview();status('修正データに追加しました。まだ保存されていません。')}
$('stagePartial').onclick=()=>task(async()=>{if(!state.selected||state.selected.deleted)throw Error('ファイルを選択してください');if(hasLocal())throw Error('先に未登録の全体編集を戻してください');const find=$('before').value,code=$('after').value;if(!find.trim())throw Error('変更前コードが必要です');stage({op:code?'replace':'remove',path:state.selected.path,find,...(code?{code}:{})});$('before').value=$('after').value=''});
$('stageFull').onclick=()=>task(async()=>{if(!hasLocal())throw Error('コードは変更されていません');stage({op:'write',path:state.selected.path,sha:state.selected.sha,code:$('code').value});$('code').value=state.original;codeStatus()});
$('deleteFile').onclick=()=>task(async()=>{if(!state.selected||state.selected.deleted)return;if(!confirm(state.selected.path+' の削除を修正データへ追加しますか？'))return;stage({op:'delete',path:state.selected.path,sha:state.selected.sha})});
$('add').onclick=()=>task(async()=>{const path=prompt('新しいファイルのパス（例：effects.mjs）');if(!path)return;if(state.files.some(f=>f.path===path))throw Error('同名のファイルが存在します');stage({op:'create',path,code:'// ここを新しいコードに置き換えてください'})});
const format=`年末の暇つぶし開発室用の修正データをコードブロック1個で返してください。最初に「@@ 年末2026」、次に「@@ メモ 短い説明」。各操作は「@@ 置換 ファイルパス」「@@ 検索」「元の文字列」「@@ コード」「新しい文字列」をそれぞれ改行して記載。検索は完全一致1箇所。範囲なら検索の代わりに「@@ 開始」「開始文字列」「@@ 終了」「終了文字列」と記載し両端も置換。ほかの操作は「前に追加」「後に追加」「削除」（コード不要）「新規」（検索不要）、「全体入替」「ファイル削除」（「@@ 版」の次行に元のファイルSHAを記載）。任意で「@@ 確認」の次行に更新後に存在すべき文字列。コードが @@ で始まる行は先頭にバックスラッシュを1個付ける。前後の余分な空行は不要。元コードが足りなければ推測せず必要な範囲を聞いてください。JSON形式 {message,changes:[{op,path,find,code}]} も使用可能。`;
$('instructions').textContent=format;
let review=null;
function resetReview(){review=null;$('review').hidden=true;$('diff').replaceChildren();report('')}
async function inspect(restore,undo=false){if(hasLocal())throw Error('先に未登録のコード編集を修正データに追加するか戻してください');resetReview();const input={base:state.base,...(undo?{undo:true}:restore?{restore}:{source:$('patch').value})};report('最新コードとの照合・構文検証中…');const r=await api('preview',input);if(!restore&&!undo&&input.source!==$('patch').value)throw Error('入力が変わりました。もう一度確認してください');review={input,hash:r.hash,count:r.diff.length};report(r.diff.length+' ファイル ／ 検証済み・未保存');const box=$('diff');box.append(node('h3',r.message));for(const f of r.diff){const block=node('section',undefined,'change');block.append(node('strong',f.path),node('small',(/\.(?:html|cjs|js|mjs|json)$/i.test(f.path)&&f.hunks[0].op!=='delete'?'構文チェック済み（HTMLはインラインJS）':'範囲確認済み')+' ・ 文字列テスト '+f.checks+'件'));for(const h of f.hunks){block.append(node('div',h.line+'行目付近　'+({replace:'置換',remove:'削除',before:'前に追加',after:'後に追加',write:'全体入替',delete:'ファイル削除',create:'新規'})[h.op]));for(const [label,code,style] of [['変更前',h.old,'minus'],['変更後',h.next,'plus']])if(code.length)block.append(node('small',label),node('pre',code,style))}box.append(block)}$('review').hidden=false;$('progress').scrollIntoView({block:'start'})}
$('patch').oninput=resetReview;$('discard').onclick=resetReview;
$('inspect').onclick=()=>task(()=>inspect());$('undo').onclick=()=>task(()=>inspect(null,true));
$('example').onclick=()=>{if($('patch').value&&!confirm('修正データを記入例で上書きしますか？'))return;resetReview();$('patch').value='@@ 年末2026\n@@ メモ 部分修正の例\n@@ 置換 '+(state.selected?.path||'main.js')+'\n@@ 検索\nここに更新前のコード\n@@ コード\nここに更新後のコード'};
$('promptCopy').onclick=()=>task(async()=>{const f=state.selected,s=selection();await copy(format+(f?'\n対象 '+f.path+'\n版 '+f.sha+(s?'\n選択コード:\n'+s:'') :''));status('修正依頼の書式をコピーしました')});
async function startSession(){const r=await api('session');state.csrf=r.csrf;state.canPublish=r.canPublish}
async function commitReviewed(token){
 if(hasLocal())throw Error('未登録の編集を先に処理してください');const r=review;if(!r)throw Error('もう一度確認してください');
 report('GitHubに保存中…');const result=await api('publish',{...r.input,hash:r.hash,confirm:BRANCH,...(token?{token}:{})});
 state.canPublish=result.canPublish;review=null;$('review').hidden=true;
 if(r.input.source===$('patch').value)$('patch').value='';
 const msg='GitHubに保存しました: '+result.sha+'。公開完了は上部のRenderデプロイ状況で確認してください。';
 try{await load()}catch{report(msg+' 一覧は再読み込みしてください。',true);return}report(msg);status(msg);
}
$('publish').onclick=()=>task(async()=>{
 if(hasLocal())throw Error('未登録の編集を先に処理してください');const r=review;if(!r)throw Error('もう一度確認してください');
 if(!state.canPublish){$('publishSummary').textContent=r.count+' ファイルを本番に反映します。';$('publishToken').value='';$('publishDialog').showModal();return}
 if(confirm('本番の '+r.count+' ファイルを公開しますか？'))await commitReviewed();
});
$('cancelPublish').onclick=()=>{$('publishToken').value='';$('publishDialog').close()};
$('publishForm').onsubmit=e=>{e.preventDefault();const token=$('publishToken').value.trim();$('publishToken').value='';$('publishDialog').close();task(()=>commitReviewed(token))};
task(async()=>{status('ファイル一覧を読み込み中…');await startSession();await load();status('')});
