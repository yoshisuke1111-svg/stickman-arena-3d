'use strict';
const assert=require('node:assert/strict'),{service,syntax,app,filePath}=require('./server.cjs'),{apply,parse}=require('./edits.cjs');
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
 const realFetch=global.fetch,guest=app({password:'',token:''});
 await new Promise(r=>guest.listen(0,'127.0.0.1',r));
 try{let owner=1;const local='http://127.0.0.1:'+guest.address().port;global.fetch=async url=>({ok:true,json:async()=>url.endsWith('/user')?{id:owner}:{object:{sha:head}}});
 const auth=()=>realFetch(local+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'github_pat_'+'x'.repeat(48)})});assert.equal((await auth()).status,401);owner=349699510;const login=await auth();assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];assert.match(login.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Secure/);const info=await(await realFetch(local+'/api/session',{headers:{cookie}})).json();assert(info.authenticated&&info.direct);assert(!JSON.stringify(info).includes('github_pat_'));assert.equal((await realFetch(local+'/api/publish',{method:'POST',headers:{cookie}})).status,403);
 }finally{global.fetch=realFetch;guest.close()}
 const server=app({password:'local-test-only-password',token:'dummy',svc});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 try{assert.equal((await fetch(base+'/healthz')).status,200);assert.equal((await fetch(base+'/')).status,200);assert.equal((await fetch(base+'/api/files')).status,401);
 const login=await fetch(base+'/api/login',{method:'POST',body:JSON.stringify({password:'local-test-only-password'})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0],{csrf}=await login.json(),headers={cookie,'x-studio-csrf':csrf,'Content-Type':'application/json'};
 const files=await(await fetch(base+'/api/files?branch=main',{headers})).json();assert.equal(files.sha,head);const read=await(await fetch(base+'/api/file?path=main.js',{headers})).json();assert.equal(read.base,head);
 const data={base:head,source:'@@ 年末2026\n@@ 置換 main.js\n@@ 検索\nvalue=3\n@@ コード\nvalue=4'};
 assert.equal((await fetch(base+'/api/preview',{method:'POST',headers:{cookie},body:JSON.stringify(data)})).status,403);
 const preview=await fetch(base+'/api/preview',{method:'POST',headers,body:JSON.stringify(data)});assert.equal(preview.status,200);const {hash}=await preview.json();
 const publish=await fetch(base+'/api/publish',{method:'POST',headers,body:JSON.stringify({...data,hash,confirm:branch})});assert.equal(publish.status,200);assert.equal((await svc.read(p,head)).content,'export const value=4;');
 assert.equal((await fetch(base+'/api/publish',{method:'POST',headers,body:JSON.stringify({...data,hash,confirm:branch})})).status,409);
 assert.equal((await fetch(base+'/api/logout',{method:'POST',headers,body:'{}'})).status,200);assert.equal((await fetch(base+'/api/files',{headers})).status,401);
 }finally{server.close()}
 console.log('PASS: owner authentication, CSRF, secure cookie, unauthorized access, HTTP preview/publish, replay protection, logout');
})().catch(e=>{console.error(e);process.exitCode=1});

