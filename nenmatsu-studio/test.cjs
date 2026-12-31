'use strict';
const assert=require('node:assert/strict'),{service,syntax,app,filePath,verifyOwner,cachedGithub,cookieCipher}=require('./server.cjs'),{apply,parse}=require('./edits.cjs');
const branch='nenmatsu-2026',p='main.js',q='effects.mjs',first='a'.repeat(40);let head=first,n=0,writes=0;
const trees=new Map([['t0',{[p]:'export const value=1;'}]]), commits=new Map([[head,{tree:'t0',parents:[],message:'initial'}]]);
const sha=(s)=>require('node:crypto').createHash('sha1').update(s).digest('hex');
function snapshot(rev){const c=commits.get(rev===branch?head:rev);return c&&trees.get(c.tree)}
async function mock(url,method='GET',data){
 if(url==='/git/ref/heads/'+branch)return {object:{sha:head}};
 if(url.startsWith('/git/commits/')&&method==='GET')return {tree:{sha:commits.get(url.split('/').pop()).tree}};
 if(url.startsWith('/git/trees/')&&method==='GET'){const t=trees.get(url.split('/').pop().split('?')[0]);return {tree:Object.keys(t).map(path=>({type:'blob',path,sha:sha(t[path]),size:Buffer.byteLength(t[path]),mode:'100644'}))}}
 if(url.startsWith('/contents/')){const [path,ref]=url.slice(10).split('?ref='),s=snapshot(ref)?.[decodeURIComponent(path)];if(s===undefined)throw Object.assign(Error('missing'),{status:404});return{type:'file',encoding:'base64',size:Buffer.byteLength(s),sha:sha(s),content:Buffer.from(s).toString('base64')}}
 if(url.startsWith('/commits?'))return [...commits.keys()].reverse().map(sha=>({sha,commit:{message:commits.get(sha).message,author:{date:'2026-12-31'}}}));
 if(method==='GET'&&url.startsWith('/commits/')){const rev=url.split('/').pop(),c=commits.get(rev),prev=snapshot(c.parents[0]),now=snapshot(rev);return {parents:c.parents.map(sha=>({sha})),commit:{message:c.message},files:[...new Set([...Object.keys(prev||{}),...Object.keys(now)])].filter(p=>prev?.[p]!==now[p]).map(p=>({filename:p,status:prev?.[p]===undefined?'added':now[p]===undefined?'removed':'modified'}))}}
 if(method==='POST'&&url==='/git/trees'){const t={...trees.get(data.base_tree)};for(const e of data.tree)e.sha===null?delete t[e.path]:t[e.path]=e.content;const id='t'+(++n);trees.set(id,t);return{sha:id}}
 if(method==='POST'&&url==='/git/commits'){const rev=n.toString(16).padStart(40,'0');commits.set(rev,{tree:data.tree,parents:data.parents,message:data.message});return{sha:rev}}
 if(method==='PATCH'&&url==='/git/refs/heads/'+branch){assert.equal(data.force,false);assert.deepEqual(commits.get(data.sha).parents,[head]);head=data.sha;writes++;return {}}
 throw Error('unexpected '+method+' '+url);
}
(async()=>{
 const svc=service(mock);
 const good='@@ 年末2026\n@@ メモ テスト\n@@ 置換 main.js\n@@ 検索\nvalue=1\n@@ コード\nvalue=3\n@@ 確認\nvalue=3\n@@ 新規 effects.mjs\n@@ コード\nexport const flag=true;';
 assert.throws(()=>syntax(p,'export const =;'),/構文/);assert.throws(()=>syntax('x.json','{'),/構文/);assert.throws(()=>syntax('x.html','<script>const =;</script>'),/構文/);
 assert.throws(()=>filePath('../x.js'));assert.throws(()=>filePath('.github/x.js'));assert.throws(()=>filePath('dist/main.js'));await assert.rejects(svc.tree('main'));
 assert.equal(parse(good).changes.length,2);
 const input={base:head,source:good,confirm:branch},plan=await svc.plan(branch,input);
 assert.equal(plan.entries.length,2);assert.equal(plan.entries[0].content,'export const value=3;');
 for(const bad of [good.replace('value=1','missing'),good.replace('value=1','e'),good.replace('value=3','value='),good.replace('main.js','../a.js'),good.replace('export const flag=true;','export const =;'),good.replace('@@ 確認\nvalue=3','@@ 確認\nmissing')])await assert.rejects(svc.plan(branch,{base:head,source:bad}));
 assert.equal(writes,0);await assert.rejects(svc.publish(branch,{...input,source:good.replaceAll('value=3','value=5')},plan.preview.hash));await assert.rejects(svc.publish(branch,{...input,confirm:'main'},plan.preview.hash));
 await svc.publish(branch,input,plan.preview.hash);assert.equal((await svc.read(p,head)).content,'export const value=3;');assert.equal((await svc.tree(branch)).files.length,2);assert.equal(writes,1);
 await assert.rejects(svc.publish(branch,input,plan.preview.hash));
 const undo={base:head,undo:true,confirm:branch},undoPlan=await svc.plan(branch,undo);assert.equal(undoPlan.entries[1].sha,null);
 await svc.publish(branch,undo,undoPlan.preview.hash);assert.equal((await svc.read(p,head)).content,'export const value=1;');assert.equal((await svc.tree(branch)).files.length,1);
 const back={base:head,restore:{path:p,revision:'1'.padStart(40,'0')},confirm:branch};const backPlan=await svc.plan(branch,back);await svc.publish(branch,back,backPlan.preview.hash);assert.equal((await svc.read(p,head)).content,'export const value=3;');
 assert.throws(()=>apply('aaa',{op:'replace',find:'aa',code:'b'},'sha'),/複数/);assert.equal(apply('X<one>Y',{op:'replace',from:'<',to:'>',code:'$1'},'sha').updated,'X$1Y');
 console.log('PASS: partial range, batch, syntax, duplicate/missing matches, stale head, branch gate, verified publish, undo, history restore');
 const realFetch=global.fetch;let owner=1;
 try{global.fetch=async url=>({ok:true,json:async()=>url.endsWith('/user')?{id:owner}:{object:{sha:head}}});
  const token='github_pat_'+'x'.repeat(48);await assert.rejects(verifyOwner(token));owner=349699510;assert(await verifyOwner(token));
 }finally{global.fetch=realFetch}
 let calls=0;const cache=cachedGithub(async()=>{calls++;return {data:'ok'}});await cache.get('/git/ref/x');await cache.get('/git/ref/x');assert.equal(calls,1);cache.clear();await cache.get('/git/ref/x');assert.equal(calls,2);await assert.rejects(cache.get('/git/ref/x','PATCH'));
 const key='1'.repeat(64),sealed=cookieCipher(key).seal('owner-test');assert.equal(cookieCipher(key).open(sealed),'owner-test');assert.equal(cookieCipher('2'.repeat(64)).open(sealed),null);assert(!sealed.includes('owner-test'));
 const accessKey='3'.repeat(64);
 const server=app({cookieKey:key,publicSvc:svc,writer:svc,accessKey});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 try{assert.equal((await fetch(base+'/healthz')).status,200);assert.equal((await fetch(base+'/')).status,200);assert.equal((await fetch(base+'/api/files')).status,200);
 const session=await fetch(base+'/api/session');assert.equal(session.status,200);const cookie=session.headers.get('set-cookie').split(';')[0],info=await session.json(),{csrf}=info,headers={cookie,'x-studio-csrf':csrf,'Content-Type':'application/json'};assert(!info.canPublish);assert.match(session.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Secure/);
 const files=await(await fetch(base+'/api/files?branch=main')).json();assert.equal(files.sha,head);const read=await(await fetch(base+'/api/file?path=main.js')).json();assert.equal(read.base,head);
 const data={base:head,source:'@@ 年末2026\n@@ 置換 main.js\n@@ 検索\nvalue=3\n@@ コード\nvalue=4'};
 assert.equal((await fetch(base+'/api/preview',{method:'POST',headers:{cookie},body:JSON.stringify(data)})).status,403);
 const preview=await fetch(base+'/api/preview',{method:'POST',headers,body:JSON.stringify(data)});assert.equal(preview.status,200);const {hash}=await preview.json();const oldWrites=writes;
 const publish=()=>fetch(base+'/api/publish',{method:'POST',headers,body:JSON.stringify({...data,hash,confirm:branch})});
 const access=key=>fetch(base+'/api/access',{method:'POST',headers,body:JSON.stringify({key})});
 assert.equal((await publish()).status,401);assert.equal((await access('wrong')).status,401);assert.equal(writes,oldWrites);
 const authorized=await access(accessKey);assert.equal(authorized.status,200);
 const result=await publish();assert.equal(result.status,200);assert((await result.json()).canPublish);assert.equal((await svc.read(p,head)).content,'export const value=4;');assert.equal(writes,oldWrites+1);
 assert.equal((await publish()).status,409);assert((await(await fetch(base+'/api/session',{headers:{cookie}})).json()).canPublish);
 const saved=authorized.headers.get('set-cookie').split(';')[0];assert.match(authorized.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict; Max-Age=2592000/);assert(!saved.includes(accessKey));
 const remembered=await fetch(base+'/api/session',{headers:{cookie:saved}}),rememberInfo=await remembered.json();
 assert(rememberInfo.canPublish&&rememberInfo.persistent);
 const rememberedCookie=remembered.headers.get('set-cookie').split(';')[0],rememberHeaders={cookie:saved+'; '+rememberedCookie,'x-studio-csrf':rememberInfo.csrf,'Content-Type':'application/json'};
 const next={base:head,source:'@@ 年末2026\n@@ 置換 main.js\n@@ 検索\nvalue=4\n@@ コード\nvalue=5'};
 const nextPreview=await fetch(base+'/api/preview',{method:'POST',headers:rememberHeaders,body:JSON.stringify(next)});assert.equal(nextPreview.status,200);const nextHash=(await nextPreview.json()).hash;
 const nextPublish=await fetch(base+'/api/publish',{method:'POST',headers:rememberHeaders,body:JSON.stringify({...next,hash:nextHash,confirm:branch})});assert.equal(nextPublish.status,200);assert.equal((await svc.read(p,head)).content,'export const value=5;');
 const tampered=saved.slice(0,-2)+(saved.endsWith('aa')?'ZZ':'aa');const tamperedSession=await(await fetch(base+'/api/session',{headers:{cookie:tampered}})).json();assert(!tamperedSession.canPublish);
 console.log('PASS: encrypted device credential survives new session; tampered cookie rejected');
 const newGuest=await(await fetch(base+'/api/session')).json();assert(!newGuest.canPublish);assert.equal((await fetch(base+'/api/publish',{method:'POST',body:'{}'})).status,403);
 }finally{server.close()}
 console.log('PASS: anonymous editor, preview without credentials, owner-only publish, CSRF, cache, replay protection');
 await require('./mirror-test.cjs');
})().catch(e=>{console.error(e);process.exitCode=1});
