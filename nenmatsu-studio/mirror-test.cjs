const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const root=__dirname;
const {mirror}=require(root+'/git-mirror.cjs'),{syntax,filePath}=require(root+'/server.cjs');
module.exports=(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'game-mirror-test-')),git=(...a)=>execFileSync('git',a,{cwd:dir,encoding:'utf8'}).trim();
 let m;
 try{git('init','-b','nenmatsu-2026');git('config','user.email','test@example.invalid');git('config','user.name','test');
 await fs.writeFile(dir+'/main.js','export const a=1;\n');await fs.writeFile(dir+'/ignore.webp','not an editable file');
 git('add','.');git('commit','-m','initial');const first=git('rev-parse','HEAD');
 await fs.writeFile(dir+'/main.js','export const a=2;\n');git('add','main.js');git('commit','-m','年末開発室 · test');
 git('config','receive.denyCurrentBranch','updateInstead');m=mirror({remote:'file://'+dir,pushRemote:'file://'+dir,syntax,filePath,ttl:0});
 let tree=await m.tree('nenmatsu-2026');assert.equal(tree.files.length,1);assert.equal(tree.sha,git('rev-parse','HEAD'));assert.equal(tree.files[0].path,'main.js');
 const read=await m.read('main.js',tree.sha);assert.equal(read.content,'export const a=2;\n');
 const history=await m.history('main.js');assert.equal(history.length,2);assert.equal(history[1].sha,first);
 const preview=await m.plan('nenmatsu-2026',{base:tree.sha,source:'@@ 年末2026\n@@ 置換 main.js\n@@ 検索\na=2\n@@ コード\na=3'});assert.equal(preview.entries[0].content,'export const a=3;\n');
 const undo=await m.plan('nenmatsu-2026',{base:tree.sha,undo:true});assert.equal(undo.entries[0].content,'export const a=1;\n');
 const restore=await m.plan('nenmatsu-2026',{base:tree.sha,restore:{path:'main.js',revision:first}});assert.equal(restore.entries[0].content,'export const a=1;\n');
 await fs.writeFile(dir+'/main.js','export const a=7;\n');git('add','.');git('commit','-m','new version');m.clear();tree=await m.tree('nenmatsu-2026');assert.equal(tree.sha,git('rev-parse','HEAD'));assert.equal((await m.read('main.js',tree.sha)).content,'export const a=7;\n');
 const input={base:tree.sha,source:'@@ 年末2026\n@@ 置換 main.js\n@@ 検索\na=7\n@@ コード\na=8',confirm:'nenmatsu-2026'};
 const r=await m.plan('nenmatsu-2026',input);assert((await m.checkWrite('nenmatsu-2026')).ok);await assert.rejects(m.publish('nenmatsu-2026',input,'bad'));
 const saved=await m.publish('nenmatsu-2026',input,r.preview.hash);assert.equal(git('rev-parse','HEAD'),saved.sha);assert.equal(await fs.readFile(dir+'/main.js','utf8'),'export const a=8;\n');await assert.rejects(m.publish('nenmatsu-2026',input,r.preview.hash));
 console.log('PASS: actual Git push, invalid hash rejected, stale publish rejected');
 console.log('PASS: git clone, tree, file, history, preview, undo, restore, refresh');
 }finally{if(m)await m.close();await fs.rm(dir,{recursive:true,force:true})}
})();
