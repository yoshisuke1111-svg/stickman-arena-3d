'use strict';
const {execFile}=require('node:child_process'), {promisify}=require('node:util'), fs=require('node:fs/promises'), os=require('node:os'), path=require('node:path');
const exec=promisify(execFile),BRANCH='nenmatsu-2026',REMOTE='https://github.com/yoshisuke1111-svg/stickman-arena-3d.git';
const fail=(status,message)=>Object.assign(new Error(message),{status});
function mirror({remote=REMOTE,syntax,filePath,ttl=15000}){
 let dir=null,refreshed=0,loading=null,sha=null,metadata=null;
 const git=async(args,limit=4*1024*1024)=>{try{return (await exec('git',['--no-pager',...args],{cwd:dir||undefined,timeout:45000,maxBuffer:limit,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1'}})).stdout}catch(e){throw fail(502,'Gitの公開コードを取得できません。再読み込みしてください。')}};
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
 return {tree,read,history,plan,clear(){refreshed=0;metadata=null},async close(){if(dir)await fs.rm(dir,{recursive:true,force:true});dir=null;sha=null}};
}
module.exports={mirror};
