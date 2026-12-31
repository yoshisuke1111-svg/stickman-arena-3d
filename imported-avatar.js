import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {inspectModel} from './model-format.mjs'
// Same licensed VRoid beta samples used by the existing shrine-vr world (pixiv Inc., CC0).
const presetFiles=['Sendagaya_Shibu','Sendagaya_Shino','Sakurada_Fumiriya','Vivi','Vita','Victoria_Rubin','HairSample_Female','HairSample_Male'];
export const presetNames=['千駄ヶ谷 渋','千駄ヶ谷 篠','桜田 史利矢','Vivi','Vita','Victoria Rubin','女性・髪型サンプル','男性・髪型サンプル'];
const presetURL=k=>'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta/'+presetFiles[+k.slice(7)]+'.vrm';
const cache=new Map();let pending=Promise.resolve();
let fetchModel=null
export function setModelFetcher(fn){fetchModel=fn}
export function dropModel(key){cache.delete(key)}
export async function parseModel(key,data,trusted=false){if(!trusted)inspectModel(data);else if(data.byteLength>22000000||data.byteLength<20)throw Error('プリセットのサイズが不正');let gltf=await new GLTFLoader().parseAsync(data,'');let scene=gltf.scene;scene.updateMatrixWorld(true);let box=new T.Box3().setFromObject(scene),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());if(!Number.isFinite(size.y)||size.y<.01||size.y>10000)throw Error('モデルの高さが不正です')
let scale=1.77/size.y,container=new T.Group();scene.scale.multiplyScalar(scale);scene.position.add(new T.Vector3(-center.x*scale,-box.min.y*scale,-center.z*scale));container.add(scene)
let boneNames={};let ext=gltf.parser.json.extensions||{},v=ext.VRMC_vrm?.humanoid?.humanBones;if(v)for(let [k,b] of Object.entries(v)){let n=await gltf.parser.getDependency('node',b.node);if(n?.name)boneNames[k]=n.name}
if(ext.VRM?.humanoid?.humanBones)for(let b of ext.VRM.humanoid.humanBones){let n=await gltf.parser.getDependency('node',b.node);if(n?.name)boneNames[b.bone]=n.name}
if(ext.VRM)container.rotation.y=Math.PI
scene.traverse(m=>{if(!m.isMesh)return;m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;for(const mat of Array.isArray(m.material)?m.material:[m.material]){if(mat?.isMeshStandardMaterial){mat.metalness=0;mat.roughness=.88}}});
const entry={root:container,clips:gltf.animations||[],boneNames,isPreset:trusted};cache.set(key,{entry});return entry}
function get(key){let v=cache.get(key);if(v){if(v.failed&&Date.now()-v.failed>45000)cache.delete(key);else return v}v={};cache.set(key,v);
if(/^preset:[0-7]$/.test(key)){pending=pending.catch(()=>{}).then(async()=>{let response=await fetch(presetURL(key),{cache:'force-cache',signal:AbortSignal.timeout(35000)});if(!response.ok)throw Error('モデル取得失敗');return parseModel(key,await response.arrayBuffer(),true)}).catch(()=>{v.failed=Date.now()});return v}
if(!fetchModel)return null;fetchModel(key).then(data=>parseModel(key,data)).catch(()=>{v.failed=Date.now()});return v}
export function attachImported(a,key,enabled){
if(!key||!enabled){if(a.imported){a.root.remove(a.imported.root);a.imported=null}a.g.visible=true;return}
if(a.imported?.key!==key){if(a.imported){a.root.remove(a.imported.root);a.imported=null}let e=get(key)?.entry;if(!e){a.g.visible=true;return}let root=clone(e.root),bones={};for(let [k,n] of Object.entries(e.boneNames)){let b=root.getObjectByName(n);if(b)bones[k]={bone:b,rest:b.quaternion.clone()}}let mixer=new T.AnimationMixer(root),idle=e.clips.find(c=>/idle|stand/i.test(c.name)),walk=e.clips.find(c=>/walk|run/i.test(c.name));if(e.isPreset){
root.updateMatrixWorld(true);for(let side of ['left','right']){let upper=bones[side+'UpperArm'],lower=bones[side+'LowerArm'];if(!upper||!lower)continue;let a0=upper.bone.getWorldPosition(new T.Vector3()),a1=lower.bone.getWorldPosition(new T.Vector3()),dir=a1.sub(a0).normalize(),down=new T.Vector3(dir.x*.16,-1,dir.z*.16).normalize(),world=upper.bone.getWorldQuaternion(new T.Quaternion()),change=new T.Quaternion().setFromUnitVectors(dir,down);let parent=upper.bone.parent.getWorldQuaternion(new T.Quaternion());upper.bone.quaternion.copy(parent.invert().multiply(change.multiply(world)));upper.rest.copy(upper.bone.quaternion);root.updateMatrixWorld(true)}
}
a.root.add(root);a.imported={root,key,bones,mixer,idle:idle&&mixer.clipAction(idle),walk:walk&&mixer.clipAction(walk),active:null};}
a.g.visible=false
}
export function animateImported(a,q,dt,walk,hit){let m=a.imported;if(!m)return;if(m.idle||m.walk){let next=q.move?(m.walk||m.idle):(m.idle||m.walk);if(next!==m.active){m.active?.fadeOut(.15);next?.reset().fadeIn(.15).play();m.active=next}m.mixer.update(dt);return}
const b=m.bones;function rot(name,x,y,z){let o=b[name];if(o)o.bone.quaternion.copy(o.rest).multiply(new T.Quaternion().setFromEuler(new T.Euler(x,y,z)))}
rot('leftUpperLeg',walk,0,0);rot('rightUpperLeg',-walk,0,0);rot('leftLowerLeg',Math.max(0,walk)*.8,0,0);rot('rightLowerLeg',Math.max(0,-walk)*.8,0,0);rot('leftUpperArm',-walk,0,-.15);rot('rightUpperArm',q.guard?-1.2:walk-hit*1.65,0,.15);rot('hips',q.stun?-.55:q.fly?-.12:0,0,0);rot('leftLowerArm',q.guard?-1:-Math.max(0,walk)*.45,0,0);rot('rightLowerArm',q.guard?-1:hit*.55,0,0);if(q.pose==='座る'){rot('leftUpperLeg',-1.4,0,0);rot('rightUpperLeg',-1.4,0,0);rot('leftLowerLeg',1.4,0,0);rot('rightLowerLeg',1.4,0,0)}if(q.pose==='手を振る')rot('rightUpperArm',-2.2,0,.2*Math.sin(performance.now()/90));if(q.fly){rot('leftUpperLeg',.08,0,0);rot('rightUpperLeg',-.08,0,0)}
}
