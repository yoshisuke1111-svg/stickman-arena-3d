import * as T from 'three'
export const hairNames=['ショート','ポニーテール','ツインテール','ロング','ボブ','お団子','サイドテール','三つ編み','センター分け','ウルフ','外はね','片目隠れ','ハーフアップ','編み込み','ベリーショート','前髪なし','ウェーブ','ストレート','低いツイン','ツーブロック']
export const clothesNames=['ジャケット','セーラー服','ロングコート','パーカー','シャツ','ブレザー','セーター','ダウン','トレンチコート','カーディガン','ベスト','ライダース','着物風','スポーツウェア','オーバーオール','マント','ワンピース','半袖シャツ','タートルネック','チャイナ風']
export const faceNames=['標準','丸顔','細面','面長','逆三角','四角','卵型','小顔','シャープ','幼い輪郭']
export const lowerNames=['パンツ','プリーツスカート','ショートパンツ','ロングスカート','ワイドパンツ','タイトスカート']
export const shoes=['スニーカー','ブーツ','ローファー','厚底','ショートブーツ']
export const accessories=['なし','眼鏡','リボン','ヘッドホン','ヘアピン','ネックレス']
const sphere=new T.SphereGeometry(.5,20,14),cylinder=new T.CylinderGeometry(.5,.5,1,16),box=new T.BoxGeometry(),materials=new Map()
function mat(c){if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.63}));return materials.get(c)}
function group(p,x=0,y=0,z=0){let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
function m(p,c,x,y,z,w,h,d,geo=sphere){let a=new T.Mesh(geo,mat(c));p.add(a);a.position.set(x,y,z);a.scale.set(w,h,d);a.castShadow=true;a.receiveShadow=true;return a}
function lathe(points){return new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),24)}
const torso=lathe([[.12,-.35],[.20,-.23],[.17,-.08],[.22,.10],[.255,.22],[.19,.31],[.09,.36]])
const limb=lathe([[.065,-.5],[.084,-.39],[.092,-.13],[.11,.22],[.09,.42],[.05,.5]])
function tapered(p,c,points,r=.075,flat=.65){let curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),n=9,seg=7,positions=[],indices=[]
for(let i=0;i<=n;i++){let t=i/n,x=curve.getPoint(t),dir=curve.getTangent(t),right=new T.Vector3(0,0,1).cross(dir).normalize();if(right.length()<.1)right.set(1,0,0);let normal=dir.clone().cross(right).normalize(),rad=r*(.75+.25*Math.sin(t*Math.PI))*(1-Math.pow(t,4)*.98)
for(let j=0;j<seg;j++){let a=j/seg*Math.PI*2,vec=x.clone().addScaledVector(right,Math.cos(a)*rad).addScaledVector(normal,Math.sin(a)*rad*flat);positions.push(...vec.toArray());if(i<n){let a=i*seg+j,b=i*seg+(j+1)%seg;indices.push(a,b,b+seg,a,b+seg,a+seg)}}}
let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();let obj=new T.Mesh(geo,mat(c));p.add(obj);return obj}
function eyeShape(w,h){let sh=new T.Shape();sh.moveTo(-w/2,0);sh.quadraticCurveTo(0,h*.7,w/2,0);sh.quadraticCurveTo(0,-h*.60,-w/2,0);return new T.ShapeGeometry(sh,14)}
function skirt(p,c,len,r,pleats=24){let pos=[],ind=[];for(let i=0;i<=pleats*2;i++){let a=Math.PI*2*i/(pleats*2),u=i%2?.92:1;pos.push(Math.cos(a)*.20,0,Math.sin(a)*.15,Math.cos(a)*r*u,-len,Math.sin(a)*r*.8*u);if(i<pleats*2){let k=i*2;ind.push(k,k+2,k+1,k+1,k+2,k+3)}}let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(ind);geo.computeVertexNormals();let mm=mat(c).clone();mm.side=T.DoubleSide;let o=new T.Mesh(geo,mm);p.add(o);return o}
export function makeAvatar(scene,a){
let root=group(scene),g=group(root,0,.87),hair=a.hair,coat=a.coat,skin=a.skin,trim=a.trim,style=a.style|0,outfit=a.outfit|0,face=a.face|0,body=a.body|0,lower=a.lower|0,shoe=a.shoe|0
let torsoW=[1,.91,1.08,.82,1.17,1.02,.92,1.12,.88,1.03][body%10],headW=[1,1.13,.86,.90,.99,1.10,.97,.84,.87,1.08][face%10],headH=[1,.93,1.05,1.15,1.03,.95,1.02,.94,1.07,.89][face%10]
let shell=m(g,coat,0,.25,0,torsoW,1.00,.83,torso)
let yHead=.73,head=group(g,0,yHead,0);head.scale.set(headW*.90,headH*.94,.94)
const jaw=[1,1.12,.88,.88,.72,1.24,.92,.87,.77,1.06][face%10];const profile=lathe([[0,-.215],[.075*jaw,-.205],[.14*jaw,-.16],[.191*jaw,-.08],[.21,.012],[.213,.10],[.183,.18],[.118,.224],[0,.245]])
m(head,skin,0,0,0,.95,1,.87,profile)
m(head,skin,0,-.052,.18,.039,.048,.037)
m(g,skin,0,.58,0,.14,.16,.13,cylinder)
let eyes=[],brows=[]
for(let side of [-1,1]){
let x=side*.092,eye=group(head,x,-.005,.174);eye.rotation.y=side*.18;eye.rotation.z=side*(a.eyes-2)*.07
const w=.116+(a.eyes===4?.01:0),h=.077+(a.eyes||0)*.006
m(eye,0x372a39,0,0,0,1.08,1.12,1,eyeShape(w,h))
m(eye,0xfff5f0,0,-.008,.003,1,0.91,1,eyeShape(w,h))
m(eye,0x26323c,0,-.003,.010,.064,.080,.012);m(eye,a.eye,0,-.003,.014,.057,.072,.012)
m(eye,0x161522,0,-.003,.020,.026,.049,.009)
m(eye,0xffffff,-.013,.019,.025,.017,.021,.006)
m(eye,0xc5eaf7,.012,-.018,.025,.008,.009,.005);tapered(eye,0x322735,[[-w*.55,0,.012],[-w*.28,h*.32,.014],[w*.18,h*.39,.014],[w*.50,.006,.014]],.006,.65)
eyes.push(eye)
let brow=tapered(head,hair,[[x-side*.049,.081,.18],[x,.092+(a.brow-2)*.008,.188],[x+side*.05,.072,.16]],.009);brows.push(brow)
m(head,skin,side*.197,-.048,0,.061,.102,.073)
}
let mouth=m(head,0x8b4b54,0,-.128,.164,.052,.011,.012);m(head,skin,0,-.145,.161,.073,.022,.018)
let hairCap=m(head,hair,0,.115,-.048,style===14?.437:style===19?.45:.47,style===14?.31:.38,.447)
let hairTail=group(head,0,.04,-.12),len=a.hairLength||1
let part=style===8||style===15?0:style===11?-.10:.055
for(let i=0;i<11;i++){
let k=(i-5)/5,xx=k*.19,tip=xx+part*(1-Math.abs(k)),drop=style===14?.155:style===15?.18:style===19?.095:style===11&&i<5?-.055:style===8?.085+.04*Math.abs(k):.055+.035*Math.abs(k)
tapered(head,hair,[[xx*.46,.245,-.02],[xx*.78,.20,.145],[xx,.15,.199],[tip,drop,.197]],.040+(.005*(i%3)),.53)
}
for(let side of [-1,1])for(let k=0;k<4;k++){let xx=side*(.18+k*.009),l=([2,3,6,7,12,13,16,17,18].includes(style)?.44:style===4||style===10?.23:.13)*len
tapered(head,hair,[[xx*.6,.21,-.02],[xx,.097,.035],[xx*1.17,-.08,.039],[xx*.85,-l,style===10?.09:-.028]],.054,.70)}
const makeTail=(x,y,z,h,w,wave=0)=>{for(let i=-2;i<=2;i++){let p=x+i*w*.32;tapered(hairTail,hair,[[x,y,z],[p,y-h*.25,z-.05],[p+wave,y-h*.67,z-.04],[p-wave*.3,y-h,z+.025]],w*.34,.76)}}
if([1,2,6,18].includes(style)){if(style===1)makeTail(0,.14,-.10,.62*len,.16,.08);else for(let side of (style===6?[1]:[-1,1]))makeTail(side*.20,style===18?-.08:.09,0,.60*len,.12,side*.07)}
else if(style===5){for(let side of [-1,1]){m(head,hair,side*.15,.225,-.07,.17,.16,.17);for(let k=0;k<3;k++){let o=m(head,hair,side*.15,.225+k*.012,-.071,.19-k*.025,.065,.18-k*.02);o.rotation.z=side*.2}}}
else if(style===7||style===13){for(let side of [-1,1])for(let k=0;k<8;k++){let b=m(hairTail,hair,side*.16+Math.sin(k*2)*.036,-k*.07*len,-.05,.13,.13,.135);b.rotation.z=side*(k%2?.4:-.4)}}else if([3,12,16,17].includes(style)){for(let side of [-1,1])makeTail(side*.11,.045,-.04,(style===17?.80:style===12?.40:.57)*len,.21,style===16?side*.12:0);if(style===12)m(head,hair,0,.04,-.23,.18,.14,.18)}
else if(style===9||style===10)makeTail(0,.05,-.04,.30*len,.24,.035)
let arms=[],legs=[],elbows=[],knees=[],tail=hairTail
let long=[2,8,12,15,16,19].includes(outfit),short=[4,10,13,17].includes(outfit),puffy=outfit===7,flat=outfit===4||outfit===17
shell.scale.x=torsoW*(puffy?1.18:outfit===13?.91:1);shell.scale.z=puffy?1.03:outfit===4?.75:.83
if([1,5,8,11,19].includes(outfit)){for(let side of [-1,1]){let lap=m(g,trim,side*.065,.42,.185,.085,.23,.018,box);lap.rotation.z=side*.37}}
if([0,2,3,7,8,9,11,13].includes(outfit))m(g,trim,0,.25,.188,.017,.49,.018,box)
if([3,7].includes(outfit))m(g,coat,0,.54,-.105,.40,.23,.30)
if([6,18].includes(outfit))m(g,coat,0,.53,0,.24,.14,.23,cylinder)
if([0,5,9,10,11,19].includes(outfit))for(let j=0;j<3;j++)m(g,trim,.047,.36-j*.10,.20,.026,.026,.016)
if([1,5].includes(outfit)){m(g,trim,0,.41,.207,.18,.07,.03);m(g,trim,0,.31,.205,.063,.18,.025)}
if(outfit===14){m(g,a.pants,0,.15,.15,.31,.38,.13,box);for(let side of [-1,1])m(g,a.pants,side*.11,.41,.18,.05,.32,.02,box)}
// Distinct garment cuts and details, not only colour variations.
if(outfit===7)for(let j=0;j<4;j++)m(g,coat,0,.03+j*.12,0,.48*torsoW,.14,.38)
if(outfit===3){m(g,trim,-.055,.38,.19,.012,.15,.014,box);m(g,trim,.055,.38,.19,.012,.15,.014,box);m(g,coat,0,.06,.18,.30,.12,.035,box)}
if(outfit===4||outfit===17){for(let k=0;k<2;k++){let collar=m(g,coat,(k?1:-1)*.07,.49,.18,.10,.13,.035,box);collar.rotation.z=(k?1:-1)*.5}m(g,trim,0,.25,.17,.013,.37,.02,box)}
if(outfit===6||outfit===18){for(let j=0;j<4;j++)m(g,coat,0,-.04+j*.025,0,.39,.015,.29,cylinder)}
if(outfit===10){m(g,trim,0,.43,.17,.07,.15,.018,box)}
if(outfit===11){let zip=m(g,trim,.025,.25,.20,.012,.42,.019,box);zip.rotation.z=-.2;for(let side of [-1,1])m(g,trim,side*.11,.13,.167,.075,.017,.02,box)}
if(outfit===12){for(let side of [-1,1]){let lap=m(g,trim,side*.09,.30,.20,.057,.38,.02,box);lap.rotation.z=side*.43}m(g,trim,0,.05,0,.43,.12,.33,cylinder)}
if(outfit===13){for(let side of [-1,1])m(g,trim,side*.19,.25,.08,.025,.39,.15,box)}
if(outfit===15){let cape=group(g,0,.46,-.13);skirt(cape,coat,.83,.34,14);cape.rotation.x=.32;tail.userData.cloak=cape}
if(outfit===16){m(g,trim,0,.02,0,.37,.08,.28,cylinder)}
if(outfit===19)for(let k=0;k<3;k++)m(g,trim,.045,.36-k*.09,.206,.12,.018,.016,box)
if(long){let coatTail=group(g,0,.07,0);skirt(coatTail,coat,outfit===16?.61:.54,.32,style===12?10:20);tail.userData.cloth=coatTail}
if(lower===1||lower===3||lower===5){let skirtObj=group(g,0,.035,0);skirt(skirtObj,a.pants,lower===3?.65:lower===5?.27:.34,lower===5?.23:.31,lower===1?20:10)}
for(let side of [-1,1]){
let arm=group(g,side*.235*torsoW,.39,0);arms.push(arm);let elbow=group(arm,0,-.242,0);elbows.push(elbow)
m(arm,coat,0,-.107,0,puffy?1.17:.86,short?.23:.28,.86,limb);m(arm,coat,0,-.23,0,.142,.14,.14)
m(elbow,short?skin:coat,0,-.105,0,.124,.25,.133)
m(elbow,skin,0,-.247,.012,.105,.125,.076);m(elbow,skin,side*-.048,-.23,.035,.043,.075,.043)
for(let j=0;j<4;j++)m(elbow,skin,(j-1.5)*.022,-.295+(j===0||j===3?.012:0),.019,.025,.061,.031)
if(!short)m(elbow,trim,0,-.18,0,.135,.045,.14,cylinder)
arm.rotation.z=side*.12
let leg=group(g,side*.105*torsoW,0,0);legs.push(leg);let knee=group(leg,0,-.43,0);knees.push(knee)
let legColor=[1,2,3,5].includes(lower)?skin:a.pants
m(leg,lower===2?a.pants:legColor,0,-.20,0,lower===4?1.25:.85,.43,.86,limb)
m(knee,legColor,0,-.14,0,lower===4?1.12:.72,.32,.74,limb)
m(knee,legColor,0,.003,0,.134,.14,.132)
let foot=m(knee,trim,0,-.33,.065,.16,.11,.26);m(knee,0x343849,0,-.38,.06,.167,.035,.265,box)
if(shoe===1||shoe===4)m(knee,trim,0,-.23,0,.17,shoe===1?.32:.17,.18,cylinder)
if(shoe===3)m(knee,a.pants,0,-.39,.05,.18,.055,.29,box)
if(shoe===2)m(knee,0x3c2a26,0,-.33,.065,.165,.12,.26)

}
if(a.accessory===1)for(let side of [-1,1]){let ring=new T.Mesh(new T.TorusGeometry(.079,.009,8,24),mat(0x262733));ring.position.set(side*.095,-.007,.216);head.add(ring)}
if(a.accessory===2){m(head,trim,.20,.14,.06,.18,.07,.055);m(head,trim,.22,.135,.07,.057,.12,.055)}
if(a.accessory===3){for(let side of [-1,1])m(head,trim,side*.22,.01,-.02,.081,.14,.16);let band=new T.Mesh(new T.TorusGeometry(.223,.018,8,24,Math.PI),mat(trim));band.rotation.z=0;head.add(band)}
if(a.accessory===4)m(head,trim,.14,.13,.19,.08,.017,.014,box)
if(a.accessory===5)m(g,trim,0,.42,.195,.05,.048,.03)
let stature=[1,1.02,1.03,.88,1.10,1.15,.93,1.05,1.08,1][body%10];root.scale.set(a.width||1,(a.height||1)*stature,a.width||1)
return {root,g,arms,legs,elbows,knees,tail,mouth,eyes,key:JSON.stringify(a)}
}
