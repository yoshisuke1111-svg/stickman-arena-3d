import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import {HandEngine,BONES} from '../tracking.mjs?v=2';
const $=s=>document.querySelector(s),scene=new T.Scene(),cam=new T.PerspectiveCamera(68,1,.035,175),r=renderer();
document.body.prepend(r.domElement);scene.add(cam);cam.rotation.order='YXZ';
function resize(){r.setPixelRatio(Math.min(1.6,devicePixelRatio,Math.sqrt(2300000/(innerWidth*innerHeight))));r.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
onresize=resize;resize();scene.fog=new T.FogExp2(0xffd8c4,.023);
scene.add(new T.HemisphereLight(0xfff7ef,0xffc3ce,1.85));const sun=new T.DirectionalLight(0xffdfad,2.1);sun.position.set(-22,30,-35);scene.add(sun);
const sky=new T.Mesh(new T.SphereGeometry(145,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 v;void main(){vec3 p=normalize(v);float d=distance(p,normalize(vec3(-.32,.235,-1.)));vec3 col=mix(vec3(1.,.83,.68),vec3(.96,.61,.64),smoothstep(.0,.27,p.y));col=mix(col,vec3(.32,.53,.73),smoothstep(.19,.81,p.y));col+=vec3(1.,.77,.39)*(.36*exp(-d*5.)+.65*(1.-smoothstep(.064,.067,d)));gl_FragColor=vec4(col,1.);}` }));scene.add(sky);
let seed=45678;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}const R=(a,b)=>a+(b-a)*rand(),pick=a=>a[Math.floor(rand()*a.length)],pi=Math.PI;
const geo={box:new T.BoxGeometry(),rock:new T.DodecahedronGeometry(1),cone:new T.ConeGeometry(1,1,8),cyl:new T.CylinderGeometry(1,1,1,8),roof:new T.CylinderGeometry(.22,1,1,4),disc:new T.CircleGeometry(1,16)};
const batches={},dummy=new T.Object3D(),obstacles=[];
function add(g,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,lit=true){dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix();(batches[g+(lit?'':'!')]??=[]).push([dummy.matrix.clone(),new T.Color(c)])}
const box=(...args)=>add('box',...args),rock=(...args)=>add('rock',...args),cyl=(...args)=>add('cyl',...args),cone=(...args)=>add('cone',...args);
const wood=0x643731,red=0xac382a,slate=0x343244;
function block(x,z,w,d){obstacles.push([x,z,w/2+.23,d/2+.23])}
function shade(x,z,w,d,y=.023){add('disc',0x697545,x,y,z,w,d,1,-pi/2)}
function path(x,z,w,d){box(0xd2ab79,x,.012,z,w,.015,d);for(let i=0;i<w*d*.8;i++)rock(pick([0xb8946d,0xe0bd8b]),x+R(-w/2,w/2),.021,z+R(-d/2,d/2),R(.025,.13),.008,R(.02,.08))}
for(let s of [-1,1]){
 for(let i=-12;i<=12;i++)for(let j=0;j<11;j++)box(0x8c9c57,i*4,-.55,s*(6.1+j*4.2),4,1.1,4.2);box(0x6b524d,0,-.53,s*4.1,100,.96,.3);
 for(let x=-39;x<40;x+=.57)if(Math.abs(x)>1.65)rock(pick([0x69616a,0x837974,0x625f5c]),x,-.22,s*R(3.75,4.15),R(.32,.78),R(.25,.62),R(.3,.65),0,R(0,6));
}
path(0,16,3.5,24);path(0,-18,3.6,28);path(0,-10,48,3);path(0,-22,29,3);path(-15,-16,2.5,12);path(12,-16,2.5,12);
box(0x479999,0,-.51,0,100,.02,8.3);
for(let i=0;i<470;i++)box(pick([0x78b6a7,0x387f89,0xf8d9a6]),R(-34,34),-.49,R(-3.9,3.9),R(.08,1.4),.008,R(.012,.08));
const bridge=z=>.74*Math.max(0,1-(z/5)**2);
for(let j=-20;j<=20;j++){
 const z=j*.25,y=bridge(z),a=Math.atan(.0592*z);
 box(j%3?0x97533b:0x85432f,0,y-.065,z,3.1,.17,.248,a);
 for(let s of [-1,1]){
 for(let v of [.32,.86])box(red,s*1.47,y+v,z,.13,.12,.27,a);
 if(j%4===0){box(red,s*1.47,y+.47,z,.16,1.1,.16);cyl(0x383444,s*1.47,y+1.06,z,.14,.1,.14);rock(0xcb904e,s*1.47,y+1.17,z,.085,.11,.085)}
 }
}
function lamp(x,z,y=0){
 box(wood,x,y+.68,z,.105,1.36,.105);box(slate,x,y+1.3,z,.48,.1,.48);
 add('box',0xffdb90,x,y+1.58,z,.37,.48,.37,0,0,0,false);
 for(let a of [-.2,.2])for(let b of [-.2,.2])box(wood,x+a,y+1.58,z+b,.038,.55,.038);
 add('roof',slate,x,y+1.98,z,.49,.3,.49,0,pi/4);rock(0xbc7941,x,y+2.17,z,.067,.1,.067);block(x,z,.38,.38)
}
for(let z of [-27,-16,-7,5.45,10,16])for(let s of [-1,1])lamp(s*2.06,z);
function house(x,z,w=5.6,d=4.6){
 block(x,z,w+.5,d+.5);shade(x,z,w*.78,d*.8);
 box(wood,x,.25,z,w+.64,.45,d+.68);box(0xf2d4a5,x,1.67,z,w,2.54,d);
 for(let s of [-1,1]){
 const front=z+s*(d/2+.025);
 for(let j=-2;j<=2;j++){let xx=x+j*w/5;box(wood,xx,1.61,front,w/5-.03,2.38,.08);add('box',j===0?0xf2bc77:0xffde9b,xx,1.73,front+s*.06,w/5-.14,1.58,.07,0,0,0,false);
 for(let k=-1;k<=1;k++)box(wood,xx+k*w/16,1.73,front+s*.11,.035,1.65,.045)}
 for(let h of [1.2,1.72,2.25,2.78])box(wood,x,h,front+s*.14,w,.053,.08);
 for(let j=-2;j<=2;j++)box(wood,x+s*(w/2+.04),1.67,z+d*j/4,.14,2.58,.14);
 for(let h of [.55,1,2.75])box(wood,x+s*(w/2+.04),h,z,.14,.12,d);
 }
 const roof=pick([0x413a49,0x4b4449,0x3b414c]);
 for(let s of [-1,1]){box(roof,x,3.55,z+s*d*.31,w+1.4,.22,d*.74,s*.48);
 for(let j=-1;j<=1;j++)box(wood,x,3.42,z+s*d*.31+j*.05,w+1.45,.14,d*.73,s*.48);
 for(let k=0;k<=(w+1.3)/.32;k++)box(0x5e5260,x-w/2-.63+k*.32,3.69,z+s*d*.31,.045,.065,d*.74,s*.48)}
 box(roof,x,4.36,z,w+1.7,.28,.32);box(wood,x,3.32,z,w,1.13,d*.38);
}
for(const [x,z] of [[-7,-15],[7,-15],[-16,-5.9],[16,-6.2],[-7,-26],[-21,-15],[22,-15],[-6,17],[8,20]])house(x,z,R(5.1,6.2),4.3);
function tower(x,z){block(x,z,6,6);box(0x857874,x,.38,z,6.4,.76,6.4);
 for(let j=0;j<5;j++){let y=.75+j*2.45,w=5-j*.57;
 box(red,x,y+1,z,w,2,w);for(let s of [-1,1]){for(let k=-1;k<=1;k++){box(wood,x+w*.37*k,y+1,z+s*w/2,w*.27,1.6,.13);box(0xffcb83,x+w*.37*k,y+1.15,z+s*w/2,w*.19,.98,.16)}
 box(red,x,y+.25,z+s*w*.62,w*1.26,.12,.12);box(red,x+s*w*.62,y+.25,z,.12,.12,w*1.26)}
 box(wood,x,y,z,w*1.28,.16,w*1.28);add('roof',slate,x,y+2.28,z,w*1.16,1.51,w*1.16,0,pi/4);
 for(let a of [-1,1])for(let b of [-1,1])rock(0x454150,x+a*w*.79,y+1.7,z+b*w*.79,.35,.24,.35)
 }cyl(wood,x,14.4,z,.068,4,.068);for(let i=0;i<8;i++)cyl(0xd3a259,x,13.5+i*.3,z,.42-.038*i,.1,.42-.038*i)}
tower(11,-28);
function tree(x,z,h,pink=true){
 block(x,z,h*.11,h*.11);shade(x,z,h*.4,h*.24);
 cyl(0x563a38,x,h*.26,z,h*.066,h*.55,h*.066);
 if(!pink){for(let j=0;j<3;j++)cone([0x254e48,0x356650,0x477754][j],x,h*(.45+j*.18),z,h*(.29-j*.047),h*.52,h*(.29-j*.047));return}
 const colors=[0xec8399,0xffb0bd,0xffc6ce,0xffdae0,0xe97c93];
 for(let j=0;j<7;j++){const a=j*2.4,l=h*R(.15,.34),dx=l*Math.cos(a),dz=l*Math.sin(a),y=h*R(.52,.76);
 const v=new T.Vector3(dx,y-h*.32,dz),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize()),e=new T.Euler().setFromQuaternion(q,'YXZ');
 cyl(0x58363a,x+dx*.5,(y+h*.32)*.5,z+dz*.5,.076,v.length(),.076,e.x,e.y,e.z);
 rock(colors[j%5],x+dx,y,z+dz,h*.245,h*.155,h*.235,R(-.2,.2),a);
 for(let k=0;k<3;k++)rock(pick(colors),x+dx+R(-.9,.9),y+R(-.4,.5),z+dz+R(-.9,.9),h*.138,h*.11,h*.13,0,a)}
 rock(0xffb8c5,x,h*.8,z,h*.34,h*.16,h*.31);
}
for(let [x,z] of [[-4,8],[4.4,7.9],[-4.6,-6],[5,-6],[-3.6,-18],[4.4,-19],[-11,-25],[17,-22],[-10,7],[11,8],[-4,22],[4,25],[23,-6]])tree(x,z,R(5.7,7.9));
for(let i=0;i<105;i++){const x=R(-26,-12),z=R(-21,-12);if(Math.abs(x+15)<1.85||x< -17&&z> -18)continue;let h=R(4,9);cyl(0x65813c,x,h/2,z,.083,h,.083);for(let y=.6;y<h;y+=1.03)cyl(0x435a34,x,y,z,.095,.065,.095);for(let j=0;j<4;j++)rock(0x527b43,x+R(-.4,.4),h-j*.65,z,.79,.19,.43,.34,R(0,6),.4);block(x,z,.15,.15)}
for(let i=0;i<300;i++){let a=R(0,2*pi),l=R(33,50);tree(Math.sin(a)*l,Math.cos(a)*l,R(5,14),false)}
for(let i=0;i<80;i++){let a=i*2.4,l=R(52,84),h=R(16,44);cone(pick([0x605a78,0x695976,0x59667a]),Math.sin(a)*l,h*.36,Math.cos(a)*l,R(15,32),h,R(16,28))}
for(let i=0;i<1050;i++){
 let x=R(-29,29),z=R(-31,26);if(Math.abs(x)<2||Math.abs(z)<4.3||Math.abs(z+10)<1.7||Math.abs(z+22)<1.7||Math.abs(x+15)<1.4||Math.abs(x-12)<1.4)continue;
 rock(pick([0x718c42,0x899849,0x587d41]),x,.045,z,.21,R(.09,.3),.19);
 if(i%3===0)rock(pick([0xffcbc6,0xffdf7d,0xfff2d5]),x,.235,z,.073,.07,.073);
}
for(let i=0;i<960;i++){let x=R(-5,5),z=R(-24,20);if(Math.abs(z)<5&&Math.abs(x)>1.32)continue;rock(0xffc1cb,x,bridge(z)+.034,z,.036,.008,.062,0,R(0,6))}
for(const [name,items] of Object.entries(batches)){
 const g=geo[name.replace('!','')],mat=name.endsWith('!')?new T.MeshBasicMaterial():new T.MeshLambertMaterial({flatShading:true});
 const m=new T.InstancedMesh(g,mat,items.length);items.forEach(([matrix,color],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color)});scene.add(m);items.length=0;
}
const petals=new T.InstancedMesh(new T.PlaneGeometry(.057,.087),new T.MeshBasicMaterial({color:0xffcbd8,side:T.DoubleSide}),380);petals.frustumCulled=false;scene.add(petals);
const seeds=Array.from({length:380},()=>[R(-15,15),R(0,8),R(-26,17),R(.35,.83)]);
const keys=new Set(),joy=$('#joy'),knob=$('#joy i'),panel=$('#panel'),msg=$('#msg');
let yaw=0,pitch=.025,x=0,z=12,move=null,look=null,side=0,forward=0,walk=0;
function release(){move=look=null;side=forward=0;keys.clear();knob.style.transform=''}
onblur=release;onkeydown=e=>keys.add(e.code);onkeyup=e=>keys.delete(e.code);
const canvas=r.domElement;
function drag(e){
 if(move===e.pointerId){let b=joy.getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2,k=Math.max(40,Math.hypot(dx,dy));side=dx/k;forward=-dy/k;knob.style.transform='translate('+side*36+'px,'+(-forward*36)+'px)'}
 else if(look?.id===e.pointerId){yaw-=(e.clientX-look.x)*.004;pitch=T.MathUtils.clamp(pitch-(e.clientY-look.y)*.004,-1.3,1.3);look.x=e.clientX;look.y=e.clientY}
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);const b=joy.getBoundingClientRect();if(move===null&&Math.hypot(e.clientX-b.left-56,e.clientY-b.top-56)<84)move=e.pointerId;else look={id:e.pointerId,x:e.clientX,y:e.clientY};drag(e)};
canvas.onpointermove=drag;canvas.onlostpointercapture=e=>{if(e.pointerId===move){move=null;side=forward=0;knob.style.transform=''}if(look?.id===e.pointerId)look=null};
$('#menu').onclick=()=>{release();panel.showModal()};$('#resume').onclick=()=>panel.close();
for(let btn of document.querySelectorAll('[data-p]'))btn.onclick=()=>{[x,z,yaw]=btn.dataset.p.split(',').map(Number);pitch=0;panel.close()};
function clear(a,b){return Math.abs(a)<28&&b> -33&&b<27&&(Math.abs(b)>4.92||Math.abs(a)<1.22)&&!obstacles.some(([cx,cz,w,d])=>Math.abs(a-cx)<w&&Math.abs(b-cz)<d)}
const engine=new HandEngine(),video=$('video'),handBtn=$('#hand');
let stream,model,token=0,last=-1,lastTime=0;
const rigs=[0,1].map(i=>{
 const g=new T.Group();cam.add(g);g.visible=false;
 const mat=new T.MeshBasicMaterial({color:i?0xffdbbf:0xffe6cc});
 const bones=BONES.map(()=>{const m=new T.Mesh(geo.cyl,mat);g.add(m);return m});
 const joints=Array.from({length:21},()=>{let m=new T.Mesh(geo.rock,mat);g.add(m);return m});return {g,bones,joints}
});
function stop(){token++;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;engine.reset();rigs.forEach(a=>a.g.visible=false);handBtn.textContent='手を表示';msg.hidden=true;last=-1}
handBtn.onclick=async()=>{
 if(handBtn.textContent!=='手を表示'){stop();return}
 const k=++token;handBtn.textContent='手を停止';msg.hidden=false;msg.textContent='カメラを準備中…';
 try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:640},height:{ideal:480}},audio:false});if(k!==token){s.getTracks().forEach(t=>t.stop());return}
 stream=s;video.srcObject=s;await video.play();
 if(!model){const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21',mp=await import(base+'/vision_bundle.mjs'),files=await mp.FilesetResolver.forVisionTasks(base+'/wasm');
 const create=delegate=>mp.HandLandmarker.createFromOptions(files,{baseOptions:{delegate,modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},runningMode:'VIDEO',numHands:2});model=await create('GPU').catch(()=>create('CPU'))}
 if(k===token)msg.hidden=true
 }catch(e){if(k===token){stop();msg.textContent='手の表示を開始できません。カメラ許可と通信を確認してください。';msg.hidden=false;setTimeout(()=>msg.hidden=true,4500)}}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();stop()}});
function hands(t){
 if(!stream||!model||video.readyState<2)return;
 if(t-lastTime<42||last===video.currentTime){if(t-lastTime>200)rigs.forEach(rig=>rig.g.visible=false);return}
 lastTime=t;last=video.currentTime;
 const frame=engine.update(model.detectForVideo(video,t),video.videoWidth,video.videoHeight,t);
 rigs.forEach(({g,bones,joints},i)=>{const hand=frame.hands[i];g.visible=!!hand;if(!hand)return;
 const ps=hand.points.map(p=>new T.Vector3(p.x,p.y,p.z));
 joints.forEach((m,j)=>{m.position.copy(ps[j]);m.scale.setScalar(j===0?.019:.011)});
 bones.forEach((m,j)=>{const [a,b]=BONES[j],v=ps[b].clone().sub(ps[a]);m.position.lerpVectors(ps[a],ps[b],.5);m.scale.set(.009,v.length(),.009);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize())})
 })
}
let prev=0;msg.hidden=true;
function draw(t){
 const dt=Math.min(.05,(t-prev)/1000);prev=t;
 if(!panel.open){
 yaw+=dt*1.8*(keys.has('ArrowLeft')-keys.has('ArrowRight'));pitch=T.MathUtils.clamp(pitch+dt*(keys.has('ArrowUp')-keys.has('ArrowDown')),-1.3,1.3);
 const u=forward+keys.has('KeyW')-keys.has('KeyS'),v=side+keys.has('KeyD')-keys.has('KeyA'),k=dt*3.35/Math.max(1,Math.hypot(u,v));
 const nx=x+k*(v*Math.cos(yaw)-u*Math.sin(yaw)),nz=z-k*(u*Math.cos(yaw)+v*Math.sin(yaw));
 if(clear(nx,z))x=nx;if(clear(x,nz))z=nz;walk+=Math.hypot(u,v)*dt*8;
 }
 cam.position.set(x,1.6+(Math.abs(x)<1.6?bridge(z):0)+.014*Math.sin(walk),z);cam.rotation.set(pitch,yaw,0,'YXZ');sky.position.copy(cam.position);
 const area=Math.abs(z)<5?'桜橋':z>0?'川辺の小径':x< -11?'竹林の小径':z< -18&&x>4?'五重塔の庭':'里の広場';
 if($('#zone').textContent!==area)$('#zone').textContent=area;
 seeds.forEach(([a,b,c,s],i)=>{let f=t*.001*s;dummy.position.set(a+2*Math.sin(f+b),8-(b+f)%8,c+Math.sin(f*2));dummy.rotation.set(f*3,b+f,c+f);dummy.scale.setScalar(1);dummy.updateMatrix();petals.setMatrixAt(i,dummy.matrix)});petals.instanceMatrix.needsUpdate=true;
 try{hands(t)}catch{stop();$('#help').textContent='追跡を停止しました。手を再起動してください'}
 r.render(scene,cam);requestAnimationFrame(draw)
}
requestAnimationFrame(draw);

// CPU fallback for browsers without WebGL. Cache static world-space triangles.
function renderer(){
 const canvas=document.createElement('canvas');
 if(canvas.getContext('webgl2',{antialias:true})||canvas.getContext('webgl',{antialias:true}))return new T.WebGLRenderer({canvas,antialias:true});
 const ctx=canvas.getContext('2d'),groups=[],m=new T.Matrix4(),v=new T.Vector3(),col=new T.Color();
 let last=-100,ready=false;
 function cache(scene){
 for(const obj of scene.children){
 if(!obj.isInstancedMesh||obj===petals)continue;
 const g=obj.geometry,p=g.attributes.position,idx=g.index;
 for(let i=0;i<obj.count;i++){
 obj.getMatrixAt(i,m);obj.getColorAt(i,col);
 const center=new T.Vector3().setFromMatrixPosition(m),radius=new T.Vector3().setFromMatrixScale(m).length();
 if(radius<.1&&i%3)continue;
 const faces=[];
 for(let j=0;j<(idx?.count||p.count);j+=3){
 const tri=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,idx?idx.getX(j+k):j+k).applyMatrix4(m));
 const N=new T.Triangle(...tri).getNormal(new T.Vector3()),light=.65+.34*Math.max(0,N.y)+.22*Math.max(0,-N.x);
 faces.push({tri,N,color:col.clone().multiplyScalar(light).getStyle()})
 }
 groups.push({center,radius,faces})
 }
 }}
 return {domElement:canvas,setPixelRatio(){},setSize(w,h){canvas.width=w;canvas.height=h},render(s,c){
 const now=performance.now();if(now-last<60)return;last=now;
 if(!ready){cache(s);ready=true}
 c.updateMatrixWorld();const w=canvas.width,h=canvas.height,f=h*.5/Math.tan(c.fov*pi/360),queue=[];
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#9eb1cf');bg.addColorStop(.48,'#ffdfbd');bg.addColorStop(1,'#adac70');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 function push(tri,color){
 let a=tri.map(p=>p.clone().applyMatrix4(c.matrixWorldInverse)),points=[];
 for(let i=0;i<3;i++){let p=a[i],q=a[(i+1)%3];if(p.z<-.04)points.push(p);if((p.z<-.04)!==(q.z<-.04))points.push(p.clone().lerp(q,(-.04-p.z)/(q.z-p.z)))}
 if(points.length<3)return;
 let xy=points.map(p=>[w/2-f*p.x/p.z,h/2+f*p.y/p.z]);
 if(xy.every(p=>p[0]<0)||xy.every(p=>p[0]>w)||xy.every(p=>p[1]<0)||xy.every(p=>p[1]>h))return;
 queue.push({xy,color,z:points.reduce((sum,p)=>sum-p.z,0)/points.length})
 }
 for(const o of groups){
 v.copy(o.center).applyMatrix4(c.matrixWorldInverse);
 if(v.z>o.radius||-v.z>50+o.radius||Math.abs(v.x)>-v.z*w/(2*f)+o.radius*2||Math.abs(v.y)>-v.z*h/(2*f)+o.radius*2||o.radius< -v.z*.007)continue;
 for(const face of o.faces){if(v.copy(c.position).sub(face.tri[0]).dot(face.N)>0)push(face.tri,face.color)}
 }
 queue.sort((a,b)=>b.z-a.z);
 for(const {xy,color,z} of queue){ctx.fillStyle=ctx.strokeStyle=color;ctx.beginPath();for(const p of xy)ctx.lineTo(...p);ctx.closePath();ctx.fill();ctx.lineWidth=.6;ctx.stroke()}
 for(const rig of rigs){if(!rig.g.visible)continue;ctx.lineWidth=7;ctx.lineCap='round';ctx.strokeStyle='#ffdbbf';for(const [a,b] of BONES){ctx.beginPath();for(const j of [a,b]){let p=rig.joints[j].position;ctx.lineTo(w/2-f*p.x/p.z,h/2+f*p.y/p.z)}ctx.stroke()}}
 }};
}
