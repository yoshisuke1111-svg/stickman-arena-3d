'use strict';
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), {spawnSync}=require('node:child_process');
const REPO='yoshisuke1111-svg/stickman-arena-3d', LIVE='nenmatsu-2026';
const MAX=4*1024*1024, sessions=new Map(), failures=new Map();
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
function github(token,fetcher=fetch){return async (url,method='GET',data)=>{const r=await fetcher('https://api.github.com/repos/'+REPO+url,{method,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'nenmatsu-developer-studio','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw err(r.status===404?404:r.status===409||r.status===422?409:502,'GitHubの処理に失敗しました（'+r.status+'）');return r.json();};}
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
function app(options={}){
 const password=options.password??process.env.STUDIO_PASSWORD,token=options.token??process.env.GITHUB_TOKEN,ready=!!(password&&password.length>=12&&token),configured=options.svc??service(github(token||'')),direct=!password&&!token;
 const staticFiles={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
 function send(res,status,data,type='application/json; charset=utf-8'){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});res.end(typeof data==='string'?data:JSON.stringify(data))}
 async function body(req){let a=[],n=0;for await(const b of req){n+=b.length;if(n>MAX)throw err(413,'送信サイズが大きすぎます');a.push(b)}try{return JSON.parse(Buffer.concat(a).toString('utf8'))}catch{throw err(400,'無効な入力')}}
 return http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),p=u.pathname,method=req.method;const sid=(req.headers.cookie||'').match(/(?:^|;\s*)studio=([a-f0-9]{64})(?:;|$)/)?.[1];const session=sessions.get(sid);const valid=session&&session.expires>Date.now();
 if(method==='GET'&&p==='/healthz')return send(res,200,{ok:true});
 if(method==='GET'&&Object.hasOwn(staticFiles,p))return send(res,200,fs.readFileSync(path.join(__dirname,staticFiles[p]),'utf8'),p==='/'?'text/html; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8');
 if(method==='GET'&&p==='/api/session')return send(res,200,{ready:ready||direct,direct,authenticated:!!valid,csrf:valid?session.csrf:null});
 if(method==='POST'&&p==='/api/login'){
 if(!ready&&!direct)throw err(503,'Renderで認証情報を設定してください');
 if(req.headers['sec-fetch-site']&& !['same-origin','none'].includes(req.headers['sec-fetch-site']))throw err(403,'不正なリクエスト');
 const ip=req.socket.remoteAddress,now=Date.now(),f=failures.get(ip)||{n:0,until:0};if(f.until>now&&f.n>=8)throw err(429,'時間をおいて再試行してください');
 if(failures.size>1000){for(const [k,v] of failures)if(v.until<now)failures.delete(k);if(failures.size>1000)throw err(429,'時間をおいて再試行してください')}
 const b=await body(req);if(!b||typeof b!=='object')throw err(400,'無効な入力');
 let personal;
 if(direct&&typeof b.password==='string'&&/^github_pat_[A-Za-z0-9_]{30,250}$/.test(b.password)){
  const r=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+b.password,'User-Agent':'nenmatsu-developer-studio'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(r.ok&&(await r.json()).id===349699510){
   personal=service(github(b.password));
   try{await personal.head(LIVE)}catch{throw err(403,'専用トークンの対象リポジトリと権限を確認してください')}
  }
 }
 if(direct?!personal:typeof b.password!=='string'||!safeEqual(b.password,password)){failures.set(ip,{n:f.until>now?f.n+1:1,until:now+600000});throw err(401,direct?'所有者の専用トークンを確認してください':'パスワードが違います')}
 failures.delete(ip);for(const [k,v] of sessions)if(v.expires<now)sessions.delete(k);if(sid)sessions.delete(sid);
 const id=crypto.randomBytes(32).toString('hex'),csrf=crypto.randomBytes(32).toString('hex');const lifetime=direct?3600000:8*3600000;
 if(sessions.size>=32)throw err(429,'ログイン中の端末数が多すぎます');sessions.set(id,{csrf,personal,expires:now+lifetime});
 setTimeout(()=>sessions.delete(id),lifetime).unref();
 res.setHeader('Set-Cookie','studio='+id+'; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age='+lifetime/1000);return send(res,200,{csrf});
 }
 const svc=session?.personal||configured;
 if(!valid||(!ready&&!session.personal))throw err(401,'ログインしてください');
 if(method==='POST'&&!safeEqual(req.headers['x-studio-csrf']||'',session.csrf))throw err(403,'セッションを再読み込みしてください');
 const branch=LIVE;
 if(method==='GET'&&p==='/api/files'){const t=await svc.tree(branch);return send(res,200,{...t,files:t.files.filter(f=>f.mode==='100644'&&f.size<=1024*1024)})}
 if(method==='GET'&&p==='/api/file'){const t=await svc.tree(branch),p=filePath(u.searchParams.get('path'));if(!t.files.some(f=>f.path===p&&f.mode==='100644'&&f.size<=1024*1024))throw err(404,'編集対象ファイルが見つかりません');return send(res,200,{...await svc.read(p,t.sha),base:t.sha})}
 if(method==='GET'&&p==='/api/history')return send(res,200,await svc.history(u.searchParams.get('path'),branch));
 if(method==='POST'&&p==='/api/preview'){
  session.review=null;
  const data=await body(req),{preview}=await svc.plan(branch,data);
  session.review={hash:preview.hash,expires:Date.now()+900000};
  return send(res,200,preview);
 }
 if(method==='POST'&&p==='/api/publish'){
  const data=await body(req),review=session.review;
  if(!review||review.expires<Date.now()||review.hash!==data.hash)throw err(409,'変更内容を再確認してください');
  session.review=null;
  return send(res,200,await svc.publish(branch,data,review.hash));
 }
 if(method==='POST'&&p==='/api/logout'){sessions.delete(sid);res.setHeader('Set-Cookie','studio=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0');return send(res,200,{ok:true})}
 throw err(404,'ページがありません');
 }catch(e){send(res,e.status||500,{error:e.status?e.message:'サーバーでエラーが発生しました'})}});
}
if(require.main===module)app().listen(Number(process.env.PORT)||10000,'0.0.0.0');
module.exports={app,service,syntax,filePath};

