'use strict';
const {execFile}=require('node:child_process'), {promisify}=require('node:util'), fs=require('node:fs/promises'), os=require('node:os'), path=require('node:path');
const exec=promisify(execFile),BRANCH='nenmatsu-2026',REMOTE='https://github.com/yoshisuke1111-svg/stickman-arena-3d.git';
const fail=(status,message)=>Object.assign(new Error(message),{status});
function mirror({remote=REMOTE,syntax,filePath,ttl=15000,pushRemote,deployKey=process.env.STUDIO_DEPLOY_KEY_B64}){
 let dir=null,refreshed=0,loading=null,sha=null,metadata=null;
 const git=async(args,limit=4*1024*1024,extra={})=>{try{return (await exec('git',['--no-pager',...args],{cwd:dir||undefined,timeout:45000,maxBuffer:limit,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',...extra}})).stdout}catch(e){throw fail(502,'Gitの公開コードを取得できません。再読み込みしてください。')}};
 async function refresh(force=false){
  if(loading)return loading;if(!force&&sha&&Date.now()-refreshed<ttl)return sha;
  loading=(async()=>{
   if(!dir){const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'nenmatsu-mirror-'));try{await git(['clone','--bare','--single-branch','--branch',BRANCH,'--depth','100',remote,tmp]);dir=tmp}catch(e){await fs.rm(tmp,{recursive:true,force:true});throw e}}
   else await git(['fetch','--quiet','--no-tags','--depth','100','origin','+refs/heads/'+BRANCH+':refs/heads/'+BRANCH]);
   const next=(await git(['rev-parse','--verify','refs/heads/'+BRANCH])).trim();
   if(!/^[a-f0-9]{40}$/.test(next))throw fail(502,'ゲームの版を取得できません');
   if(sha!==next)metadata=null;sha=next;refreshed=Date.now();return sha;
  })();try{return await loading}finally{loading=null}
 }
 function checkBranch(b){if(b!==BRANCH)throw fail(403,'対象外のブランチ')}
 async function tree(branch){
  checkBranch(branch);const current=await refresh();
  if(metadata?.sha===current)return metadata;
  const files=[],records=(await git(['ls-tree','-r','-l','-z',current])).split('\0').filter(Boolean);
  for(const record of records){const m=record.match(/^(\d+) (\w+) ([0-9a-f]{40})\s+([0-9-]+)\t([\s\S]+)$/);if(!m||m[2]!=='blob')continue;try{filePath(m[5])}catch{continue}files.push({path:m[5],mode:m[1],sha:m[3],size:Number(m[4])})}
  metadata={sha:current,tree:(await git(['rev-parse',current+'^{tree}'])).trim(),files};return metadata;
 }
 async function revision(ref){await refresh();if(ref===BRANCH)return sha;if(typeof ref==='string'&&/^[0-9a-f]{40}$/.test(ref))return ref;throw fail(400,'無効な版')}
 async function read(p,ref){
  filePath(p);const r=await revision(ref);let rows;try{rows=await git(['ls-tree','-l','-z',r,'--',p])}catch{throw fail(404,'版が見つかりません')}
  const m=rows.match(/^(100644) blob ([0-9a-f]{40})\s+(\d+)\t([\s\S]+)\0$/);
  if(!m||m[4]!==p)throw fail(404,'ファイルがありません');
  if(Number(m[3])>1024*1024)throw fail(400,'ファイルは1MBまでです');
  const content=await git(['show',r+':'+p],1024*1024+65536);
  if(content.includes('\0'))throw fail(400,'テキストファイルではありません');
  return {path:p,sha:m[2],content};
 }
 async function history(p,branch=BRANCH){
  filePath(p);checkBranch(branch);const r=await refresh(),out=(await git(['log','-n','50','-z','--format=%H%x00%s%x00%aI',r,'--',p])).split('\0');const result=[];
  for(let i=0;i+2<out.length;i+=3){if(/^[a-f0-9]{40}$/.test(out[i]))result.push({sha:out[i],message:out[i+1],date:out[i+2]})}return result;
 }
 async function gh(url){
  const m=url.match(/^\/commits\/([a-f0-9]{40})$/);if(!m)throw fail(400,'無効な履歴');
  const current=m[1];await revision(current);
  const [parentLine,...message]=(await git(['show','-s','--format=%P%x00%B',current])).split('\0');
  const parents=parentLine.trim().split(/\s+/).filter(Boolean).map(sha=>({sha}));let files=[];
  if(parents.length===1){const rows=(await git(['diff-tree','--no-commit-id','--name-status','-r','-z','--no-renames',parents[0].sha,current])).split('\0');for(let i=0;i+1<rows.length;i+=2)files.push({status:{A:'added',M:'modified',D:'removed'}[rows[i]]||'other',filename:rows[i+1]})}
  return {parents,commit:{message:message.join('\0').trim()},files};
 }
 const plan=require('./edits.cjs').planner({tree,read,filePath,syntax,history,gh});
 let publishing=false;
 const writeEnabled=!!(pushRemote||deployKey);
 const target=pushRemote||'ssh://git@ssh.github.com:443/yoshisuke1111-svg/stickman-arena-3d.git';
 async function withWrite(fn){
  if(!writeEnabled)throw fail(503,'公開用の秘密鍵が設定されていません');
  if(publishing)throw fail(409,'別の公開処理が進行中です');
  publishing=true;let tmp;
  try{
   await refresh(true);tmp=await fs.mkdtemp(path.join(os.tmpdir(),'nenmatsu-write-'));
   const env={GIT_INDEX_FILE:path.join(tmp,'index'),GIT_AUTHOR_NAME:'Nenmatsu Studio',GIT_AUTHOR_EMAIL:'nenmatsu-studio@users.noreply.github.com',GIT_COMMITTER_NAME:'Nenmatsu Studio',GIT_COMMITTER_EMAIL:'nenmatsu-studio@users.noreply.github.com'};
   if(!pushRemote){
    const key=path.join(tmp,'key'),hosts=path.join(tmp,'known_hosts');
    await fs.writeFile(key,Buffer.from(deployKey,'base64'),{mode:0o600});
    await fs.writeFile(hosts,'[ssh.github.com]:443 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n',{mode:0o600});
    env.GIT_SSH_COMMAND='ssh -F /dev/null -i '+key+' -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile='+hosts+' -o GlobalKnownHostsFile=/dev/null -o HostKeyAlgorithms=ssh-ed25519 -o ConnectTimeout=10';
   }
   return await fn(tmp,env);
  }finally{if(tmp)await fs.rm(tmp,{recursive:true,force:true});publishing=false}
 }
 async function checkWrite(branch){
  checkBranch(branch);
  return withWrite(async(tmp,env)=>{try{await git(['push','--dry-run',target,sha+':refs/heads/'+BRANCH],65536,env);return {ok:true}}catch{throw fail(502,'GitHubへのSSH書き込み接続が確認できません。公開鍵・書き込み権限・接続を確認してください')}});
 }
 async function publish(branch,input,hash){
  checkBranch(branch);
  return withWrite(async(tmp,env)=>{
   const {current,entries,preview}=await plan(branch,input);
   if(!hash||hash!==preview.hash||input.confirm!==branch)throw fail(409,'最新の変更内容を再確認してください');
   const run=(a)=>git(a,4*1024*1024,env);
   await run(['read-tree',current.sha]);
   for(const entry of entries){
    filePath(entry.path);
    if(entry.sha===null)await run(['update-index','--force-remove','--',entry.path]);
    else{
     const f=path.join(tmp,'blob');await fs.writeFile(f,entry.content);
     const h=(await run(['hash-object','-w',f])).trim();
     await run(['update-index','--add','--cacheinfo','100644,'+h+','+entry.path]);
    }
   }
   const t=(await run(['write-tree'])).trim();
   const commit=(await run(['commit-tree',t,'-p',current.sha,'-m','年末開発室 · '+preview.message])).trim();
   try{await run(['push',target,commit+':refs/heads/'+BRANCH])}catch{throw fail(409,'公開できませんでした。GitHubの鍵または最新の版を確認してください')}
   refreshed=0;metadata=null;return {sha:commit};
  });
 }
 return {tree,read,history,plan,publish,checkWrite,writeEnabled,clear(){refreshed=0;metadata=null},async close(){if(dir)await fs.rm(dir,{recursive:true,force:true});dir=null;sha=null}};
}
module.exports={mirror};
