import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {inspectModel} from './model-format.mjs'
const cache=new Map()
let fetchModel=null
export function setModelFetcher(fn){fetchModel=fn}
export function dropModel(key){cache.delete(key)}
export async function parseModel(key,data){inspectModel(data);let gltf=await new GLTFLoader().parseAsync(data,'');let scene=gltf.scene;scene.updateMatrixWorld(true);let box=new T.Box3().setFromObject(scene),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());if(!Number.isFinite(size.y)||size.y<.01||size.y>10000)throw Error('モデルの高さが不正です')
let scale=1.77/size.y,container=new T.Group();scene.scale.multiplyScalar(scale);scene.position.add(new T.Vector3(-center.x*scale,-box.min.y*scale,-center.z*scale));container.add(scene)
let boneNames={};let ext=gltf.parser.json.extensions||{},v=ext.VRMC_vrm?.humanoid?.humanBones;if(v)for(let [k,b] of Object.entries(v)){let n=await gltf.parser.getDependency('node',b.node);if(n?.name)boneNames[k]=n.name}
if(ext.VRM?.humanoid?.humanBones)for(let b of ext.VRM.humanoid.humanBones){let n=await gltf.parser.getDependency('node',b.node);if(n?.name)boneNames[b.bone]=n.name}
if(ext.VRM)container.rotation.y=Math.PI
const entry={root:container,clips:gltf.animations||[],boneNames};cache.set(key,{entry});return entry}
function get(key){let v=cache.get(key);if(v)return v;if(!fetchModel)return null;v={};cache.set(key,v);fetchModel(key).then(data=>parseModel(key,data)).catch(()=>{v.failed=true});return v}
export function attachImported(a,key,enabled){
if(!key||!enabled){if(a.imported){a.root.remove(a.imported.root);a.imported=null}a.g.visible=true;return}
if(a.imported?.key!==key){if(a.imported){a.root.remove(a.imported.root);a.imported=null}let e=get(key)?.entry;if(!e){a.g.visible=true;return}let root=clone(e.root),bones={};for(let [k,n] of Object.entries(e.boneNames)){let b=root.getObjectByName(n);if(b)bones[k]={bone:b,rest:b.quaternion.clone()}}let mixer=new T.AnimationMixer(root),idle=e.clips.find(c=>/idle|stand/i.test(c.name)),walk=e.clips.find(c=>/walk|run/i.test(c.name));a.root.add(root);a.imported={root,key,bones,mixer,idle:idle&&mixer.clipAction(idle),walk:walk&&mixer.clipAction(walk),active:null};}
a.g.visible=false
}
export function animateImported(a,q,dt,walk,hit){let m=a.imported;if(!m)return;if(m.idle||m.walk){let next=q.move?(m.walk||m.idle):(m.idle||m.walk);if(next!==m.active){m.active?.fadeOut(.15);next?.reset().fadeIn(.15).play();m.active=next}m.mixer.update(dt);return}
const b=m.bones;function rot(name,x,y,z){let o=b[name];if(o)o.bone.quaternion.copy(o.rest).multiply(new T.Quaternion().setFromEuler(new T.Euler(x,y,z)))}
rot('leftUpperLeg',walk,0,0);rot('rightUpperLeg',-walk,0,0);rot('leftLowerLeg',Math.max(0,walk)*.8,0,0);rot('rightLowerLeg',Math.max(0,-walk)*.8,0,0);rot('leftUpperArm',-walk,0,-.15);rot('rightUpperArm',q.guard?-1.2:walk-hit*1.65,0,.15);rot('hips',q.stun?-.55:0,0,0)
}
