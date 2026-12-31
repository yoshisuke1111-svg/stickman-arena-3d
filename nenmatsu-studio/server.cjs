'use strict';
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), {spawnSync}=require('node:child_process');
const REPO='yoshisuke1111-svg/stickman-arena-3d', LIVE='nenmatsu-2026';
const MAX=4*1024*1024;
const err=(status,message)=>Object.assign(new Error(message),{status});
function filePath(p){
 if(typeof p!=='string'||!p.length||p.length>220||p.split('/').some(s=>!s||s==='.'||s==='..'||s.startsWith('.')||!/^[-\p{L}\p{N}_. ]+$/u.test(s))||/^(?:node_modules|dist|developer-studio|nenmatsu-studio)\//i.test(p))throw err(400,'無効・対象外のファイル名');
 if(!/\.(?:js|mjs|cjs|html|css|json|md|txt|tsv)$/i.test(p))throw err(400,'対応していないファイル形式');
 return p;
}
function syntax(p,s,live=false){
 filePath(p);if(typeof s!=='string'||Buffer.byteLength(s)>1024*1024||s.includes('\0'))throw err(400,'コードはUTF-8テキスト1MBまでです');
 function js(code,module){const r=spawnSync(process.execPath,['--check','--input-type='+ (module?'module':'commonjs')],{input:code,encoding:'utf8',env:{},timeout:5000,maxBuffer:65536});if(r.status!==0)throw err(400,p+'：JavaScript構文エラー\n'+(r.stderr||'検証失敗').slice(0,1400));}
 if(/\.json$/i.test(p)){try{JSON.parse(s)}catch(e){throw err(400,p+'：JSON構文エラー '+e.message)}}
 if(/\.mjs$/i.test(p))js(s,true);
 if(/\.js$/i.test(p)){try{js(s,true)}catch(e){js(s,false)}}
 if(/\.cjs$/i.test(p))js(s,false);
 if(/\.html$/i.test(p)){
 if((s.match(/<script\b/gi)||[]).length!==(s.match(/<\/script\s*>/gi)||[]).length)throw err(400,'scriptタグの対応が不正です');
 for(const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){const a=m[1],t=a.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase();if(!/\bsrc\s*=/i.test(a)&&(!t||['module','text/javascript','application/javascript'].includes(t)))js(m[2],t==='module');}}
}
const enc=p=>p.split('/').map(encodeURIComponent).join('/');
function github(token,fetcher=fetch){return async (url,method='GET',data)=>{const r=await fetcher('https://api.github.com/repos/'+REPO+url,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'nenmatsu-developer-studio','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw err(r.status===401?401:r.status===404?404:r.status===409||r.status===422?409:r.status===429||r.headers?.get('x-ratelimit-remaining')==='0'?429:502,r.status===429||r.headers?.get('x-ratelimit-remaining')==='0'?'GitHubの読み取り制限です。少し待って再読み込みしてください':'GitHubの処理に失敗しました（'+r.status+'）');return r.json();};}
function service(gh){
 async function head(branch){if(branch!==LIVE)throw err(403,'年末専用ブランチのみ利用できます');return (await gh('/git/ref/heads/'+branch)).object.sha}
 async function tree(branch){const sha=await head(branch),c=await gh('/git/commits/'+sha),t=await gh('/git/trees/'+c.tree.sha+'?recursive=1');if(t.truncated)throw err(502,'ファイル一覧が大きすぎます');return {sha,tree:c.tree.sha,files:t.tree.filter(x=>x.type==='blob'&&(()=>{try{filePath(x.path);return true}catch{return false}})()).map(x=>({path:x.path,sha:x.sha,size:x.size,mode:x.mode}))}}
 async function read(p,ref){filePath(p);const r=await gh('/contents/'+enc(p)+'?ref='+encodeURIComponent(ref));if(r.type!=='file'||r.encoding!=='base64'||r.size>1024*1024)throw err(400,'読み込み非対応');return {path:p,sha:r.sha,content:Buffer.from(r.content,'base64').toString('utf8')}}
 async function history(p,branch=LIVE){filePath(p);const r=await gh('/commits?sha='+branch+'&path='+encodeURIComponent(p)+'&per_page=50');return r.map(c=>({sha:c.sha,message:c.commit.message,date:c.commit.author.date}))}
 const plan=require('./edits.cjs').planner({tree,read,filePath,syntax,history,gh});
 async function publish(branch,input,hash){
  const {current,entries,preview}=await plan(branch,input);
  if(!hash||hash!==preview.hash||input.confirm!==branch)throw err(409,'もう一度、変更内容を確認してください');
  const t=await gh('/git/trees','POST',{base_tree:current.tree,tree:entries});
  const c=await gh('/git/commits','POST',{message:'年末開発室 · '+preview.message,tree:t.sha,parents:[current.sha]});
  await gh('/git/refs/heads/'+branch,'PATCH',{sha:c.sha,force:false});
  return {sha:c.sha};
 }
 return {head,tree,read,history,plan,publish};
}
function safeEqual(a,b){const h=x=>crypto.createHash('sha256').update(String(x)).digest();return crypto.timingSafeEqual(h(a),h(b))}
// Anonymous guests can work on the public repository; only the verified owner can publish.
function cachedGithub(gh){
 const cache=new Map(),pending=new Map();let bytes=0,generation=0;
 function clear(){cache.clear();pending.clear();bytes=0;generation++}
 async function get(url,method='GET',data){
  if(method!=='GET')throw err(403,'公開読み取り専用');
  const now=Date.now(),old=cache.get(url);if(old&&old.until>now)return old.value;
  if(pending.has(url))return pending.get(url);
  if(pending.size>=16)throw err(429,'読み取りが混み合っています');
  const version=generation;
  const req=(async()=>{const value=await gh(url);if(version!==generation)return value;
   const size=Buffer.byteLength(JSON.stringify(value));
   if(size<=2*1024*1024){
    if(cache.has(url)){bytes-=cache.get(url).size;cache.delete(url)}
    while(cache.size>=64||bytes+size>12*1024*1024){const k=cache.keys().next().value;if(!k)break;bytes-=cache.get(k).size;cache.delete(k)}
    const ttl=url.startsWith('/git/ref/')?8000:url.startsWith('/commits?')?45000:300000;
    cache.set(url,{value,size,until:Date.now()+ttl});bytes+=size;
   }
   return value;
  })();pending.set(url,req);try{return await req}finally{if(pending.get(url)===req)pending.delete(url)}
 }
 return {get,clear};
}
async function verifyOwner(token){
 if(typeof token!=='string'||!/^github_pat_[A-Za-z0-9_]{30,250}$/.test(token))throw err(401,'公開には所有者のGitHub専用トークンが必要です');
 const r=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+token,'User-Agent':'nenmatsu-developer-studio'},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok||(await r.json()).id!==349699510)throw err(401,'GitHub専用トークンを確認してください');
 const svc=service(github(token));
 try{await svc.head(LIVE)}catch{throw err(403,'専用トークンの対象リポジトリと権限を確認してください')}
 return svc;
}
const OWNER_COOKIE='__Host-nenmatsu_publish',OWNER_DAYS=30,OWNER_SECONDS=OWNER_DAYS*86400;
function cookieCipher(keyHex){
 const key=typeof keyHex==='string'&&/^[a-f0-9]{64}$/i.test(keyHex)?Buffer.from(keyHex,'hex'):null;
 const aad=Buffer.from('nenmatsu-2026-studio-owner-v1');
 return {
  enabled:!!key,
  seal(token){if(!key)return null;const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);
   const content=Buffer.concat([cipher.update(JSON.stringify({token,expires:Date.now()+OWNER_SECONDS*1000}),'utf8'),cipher.final()]);
   return Buffer.concat([iv,cipher.getAuthTag(),content]).toString('base64url')},
  open(value){if(!key||typeof value!=='string'||!value.match(/^[A-Za-z0-9_-]{30,1000}$/))return null;try{const data=Buffer.from(value,'base64url');const dec=crypto.createDecipheriv('aes-256-gcm',key,data.subarray(0,12));dec.setAAD(aad);dec.setAuthTag(data.subarray(12,28));const v=JSON.parse(Buffer.concat([dec.update(data.subarray(28)),dec.final()]).toString('utf8'));if(typeof v.token==='string'&&v.token.length<=256&&v.expires>Date.now())return v.token}catch{}return null}
 };
}
function ownerCookie(req){return (req.headers.cookie||'').match(/(?:^|;\s*)__Host-nenmatsu_publish=([A-Za-z0-9_-]+)(?:;|$)/)?.[1]}
function app(options={}){
 const cache=require('./git-mirror.cjs').mirror({syntax,filePath}),publicSvc=options.publicSvc??cache,writer=options.writer??cache;
 const accessKey=options.accessKey??process.env.STUDIO_ACCESS_KEY,allowed=typeof accessKey==='string'&&/^[a-f0-9]{64}$/.test(accessKey)&&writer.writeEnabled!==false;
 const cipher=cookieCipher(options.cookieKey??process.env.STUDIO_COOKIE_KEY),sessions=new Map(),staticFiles={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
 const newId=()=>crypto.randomBytes(32).toString('hex'),lifetime=3600000;
 function send(res,status,data,type='application/json; charset=utf-8'){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});res.end(typeof data==='string'?data:JSON.stringify(data))}
 async function body(req){let a=[],n=0;for await(const b of req){n+=b.length;if(n>MAX)throw err(413,'送信サイズが大きすぎます');a.push(b)}try{const v=JSON.parse(Buffer.concat(a).toString('utf8'));if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v}catch{throw err(400,'無効な入力')}}
 function guest(req,res){
  const now=Date.now();for(const [k,v] of sessions)if(v.expires<now)sessions.delete(k);
  if(sessions.size>=128){const k=[...sessions].find(([,v])=>!v.owner)?.[0];if(k)sessions.delete(k);else throw err(429,'利用が混み合っています')}
  const id=newId(),session={csrf:newId(),expires:now+lifetime,review:null,attempts:0,lastPreview:0,owner:false};
  const remembered=cipher.open(ownerCookie(req));session.owner=!!(allowed&&remembered&&safeEqual(remembered,accessKey));
  sessions.set(id,session);setTimeout(()=>sessions.delete(id),lifetime).unref();
  res.setHeader('Set-Cookie','studio='+id+'; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age='+lifetime/1000);return session;
 }
 return http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://localhost'),p=u.pathname,method=req.method;const sid=(req.headers.cookie||'').match(/(?:^|;\s*)studio=([a-f0-9]{64})(?:;|$)/)?.[1];
  let session=sessions.get(sid);if(session?.expires<=Date.now()){sessions.delete(sid);session=undefined}
  if(method==='GET'&&p==='/healthz')return send(res,200,{ok:true});
  if(method==='GET'&&Object.hasOwn(staticFiles,p))return send(res,200,fs.readFileSync(path.join(__dirname,staticFiles[p]),'utf8'),p==='/'?'text/html; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8');
  if(method==='GET'&&p==='/api/session'){session=session||guest(req,res);return send(res,200,{csrf:session.csrf,canPublish:session.owner,persistent:cipher.enabled})}
  const svc=publicSvc,branch=LIVE;
  if(method==='GET'&&p==='/api/files'){const t=await svc.tree(branch);return send(res,200,{...t,files:t.files.filter(f=>f.mode==='100644'&&f.size<=1024*1024)})}
  if(method==='GET'&&p==='/api/file'){const t=await svc.tree(branch),p=filePath(u.searchParams.get('path'));if(!t.files.some(f=>f.path===p&&f.mode==='100644'&&f.size<=1024*1024))throw err(404,'編集対象ファイルが見つかりません');return send(res,200,{...await svc.read(p,t.sha),base:t.sha})}
  if(method==='GET'&&p==='/api/history')return send(res,200,await svc.history(u.searchParams.get('path'),branch));
  if(method==='POST'&&(!session||!safeEqual(req.headers['x-studio-csrf']||'',session.csrf)||req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site'])))throw err(403,'セッションを再読み込みしてください');
  if(method==='POST'&&p==='/api/preview'){
   if(session.previewBusy||Date.now()-session.lastPreview<500)throw err(429,'検証中です。再度確認してください');
   session.previewBusy=true;session.lastPreview=Date.now();session.review=null;
   try{const data=await body(req),{preview}=await svc.plan(branch,data);
    session.review={hash:preview.hash,expires:Date.now()+900000};return send(res,200,preview);
   }finally{session.previewBusy=false}
  }
  if(method==='POST'&&p==='/api/access'){
   if(!allowed)throw err(503,'公開機能の準備中です');
   if(session.attempts++>=8)throw err(429,'ページを開き直してください');
   const data=await body(req);
   if(typeof data.key!=='string'||!safeEqual(data.key,accessKey))throw err(401,'専用URLが無効です');
   session.owner=true;session.attempts=0;
   if(cipher.enabled)res.setHeader('Set-Cookie',OWNER_COOKIE+'='+cipher.seal(accessKey)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+OWNER_SECONDS);
   return send(res,200,{canPublish:true});
  }
  if(method==='POST'&&p==='/api/check-publish'){
   if(!session.owner)throw err(401,'専用URLから開いてください');
   return send(res,200,await writer.checkWrite(branch));
  }
  if(method==='POST'&&p==='/api/publish'){
   if(!session.owner)throw err(401,'専用URLから開いてください');
   const data=await body(req),review=session.review;
   if(!review||review.expires<Date.now()||review.hash!==data.hash)throw err(409,'変更内容を再確認してください');
   if(session.publishing)throw err(409,'公開中です');
   session.publishing=true;
   try{
    session.review=null;const result=await writer.publish(branch,data,review.hash);
    cache.clear();return send(res,200,{...result,canPublish:true});
   }finally{session.publishing=false}
  }
  throw err(404,'ページがありません');
 }catch(e){send(res,e.status||500,{error:e.status?e.message:'サーバーでエラーが発生しました'})}});
}
if(require.main===module)app().listen(Number(process.env.PORT)||10000,'0.0.0.0');
module.exports={app,service,syntax,filePath,verifyOwner,cachedGithub,cookieCipher};
