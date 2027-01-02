import {cameraLead} from './camera-motion.mjs'
import {GROUND_SEGMENTS,terrainTileIndex,damageTileIndex,tileAreaStamp,uploadUsedInstances,visualLead,AdaptiveResolution} from './visual-performance.mjs'
import {cubeReward,abilities} from './abilities.mjs'
import {attachImported,animateImported,showOnlyArms} from './imported-avatar.js'
import * as T from 'three'
import {poseLimbs} from './pose-rig.mjs'
import {CameraMotion} from './camera-motion.mjs'
import {CombatVFX} from './battle-vfx.js'
import {hash,building,cube,block,dist,zone,terrain,emptyFloor,blastGone,brokenPiece,tree,caveRooms,caveAt,GRID,floorAt,piece} from './sim.mjs'
import {frame} from './fracture.mjs'
const mobile=matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<600;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(64,1,.05,12000)
const battleVfx=new CombatVFX(scene,mobile);
let renderer,sky=new T.Color(0xb7c7d0),sun=new T.DirectionalLight(0xffe4ce,2.5),hemi=new T.HemisphereLight(0xe0e9f3,0x787067,1.2)
sun.position.set(-65,95,50);scene.add(sun,hemi,sun.target);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-65,right:65,top:65,bottom:-65,near:1,far:230});sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.025;sun.shadow.bias=-.00015;scene.background=sky;scene.fog=new T.FogExp2(sky,.00048)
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
grain(c,512,11)
for(let i=0;i<8000;i++)rect(i%2?'#161e231a':'#eee9db12',Math.random()*512,Math.random()*512,2,1)})
street.repeat.set(1,1)
// Reused original procedural material techniques from backrooms-world/src/10-textures.js.
function grain(c,n,strength=22){const d=c.getImageData(0,0,n,n);let seed=9281;for(let i=0;i<d.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const k=(seed/4294967296-.5)*strength;for(let j=0;j<3;j++)d.data[i+j]=Math.max(0,Math.min(255,d.data[i+j]+k))}c.putImageData(d,0,0)}
const groundTex=texture(c=>{c.fillStyle='#c8c8c8';c.fillRect(0,0,256,256);grain(c,256,34);for(let i=0;i<1600;i++){c.fillStyle=i%2?'#525b5415':'#faf7ee24';c.fillRect(Math.random()*256,Math.random()*256,2,1)}},256);groundTex.repeat.set(1300,1300)
const roofTex=texture(c=>{c.fillStyle='#e1ded4';c.fillRect(0,0,256,256);for(let y=0;y<256;y+=32){for(let x=-16+(y%64)/2;x<256;x+=32){c.fillStyle='#a2a7a6';c.fillRect(x,y,32,2);c.fillRect(x,y,2,32);c.fillStyle='#eeeae2';c.fillRect(x+2,y+2,28,1)}}grain(c,256,15)},256)
const groundMat=new T.MeshStandardMaterial({vertexColors:true,map:groundTex,roughness:1}),groundGeo=new T.PlaneGeometry(10032,10032,GROUND_SEGMENTS,GROUND_SEGMENTS);groundGeo.rotateX(-Math.PI/2)
const ground=new T.Mesh(groundGeo,groundMat);scene.add(ground);ground.receiveShadow=true;let colors=new Float32Array(groundGeo.attributes.position.count*3),gc=new T.Color(),baseHeights=null,baseColors=null
function paintGround(s){let a=groundGeo.attributes.position;if(!baseHeights){baseHeights=new Float32Array(a.count);baseColors=new Float32Array(a.count*3);for(let i=0;i<a.count;i++){let x=a.getX(i),z=a.getZ(i),h=terrain(x,z),k=zone(x,z);baseHeights[i]=h;gc.set(k==='city'?0x9ba9ba:k==='lake'?0x537c99:h>550?0xd7e6ee:k==='mountain'?0x7a8e91:0x94af9d);gc.multiplyScalar(.91+hash(Math.floor(x/24),Math.floor(z/24),2)*.15);baseColors.set([gc.r,gc.g,gc.b],i*3)}}
let snowy=!!s?.rules.snow,snow=new T.Color(0xe3e9ed);for(let i=0;i<a.count;i++){let x=a.getX(i),z=a.getZ(i),c=s?.craters?.[Math.round(x/(s?.craterStep||24))+','+Math.round(z/(s?.craterStep||24))]||0;a.setY(i,Math.max(-500,baseHeights[i]-c)-.045);let b=i*3;if(c>.05){gc.set(0x665b4d);gc.multiplyScalar(.85+hash(Math.round(x/24),Math.round(z/24))*.32);colors[b]=gc.r;colors[b+1]=gc.g;colors[b+2]=gc.b}else if(snowy&&zone(x,z)!=='lake'){colors[b]=snow.r;colors[b+1]=snow.g;colors[b+2]=snow.b}else{colors[b]=baseColors[b];colors[b+1]=baseColors[b+1];colors[b+2]=baseColors[b+2]}}
a.needsUpdate=true;if(!groundGeo.getAttribute('color'))groundGeo.setAttribute('color',new T.BufferAttribute(colors,3));else groundGeo.attributes.color.needsUpdate=true;groundGeo.computeVertexNormals()}
paintGround(null)
const detailSize=mobile?144:240,detailGeo=new T.PlaneGeometry(detailSize,detailSize,detailSize/2,detailSize/2);detailGeo.rotateX(-Math.PI/2);
const detailTex=groundTex.clone();detailTex.repeat.set(37,37);const detailMat=new T.MeshStandardMaterial({vertexColors:true,map:detailTex,roughness:1});const detailGround=new T.Mesh(detailGeo,detailMat);detailGround.receiveShadow=true;scene.add(detailGround);let detailKey='',detailBounds={value:new T.Vector4(-1000,-1000,-999,-999)},detailColors=new Float32Array(detailGeo.attributes.position.count*3);
groundMat.onBeforeCompile=shader=>{shader.uniforms.detailBounds=detailBounds;shader.vertexShader='varying vec2 groundXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngroundXZ=position.xz;');shader.fragmentShader='uniform vec4 detailBounds; varying vec2 groundXZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(groundXZ.x>detailBounds.x && groundXZ.y>detailBounds.y && groundXZ.x<detailBounds.z && groundXZ.y<detailBounds.w)discard;')};
let flatDetail=false;
function detailTerrain(p,s){let x0=Math.round(p.x/24)*24,z0=Math.round(p.z/24)*24,local=localTerrainStamp(x0-detailSize/2,z0-detailSize/2,x0+detailSize/2,z0+detailSize/2),key=[x0,z0,s.rules.snow,local].join('|');if(key===detailKey)return;detailKey=key;detailGround.position.set(x0,0,z0);detailBounds.value.set(x0-detailSize/2,z0-detailSize/2,x0+detailSize/2,z0+detailSize/2);// The city centre is level. Reuse its detailed mesh until snow or terrain changes.
const flat=!local&&Math.hypot(x0,z0)+detailSize*.708+35<950;
const flatKey=flat?'city'+s.rules.snow:null;
if(flatKey&&flatDetail===flatKey)return;
flatDetail=flatKey;
let a=detailGeo.attributes.position,c=new T.Color();
for(let i=0;i<a.count;i++){let x=x0+a.getX(i),z=z0+a.getZ(i),base=flat?0:terrain(x,z),h=local?terrain(x,z,s):base,biome=flat?"city":zone(x,z);a.setY(i,h-.038);c.set(Math.abs(base-h)>.05?0x66503b:s.rules.snow&&biome!=='lake'?0xe3e9ed:biome==='city'?0x9ba9ba:biome==='lake'?0x537c99:h>550?0xd7e6ee:biome==='mountain'?0x7a8e91:0x94af9d);c.multiplyScalar(.91+hash(Math.floor(x/4),Math.floor(z/4),2)*.15);c.toArray(detailColors,i*3)}
a.needsUpdate=true;if(!detailGeo.attributes.color)detailGeo.setAttribute('color',new T.BufferAttribute(detailColors,3));else detailGeo.attributes.color.needsUpdate=true;detailGeo.computeVertexNormals();detailGeo.computeBoundingSphere()}
const roadMat=new T.MeshStandardMaterial({map:street,roughness:.96}),cutRoads=new Map(),roads=new T.InstancedMesh(box,roadMat,1200);scene.add(roads);roads.count=0;roads.frustumCulled=false;roads.receiveShadow=true
const lake=mesh(scene,new T.MeshPhongMaterial({color:0x5c9fca,transparent:true,opacity:.7,shininess:90}),-1100,-.15,-1920,1520,.1,1210,new T.CylinderGeometry(.5,.5,1,80))

const windows=texture(c=>{let n=256;c.fillStyle='#d3cec3';c.fillRect(0,0,n,n);grain(c,n,20);
c.fillStyle='#aeb0ad';c.fillRect(0,229,n,27);c.fillRect(0,0,n,12);c.fillStyle='#8a8c87';c.fillRect(0,229,n,3);
c.fillStyle='#777c7c';c.fillRect(30,37,196,165);c.fillStyle='#323c43';c.fillRect(35,42,186,155);
let g=c.createLinearGradient(0,42,0,197);g.addColorStop(0,'#839aa7');g.addColorStop(.38,'#687b86');g.addColorStop(1,'#2c414b');c.fillStyle=g;c.fillRect(40,47,176,145);
c.fillStyle='#bec9cd55';c.beginPath();c.moveTo(40,47);c.lineTo(120,47);c.lineTo(215,147);c.lineTo(215,185);c.closePath();c.fill();c.fillStyle='#5d6667';c.fillRect(123,42,7,155);c.fillRect(35,119,186,4);c.fillStyle='#e5e4db';c.fillRect(25,201,206,6);
},256)
const facade=new T.MeshStandardMaterial({map:windows,roughness:.87})
facade.onBeforeCompile=s=>s.vertexShader=s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_INSTANCING\nvMapUv.x*=max(1.,floor((abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz))/3.+.5));\nvMapUv.y*=max(1.,floor(length(instanceMatrix[1].xyz)/3.+.5));\n#endif')
const buildings=new T.InstancedMesh(box,facade,32000),roofs=new T.InstancedMesh(box,new T.MeshStandardMaterial({color:0xe5e1d8,map:roofTex,roughness:.92}),40000),trees=new T.InstancedMesh(new T.ConeGeometry(1,1,12),new T.MeshStandardMaterial({color:0x9aa69a,roughness:1}),10000)
for(let m of [buildings,roofs,trees]){scene.add(m);m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true}
const roofGeo=new T.BufferGeometry();roofGeo.setAttribute('position',new T.Float32BufferAttribute([-1,0,-1,1,0,-1,0,1,-1,-1,0,1,0,1,1,1,0,1,-1,0,-1,0,1,-1,0,1,1,-1,0,-1,0,1,1,-1,0,1,1,0,-1,1,0,1,0,1,1,1,0,-1,0,1,1,0,1,-1],3));roofGeo.computeVertexNormals();const gables=new T.InstancedMesh(roofGeo,new T.MeshStandardMaterial({color:0x777d80,roughness:.9,side:T.DoubleSide}),1600);scene.add(gables);gables.frustumCulled=false;gables.castShadow=true;gables.receiveShadow=true
const o=new T.Object3D()
function add(m,x,y,z,w,h,d,color){if(m.count>=m.instanceMatrix.count)return;o.position.set(x,y,z);o.scale.set(w,h,d);o.updateMatrix();if(color)m.setColorAt(m.count,new T.Color(color));m.setMatrixAt(m.count++,o.matrix)}
let region='',cubes=[],people={}
const cubeColors=[0x68e5ff,0xc594ff,0xffd36c],cubeShells=cubeColors.map((color,i)=>new T.MeshBasicMaterial({color,transparent:true,opacity:.39+i*.065,depthWrite:false})),cubeCores=cubeColors.map(color=>new T.MeshBasicMaterial({color}));let glass=cubeShells[0],edge=new T.EdgesGeometry(box),line=new T.LineBasicMaterial({color:0xffffff})
let groundSnow=null,rubbleMat=new T.MeshLambertMaterial({color:0x8e99a7}),rubble=new T.InstancedMesh(box,rubbleMat,4000);scene.add(rubble);rubble.frustumCulled=false
const trunk=new T.InstancedMesh(new T.CylinderGeometry(.20,.37,1,9),new T.MeshLambertMaterial({color:0x756252}),5000);scene.add(trunk);trunk.frustumCulled=false;trunk.castShadow=true;trunk.receiveShadow=true
const caveGroup=group(scene),caveBlocks=[],caveMat=new T.MeshLambertMaterial({color:0x6e7881}),caveFloor=new T.MeshLambertMaterial({color:0x535e68});
function caveBox(x,y,z,w,h,d,mat=caveMat){let m=mesh(caveGroup,mat,x,y,z,w,h,d);caveBlocks.push({x,y,z,w,h,d,color:mat.color.getStyle()});return m}
for(let r of caveRooms){caveBox(r.x,-500.5,r.z,r.w*2,1,r.d*2,caveFloor)
if(r!==caveRooms[0])caveBox(r.x,-500+r.h+.6,r.z,r.w*2,1.2,r.d*2)
for(let [axis,sign] of [[0,-1],[0,1],[1,-1],[1,1]]){let len=axis?r.w:r.d;for(let q=-len;q<len;q+=4){let x=axis?r.x+q+2:r.x+sign*r.w,z=axis?r.z+sign*r.d:r.z+q+2,tx=x+(axis?0:sign*.8),tz=z+(axis?sign*.8:0);if(caveAt(tx,tz))continue;caveBox(x,-500+r.h*.5,z,axis?4:1,r.h,axis?1:4)}}
if(r!==caveRooms[0])for(let k=-Math.max(r.w,r.d)+12;k<Math.max(r.w,r.d);k+=22){let x=r.w>r.d?r.x+k:r.x,z=r.w>r.d?r.z:r.z+k;mesh(caveGroup,new T.MeshBasicMaterial({color:0xc3dfff}),x,-500+r.h-.5,z,2,.15,1)}}
const starMat=new T.MeshBasicMaterial({color:0xffd46a,toneMapped:false}),fanMat=new T.MeshBasicMaterial({color:0x5de6e1,toneMapped:false}),spiralMat=new T.MeshBasicMaterial({color:0xf18ae9,toneMapped:false}),laserMat=new T.MeshBasicMaterial({color:0x81caff,toneMapped:false}),bulletMat=new T.MeshBasicMaterial({color:0xffddad}),projectileMats={星弾:starMat,扇状弾幕:fanMat,螺旋弾幕:spiralMat,直線光線:laserMat,拳銃:bulletMat,連射銃:bulletMat,散弾銃:bulletMat};
const cyanMat=new T.MeshBasicMaterial({color:0x99ffe8,toneMapped:false}),pinkMat=new T.MeshBasicMaterial({color:0xfec8ff,toneMapped:false}),iceMat=new T.MeshBasicMaterial({color:0xa7e9ff,toneMapped:false}),slashMat=new T.MeshBasicMaterial({color:0xefeaff,toneMapped:false});Object.assign(projectileMats,{追尾弾:cyanMat,円環弾幕:pinkMat,星雨:starMat,時空斬撃:slashMat,真空断層:slashMat,分裂弾:cyanMat,隕石:starMat,流星群:starMat,星冠弾:starMat,氷嵐:iceMat});
const dynamicObjects=new Map(),sparkMat=new T.MeshBasicMaterial({color:0xffefb9,transparent:true,opacity:.65}),shieldMat=new T.MeshPhongMaterial({color:0x84d7ff,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide})
function angularRubble(){let geo=new T.IcosahedronGeometry(.67,0),a=geo.attributes.position;for(let i=0;i<a.count;i++){let x=a.getX(i),y=a.getY(i),z=a.getZ(i),k=.83+.22*hash(Math.round(x*100),Math.round(y*100),Math.round(z*100));a.setXYZ(i,x*k,y*k,z*k)}a.needsUpdate=true;geo.computeVertexNormals();return geo}
const debrisGeo=angularRubble(),rockMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.95}),earthMat=new T.MeshStandardMaterial({color:0xffffff,roughness:1}),woodMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.9}),fieldMat=new T.MeshBasicMaterial({color:0x0b247f,transparent:true,opacity:.42,depthWrite:false}),redMat=new T.MeshBasicMaterial({color:0xff5046,transparent:true,opacity:.95,depthWrite:false}),violetMat=new T.MeshBasicMaterial({color:0xb276ff,transparent:true,opacity:.95,depthWrite:false})
const vortexMat=new T.MeshBasicMaterial({color:0xc9e8e8,transparent:true,opacity:.16,depthWrite:false}),pressureMat=new T.MeshBasicMaterial({color:0x65f2cb,transparent:true,opacity:.78,depthWrite:false});
function chippedPanel(){let g=new T.BoxGeometry(1,1,1,2,2,2),p=g.attributes.position;for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i),h=hash(Math.round(x*19),Math.round(y*23),Math.round(z*29));if(Math.abs(x)>.49&&Math.abs(z)>.49){x*=.79+.19*h;z*=.81+.17*h}if(Math.abs(y)>.49)y*=.92+.08*h;p.setXYZ(i,x,y,z)}g.computeVertexNormals();return g}
const panelGeo=chippedPanel();
const panelMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.92,map:roofTex}),soilColors=[0x73513b,0x553e2c,0x8c694b,0x624b37],concreteColors=[0xaaa59c,0xc2beb3,0x7c858b,0x9e9c8e];
const debrisMeshes=[new T.InstancedMesh(debrisGeo,rockMat,2496),new T.InstancedMesh(box,woodMat,2496),new T.InstancedMesh(debrisGeo,earthMat,2496),new T.InstancedMesh(panelGeo,panelMat,2496),new T.InstancedMesh(debrisGeo,new T.MeshStandardMaterial({color:0xa5e9f1,transparent:true,opacity:.57,roughness:.19,metalness:.16,side:T.DoubleSide,depthWrite:false}),600)];
for(const m of debrisMeshes){scene.add(m);m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage)}
const rubbleDrawPose=new Map(),sections=new Map(),chips=new Map(),rubbleDummy=new T.Object3D();
// Render the surviving material polygons with the same geometry used by
// collision. Each contour has an actual fracture face and material thickness.
const fractureWall=new T.MeshStandardMaterial({map:windows,roughness:.9,side:T.DoubleSide});
const fractureFloor=new T.MeshStandardMaterial({map:roofTex,roughness:.96,side:T.DoubleSide});
const fractureEdge=new T.MeshStandardMaterial({color:0x95918a,roughness:1,side:T.DoubleSide});
function cutsBuilder(){return {walls:{pos:[],uv:[]},floors:{pos:[],uv:[]},edges:{pos:[],uv:[]}}}
function cutGeometry(builder,part,polys,offset){
 const f=frame(part),list=part.kind==='slab'?builder.floors:builder.walls,edge=builder.edges;
 const tri=(buf,a,b,c,side)=>{for(let p of [a,b,c]){const xyz=f.xyz(p[0],p[1],p[2]);buf.pos.push(xyz[0]-offset[0],xyz[1]-offset[1],xyz[2]-offset[2]);buf.uv.push(p[0]/f.w+.5,p[1]/f.h+.5)}};
 const point=(p,n)=>[p[0],p[1],n];
 for(let p of polys){
  for(let n of [-f.t*.5,f.t*.5])for(let j=1;j<p.length-1;j++)tri(list,point(p[0],n),point(p[j],n),point(p[j+1],n));
  for(let j=0;j<p.length;j++){let a=p[j],b=p[(j+1)%p.length],n=f.t*.5;tri(edge,point(a,-n),point(b,-n),point(b,n));tri(edge,point(a,-n),point(b,n),point(a,n))}
 }
}
function finishCuts(root,builder){
 for(let [data,mat] of [[builder.walls,fractureWall],[builder.floors,fractureFloor],[builder.edges,fractureEdge]]){
  if(!data.pos.length)continue;let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data.pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));g.computeVertexNormals();
  let m=new T.Mesh(g,mat);m.userData.cutGeometry=true;m.receiveShadow=true;m.castShadow=true;root.add(m)
 }
}
function emitStorey(wall,slab,b,f,s,color,offset,builder,falling=false){
 let st=b.w*2/GRID,y=b.base+f*3,dx=b.x-offset[0],dy=y-offset[1],dz=b.z-offset[2];
 if(emptyFloor(s,b.id,f))return;
 const isGone=part=>falling?(!!s.broken[part.key]||blastGone(s,b,part.ix,part.iz,f,part.kind)):brokenPiece(s,b,part.ix,part.iz,f,part.kind);
 const panel=(kind,ix,iz)=>piece(b,b.x-b.w+(ix+.5)*st,b.z-b.w+(iz+.5)*st,y+1.5,kind);
 function emit(part){if(isGone(part))return;let poly=s.cuts?.[part.key];if(poly){cutGeometry(builder,part,poly,offset);return}let x=part.px-offset[0],h=part.py-offset[1],z=part.pz-offset[2];
  if(part.kind==='wallX')add(wall,x,h,z,.44,3,st,color);
  else if(part.kind==='wallZ')add(wall,x,h,z,st,3,.44,color);
  else add(slab,x,h,z,st,.16,st,0xd9e2ef)
 }
 for(let side of [0,GRID-1])for(let kind of ['wallX','wallZ']){
  let parts=Array.from({length:GRID},(_,k)=>panel(kind,kind==='wallX'?side:k,kind==='wallX'?k:side)),door=f===0&&kind==='wallZ'?(side===0?2:GRID-3):-1;
  if(door<0&&parts.every(p=>!isGone(p)&&!s.cuts?.[p.key])){
   let a=side===0?-1:1;if(kind==='wallX')add(wall,dx+a*(b.w-.22),dy+1.5,dz,.44,3,b.w*2,color);else add(wall,dx,dy+1.5,dz+a*(b.w-.22),b.w*2,3,.44,color);
  }else for(let k=0;k<GRID;k++)if(k!==door)emit(parts[k]);
 }
 let damaged=!!s.broken[b.id+':blast,'+f]?.slice(1).some(Boolean);for(let k=0;k<GRID&&!damaged;k++)for(let j=0;j<GRID;j++){let key=b.id+':slab,'+k+','+j+','+f;if(s.broken[key]||s.cuts?.[key]||s.broken[b.id+':'+k+','+j+','+f]){damaged=true;break}}
 if(!damaged)add(slab,dx,dy+2.94,dz,b.w*2,.16,b.w*2,0xd9e2ef);
 else for(let k=0;k<GRID;k++)for(let j=0;j<GRID;j++)emit(panel('slab',k,j));
}
function sectionMask(s,source,from,to){
 let result='';
 for(let f=from;f<to;f++)result+='|'+(s.broken[source+':blast,'+f]||'');
 return result
}
function structureVisual(d,s){
 let {source,from,to}=d.structure,count=to-from;
 let root=new T.Group(),wall=new T.InstancedMesh(box,facade,count*GRID*4),slab=new T.InstancedMesh(box,panelMat,count*GRID*GRID);
 for(let m of [wall,slab]){m.count=0;m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;root.add(m)}
 let [i,j]=source.split(',').map(Number),b=building(i,j),color=[0xd3d0c8,0xdac0a4,0xb8c3c7,0xe3ded5][Math.floor(hash(i,j,4)*4)],builder=cutsBuilder(),offset=[b.x,b.base+(from+to)*1.5,b.z];
 for(let f=from;f<to;f++)emitStorey(wall,slab,b,f,s,color,offset,builder,true);
 finishCuts(root,builder);
 for(let m of [wall,slab])uploadUsedInstances(m)
 root.userData.section=d.structure;root.userData.mask=sectionMask(s,source,from,to);
 scene.add(root);return root;
}
function exactChip(d){
 let data=[],poly=d.outline,trans=(p,n)=>d.axis===0?[n,p[1],p[0]]:d.axis===2?[p[0],p[1],n]:[p[0],n,p[1]],tri=(a,b,c)=>data.push(...a,...b,...c);
 for(let n of [-.5,.5])for(let i=1;i<poly.length-1;i++)tri(trans(poly[0],n),trans(poly[i],n),trans(poly[i+1],n));
 for(let i=0;i<poly.length;i++){let a=poly[i],b=poly[(i+1)%poly.length];tri(trans(a,-.5),trans(b,-.5),trans(b,.5));tri(trans(a,-.5),trans(b,.5),trans(a,.5))}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data,3));g.computeVertexNormals();let m=new T.Mesh(g,d.kind===4?debrisMeshes[4].material:fractureEdge);m.receiveShadow=true;m.castShadow=!mobile&&d.kind!==4;scene.add(m);return m
}
let sectionRevision=-1,previousRubble=null,rubbleSettled=false,rubbleX=Infinity,rubbleZ=Infinity;
function drawRubble(s,p,dt){
 const version=s.staticRevision??s.revision;
 if(sectionRevision!==version){
  sectionRevision=version;rubbleSettled=false;
  for(const [id,m] of sections){
   const {source,from,to}=m.userData.section;
   if(m.userData.mask===sectionMask(s,source,from,to))continue;
   scene.remove(m);m.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.userData.cutGeometry)o.geometry.dispose()});sections.delete(id)
  }
 }
 if(s.staticRevision!==undefined&&rubbleSettled&&previousRubble===s.debris&&Math.hypot(p.x-rubbleX,p.z-rubbleZ)<3)return;
 previousRubble=s.debris;rubbleSettled=true;rubbleX=p.x;rubbleZ=p.z;
 for(let m of debrisMeshes)m.count=0;
 let present=new Set(),sectionIds=new Set(),chipIds=new Set(),a=1-Math.exp(-dt*22);
 for(const d of s.debris||[]){
  if(d.removed)continue;const distance=Math.hypot(d.x-p.x,d.z-p.z);if(distance>(d.structure?1400:mobile?250:300))continue;
  present.add(d.id);let r=rubbleDrawPose.get(d.id);
  if(!r){r={x:d.x,y:d.y,z:d.z,rx:d.rx||0,rz:d.rz||0};rubbleDrawPose.set(d.id,r)}
  for(let k of ['x','y','z','rx','rz']){let target=d[k]||0,diff=target-r[k];if(Math.abs(diff)<.008)r[k]=target;else{r[k]+=diff*a;rubbleSettled=false}}
  if(d.structure&&s.openWorld&&s.collapsed?.[d.structure.source]===undefined)continue;
  if(d.structure&&distance<(mobile?110:195)){sectionIds.add(d.id);let m=sections.get(d.id);if(!m){m=structureVisual(d,s);sections.set(d.id,m)}m.position.set(r.x,r.y,r.z);m.rotation.set(r.rx,0,r.rz);continue}
  if(d.outline?.length>=3&&distance<55&&chipIds.size<(mobile?18:40)){chipIds.add(d.id);let m=chips.get(d.id);if(!m){m=exactChip(d);chips.set(d.id,m)}m.position.set(r.x,r.y,r.z);m.rotation.set(r.rx,0,r.rz);m.scale.set(d.sx,d.sy,d.sz);continue}
  let m=debrisMeshes[d.kind===4?4:d.wood?1:d.kind===2?2:d.size>1.4?3:0];
  if(m.count>=m.instanceMatrix.count)continue;
  rubbleDummy.position.set(r.x,r.y,r.z);rubbleDummy.rotation.set(r.rx,0,r.rz);rubbleDummy.scale.set(d.sx||d.size,d.sy||d.size,d.sz||d.size);rubbleDummy.updateMatrix();
  m.setMatrixAt(m.count,rubbleDummy.matrix);
  let colors=d.kind===2?soilColors:d.kind===4?[0xc2f4ff,0x99d0df,0xe6f9ff]:concreteColors;let col=d.wood?0x966c44:colors[Math.floor(hash(d.id,43)*colors.length)];m.setColorAt(m.count,new T.Color(col));m.count++;
 }
 for(let [k,v] of sections)if(!sectionIds.has(k)){scene.remove(v);v.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.userData.cutGeometry)o.geometry.dispose()});sections.delete(k)}
 for(let [k,m] of chips)if(!chipIds.has(k)){scene.remove(m);m.geometry.dispose();chips.delete(k)}
 for(let k of rubbleDrawPose.keys())if(!present.has(k))rubbleDrawPose.delete(k);
 for(let m of debrisMeshes)uploadUsedInstances(m)
}
const heavyBeamMat=new T.MeshBasicMaterial({color:0xffdc82,transparent:true,opacity:.64,depthWrite:false,toneMapped:false}),lightningBeamMat=new T.MeshBasicMaterial({color:0xdbe6ff,transparent:true,opacity:.88,depthWrite:false,toneMapped:false});
const beamGeo=new T.CylinderGeometry(.5,.5,1,8),beamCoreGeo=new T.CylinderGeometry(.5,.5,1,8),starGeo=new T.IcosahedronGeometry(.5,0);const arcGeo=new T.TorusGeometry(.55,.018,6,44,Math.PI*1.55),glowGeo=new T.SphereGeometry(.64,14,10),coreGeo=new T.SphereGeometry(.29,12,8);
// View-dependent luminous shell, adapted from the existing combat-visuals Fresnel material.
function energyShell(color){return new T.ShaderMaterial({uniforms:{tint:{value:color}},vertexShader:'varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 n; varying vec3 v; uniform vec3 tint; void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.);gl_FragColor=vec4(tint,.08+.65*f);}',transparent:true,depthWrite:false,blending:T.AdditiveBlending})}
const energyCache=new Map();
function energyMaterials(mat){if(!energyCache.has(mat)){let col=mat.color.clone(),rim=new T.MeshBasicMaterial({color:col.clone().lerp(new T.Color(0xffffff),.4),transparent:true,opacity:.8,blending:T.AdditiveBlending,depthWrite:false}),core=new T.MeshBasicMaterial({color:mat===fieldMat?0xcadfff:col.clone().lerp(new T.Color(0xffffff),.8)});energyCache.set(mat,{rim,core,shell:energyShell(col)})}return energyCache.get(mat)}
const shotBatches=new Map(),shotDummy=new T.Object3D(),shotDirection=new T.Vector3(),forwardAxis=new T.Vector3(0,0,1);
const starTypes=new Set(['星弾','星雨','隕石','流星群','星冠弾','氷嵐']),gunTypes=new Set(['拳銃','連射銃','散弾銃']);
function drawBatchedShot(d,lead){
 let m=shotBatches.get(d.type);
 if(!m){m=new T.InstancedMesh(starTypes.has(d.type)?starGeo:ball,projectileMats[d.type],256);m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.count=0;shotBatches.set(d.type,m);scene.add(m)}
 if(m.count>=m.instanceMatrix.count)return;
 shotDummy.position.set(d.x+(d.vx||0)*lead,d.y+(d.vy||0)*lead,d.z+(d.vz||0)*lead);
 shotDirection.set(d.vx||0,d.vy||0,d.vz||0).normalize();shotDummy.quaternion.identity();if(shotDirection.lengthSq()>.01)shotDummy.quaternion.setFromUnitVectors(forwardAxis,shotDirection);
 let r=d.r*2;shotDummy.scale.setScalar(r);
 if(d.type==='直線光線')shotDummy.scale.set(r*.8,r*.8,r*6);
 if(d.type==='時空斬撃'||d.type==='真空断層')shotDummy.scale.set(r*(d.type==='真空断層'?2.4:2.5),.12,r*.53);
 if(d.type==='氷嵐')shotDummy.scale.set(r*.72,r*.72,r*2);
 if(d.type==='追尾弾')shotDummy.scale.set(r*.65,r*.65,r*2.8);
 if(gunTypes.has(d.type))shotDummy.scale.set(.07,.07,.55);
 shotDummy.updateMatrix();m.setMatrixAt(m.count++,shotDummy.matrix)
}
function matType(x){return !!projectileMats[x]}
function objects(s,p,dt,snapshotAge){drawRubble(s,p,dt);let active=new Set(),lead=visualLead(snapshotAge,.055);for(const m of shotBatches.values())m.count=0;for(let [kind,list] of [['shot',s.shots||[]],['field',s.fields||[]]])for(let d of list){let distance=Math.hypot(d.x-p.x,d.y-p.y,d.z-p.z);if(distance>(kind==='field'?800:mobile?610:1020))continue;if(kind==='shot'&&projectileMats[d.type]){drawBatchedShot(d,lead);continue}let key=kind+d.id;active.add(key);let m=dynamicObjects.get(key);if(m&&m.userData.shotType!==d.type){scene.remove(m);dynamicObjects.delete(key);m=null}if(!m){let mat=kind==='debris'?(d.wood?woodMat:d.kind===2?earthMat:rockMat):kind==='field'?(d.type==='旋風'?vortexMat:fieldMat):d.type==='合成弾'?violetMat:d.type==='圧縮弾'?pressureMat:projectileMats[d.type]||redMat;m=mesh(scene,mat,0,0,0,1,1,1,kind==='debris'?(d.wood?box:debrisGeo):['星弾','星雨','隕石','流星群','星冠弾','氷嵐'].includes(d.type)?starGeo:ball);dynamicObjects.set(key,m);m.userData.shotType=d.type
if(kind==='debris'){m.castShadow=true;m.receiveShadow=true}else if(!projectileMats[d.type]){let energy=energyMaterials(mat);m.add(new T.Mesh(glowGeo,energy.shell));m.add(new T.Mesh(coreGeo,energy.core));for(let i=0;i<(mobile?2:3);i++){let r=new T.Mesh(arcGeo,energy.rim);r.rotation.set(i*1.04,.6+i*.9,i*1.1);m.add(r)}
if(d.type==='斥力'||d.type==='合成弾'){let tail=new T.Mesh(new T.ConeGeometry(.42,2.8,20,1,true),new T.MeshBasicMaterial({color:mat.color,transparent:true,opacity:.3,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));tail.rotation.x=-Math.PI/2;tail.position.z=-1.3;m.add(tail);m.userData.trail=true}
if(kind==='field'){let geom=new T.BufferGeometry(),arr=new Float32Array((mobile?36:64)*3);geom.setAttribute('position',new T.BufferAttribute(arr,3));let dust=new T.Points(geom,new T.PointsMaterial({color:d.type==='旋風'?0xc2b7a7:0xb6e8ff,size:d.type==='旋風'?.14:.07,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending}));m.add(dust);m.userData.dust=dust}
}}
m.position.set(d.x+(kind==='shot'?(d.vx||0)*lead:0),d.y+(kind==='shot'?(d.vy||0)*lead:0),d.z+(kind==='shot'?(d.vz||0)*lead:0));m.visible=Math.hypot(d.x-p.x,d.y-p.y,d.z-p.z)<1100
if(kind==='debris'){m.scale.set(d.sx||d.size,d.sy||d.size*.65,d.sz||d.size*.82);m.rotation.set(d.rx,0,d.rz)}else{let r=kind==='field'?(d.type==='旋風'?Math.max(2,d.r*.19):4.8+Math.sin(s.time*8)*.25):d.r*2;m.scale.setScalar(r);if(m.userData.trail){m.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(d.vx,d.vy,d.vz).normalize())}else if(matType(d.type)){m.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(d.vx,d.vy,d.vz).normalize());if(d.type==='直線光線')m.scale.set(r*.8,r*.8,r*6);if(d.type==='時空斬撃'||d.type==='真空断層')m.scale.set(r*(d.type==='真空断層'?2.4:2.5),.12,r*.53);if(d.type==='氷嵐')m.scale.set(r*.72,r*.72,r*2.0);if(d.type==='追尾弾')m.scale.set(r*.65,r*.65,r*2.8);if(['拳銃','連射銃','散弾銃'].includes(d.type))m.scale.set(.07,.07,.55)}else m.rotation.set(.3,s.time*6,s.time*2);if(m.userData.dust){let a=m.userData.dust.geometry.attributes.position;for(let i=0;i<a.count;i++){let f=(hash(i,2)+s.time*-.42)%1;if(f<0)f+=1;let r=.65+4.8*f,theta=i*2.399+s.time*1.3,yy=hash(i,4)*2-1,h=Math.sqrt(1-yy*yy);if(d.type==='旋風'){let yy2=.15+f*3.5;r=.22+f*2.5;a.setXYZ(i,r*Math.cos(theta),yy2,r*Math.sin(theta))}else a.setXYZ(i,r*h*Math.cos(theta),r*yy,r*h*Math.sin(theta))}a.needsUpdate=true}}}
for(const m of shotBatches.values())uploadUsedInstances(m);
for(let beam of s.beams||[]){let key='beam'+beam.id;active.add(key);let m=dynamicObjects.get(key);if(!m){m=mesh(scene,beam.type==='天衝砲'?heavyBeamMat:beam.type==='雷嵐'||beam.type==='雷柱'?lightningBeamMat:laserMat,0,0,0,1,1,1,beamGeo);let glow=new T.Mesh(beamCoreGeo,new T.MeshBasicMaterial({color:0xefffff,transparent:true,opacity:.65,depthWrite:false}));glow.scale.set(.45,1,.45);m.add(glow);dynamicObjects.set(key,m)}let from=new T.Vector3(beam.x,beam.y,beam.z),to=new T.Vector3(beam.ex,beam.ey,beam.ez),dir=to.clone().sub(from);m.position.copy(from.add(to).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize());let width=beam.r?beam.r*2:beam.type==='雷柱'?1.4:beam.type==='稲妻'?.36:1.25;m.scale.set(width,dir.length(),width);m.visible=true}
for(let [key,m] of dynamicObjects)if(!active.has(key)){scene.remove(m);if(m.userData.dust){m.userData.dust.geometry.dispose();m.userData.dust.material.dispose()}if(m.userData.trail){let tail=m.children.at(-1);tail?.geometry?.dispose();tail?.material?.dispose()}dynamicObjects.delete(key)}}
function cutRoad(b,s){
 let stamp=terrainTiles.get(b.id)||'',old=cutRoads.get(b.id);if(old?.stamp===stamp)return;
 if(old){scene.remove(old.mesh);old.mesh.geometry.dispose()}
 let pos=[],uv=[],n=24,st=48/n;
 function pt(i,j){let x=b.x-24+i*st,z=b.z-24+j*st,h=terrain(x,z,s);return {x,z,y:h+.025,u:i/n,v:1-j/n,ok:Math.abs(terrain(x,z)-h)<.07}}
 function tri(a,b,c){if(!a.ok||!b.ok||!c.ok)return;for(let q of [a,b,c]){pos.push(q.x,q.y,q.z);uv.push(q.u,q.v)}}
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){let a=pt(i,j),b=pt(i,j+1),c=pt(i+1,j+1),d=pt(i+1,j);tri(a,b,c);tri(a,c,d)}
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
 let m=new T.Mesh(geo,roadMat);m.receiveShadow=true;scene.add(m);cutRoads.set(b.id,{stamp,mesh:m})
}
let lastTown=0,lastCell='',staticCuts=new T.Group(),terrainRef=null,terrainMoundsRef=null,terrainSnow=null,terrainTiles=new Map(),damageTiles=new Map(),damageFloors=new Map(),brokenRef=null,cutsRef=null,collapsedRef=null,visualRevision=-1,stampEpoch=0,areaCache=new Map(),coarseStamp="",coarsePainted="",coarseAt=0;scene.add(staticCuts);
function localTerrainStamp(x0,z0,x1,z1){
 const a=Math.floor(x0/48),b=Math.floor(z0/48),c=Math.floor(x1/48),d=Math.floor(z1/48),key=[a,b,c,d].join(',');
 let v=areaCache.get(key);if(v===undefined){v=tileAreaStamp(terrainTiles,a,b,c,d);if(areaCache.size>64)areaCache.clear();areaCache.set(key,v)}return v
}
function refreshVisualIndexes(s){
 const rev=s.staticRevision??s.revision??0,mutable=s.staticRevision===undefined&&rev!==visualRevision;
 let changed=false;
 if(terrainRef!==s.craters||terrainMoundsRef!==s.mounds||mutable){
  terrainRef=s.craters;terrainMoundsRef=s.mounds;terrainTiles=terrainTileIndex(s.craters,s.mounds,s.craterStep||24);areaCache.clear();changed=true;
  const step=s.craterStep||24;coarseStamp=Object.entries(s.craters||{}).filter(([k])=>{let [x,z]=k.split(',').map(Number);return (x*step+5016)%48===0&&(z*step+5016)%48===0}).sort((a,b)=>a[0].localeCompare(b[0])).map(e=>e.join(':')).join('|');
 }
 if(brokenRef!==s.broken||cutsRef!==s.cuts||collapsedRef!==s.collapsed||mutable){
  brokenRef=s.broken;cutsRef=s.cuts;collapsedRef=s.collapsed;let index=damageTileIndex(s.broken,s.cuts,s.collapsed);damageTiles=index.tiles;damageFloors=index.floors;changed=true
 }
 if(terrainSnow!==s.rules.snow){terrainSnow=s.rules.snow;if(groundSnow!==terrainSnow){groundSnow=terrainSnow;paintGround(s);coarsePainted=coarseStamp;coarseAt=performance.now()}changed=true}
 if(coarseStamp!==coarsePainted&&performance.now()-coarseAt>1200){paintGround(s);coarsePainted=coarseStamp;coarseAt=performance.now()}
 if(changed)stampEpoch++;
 visualRevision=rev
}
let lastStampInput='',lastNearbyStamp='';
function town(p,s){
 refreshVisualIndexes(s);
 let i=Math.round(p.x/48),j=Math.round(p.z/48),radius=mobile?8:15,cell=i+','+j+','+Math.floor(p.y/15),stampInput=[cell,stampEpoch,radius,s.rules.snow].join('/');
 if(lastStampInput!==stampInput){lastStampInput=stampInput;lastNearbyStamp=[cell,s.rules.snow,tileAreaStamp(damageTiles,i-radius,j-radius,i+radius,j+radius),tileAreaStamp(terrainTiles,i-radius,j-radius,i+radius,j+radius)].join('/')}
 let key=lastNearbyStamp;
 if(renderer?.isWebGLRenderer)detailTerrain(p,s);
 if(region!==key&&(cell!==lastCell||performance.now()-lastTown>220)){
 region=key;lastCell=cell;lastTown=performance.now();
 for(let [id,m] of cutRoads){let [x,z]=id.split(',').map(Number);if(!terrainTiles.has(id)||Math.hypot(x-i,z-j)>radius+3){scene.remove(m.mesh);m.mesh.geometry.dispose();cutRoads.delete(id)}}
 buildings.count=roofs.count=trees.count=trunk.count=roads.count=rubble.count=gables.count=0;
 for(let m of staticCuts.children.slice()){staticCuts.remove(m);m.geometry.dispose()}
 let builder=cutsBuilder(),damaged=damageTiles,damagedFloors=damageFloors;
 for(let x=i-radius;x<=i+radius;x++)for(let z=j-radius;z<=j+radius;z++){let b=building(x,z),base=b.base,biome=zone(b.x,b.z),d=Math.hypot(b.x-p.x,b.z-p.z)
if(biome==='city'&&Math.abs(base)<.01){if(terrainTiles.has(b.id))cutRoad(b,s);else add(roads,b.x,-.04,b.z,48,.06,48)}
if(!b.h){if(d>(mobile?320:510))continue;for(let a=0;a<7;a++){let t=tree(x,z,a);if(!t||s.broken[t.id])continue;let {x:tx,z:tz,h}=t,y=terrain(tx,tz,s);add(trunk,tx,y+h*.21,tz,t.r*2,h*.42,t.r*2);for(let k=0;k<3;k++)add(trees,tx,y+h*(.47+k*.19),tz,h*(.42-k*.09),h*.45,h*(.42-k*.09),s.rules.snow?0xe2e8ec:0x42614b)}continue}
let color=[0xd3d0c8,0xdac0a4,0xb8c3c7,0xe3ded5][Math.floor(hash(x,z,4)*4)],floors=Math.ceil(b.h/3),step=b.w*2/GRID,collapse=s.collapsed?.[b.id]??floors,top=Math.min(floors,collapse)
if(s.broken[b.id])continue
// detailed exterior, door and floor slabs within 110 m; distant structures are merged.
let detail=d<(mobile?82:105)||damaged.has(b.id)&&d<(mobile?195:260);if(detail){
let low=Math.max(0,Math.floor((p.y-base)/3)-5),high=Math.min(top,Math.floor((p.y-base)/3)+12);
// Only floors with visible damage or floors near the observer need individual
// panels. Merge every uninterrupted run of undamaged distant storeys.
const damagedHere=damagedFloors.get(b.id)||new Set();
let run=-1;for(let f=0;f<=top;f++){
 let detailed=f<top&&(f>=low&&f<high||damagedHere.has(f));if(f<top&&!detailed){if(run<0)run=f;continue}
 if(run>=0){add(buildings,b.x,base+3*(run+f)/2,b.z,b.w*2,3*(f-run),b.w*2,color);run=-1}
 if(detailed)emitStorey(buildings,roofs,b,f,s,color,[0,0,0],builder,false)
}

}else if(top>0)add(buildings,b.x,base+top*1.5,b.z,b.w*2,top*3,b.w*2,color)
if(top>0){if(!detail)add(roofs,b.x,base+top*3+.08,b.z,b.w*2+.4,.18,b.w*2+.4);if(b.kind==='house'&&top===floors&&!damaged.has(b.id))add(gables,b.x,base+top*3,b.z,b.w+.4,2.6,b.w+.4,s.rules.snow?0xe6ebef:0x6e7071)}

}
finishCuts(staticCuts,builder);for(let m of [buildings,roofs,trees,trunk,roads,rubble,gables])uploadUsedInstances(m)
let n=0;for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){let c=cube(i+a,j+b),v=cubes[n++];if(!v){v=mesh(scene,glass,0,0,0,1.2,1.2,1.2);v.add(new T.LineSegments(edge,line));mesh(v,0x00badb,0,0,0,.52,.52,.52);cubes.push(v)}v.userData=c;v.position.set(c.x,c.y,c.z)}}
for(let v of cubes){let [i,j]=v.userData.id.split(',').map(Number),reward=cubeReward(i,j,s.cubeCycles?.[v.userData.id]||0);v.material=cubeShells[reward.tier];if(v.children[1])v.children[1].material=cubeCores[reward.tier];v.visible=!s.taken[v.userData.id]&&Math.hypot(v.userData.x-p.x,v.userData.z-p.z)<110;v.rotation.set(.35,s.time,.36);v.position.y=terrain(v.userData.x,v.userData.z,s)+1.15+.19*Math.sin(s.time*2)}}
const stopVisuals=new Map(),stopRingGeo=new T.TorusGeometry(1,.009,6,72),stopDomeGeo=new T.SphereGeometry(1,20,12);
const stopRingMat=new T.MeshBasicMaterial({color:0xdddbff,transparent:true,opacity:.65,depthWrite:false}),stopDomeMat=new T.MeshBasicMaterial({color:0xb8bcff,wireframe:true,transparent:true,opacity:.055,depthWrite:false});
function showTimeStops(s,p){let alive=new Set();for(let f of s.stops||[]){if(Math.hypot(f.x-p.x,f.z-p.z)>170)continue;alive.add(f.id);let g=stopVisuals.get(f.id);if(!g){g=new T.Group();let ring=new T.Mesh(stopRingGeo,stopRingMat);ring.rotation.x=-Math.PI/2;g.add(ring,new T.Mesh(stopDomeGeo,stopDomeMat));scene.add(g);stopVisuals.set(f.id,g)}g.position.set(f.x,f.y,f.z);g.scale.setScalar(f.r)}
 for(let [id,g] of stopVisuals)if(!alive.has(id)){scene.remove(g);stopVisuals.delete(id)}
}
function avatar(a){let root=group(scene),g=group(root),n=()=>group(g),arms=[n(),n()],legs=[n(),n()],elbows=[n(),n()],knees=[n(),n()],tail=n(),mouth=n(),eyes=[n(),n()];return {root,g,arms,legs,elbows,knees,tail,mouth,eyes,key:JSON.stringify(a)}}
// Neutral articulated loading proxy only. The selected VRM replaces it as soon
// as ready; the previous procedural character models are not restored.
const proxyLimb=new T.CylinderGeometry(.5,.42,1,10)
function proxy(a,look,fp,q,walk,hit,pitch){
 if(!a.proxy){let root=group(a.root),bones={},parts=[],body=group(root)
  const bone=(key,parent,x,y,z)=>{let b=group(parent,x,y,z);bones[key]={bone:b,rest:b.quaternion.clone()};return b}
  const bot=!!q.bot,skin=bot?'#919ba3':look.skin||'#d5b19e',coat=look.coat||'#445c72',pants=bot?'#424d57':look.pants||'#28313d';
  if(bot){mesh(body,coat,0,1.21,0,.39,.41,.25,box);mesh(body,0x3a444b,0,1.21,.133,.24,.20,.035,box);mesh(body,0x76d3df,0,1.31,.157,.11,.035,.018,box);mesh(body,pants,0,.88,0,.31,.22,.22,box);mesh(body,skin,0,1.60,0,.25,.26,.23,box);mesh(body,0x141e26,0,1.63,.125,.235,.086,.025,box);mesh(body,0x80e6ed,0,1.63,.142,.13,.021,.02,box)}else{mesh(body,coat,0,1.19,0,.36,.46,.23,ball);mesh(body,pants,0,.88,0,.31,.22,.22,ball);mesh(body,skin,0,1.58,0,.235,.29,.23,ball);mesh(body,look.hair||'#453c38',0,1.68,-.012,.24,.14,.23,ball)}
  for(let i=0;i<2;i++){let side=i?'right':'left',sign=i?1:-1;
   let upper=bone(side+'UpperArm',root,sign*.19,1.39,0),lower=bone(side+'LowerArm',upper,0,-.29,0),hand=bone(side+'Hand',lower,0,-.27,0)
   mesh(upper,coat,0,-.13,0,.115,.29,.115,proxyLimb);mesh(lower,skin,0,-.135,0,.093,.27,.093,proxyLimb);mesh(hand,skin,0,-.06,.012,.11,.12,.10,bot?box:ball);mesh(hand,skin,sign*.035,-.045,.048,.044,.075,.055,bot?box:ball);if(bot){mesh(lower,0x3d4851,0,0,0,.135,.11,.135,ball);mesh(upper,0x414b54,0,0,0,.145,.11,.145,ball)}
   let thigh=bone(side+'UpperLeg',root,sign*.098,.83,0),shin=bone(side+'LowerLeg',thigh,0,-.37,0),foot=bone(side+'Foot',shin,0,-.36,0)
   mesh(thigh,pants,0,-.185,0,.135,.37,.135,proxyLimb);mesh(shin,pants,0,-.18,0,.105,.36,.105,proxyLimb);mesh(foot,0x30363c,0,-.06,.05,.13,.12,.24,ball);parts.push(thigh)
  }
  a.proxy={root,bones,body,parts}
 }
 let m=a.proxy;m.root.visible=true;m.root.scale.setScalar(look.height||1);m.body.visible=!fp;for(let part of m.parts)part.visible=!fp;for(let o of Object.values(m.bones))o.bone.quaternion.copy(o.rest);m.root.updateWorldMatrix(true,false);poseLimbs(m,a.root,q,walk,hit,fp,pitch);return m
}
function weaponVisual(a,q,s){const guns=['拳銃','連射銃','散弾銃'];if(!a.weaponVisual){let root=group(a.root);root.position.set(.34,1.23,.27);let body=mesh(root,0x363b40,0,.03,.08,.10,.11,.30),grip=mesh(root,0x2e3235,0,-.08,-.01,.08,.18,.085);grip.rotation.x=-.16;let barrel=mesh(root,0x43474a,0,.03,.29,.06,.06,.2);let flash=mesh(root,0xffe6ab,0,.03,.43,.13,.13,.24,ball);a.weaponVisual={root,body,barrel,flash}}
let g=a.weaponVisual,long=q.weapon!=='拳銃',show=guns.includes(q.weapon)&&q.weaponUntil>s.time&&!q.castPower&&!(abilities[q.act]&&q.anim>.015);g.root.visible=show;g.body.visible=g.barrel.visible=show;g.root.children.forEach(m=>m.visible=show);if(!show)return;g.root.position.set(.34,1.15+(q.look.height||1)*.08,.27);g.root.rotation.x=(q.pitch||0);g.body.scale.z=long?.43:.25;g.barrel.position.z=long?.40:.25;g.barrel.scale.z=long?.27:.12;g.flash.position.z=long?.55:.34;g.flash.visible=guns.includes(q.act)&&q.anim>.30}

const remotePosition=new T.Vector3();let preview,previewKey,camPose=null;const renderQuality=new AdaptiveResolution(mobile)
const cameraMotion=new CameraMotion(),clamp01=x=>Math.max(0,Math.min(1,x))
const snowGeo=new T.BufferGeometry(),snowPositions=new Float32Array(600*3);for(let i=0;i<snowPositions.length;i++)snowPositions[i]=Math.random()*36-18;snowGeo.setAttribute('position',new T.BufferAttribute(snowPositions,3));let snowCloud=new T.Points(snowGeo,new T.PointsMaterial({color:0xffffff,size:.09,transparent:true,opacity:.85}));scene.add(snowCloud)

export function draw(s,id,yaw,pitch,edit,dt,firstPerson=false,cameraDistance=5.1,title=false,shakeEnabled=true,motionStrength=1,snapshotAge=0){
if(!renderer){let canvas=document.querySelector('#view');if(!canvas.getContext('webgl2',{antialias:!mobile}))throw Error('WebGL2対応のブラウザが必要です');renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.1:1.5,Math.sqrt(1150000/Math.max(1,canvas.clientWidth*canvas.clientHeight))));if(renderer.isWebGLRenderer){renderer.shadowMap.enabled=true;sun.shadow.mapSize.set(mobile?512:1280,mobile?512:1280);if(mobile){Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46});sun.shadow.camera.updateProjectionMatrix()};renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15}}
const vw=renderer.domElement.clientWidth||innerWidth,vh=renderer.domElement.clientHeight||innerHeight;
const resolutionChanged=renderQuality.update(dt),sizeChanged=cam.userData.size!==vw+'x'+vh;
if(resolutionChanged||sizeChanged){renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.1:1.5,Math.sqrt(1150000/Math.max(1,vw*vh)))*renderQuality.scale);renderer.setSize(vw,vh,false)}
if(sizeChanged){cam.aspect=vw/vh;cam.updateProjectionMatrix();cam.userData.size=vw+'x'+vh}
let p=title?{x:0,y:4,z:-12}:s.players[id]||{x:0,y:0,z:0};town(p,s);objects(s,p,dt,snapshotAge);showTimeStops(s,p);caveGroup.visible=p.y< -440;snowCloud.visible=!!s.rules.snow;snowCloud.position.set(p.x,p.y+8,p.z);if(snowCloud.visible){for(let k=1;k<snowPositions.length;k+=3){snowPositions[k]-=dt*2;if(snowPositions[k]<-18)snowPositions[k]+=36}snowGeo.attributes.position.needsUpdate=true}
sky.set(p.y< -450?0x26303b:s.rules.night?0x19203f:0xb7c7d0);scene.fog.color.copy(sky);hemi.intensity=p.y< -450?.9:s.rules.night?.6:1.25;scene.fog.density=p.y< -450?.0035:.00075;sun.intensity=p.y< -450?.5:s.rules.night?.25:2.5;sun.position.set(p.x-65,p.y+95,p.z+50);sun.target.position.set(p.x,p.y,p.z);if(renderer.isWebGLRenderer&&(!cam.userData.shadowTime||performance.now()-cam.userData.shadowTime>(mobile?(renderQuality.ms>28?1100:650):260))){renderer.shadowMap.needsUpdate=true;cam.userData.shadowTime=performance.now()}
const realFP=!!(firstPerson&&!edit&&!title&&p.id&&!p.dead);
// Short, bounded visual extrapolation smooths the 15Hz network snapshots without changing physics.
if(!edit&&!title){let location=new T.Vector3(p.x,p.y,p.z);
 const ahead=cameraLead(p,snapshotAge);
 if(ahead>0){
  const vx=p.vx||0,vz=p.vz||0,vy=p.vy||0,steps=Math.max(1,Math.ceil(Math.hypot(vx,vz)*ahead/.45));
  for(let k=1;k<=steps;k++){
   const t=ahead*k/steps,x=p.x+vx*t,z=p.z+vz*t;
   const y=p.y+vy*t-(p.air&&!p.dash&&!p.fly?.5*s.rules.gravity*t*t:0);
   if(block(s,x,z,y+.75)||block(s,x,z,y+1.45))break;
   const floor=floorAt(s,x,z,p.y);
   if(floor>y+.38)break;
   location.set(x,Math.max(floor,y),z);
  }
 }
 if(!camPose||camPose.distanceTo(location)>18)camPose=location;else camPose.lerp(location,1-Math.exp(-dt*(p.dash||p.impact?25:realFP?26:22)))
}
const motion=cameraMotion.update(p,s.fx,dt,realFP?floorAt(s,p.x,p.z,p.y):0,s.time,realFP,yaw,shakeEnabled?motionStrength:0,s.rules.speed);
const desiredFov=64+(realFP?motion.fov:0);if(Math.abs(cam.fov-desiredFov)>.045){cam.fov=desiredFov;cam.updateProjectionMatrix()}
for(let k in people)if(!s.players[k]||people[k].key!==JSON.stringify(s.players[k].look)){people[k].label?.remove();scene.remove(people[k].root);delete people[k]}
for(let q of Object.values(s.players)){let a=people[q.id]??=avatar(q.look),{root,g,legs,arms,tail,mouth}=a
let selfFP=realFP&&q.id===id;a.pid=q.id;let remoteDist=q.id===id?0:dist(p,q);root.visible=!q.dead&&!edit&&remoteDist<175;if(!root.visible)continue;let ahead=q.id!==id&&!q.freeze&&!q.grabbedBy&&!q.dead?visualLead(snapshotAge,.055):0,tx=q.x+(q.vx||0)*ahead,ty=q.y+(q.vy||0)*ahead,tz=q.z+(q.vz||0)*ahead;
let delta=Math.hypot(q.x-root.position.x,q.y-root.position.y,q.z-root.position.z);if(delta>40||!a.placed){root.position.set(q.x,q.y,q.z);a.placed=true}else root.position.lerp(remotePosition.set(tx,ty,tz),1-Math.exp(-dt*30));let face=(q.move>.4&&!q.anim&&!q.guard&&!q.stun&&!q.fly)?Math.atan2(q.vx,-q.vz):q.yaw;let targetAngle=Math.PI-face,deltaAngle=Math.atan2(Math.sin(targetAngle-root.rotation.y),Math.cos(targetAngle-root.rotation.y));root.rotation.y+=deltaAngle*Math.min(1,dt*13);if(selfFP){root.position.copy(camPose);root.rotation.y=Math.PI-yaw}attachImported(a,q.look.model||'preset:'+(q.look.preset??1),!!renderer.isWebGLRenderer&&!q.bot&&(q.id===id||remoteDist<(a.imported?76:55)));if(a.imported&&a.imported.root.scale.x!==(q.look.height||1))a.imported.root.scale.setScalar(q.look.height||1);if(!a.loading){a.loading=mesh(root,new T.MeshBasicMaterial({color:0x95dcff,transparent:true,opacity:.55,depthWrite:false}),0,1,0,.52,.52,.52,starGeo)}
a.loading.visible=false;a.g.visible=false;if(a.proxy)a.proxy.root.visible=false
let ax=((q.vx||0)-(a.prevVX??q.vx??0)),az=((q.vz||0)-(a.prevVZ??q.vz??0));a.prevVX=q.vx||0;a.prevVZ=q.vz||0;a.motionLean=(a.motionLean||0)+(Math.max(-.22,Math.min(.22,(ax*Math.cos(q.yaw)+az*Math.sin(q.yaw))*.075))-(a.motionLean||0))*Math.min(1,dt*9);let velocity=Math.min(16,Math.hypot(q.vx||0,q.vz||0)),walkSpeed=q.stun||q.fly||q.freeze||q.air||q.dash?0:velocity;a.stride=(a.stride||0)+Math.PI*2*(.65+1.25*Math.min(1,walkSpeed/16))*dt*(walkSpeed>.12?1:0);a.walkAmp=(a.walkAmp||0)+(Math.min(.85,walkSpeed*.105)-(a.walkAmp||0))*Math.min(1,dt*12);let walk=selfFP?motion.walk*.85:Math.sin(a.stride)*a.walkAmp;
if(q.anim>(a.netAnim||0)+.025||q.act!==a.netAct||q.combo!==a.netCombo)a.animTime=q.anim||0;else a.animTime=Math.max(0,(a.animTime||0)-dt);
a.netAnim=q.anim||0;a.netAct=q.act;a.netCombo=q.combo;
let phase=clamp01(1-(a.animTime||0)/(q.animDuration||.38)),hit=a.animTime>0?Math.sin(Math.PI*phase)**.75:0;
let poseQ={...q,step:selfFP?motion.step||0:0,breath:selfFP?.009*Math.sin(cameraMotion.clock*2.4):0,anim:a.animTime,actionPhase:phase,poseDt:Math.min(.09,(a.poseElapsed||0)+dt),motionLean:a.motionLean,castProgress:q.castPower?Math.min(1,(s.time-q.castStart)/(abilities[q.castPower]?.charge||.2)):0,weaponUntil:q.weaponUntil>s.time?q.weaponUntil:0};
let poseInterval=q.id===id?0:remoteDist>48?.14:remoteDist>24?.075:q.bot?.045:.04;a.poseElapsed=(a.poseElapsed||0)+dt;let poseNow=a.poseElapsed>=poseInterval||!a.posed;if(poseNow){a.poseElapsed=0;a.posed=true}

g.rotation.x=q.grabbedBy?-.65:q.stun?-.72*Math.min(1,Math.hypot(q.vx,q.vz)/35):q.pose==='寝る'?1.57:q.move>6?.16:0;g.rotation.y=q.anim&&q.act==='殴る'?Math.sin(hit)*.32:0;g.rotation.z=q.stun?Math.sin(s.time*9)*.25:0
g.position.y=q.pose==='座る'?.28:q.pose==='寝る'?.24:.84+Math.abs(walk)*.035+(q.move?0:Math.sin(s.time*2.5)*.009)
legs[0].rotation.x=q.pose==='座る'?-1.4:walk;legs[1].rotation.x=q.pose==='座る'?-1.4:-walk-(q.act==='蹴る'?hit*1.65:0)
arms[0].rotation.x=q.guard?-2.3:-walk;arms[1].rotation.x=q.guard?-2.3:q.pose==='手を振る'?-2.7:walk-hit*1.8
if(poseNow)animateImported(a,poseQ,poseQ.poseDt,walk,hit,selfFP,selfFP?pitch:q.pitch||0,!selfFP&&remoteDist<12);
if(a.imported){let arms=showOnlyArms(a.imported,selfFP);a.imported.root.visible=!selfFP||arms}
if(!a.imported){if(poseNow||!a.proxy)proxy(a,q.look,selfFP,poseQ,walk,hit,selfFP?pitch:q.pitch||0);else if(a.proxy)a.proxy.root.visible=true}
weaponVisual(a,q,s);if((q.castPower&&abilities[q.castPower]?.charge||abilities[q.act]&&a.animTime>0&&phase<.25)&&(a.imported||a.proxy)?.bones.rightHand){if(!a.castOrb){let mat=new T.MeshBasicMaterial({color:0xb9e5ff,transparent:true,opacity:.84});a.castOrb=mesh(root,mat,0,1,0,.14,.14,.14,ball)}let name=q.castPower||q.act,meta=abilities[name],progress=q.castPower?Math.max(0,Math.min(1,(s.time-q.castStart)/(meta.charge||1))):Math.max(0,1-phase*4);a.castOrb.visible=progress>.08;a.castOrb.material.color.set(meta.fxColor||meta.color);let model=a.imported||a.proxy,hand=model.bones.rightHand.bone.getWorldPosition(new T.Vector3());if(meta.gesture==='combine'&&model.bones.leftHand)hand.lerp(model.bones.leftHand.bone.getWorldPosition(new T.Vector3()),.5);a.castOrb.position.copy(root.worldToLocal(hand));a.castOrb.scale.setScalar(.10+progress*(meta.gesture==='combine'?.24:.15))}else if(a.castOrb)a.castOrb.visible=false;if(selfFP&&a.weaponVisual?.root.visible&&(a.imported||a.proxy)?.bones.rightHand){a.weaponVisual.root.position.copy(root.worldToLocal((a.imported||a.proxy).bones.rightHand.bone.getWorldPosition(new T.Vector3())));a.weaponVisual.root.rotation.x=pitch}if(a.elbows){a.elbows[0].rotation.x=q.guard?-1.4:q.holding?-1.0:Math.max(0,-walk)*.9;a.elbows[1].rotation.x=q.guard?-1.4:q.anim&&q.act==='殴る'?-.28:Math.max(0,walk)*.9;a.knees[0].rotation.x=q.pose==='座る'?1.4:Math.max(0,walk)*.8;a.knees[1].rotation.x=q.pose==='座る'?1.4:Math.max(0,-walk)*.8}if(q.holding){arms[0].rotation.x=arms[1].rotation.x=-1.4}if(!a.shield){a.shield=mesh(root,shieldMat,0,.95,0,2.5,2.5,2.5,ball)}a.shield.visible=!!q.shield;tail.rotation.x=.08+Math.sin(s.time*3)*.035+Math.abs(walk)*.35+(q.impact?Math.min(1.2,Math.hypot(q.vx,q.vz)*.01):0);if(tail.userData.cloth)tail.userData.cloth.rotation.x=-walk*.24;mouth.scale.y=.014+.038*(q.talk||0);for(let e of a.eyes)e.scale.y=(s.time+q.id.length)%4.8<.10?.08:1}
if(edit){if(previewKey!==JSON.stringify(edit)){if(preview)scene.remove(preview.root);preview=avatar(edit);previewKey=preview.key}
attachImported(preview,edit.model||'preset:'+(edit.preset??1),!!renderer.isWebGLRenderer);if(preview.imported)preview.imported.root.scale.setScalar(edit.height||1);preview.g.visible=false;preview.root.visible=true;preview.root.position.set(0,0,0);preview.root.rotation.y=.12+.32*Math.sin(performance.now()/1400);cam.position.set(0,.95,2.65);cam.lookAt(0,1,0);cam.setViewOffset(vw,vh,-vw*.23,0,vw,vh)}
else if(title){camPose=null;if(preview)preview.root.visible=false;if(cam.view?.enabled)cam.clearViewOffset();cam.position.set(-3.8,4.8,-21);cam.lookAt(7,7,120)}
else{if(preview)preview.root.visible=false;if(cam.view?.enabled)cam.clearViewOffset();let x=Math.sin(yaw),z=-Math.cos(yaw),l=cameraDistance,cp=Math.cos(pitch);
if(realFP){let eye=1.56*(p.look?.height||1);cam.position.set(camPose.x,camPose.y+eye,camPose.z);cam.lookAt(camPose.x+x*cp*10,camPose.y+eye-Math.sin(pitch)*10,camPose.z+z*cp*10)}
else{for(let k=.4;k<l;k+=.25){let b=block(s,p.x-x*k,p.z-z*k,p.y+1.4+pitch*k);if(b){l=k-.2;break}}let offset=Math.min(.48,l*.12);cam.position.set(camPose.x-x*cp*l-z*offset,camPose.y+1.24+Math.sin(pitch)*l,camPose.z-z*cp*l+x*offset);cam.lookAt(camPose.x+x*cp*28,camPose.y+1.24-Math.sin(pitch)*28,camPose.z+z*cp*28);if(l<1&&people[id])people[id].root.visible=false}}
// Keep the player's real aim unchanged; shake only the rendered first-person camera.
if(realFP&&shakeEnabled){cam.translateX(motion.x);cam.translateY(motion.y);cam.rotateX(motion.pitch);cam.rotateY(motion.yaw);cam.rotateZ(motion.roll)}
battleVfx.update(s,p,dt,renderer.domElement.height);
if(title)for(let v of cubes)v.visible=false;renderer.render(scene,cam,s);cam.updateMatrixWorld();
const placed=[];
for(const a of Object.values(people)){
 const q=s.players[a.pid];
 if(!q||edit||title||q.id===id||q.dead||(q.bot&&dist(p,q)>130)){
  if(a.label)a.label.hidden=true;
  continue
 }
 const d=dist(p,q),pt=a.markerPoint??=new T.Vector3();
 if(a.root.visible)pt.copy(a.root.position);else pt.set(q.x,q.y,q.z);
 pt.y+=2*(q.look.height||1);
 pt.applyMatrix4(cam.matrixWorldInverse);
 const back=pt.z>=0;
 let x,y;
 if(back){
  // Rear hemisphere maps to the lower edge, directly behind points down.
  x=pt.x; y=Math.max(.001,pt.z)
 }else{
  pt.applyMatrix4(cam.projectionMatrix);
  x=pt.x;y=-pt.y
 }
 const edge=back||Math.abs(x)>1||Math.abs(y)>1;
 if(q.bot&&edge){if(a.label)a.label.hidden=true;continue}
 let node=a.label;
 if(!node){
  node=a.label=document.createElement('div');
  node.style.cssText='position:absolute;pointer-events:none;transform:translate(-50%,-50%);font-size:12px;line-height:16px;white-space:nowrap;background:#10223dbb;padding:2px 5px;border-radius:4px';
  document.getElementById('gameStage').append(node)
 }
 const arrow=edge?'→↘↓↙←↖↑↗'[(Math.round(Math.atan2(y,x)/(.25*Math.PI))+8)%8]+' ':'';
 const name=Array.from(q.look.name||'名無し').slice(0,edge?6:12).join('');
 const label=arrow+name+(q.bot?'':' '+Math.round(d)+'m')+(edge||d>110?'':' '+Math.round(q.hp)+' HP');
 if(node.textContent!==label)node.textContent=label;
 node.hidden=false;
 const half=Math.min(vw*.46,8+Array.from(label).reduce((w,c)=>w+(c.charCodeAt(0)>127?13:8),0)/2);
 const scale=edge?1/Math.max(Math.abs(x),Math.abs(y)):1;
 const left=Math.min(vw-half,Math.max(half,(1+x*scale)*vw/2));
 const low=edge?Math.min(52,vh*.2):12,high=vh-(edge?36:12);
 const base=Math.max(low,Math.min(high,(1+y*scale)*vh/2-10));
 let top=base;
 if(!q.bot){
  for(let k=1;k<=placed.length*2;k++){
   if(!placed.some(b=>Math.abs(b.left-left)<half+b.half&&Math.abs(b.top-top)<21))break;
   const offset=Math.ceil(k/2)*22*(k%2?1:-1);
   if(base+offset>=low&&base+offset<=high)top=base+offset
  }
  placed.push({left,top,half})
 }
 node.style.left=Math.round(left)+'px';node.style.top=Math.round(top)+'px';
}
}
