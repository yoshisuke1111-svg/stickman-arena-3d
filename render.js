import {attachImported,animateImported} from './imported-avatar.js'
import {makeAvatar} from './avatar.js'
import * as T from 'three'
import {hash,building,cube,block,dist,zone,terrain,brokenPiece,tree,caveRooms,caveAt} from './sim.mjs'
const scene=new T.Scene(),cam=new T.PerspectiveCamera(64,1,.05,12000)
let renderer,sky=new T.Color(0xb7c7d0),sun=new T.DirectionalLight(0xffe4ce,2.5),hemi=new T.HemisphereLight(0xe0e9f3,0x787067,1.2)
sun.position.set(-65,95,50);scene.add(sun,hemi,sun.target);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-65,right:65,top:65,bottom:-65,near:1,far:230});sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.075;sun.shadow.bias=-.00015;scene.background=sky;scene.fog=new T.FogExp2(sky,.00048)
const box=new T.BoxGeometry(),ball=new T.SphereGeometry(.5,16,12),cone=new T.CylinderGeometry(.31,.51,1,16),mats={}
function mesh(parent,color,x,y,z,w,h,d,geo=box){let mat=color.isMaterial?color:mats[color]??=new T.MeshLambertMaterial({color});let o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o}
function group(parent,x=0,y=0,z=0){let g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
function texture(draw,n=512){let c=document.createElement('canvas');c.width=c.height=n;draw(c.getContext('2d'));let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t}
const street=texture(c=>{function rect(col,...a){c.fillStyle=col;c.fillRect(...a)}
rect('#bbb9b0',0,0,512,512);
// Each tile joins the same 48 m road grid; intersections remain open.
for(let k of [0,434]){rect('#535b5e',k,0,78,512);rect('#535b5e',0,k,512,78)}
for(let k of [78,429]){rect('#c7c9c3',k,78,5,356);rect('#c7c9c3',78,k,356,5)}
for(let y=84;y<434;y+=23)for(let x=84;x<434;x+=23){rect('#8c918d',x,y,22,1);rect('#a8a9a2',x,y,1,22)}
for(let i=91;i<420;i+=44){rect('#e6dfca',i,0,23,2);rect('#e6dfca',i,510,23,2);rect('#e6dfca',0,i,2,23);rect('#e6dfca',510,i,2,23)}
for(let i=10;i<72;i+=12)for(let j of [82,415]){rect('#e5e6db',i,j,7,24);rect('#e5e6db',505-i,j,7,24);rect('#e5e6db',j,i,24,7);rect('#e5e6db',j,505-i,24,7)}
grain(c,512,26)
for(let i=0;i<8000;i++)rect(i%2?'#161e231a':'#eee9db12',Math.random()*512,Math.random()*512,2,1)})
street.repeat.set(1,1)
// Reused original procedural material techniques from backrooms-world/src/10-textures.js.
function grain(c,n,strength=22){const d=c.getImageData(0,0,n,n);let seed=9281;for(let i=0;i<d.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const k=(seed/4294967296-.5)*strength;for(let j=0;j<3;j++)d.data[i+j]=Math.max(0,Math.min(255,d.data[i+j]+k))}c.putImageData(d,0,0)}
const groundTex=texture(c=>{c.fillStyle='#c8c8c8';c.fillRect(0,0,256,256);grain(c,256,34);for(let i=0;i<1600;i++){c.fillStyle=i%2?'#525b5415':'#faf7ee24';c.fillRect(Math.random()*256,Math.random()*256,2,1)}},256);groundTex.repeat.set(1300,1300)
const roofTex=texture(c=>{c.fillStyle='#e1ded4';c.fillRect(0,0,256,256);for(let y=0;y<256;y+=32){for(let x=-16+(y%64)/2;x<256;x+=32){c.fillStyle='#a2a7a6';c.fillRect(x,y,32,2);c.fillRect(x,y,2,32);c.fillStyle='#eeeae2';c.fillRect(x+2,y+2,28,1)}}grain(c,256,15)},256)
const groundMat=new T.MeshStandardMaterial({vertexColors:true,map:groundTex,roughness:1}),groundGeo=new T.PlaneGeometry(10032,10032,418,418);groundGeo.rotateX(-Math.PI/2)
const ground=new T.Mesh(groundGeo,groundMat);scene.add(ground);ground.receiveShadow=true;let colors=new Float32Array(groundGeo.attributes.position.count*3),gc=new T.Color(),baseHeights=null,baseColors=null
function paintGround(s){let a=groundGeo.attributes.position;if(!baseHeights){baseHeights=new Float32Array(a.count);baseColors=new Float32Array(a.count*3);for(let i=0;i<a.count;i++){let x=a.getX(i),z=a.getZ(i),h=terrain(x,z),k=zone(x,z);baseHeights[i]=h;gc.set(k==='city'?0x9ba9ba:k==='lake'?0x537c99:h>550?0xd7e6ee:k==='mountain'?0x7a8e91:0x94af9d);gc.multiplyScalar(.91+hash(Math.floor(x/24),Math.floor(z/24),2)*.15);baseColors.set([gc.r,gc.g,gc.b],i*3)}}
let snowy=!!s?.rules.snow,snow=new T.Color(0xe3e9ed);for(let i=0;i<a.count;i++){let x=a.getX(i),z=a.getZ(i),c=s?.craters?.[Math.round(x/(s?.craterStep||24))+','+Math.round(z/(s?.craterStep||24))]||0;a.setY(i,Math.max(-500,baseHeights[i]-c)-.045);let b=i*3;if(c>.05){gc.set(0x665b4d);gc.multiplyScalar(.85+hash(Math.round(x/24),Math.round(z/24))*.32);colors[b]=gc.r;colors[b+1]=gc.g;colors[b+2]=gc.b}else if(snowy&&zone(x,z)!=='lake'){colors[b]=snow.r;colors[b+1]=snow.g;colors[b+2]=snow.b}else{colors[b]=baseColors[b];colors[b+1]=baseColors[b+1];colors[b+2]=baseColors[b+2]}}
a.needsUpdate=true;if(!groundGeo.getAttribute('color'))groundGeo.setAttribute('color',new T.BufferAttribute(colors,3));else groundGeo.attributes.color.needsUpdate=true;groundGeo.computeVertexNormals()}
paintGround(null)
const detailSize=288,detailGeo=new T.PlaneGeometry(detailSize,detailSize,detailSize/4,detailSize/4);detailGeo.rotateX(-Math.PI/2);
const detailTex=groundTex.clone();detailTex.repeat.set(37,37);const detailMat=new T.MeshStandardMaterial({vertexColors:true,map:detailTex,roughness:1});const detailGround=new T.Mesh(detailGeo,detailMat);detailGround.receiveShadow=true;scene.add(detailGround);let detailKey='',detailBounds={value:new T.Vector4(-1000,-1000,-999,-999)},detailColors=new Float32Array(detailGeo.attributes.position.count*3),craterTiles=new Set();
groundMat.onBeforeCompile=shader=>{shader.uniforms.detailBounds=detailBounds;shader.vertexShader='varying vec2 groundXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngroundXZ=position.xz;');shader.fragmentShader='uniform vec4 detailBounds; varying vec2 groundXZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(groundXZ.x>detailBounds.x && groundXZ.y>detailBounds.y && groundXZ.x<detailBounds.z && groundXZ.y<detailBounds.w)discard;')};
function detailTerrain(p,s){let x0=Math.round(p.x/24)*24,z0=Math.round(p.z/24)*24,key=[x0,z0,s.revision||0,s.rules.snow,groundKey].join('|');if(key===detailKey)return;detailKey=key;detailGround.position.set(x0,0,z0);detailBounds.value.set(x0-detailSize/2,z0-detailSize/2,x0+detailSize/2,z0+detailSize/2);let a=detailGeo.attributes.position,c=new T.Color();
for(let i=0;i<a.count;i++){let x=x0+a.getX(i),z=z0+a.getZ(i),h=terrain(x,z,s),base=terrain(x,z),biome=zone(x,z);a.setY(i,h-.038);c.set(base-h>.05?0x665748:s.rules.snow&&biome!=='lake'?0xe3e9ed:biome==='city'?0x9ba9ba:biome==='lake'?0x537c99:h>550?0xd7e6ee:biome==='mountain'?0x7a8e91:0x94af9d);c.multiplyScalar(.91+hash(Math.floor(x/4),Math.floor(z/4),2)*.15);detailColors.set([c.r,c.g,c.b],i*3)}
a.needsUpdate=true;if(!detailGeo.attributes.color)detailGeo.setAttribute('color',new T.BufferAttribute(detailColors,3));else detailGeo.attributes.color.needsUpdate=true;detailGeo.computeVertexNormals();detailGeo.computeBoundingSphere()}
const roadMat=new T.MeshStandardMaterial({map:street,roughness:.96}),roads=new T.InstancedMesh(box,roadMat,1200);scene.add(roads);roads.count=0;roads.frustumCulled=false;roads.receiveShadow=true
const lake=mesh(scene,new T.MeshPhongMaterial({color:0x5c9fca,transparent:true,opacity:.7,shininess:90}),-1100,-.15,-1920,1520,.1,1210,new T.CylinderGeometry(.5,.5,1,80))

const windows=texture(c=>{let n=256;c.fillStyle='#d3cec3';c.fillRect(0,0,n,n);grain(c,n,20);
c.fillStyle='#aeb0ad';c.fillRect(0,229,n,27);c.fillRect(0,0,n,12);c.fillStyle='#8a8c87';c.fillRect(0,229,n,3);
c.fillStyle='#777c7c';c.fillRect(30,37,196,165);c.fillStyle='#323c43';c.fillRect(35,42,186,155);
let g=c.createLinearGradient(0,42,0,197);g.addColorStop(0,'#839aa7');g.addColorStop(.38,'#687b86');g.addColorStop(1,'#2c414b');c.fillStyle=g;c.fillRect(40,47,176,145);
c.fillStyle='#bec9cd55';c.beginPath();c.moveTo(40,47);c.lineTo(120,47);c.lineTo(215,147);c.lineTo(215,185);c.closePath();c.fill();c.fillStyle='#5d6667';c.fillRect(123,42,7,155);c.fillRect(35,119,186,4);c.fillStyle='#e5e4db';c.fillRect(25,201,206,6);
},256)
const facade=new T.MeshStandardMaterial({map:windows,roughness:.87})
facade.onBeforeCompile=s=>s.vertexShader=s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_INSTANCING\nvMapUv.x*=max(1.,floor((abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz))/3.+.5));\nvMapUv.y*=max(1.,floor(length(instanceMatrix[1].xyz)/3.+.5));\n#endif')
const buildings=new T.InstancedMesh(box,facade,18000),roofs=new T.InstancedMesh(box,new T.MeshStandardMaterial({color:0xe5e1d8,map:roofTex,roughness:.92}),18000),trees=new T.InstancedMesh(new T.ConeGeometry(1,1,8),new T.MeshStandardMaterial({color:0x9aa69a,roughness:1}),10000)
for(let m of [buildings,roofs,trees]){scene.add(m);m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true}
const roofGeo=new T.BufferGeometry();roofGeo.setAttribute('position',new T.Float32BufferAttribute([-1,0,-1,1,0,-1,0,1,-1,-1,0,1,0,1,1,1,0,1,-1,0,-1,0,1,-1,0,1,1,-1,0,-1,0,1,1,-1,0,1,1,0,-1,1,0,1,0,1,1,1,0,-1,0,1,1,0,1,-1],3));roofGeo.computeVertexNormals();const gables=new T.InstancedMesh(roofGeo,new T.MeshStandardMaterial({color:0x777d80,roughness:.9,side:T.DoubleSide}),1600);scene.add(gables);gables.frustumCulled=false;gables.castShadow=true;gables.receiveShadow=true
const o=new T.Object3D()
function add(m,x,y,z,w,h,d,color){if(m.count>=m.instanceMatrix.count)return;o.position.set(x,y,z);o.scale.set(w,h,d);o.updateMatrix();if(color)m.setColorAt(m.count,new T.Color(color));m.setMatrixAt(m.count++,o.matrix)}
let previousBroken,region='',cubes=[],people={},parts=[],last=-1
let glass=new T.MeshBasicMaterial({color:0x00faff,transparent:true,opacity:.68}),edge=new T.EdgesGeometry(box),line=new T.LineBasicMaterial({color:0xffffff})
let groundKey='',rubbleMat=new T.MeshLambertMaterial({color:0x8e99a7}),rubble=new T.InstancedMesh(box,rubbleMat,4000);scene.add(rubble);rubble.frustumCulled=false
const trunk=new T.InstancedMesh(new T.CylinderGeometry(.20,.37,1,9),new T.MeshLambertMaterial({color:0x756252}),5000);scene.add(trunk);trunk.frustumCulled=false;trunk.castShadow=true;trunk.receiveShadow=true
const caveGroup=group(scene),caveBlocks=[],caveMat=new T.MeshLambertMaterial({color:0x6e7881}),caveFloor=new T.MeshLambertMaterial({color:0x535e68});
function caveBox(x,y,z,w,h,d,mat=caveMat){let m=mesh(caveGroup,mat,x,y,z,w,h,d);caveBlocks.push({x,y,z,w,h,d,color:mat.color.getStyle()});return m}
for(let r of caveRooms){caveBox(r.x,-500.5,r.z,r.w*2,1,r.d*2,caveFloor)
if(r!==caveRooms[0])caveBox(r.x,-500+r.h+.6,r.z,r.w*2,1.2,r.d*2)
for(let [axis,sign] of [[0,-1],[0,1],[1,-1],[1,1]]){let len=axis?r.w:r.d;for(let q=-len;q<len;q+=4){let x=axis?r.x+q+2:r.x+sign*r.w,z=axis?r.z+sign*r.d:r.z+q+2,tx=x+(axis?0:sign*.8),tz=z+(axis?sign*.8:0);if(caveAt(tx,tz))continue;caveBox(x,-500+r.h*.5,z,axis?4:1,r.h,axis?1:4)}}
if(r!==caveRooms[0])for(let k=-Math.max(r.w,r.d)+12;k<Math.max(r.w,r.d);k+=22){let x=r.w>r.d?r.x+k:r.x,z=r.w>r.d?r.z:r.z+k;mesh(caveGroup,new T.MeshBasicMaterial({color:0xc3dfff}),x,-500+r.h-.5,z,2,.15,1)}}
const starMat=new T.MeshBasicMaterial({color:0xffd46a}),fanMat=new T.MeshBasicMaterial({color:0x5de6e1}),spiralMat=new T.MeshBasicMaterial({color:0xf18ae9}),laserMat=new T.MeshBasicMaterial({color:0x81caff}),bulletMat=new T.MeshBasicMaterial({color:0xffddad}),projectileMats={星弾:starMat,扇状弾幕:fanMat,螺旋弾幕:spiralMat,直線光線:laserMat,拳銃:bulletMat,連射銃:bulletMat,散弾銃:bulletMat};
const dynamicObjects=new Map(),sparkMat=new T.MeshBasicMaterial({color:0xffefb9,transparent:true,opacity:.65}),shieldMat=new T.MeshPhongMaterial({color:0x84d7ff,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide})
const debrisGeo=new T.BoxGeometry(1,1,1),rockMat=new T.MeshStandardMaterial({color:0x92928a,roughness:.95}),woodMat=new T.MeshStandardMaterial({color:0x77573b,roughness:.9}),fieldMat=new T.MeshBasicMaterial({color:0x287dff,transparent:true,opacity:.9,depthWrite:false}),redMat=new T.MeshBasicMaterial({color:0xff5046,transparent:true,opacity:.95,depthWrite:false}),violetMat=new T.MeshBasicMaterial({color:0xb276ff,transparent:true,opacity:.95,depthWrite:false})
const arcGeo=new T.TorusGeometry(.55,.018,6,44,Math.PI*1.55),glowGeo=new T.SphereGeometry(.64,22,16),coreGeo=new T.SphereGeometry(.29,16,12);
// View-dependent luminous shell, adapted from the existing combat-visuals Fresnel material.
function energyShell(color){return new T.ShaderMaterial({uniforms:{tint:{value:color}},vertexShader:'varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 n; varying vec3 v; uniform vec3 tint; void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.);gl_FragColor=vec4(tint,.08+.65*f);}',transparent:true,depthWrite:false,blending:T.AdditiveBlending})}
const energyCache=new Map();
function energyMaterials(mat){if(!energyCache.has(mat)){let col=mat.color.clone(),rim=new T.MeshBasicMaterial({color:col.clone().lerp(new T.Color(0xffffff),.4),transparent:true,opacity:.8,blending:T.AdditiveBlending,depthWrite:false}),core=new T.MeshBasicMaterial({color:col.clone().lerp(new T.Color(0xffffff),.75)});energyCache.set(mat,{rim,core,shell:energyShell(col)})}return energyCache.get(mat)}
function matType(x){return !!projectileMats[x]}
function objects(s,p){let active=new Set();for(let [kind,list] of [['debris',s.debris||[]],['shot',s.shots||[]],['field',s.fields||[]]])for(let d of list){let key=kind+d.id;active.add(key);let m=dynamicObjects.get(key);if(m&&m.userData.shotType!==d.type){scene.remove(m);dynamicObjects.delete(key);m=null}if(!m){let mat=kind==='debris'?(d.wood?woodMat:rockMat):kind==='field'?fieldMat:d.type==='合成弾'?violetMat:projectileMats[d.type]||redMat;m=mesh(scene,mat,0,0,0,1,1,1,kind==='debris'?debrisGeo:ball);dynamicObjects.set(key,m);m.userData.shotType=d.type
if(kind==='debris'){m.castShadow=true;m.receiveShadow=true}else if(!projectileMats[d.type]){let energy=energyMaterials(mat);m.add(new T.Mesh(glowGeo,energy.shell));m.add(new T.Mesh(coreGeo,energy.core));for(let i=0;i<3;i++){let r=new T.Mesh(arcGeo,energy.rim);r.rotation.set(i*1.04,.6+i*.9,i*1.1);m.add(r)}}}
m.position.set(d.x,d.y,d.z);m.visible=Math.hypot(d.x-p.x,d.y-p.y,d.z-p.z)<1100
if(kind==='debris'){m.scale.set(d.size*(d.wood?.45:1),d.size*(d.wood?2.7:.7),d.size*.82);m.rotation.set(d.rx,0,d.rz)}else{let r=kind==='field'?8+Math.sin(s.time*8)*1.7:d.r*2;m.scale.setScalar(r);if(matType(d.type)){m.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(d.vx,d.vy,d.vz).normalize());if(d.type==='直線光線')m.scale.set(r*.8,r*.8,r*6);if(['拳銃','連射銃','散弾銃'].includes(d.type))m.scale.set(.07,.07,.55)}else m.rotation.set(.3,s.time*6,s.time*2)}}
for(let [key,m] of dynamicObjects)if(!active.has(key)){scene.remove(m);dynamicObjects.delete(key)}}
function town(p,s){let i=Math.round(p.x/48),j=Math.round(p.z/48),key=[i,j,Math.floor(p.y/15),Object.keys(s.broken).length,s.revision||0,Object.keys(s.craters||{}).length,s.rules.snow].join('/')
let gk=JSON.stringify(s.craters||{})+'/'+s.rules.snow;if(gk!==groundKey){groundKey=gk;paintGround(s);craterTiles.clear();for(let [k,v] of Object.entries(s.craters||{})){if(v<.05)continue;let [x,z]=k.split(',').map(n=>+n*(s.craterStep||24));for(let dx of [-4,4])for(let dz of [-4,4])craterTiles.add(Math.floor((x+dx)/48)+','+Math.floor((z+dz)/48))}}if(renderer?.isWebGLRenderer)detailTerrain(p,s)
if(region!==key){region=key;buildings.count=roofs.count=trees.count=trunk.count=roads.count=rubble.count=gables.count=0
let damaged=new Set(Object.keys(s.broken).map(k=>k.split(':')[0]));
for(let x=i-16;x<=i+16;x++)for(let z=j-16;z<=j+16;z++){let b=building(x,z),base=b.base,biome=zone(b.x,b.z),d=Math.hypot(b.x-p.x,b.z-p.z)
if(biome==='city'&&Math.abs(base)<.01&&!craterTiles.has(b.id))add(roads,b.x,-.04,b.z,48,.06,48)
if(!b.h){for(let a=0;a<7;a++){let t=tree(x,z,a);if(!t||s.broken[t.id])continue;let {x:tx,z:tz,h}=t,y=terrain(tx,tz,s);add(trunk,tx,y+h*.21,tz,t.r*2,h*.42,t.r*2);for(let k=0;k<3;k++)add(trees,tx,y+h*(.47+k*.19),tz,h*(.42-k*.09),h*.45,h*(.42-k*.09),s.rules.snow?0xe2e8ec:0x42614b)}continue}
let color=[0xd3d0c8,0xdac0a4,0xb8c3c7,0xe3ded5][Math.floor(hash(x,z,4)*4)],floors=Math.ceil(b.h/3),step=b.w/2,collapse=s.collapsed?.[b.id]??floors,top=Math.min(floors,collapse)
if(s.broken[b.id])continue
// detailed exterior, door and floor slabs within 110 m; distant structures are merged.
if(d<112||damaged.has(b.id)&&d<320){
let low=Math.max(0,Math.floor((p.y-base)/3)-6),high=Math.min(top,Math.floor((p.y-base)/3)+14)
if(low>0)add(buildings,b.x,base+3*low/2,b.z,b.w*2,3*low,b.w*2,color)
for(let f=low;f<high;f++)for(let ix=0;ix<4;ix++)for(let iz=0;iz<4;iz++){
let tx=b.x-b.w+(ix+.5)*step,tz=b.z-b.w+(iz+.5)*step,y=base+f*3
if(brokenPiece(s,b,ix,iz,f)){if(f===0){let a=hash(x+ix,z+iz,10);add(rubble,tx,y+.35,tz,step*.8,.7+a,step*.6)}continue}
let edge=ix===0||ix===3||iz===0||iz===3,door=f===0&&((iz===0&&ix===1)||(iz===3&&ix===2))
if(edge&&!door){if(ix===0||ix===3)add(buildings,b.x+(ix===0?-1:1)*(b.w-.22),y+1.5,tz,.44,3,step,color);if(iz===0||iz===3)add(buildings,tx,y+1.5,b.z+(iz===0?-1:1)*(b.w-.22),step,3,.44,color)}
add(roofs,tx,y+2.94,tz,step,.12,step,0xd9e2ef)}
if(high<top)add(buildings,b.x,base+3*(high+top)/2,b.z,b.w*2,3*(top-high),b.w*2,color)
}else if(top>0)add(buildings,b.x,base+top*1.5,b.z,b.w*2,top*3,b.w*2,color)
if(top>0){if(!(d<112||damaged.has(b.id)&&d<320))add(roofs,b.x,base+top*3+.08,b.z,b.w*2+.4,.18,b.w*2+.4);if(b.kind==='house'&&top===floors&&!damaged.has(b.id))add(gables,b.x,base+top*3,b.z,b.w+.4,2.6,b.w+.4,s.rules.snow?0xe6ebef:0x6e7071)}
if(top<floors)for(let k=0;k<Math.min(36,(floors-top)*4);k++)add(rubble,b.x+(hash(x,z,k+31)-.5)*b.w*2.5,base+.35+hash(x,z,k)*1.2,b.z+(hash(x,z,k+12)-.5)*b.w*2.5,1+hash(x,z,k)*2,.7+hash(x,z,k+3)*1.3,1.5)
}
for(let m of [buildings,roofs,trees,trunk,roads,rubble,gables]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
let n=0;for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){let c=cube(i+a,j+b),v=cubes[n++];if(!v){v=mesh(scene,glass,0,0,0,1,1,1);v.add(new T.LineSegments(edge,line));mesh(v,0x00badb,0,0,0,.52,.52,.52);cubes.push(v)}v.userData=c;v.position.set(c.x,c.y,c.z)}}
for(let v of cubes){v.visible=!s.taken[v.userData.id];v.rotation.set(.35,s.time,.36);v.position.y=terrain(v.userData.x,v.userData.z,s)+1.15+.19*Math.sin(s.time*2)}}
function avatar(a){return makeAvatar(scene,a)}
let preview,previewKey
const snowGeo=new T.BufferGeometry(),snowPositions=new Float32Array(600*3);for(let i=0;i<snowPositions.length;i++)snowPositions[i]=Math.random()*36-18;snowGeo.setAttribute('position',new T.BufferAttribute(snowPositions,3));let snowCloud=new T.Points(snowGeo,new T.PointsMaterial({color:0xffffff,size:.09,transparent:true,opacity:.85}));scene.add(snowCloud)

export function draw(s,id,yaw,pitch,edit,dt,firstPerson=false,cameraDistance=5.1,title=false){
if(!renderer){let canvas=document.querySelector('#view');renderer=canvas.getContext('webgl2',{antialias:true})?new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'}):software(canvas);renderer.setPixelRatio(Math.min(devicePixelRatio,1.2));if(renderer.isWebGLRenderer){renderer.shadowMap.enabled=true;if(innerWidth<1000)sun.shadow.mapSize.set(768,768);renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15}}
if(cam.aspect!==innerWidth/innerHeight||renderer.domElement.clientWidth!==innerWidth||!cam.userData.size||cam.userData.size!==innerWidth){renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();cam.userData.size=innerWidth}
let p=title?{x:0,y:4,z:-12}:s.players[id]||{x:0,y:0,z:0};town(p,s);objects(s,p);caveGroup.visible=p.y< -440;snowCloud.visible=!!s.rules.snow;snowCloud.position.set(p.x,p.y+8,p.z);if(snowCloud.visible){for(let k=1;k<snowPositions.length;k+=3){snowPositions[k]-=dt*2;if(snowPositions[k]<-18)snowPositions[k]+=36}snowGeo.attributes.position.needsUpdate=true}
sky.set(p.y< -450?0x26303b:s.rules.night?0x19203f:0xb7c7d0);scene.fog.color.copy(sky);hemi.intensity=p.y< -450?.9:s.rules.night?.6:1.25;scene.fog.density=p.y< -450?.0035:.0012;sun.intensity=p.y< -450?.5:s.rules.night?.25:2.5;sun.position.set(p.x-65,p.y+95,p.z+50);sun.target.position.set(p.x,p.y,p.z);if(renderer.isWebGLRenderer&&(!cam.userData.shadowTime||performance.now()-cam.userData.shadowTime>140)){renderer.shadowMap.needsUpdate=true;cam.userData.shadowTime=performance.now()}
for(let k in people)if(!s.players[k]||people[k].key!==JSON.stringify(s.players[k].look)){people[k].label?.remove();scene.remove(people[k].root);delete people[k]}
for(let q of Object.values(s.players)){let a=people[q.id]??=avatar(q.look),{root,g,legs,arms,tail,mouth}=a
a.pid=q.id;root.visible=!q.dead&&!edit;let delta=root.position.distanceTo(new T.Vector3(q.x,q.y,q.z));if(delta>40||!a.placed){root.position.set(q.x,q.y,q.z);a.placed=true}else root.position.lerp(new T.Vector3(q.x,q.y,q.z),Math.min(1,dt*22));root.rotation.y=Math.PI-q.yaw;attachImported(a,q.look.model||'preset:'+(q.look.preset??1),!!renderer.isWebGLRenderer&&(q.id===id||dist(p,q)<100));if(a.imported)a.imported.root.scale.setScalar(q.look.height||1)
let walk=q.move?Math.sin(s.time*(q.move>20?17:10))*(q.move>20?.92:.54):0,hit=q.anim?Math.sin(Math.min(1,q.anim/.38)*Math.PI):0
g.rotation.x=q.grabbedBy?-.65:q.stun?-.72*Math.min(1,Math.hypot(q.vx,q.vz)/35):q.pose==='寝る'?1.57:q.move>20?.22:0;g.rotation.y=q.anim&&q.act==='殴る'?Math.sin(hit)*.32:0;g.rotation.z=q.stun?Math.sin(s.time*9)*.25:0
g.position.y=q.pose==='座る'?.28:q.pose==='寝る'?.24:.84+Math.abs(walk)*.035+(q.move?0:Math.sin(s.time*2.5)*.009)
legs[0].rotation.x=q.pose==='座る'?-1.4:walk;legs[1].rotation.x=q.pose==='座る'?-1.4:-walk-(q.act==='蹴る'?hit*1.65:0)
arms[0].rotation.x=q.guard?-2.3:-walk;arms[1].rotation.x=q.guard?-2.3:q.pose==='手を振る'?-2.7:walk-hit*1.8
animateImported(a,q,dt,walk,hit);if(a.elbows){a.elbows[0].rotation.x=q.guard?-1.4:q.holding?-1.0:Math.max(0,-walk)*.9;a.elbows[1].rotation.x=q.guard?-1.4:q.anim&&q.act==='殴る'?-.28:Math.max(0,walk)*.9;a.knees[0].rotation.x=q.pose==='座る'?1.4:Math.max(0,walk)*.8;a.knees[1].rotation.x=q.pose==='座る'?1.4:Math.max(0,-walk)*.8}if(q.holding){arms[0].rotation.x=arms[1].rotation.x=-1.4}if(!a.shield){a.shield=mesh(root,shieldMat,0,.95,0,2.5,2.5,2.5,ball)}a.shield.visible=!!q.shield;tail.rotation.x=.08+Math.sin(s.time*3)*.035+Math.abs(walk)*.35+(q.impact?Math.min(1.2,Math.hypot(q.vx,q.vz)*.01):0);if(tail.userData.cloth)tail.userData.cloth.rotation.x=-walk*.24;mouth.scale.y=.014+.038*(q.talk||0);for(let e of a.eyes)e.scale.y=(s.time+q.id.length)%4.8<.10?.08:1}
if(edit){if(previewKey!==JSON.stringify(edit)){if(preview)scene.remove(preview.root);preview=avatar(edit);previewKey=preview.key}
attachImported(preview,edit.model||'preset:'+(edit.preset??1),!!renderer.isWebGLRenderer);if(preview.imported)preview.imported.root.scale.setScalar(edit.height||1);preview.root.visible=true;preview.root.position.set(0,0,0);preview.root.rotation.y=.12+.32*Math.sin(performance.now()/1400);cam.position.set(0,.95,2.65);cam.lookAt(0,1,0);cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.23,0,innerWidth,innerHeight)}
else if(title){if(preview)preview.root.visible=false;cam.clearViewOffset();cam.position.set(-3.8,4.8,-21);cam.lookAt(7,7,120)}
else{if(preview)preview.root.visible=false;cam.clearViewOffset();let x=Math.sin(yaw),z=-Math.cos(yaw),l=firstPerson?.1:cameraDistance
for(let k=.4;k<l;k+=.25){let b=block(s,p.x-x*k,p.z-z*k,p.y+1.4+pitch*k);if(b){l=k-.2;break}}
let offset=Math.min(.78,l*.2);cam.position.set(p.x-x*l-z*offset,p.y+1.4+pitch*l,p.z-z*l+x*offset);cam.lookAt(p.x+x*2-z*offset,p.y+1.1-pitch*2,p.z+z*2+x*offset);if(l<1&&people[id]){people[id].root.visible=false;cam.position.set(p.x,p.y+1.56,p.z);cam.lookAt(p.x+x*Math.cos(pitch)*10,p.y+1.56-Math.sin(pitch)*10,p.z+z*Math.cos(pitch)*10)}}
const effectColors={引力:0x3199ff,斥力:0xff4b3b,合成弾:0xbb6bff,衝撃波:0xffe6ad,時間停止:0xd7e6ff,重力波:0x9369fa,障壁:0x72d6ff,念動力:0x7c8dff,回復:0x73ff98,修復:0x73ff98,飛行:0x69e7ff,瞬間移動:0x98eaff,超強打:0xffc554,星弾:0xffd46a,扇状弾幕:0x5de6e1,螺旋弾幕:0xf18ae9,直線光線:0x81caff}
for(let e of s.fx){if(e.t<last||dist(e,p)>520)continue;let rubble=e.type==='崩壊'||e.type==='建物崩落'||e.type==='木の倒壊',color=effectColors[e.type]??(rubble?0x798392:e.type==='取得'?0x22ffff:0xffbe47)
if(effectColors[e.type]&&!['合成弾','引力','斥力'].includes(e.type)){let mat=new T.MeshBasicMaterial({color,transparent:true,opacity:.82,depthWrite:false,side:T.DoubleSide}),ring=new T.Mesh(new T.TorusGeometry(1,.038,7,40),mat);scene.add(ring);ring.position.set(e.x,e.y+1,e.z);ring.rotation.x=-Math.PI/2;let range={衝撃波:160,引力:150,斥力:240,重力波:90,合成弾:90,時間停止:65,念動力:100}[e.type]||4;parts.push({v:ring,t:.65,max:.65,range,ring:true})
if(['障壁'].includes(e.type)){let orb=new T.Mesh(new T.SphereGeometry(1,18,12),new T.MeshBasicMaterial({color,transparent:true,opacity:.36,depthWrite:false}));scene.add(orb);orb.position.set(e.x+Math.sin(e.yaw)*2,e.y+1.3,e.z-Math.cos(e.yaw)*2);parts.push({v:orb,t:.65,max:.65,range:e.type==='障壁'?2:6,ring:true,orb:true,dx:e.type==='合成弾'?Math.sin(e.yaw)*250:0,dz:e.type==='合成弾'?-Math.cos(e.yaw)*250:0})}}
for(let i=0;i<(rubble?8:e.type==='着弾'?2:5)&&parts.length<220;i++){let n=rubble?1+Math.random()*3:.12,v=mesh(scene,color,e.x,e.y+1,e.z,n,n,n);parts.push({v,t:1,x:Math.random()*19-9,y:Math.random()*17,z:Math.random()*19-9})}}
last=title?-1:s.time+.00001;parts=parts.filter(a=>{a.t-=dt;if(a.ring){let f=1-a.t/a.max;a.v.scale.setScalar(.3+a.range*(a.orb?.6:1)*f);a.v.material.opacity=(1-f)*.8;if(a.orb){a.v.position.x+=(a.dx||0)*dt;a.v.position.z+=(a.dz||0)*dt}if(a.t<=0){scene.remove(a.v);a.v.geometry.dispose();a.v.material.dispose();return false}return true}a.v.position.x+=a.x*dt;a.v.position.z+=a.z*dt;a.v.position.y+=(a.y-=28*dt)*dt;a.v.rotation.x+=dt*5;if(a.t<0||a.v.position.y<terrain(a.v.position.x,a.v.position.z,s)){scene.remove(a.v);return false}return true})
if(title)for(let v of cubes)v.visible=false;renderer.render(scene,cam,s);cam.updateMatrixWorld();for(let a of Object.values(people)){let node=a.label;if(!node){node=a.label=document.createElement('div');node.style.cssText='position:fixed;pointer-events:none;transform:translate(-50%,-100%);font-size:14px;background:#10223dcc;padding:3px 8px;border-radius:4px';document.body.append(node)}let q=s.players[a.pid];node.hidden=true;if(!q||edit||q.id===id||q.dead||dist(p,q)>110)continue;let pt=new T.Vector3(q.x,q.y+2*q.look.height,q.z).project(cam);if(pt.z>1||pt.z< -1)continue;node.hidden=false;node.style.left=(pt.x+1)*50+'%';node.style.top=(1-pt.y)*50+'%';node.textContent=q.look.name+'  '+q.hp+' HP'}}
const foliageCanvas=document.createElement('canvas');foliageCanvas.width=foliageCanvas.height=256;{
const c=foliageCanvas.getContext('2d');let seed=9271;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
c.strokeStyle='#514b3e';c.lineWidth=4;c.beginPath();c.moveTo(128,248);c.lineTo(125,12);c.stroke();
for(let k=0;k<16;k++){let t=k/15,y=20+t*190,w=6+91*t;
for(let sign of [-1,1]){let tx=128+sign*w*.85;c.strokeStyle='#534d3d';c.lineWidth=1.6;c.beginPath();c.moveTo(128,y-13);c.lineTo(tx,y+11);c.stroke();
for(let j=0;j<72;j++){let a=r()*Math.PI*2,d=Math.sqrt(r()),x=128+sign*w*.55+Math.cos(a)*w*.57*d,yy=y+Math.sin(a)*13*d;
c.fillStyle='hsl('+Math.round(102+r()*22)+' '+Math.round(19+r()*22)+'% '+Math.round(17+r()*21)+'%)';c.beginPath();c.ellipse(x,yy,2+r()*4,1+r()*2,a,0,Math.PI*2);c.fill()}}}
}
function software(canvas){
const ctx=canvas.getContext('2d'),v=new T.Vector3();let lastDraw=0
return {domElement:canvas,setPixelRatio(){},setSize(w,h){canvas.width=w;canvas.height=h},render(_scene,_cam,s){
if(performance.now()-lastDraw<(Object.keys(people).length>4?47:32))return;lastDraw=performance.now();const w=canvas.width,h=canvas.height;cam.updateMatrixWorld();scene.updateMatrixWorld()
const focal=h*.5/Math.tan(cam.fov*Math.PI/360),cx=w*(cam.view?.enabled?.27:.5)
let queue=[]
function project(x,y,z){v.set(x,y,z).applyMatrix4(cam.matrixWorldInverse);let k=focal/-v.z;return [cx+v.x*k,h*.5-v.y*k,k,-v.z]}
let horizon=clampH(h/2-focal*cam.matrixWorldInverse.elements[6]/cam.matrixWorldInverse.elements[5]);function clampH(x){return Math.max(0,Math.min(h,x))};let bg=ctx.createLinearGradient(0,0,0,Math.max(1,horizon));bg.addColorStop(0,s.rules.night?'#182537':'#879eae');bg.addColorStop(.65,s.rules.night?'#293849':'#b9c4c9');bg.addColorStop(1,s.rules.night?'#37404b':'#e4d8c9');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);let pavement=ctx.createLinearGradient(0,horizon,0,h);pavement.addColorStop(0,'#9caaa9');pavement.addColorStop(.4,'#656b6b');pavement.addColorStop(1,'#454b4c');ctx.fillStyle=pavement;ctx.fillRect(0,horizon,w,h)
function poly(a,col){if(a.some(p=>p[3]<.08)){let out=[];for(let i=0;i<a.length;i++){let A=a[i],B=a[(i+1)%a.length],inside=A[3]>=.08,next=B[3]>=.08;if(inside)out.push(A);if(inside!==next){let t=(.08-A[3])/(B[3]-A[3]),x=((A[0]-cx)*A[3]*(1-t)+(B[0]-cx)*B[3]*t)/.08+cx,yy=((A[1]-h/2)*A[3]*(1-t)+(B[1]-h/2)*B[3]*t)/.08+h/2;if(Number.isFinite(x)&&Number.isFinite(yy))out.push([x,yy,focal/.08,.08])}}a=out}if(a.length<3||a.some(p=>!Number.isFinite(p[0])||!Number.isFinite(p[1])))return;ctx.fillStyle=col;ctx.beginPath();for(let p of a)ctx.lineTo(Math.max(-w*20,Math.min(w*20,p[0])),Math.max(-h*20,Math.min(h*20,p[1])));ctx.closePath();ctx.fill()}
let X=Math.round(cam.position.x/48)*48,Z=Math.round(cam.position.z/48)*48
if(cam.position.y>120){let step=Math.max(48,Math.min(576,Math.round(cam.position.y/300)*48)),range=Math.min(5000,Math.max(360,cam.position.y*1.6));let tiles=[];for(let x=Math.floor((X-range)/step)*step;x<X+range;x+=step)for(let z=Math.floor((Z-range)/step)*step;z<Z+range;z+=step){if(Math.abs(x)>5000||Math.abs(z)>5000)continue;let a=[[0,0],[step,0],[step,step],[0,step]].map(([dx,dz])=>project(x+dx,terrain(x+dx,z+dz,s),z+dz));if(a.some(p=>p[3]<.08))continue;let k=zone(x,z),y=terrain(x,z,s);tiles.push([a,a.reduce((n,p)=>n+p[3],0)/4,k==='lake'?'#5b91af':s.rules.snow?'#d9e3e8':k==='city'?'#a8b0b8':y>550?'#b6c6c5':'#738e72'])}tiles.sort((a,b)=>b[1]-a[1]);for(let [a,_,c] of tiles)poly(a,c)}
if(cam.position.y>=-450&&cam.position.y<=120){
for(let x=X-288;x<=X+288;x+=48)for(let z=Z-288;z<=Z+288;z+=48){
const flat=(a,b,y=.008)=>project(x+a,terrain(x+a,z+b,s)+y,z+b),rect=(a,b,c,d,col,y=.008)=>poly([flat(a,b,y),flat(c,b,y),flat(c,d,y),flat(a,d,y)],col),city=zone(x,z)==='city';
if(craterTiles.has(Math.floor(x/48)+','+Math.floor(z/48))){let small=[];for(let a=0;a<48;a+=4)for(let b=0;b<48;b+=4){let depth=terrain(x+a+2,z+b+2)-terrain(x+a+2,z+b+2,s),q=[flat(a,b),flat(a+4,b),flat(a+4,b+4),flat(a,b+4)];small.push([q,q.reduce((n,p)=>n+p[3],0)/4,depth>.05?'#746859':city?'#9ba4a8':s.rules.snow?'#dce2e2':'#819278'])}small.sort((a,b)=>b[1]-a[1]);for(let [q,_,color] of small)poly(q,color);continue}
if(city)rect(5,5,43,43,s.rules.snow?'#dce2e2':'#aaa99d');else{let col=new T.Color(s.rules.snow?'#e1e5e4':zone(x,z)==='lake'?'#6b9cbc':'#798a70');col.multiplyScalar(.94+hash(x,z,7)*.10);rect(0,0,48,48,col.getStyle())}
if(city){rect(7.6,7.6,40.4,40.4,s.rules.snow?'#e6e8e5':'#c5c1b5');
if(Math.hypot(x-cam.position.x,z-cam.position.z)<115){for(let k=8;k<41;k+=4){rect(k,8,k+.035,40,'#81898275',.012);rect(8,k,40,k+.035,'#81898275',.012)}}
for(let k=9;k<40;k+=8){rect(k,0,k+4,.13,'#d6ceae',.023);rect(0,k,.13,k+4,'#d6ceae',.023)}
for(let k=0.6;k<5;k+=.9){rect(k,7,k+.45,9,'#d9d8cb',.025);rect(48-k-.45,7,48-k,9,'#d9d8cb',.025);rect(7,k,9,k+.45,'#d9d8cb',.025);rect(7,48-k-.45,9,48-k,'#d9d8cb',.025)}
}}
if(!s.rules.night&&cam.position.y>=0){for(let i=Math.round(X/48)-7;i<=Math.round(X/48)+7;i++)for(let j=Math.round(Z/48)-7;j<=Math.round(Z/48)+7;j++){let b=building(i,j);if(!b.h||s.broken[b.id])continue;let hh=Math.min(b.h,(s.collapsed?.[b.id]??Infinity)*3),r=b.w;if(hh<1)continue;let dx=Math.min(75,hh*.68),dz=-Math.min(60,hh*.52);let pts=[[-r,-r],[r,-r],[r+dx,-r+dz],[r+dx,r+dz],[r,r],[-r,r]].map(([x,z])=>project(b.x+x,b.base+.035,b.z+z));poly(pts,'rgba(27,39,45,.22)')}}
}
for(let n=0;n<buildings.count;n++){let a=buildings.instanceMatrix.array,i=n*16,x=a[i+12],z=a[i+14],y=a[i+5],bottom=a[i+13]-y/2,b=a[i]/2,bd=a[i+10]/2,p=project(x,bottom,z);if(p[3]<0||p[3]>290||p[0]+b*p[2]*2<0||p[0]-b*p[2]*2>w)continue
queue.push([p[3],()=>{let corners=[[-b,-bd],[b,-bd],[b,bd],[-b,bd]]
for(let j=0;j<4;j++){let [dx,dz]=corners[j],[ex,ez]=corners[(j+1)%4];if((cam.position.x-x)*(dx+ex)+(cam.position.z-z)*(dz+ez)<=2*(dx===ex?b*b:bd*bd))continue
function face(u,t){return project(x+dx+(ex-dx)*u,bottom+t,z+dz+(ez-dz)*u)}
let tile=hash(Math.floor(x/48),Math.floor(z/48),4),base=new T.Color(tile<.33?'#bcb7aa':tile<.65?'#b4babe':'#b9a994'),shade=[.88,1,.76,.64][j];base.multiplyScalar(shade).lerp(new T.Color('#bbc6c9'),Math.min(.55,p[3]/650));poly([face(0,0),face(1,0),face(1,y),face(0,y)],base.getStyle())
for(let r=0;r<y;r+=3)for(let k=0;k<Math.max(1,Math.round(Math.hypot(ex-dx,ez-dz)/3));k++){let count=Math.max(1,Math.round(Math.hypot(ex-dx,ez-dz)/3)),l=(k+.15)/count;let u=l+.68/count;poly([face(l,r+.5),face(u,r+.5),face(u,r+2.6),face(l,r+2.6)],s.rules.night&&(r+k+n)%5===0?'#efd49b':j%2?'#536f7b':'#3b5059');if(p[3]<95){poly([face(l,r+2.42),face(u,r+2.42),face(u,r+2.55),face(l,r+2.55)],'#b3c6cb');poly([face(l,r+.48),face(u,r+.48),face(u,r+.58),face(l,r+.58)],'#e0ddd1');let mid=(l+u)/2;poly([face(mid,r+.58),face(mid+.018/count,r+.58),face(mid+.018/count,r+2.42),face(mid,r+2.42)],'#a2a9a7')}}}
if(cam.position.y>bottom+y)poly(corners.map(([a,b])=>project(x+a,bottom+y,z+b)),'#edf4ff') }])}
for(let n=0;n<trunk.count;n++){let a=trunk.instanceMatrix.array,i=n*16,x=a[i+12],z=a[i+14],y=a[i+13],p=project(x,y,z),base=project(x,y-a[i+5]/2,z);if(p[3]<1||p[3]>220||p[0]<-60||p[0]>w+60)continue
queue.push([p[3],()=>{let hh=a[i+5]*2.35,top=project(x,y+hh*.78,z),ground=project(x,y-a[i+5]/2,z),height=ground[1]-top[1];if(height<1)return;let width=height*.63,xx=ground[0],yy=ground[1];ctx.fillStyle='#27392d28';ctx.beginPath();ctx.ellipse(xx+width*.30,yy,Math.max(1,width*.57),Math.max(1,width*.14),-.13,0,Math.PI*2);ctx.fill();ctx.drawImage(foliageCanvas,xx-width/2,yy-height,width,height)}])}
for(let c of cubes)if(c.visible){let [x,y,k,d]=project(...c.position.toArray());if(d>0)queue.push([d,()=>{ctx.save();ctx.translate(x,y);ctx.rotate(.35);ctx.fillStyle='#18e4eadb';ctx.strokeStyle='white';ctx.lineWidth=2;ctx.fillRect(-k/2,-k/2,k,k);ctx.strokeRect(-k/2,-k/2,k,k);ctx.restore()}])}
function drawCuboid(x,y,z,ww,hh,dd,color){let pt=project(x,y,z);if(pt[3]<.1||pt[3]>500)return;let points=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(([a,b,c])=>project(x+a*ww/2,y+b*hh/2,z+c*dd/2))
let faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]].map((f,i)=>[f.map(j=>points[j]),i]);faces.sort((a,b)=>b[0].reduce((n,p)=>n+p[3],0)-a[0].reduce((n,p)=>n+p[3],0));for(let [f,i] of faces)poly(f,color)}
if(cam.position.y< -450)for(let b of caveBlocks)if(Math.hypot(b.x-cam.position.x,b.z-cam.position.z)<300){let d=project(b.x,b.y,b.z)[3];queue.push([d,()=>drawCuboid(b.x,b.y,b.z,b.w,b.h,b.d,b.color)])}
for(let n=0;n<gables.count;n++){let v=gables.instanceMatrix.array,i=n*16,x=v[i+12],y=v[i+13],z=v[i+14],a=v[i],h1=v[i+5],b=v[i+10],d=project(x,y,z)[3];if(d<.1||d>290)continue;queue.push([d,()=>{for(let f of [[[-a,0,-b],[0,h1,-b],[0,h1,b],[-a,0,b]],[[a,0,-b],[a,0,b],[0,h1,b],[0,h1,-b]],[[-a,0,-b],[a,0,-b],[0,h1,-b]],[[-a,0,b],[0,h1,b],[a,0,b]]])poly(f.map(([dx,dy,dz])=>project(x+dx,y+dy,z+dz)),s.rules.snow?'#e1e8ed':'#9a6556') }])}
for(let [key,m] of dynamicObjects)if(m.visible){let pt=project(...m.position.toArray());if(pt[3]<.1||pt[3]>500)continue;queue.push([pt[3],()=>{if(key.startsWith('debris'))drawCuboid(...m.position.toArray(),...m.scale.toArray(),m.material.color.getStyle());else{let r=Math.max(3,Math.min(w,m.scale.x*pt[2]*.5)),g=ctx.createRadialGradient(pt[0],pt[1],0,pt[0],pt[1],r);g.addColorStop(0,'#fff');g.addColorStop(.28,m.material.color.getStyle());g.addColorStop(1,'#ffffff00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(pt[0],pt[1],r,0,Math.PI*2);ctx.fill()}}])}
// CPU renderer projects the actual avatar mesh triangles when WebGL2 is unavailable.
for(let a of [...Object.values(people),preview].filter(Boolean))if(a.root.visible){
let e=a.root.matrixWorld.elements,center=project(e[12],e[13]+.85,e[14]);if(center[3]<.1||center[3]>100||center[0]<-100||center[0]>w+100)continue
queue.push([center[3],()=>{let foot=project(e[12],e[13],e[14]);if(foot[3]>.1){ctx.fillStyle='#25323955';ctx.beginPath();ctx.ellipse(foot[0]+4,foot[1],Math.max(3,foot[2]*.39),Math.max(2,foot[2]*.14),0,0,Math.PI*2);ctx.fill()}let triangles=[],normal=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3(),pa=new T.Vector3(),pb=new T.Vector3(),pc=new T.Vector3(),light=new T.Vector3(-.45,.85,.38).normalize()
a.root.traverse(m=>{if(!m.isMesh||!m.visible)return;let geo=m.geometry,pos=geo.attributes.position,idx=geo.index,verts=[],world=[],col=m.material.color||new T.Color('#999'),double=m.material.side===T.DoubleSide
for(let i=0;i<pos.count;i++){let v=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);world.push(v);verts.push(project(v.x,v.y,v.z))}
let count=idx?idx.count:pos.count
for(let i=0;i<count;i+=3){let ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2,A=verts[ia],B=verts[ib],C=verts[ic];if(!A||!B||!C||Math.min(A[3],B[3],C[3])<.08)continue
let cross=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if((cross>=0&&!double)||Math.abs(cross)<.05)continue
ab.subVectors(world[ib],world[ia]);ac.subVectors(world[ic],world[ia]);normal.crossVectors(ab,ac).normalize();let shade=.64+.36*Math.max(0,normal.dot(light)),color=col.clone().multiplyScalar(shade).getStyle();triangles.push([(A[3]+B[3]+C[3])/3,A,B,C,color])}})
triangles.sort((a,b)=>b[0]-a[0]);for(let [d,A,B,C,color] of triangles){ctx.fillStyle=ctx.strokeStyle=color;ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.lineTo(C[0],C[1]);ctx.closePath();ctx.fill();ctx.stroke()}
}])
}
queue.sort((a,b)=>b[0]-a[0]);for(let [,fn] of queue)fn();for(let a of parts){let pt=project(...a.v.position.toArray());if(pt[3]<.1||pt[3]>520)continue;ctx.strokeStyle=ctx.fillStyle=a.v.material.color?.getStyle()||'#fff';ctx.globalAlpha=a.ring?Math.max(0,a.t/a.max)*.8:Math.max(0,a.t);ctx.beginPath();let r=Math.min(w*2,Math.max(1,a.v.scale.x*pt[2]));if(a.ring){ctx.ellipse(pt[0],pt[1],r,a.orb?r:r*.24,0,0,Math.PI*2);ctx.lineWidth=2;ctx.stroke()}else{ctx.arc(pt[0],pt[1],r,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1}if(snowCloud.visible){ctx.fillStyle="#ffffffcc";for(let i=0;i<snowPositions.length;i+=3){let pt=project(snowCloud.position.x+snowPositions[i],snowCloud.position.y+snowPositions[i+1],snowCloud.position.z+snowPositions[i+2]);if(pt[3]>.2&&pt[3]<35){ctx.beginPath();ctx.arc(pt[0],pt[1],Math.min(5,Math.max(.7,pt[2]*.045)),0,Math.PI*2);ctx.fill()}}}
}}}
