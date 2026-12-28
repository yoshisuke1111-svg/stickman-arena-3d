// HairSample_Female bind-pose coordinates. Rows: ears, tail pattern,
// tail reach, outward sweep, side locks, fringe sweep, fringe drop, wave.
export const hair=[
 ['花霞ツイン',1,'twin',1,0,1,0,0,0],
 ['すみれボブ',0,'off',0,0,.98,0,-.013,0],
 ['こはくショート',0,'off',0,0,.63,.035,-.026,0],
 ['姫カット',0,'back',1.53,0,1.23,0,-.014,0],
 ['流しロング',0,'back',1.88,0,1.64,-.047,.001,.022],
 ['ふたつ結び',0,'twin',1.42,.026,.84,.009,-.013,0],
 ['ねこ耳ミニ',1,'twin',.49,.024,.75,-.022,-.018,0],
 ['高めポニー',0,'pony',1.31,0,.86,.038,-.026,.022],
 ['片結び・右',0,'right',1.53,.014,1.12,-.039,-.017,.025],
 ['片結び・左',0,'left',1.26,.04,.78,.047,-.023,.013],
 ['ゆる巻き',0,'back',1.28,.024,1.55,.03,.004,.034],
 ['外はねミディ',0,'off',0,0,1.4,-.013,-.01,.038],
 ['狐耳ロング',2,'back',1.73,0,1.06,.043,-.009,.012],
 ['ふわふわツイン',0,'twin',1.19,.055,1.24,0,-.026,.032],
 ['ストレート',0,'back',2.07,0,1.92,0,0,0],
 ['耳付きポニー',1,'pony',1.77,0,1.3,-.035,-.02,.033],
 ['ハーフアップ',0,'half',1.01,0,1.83,.015,-.014,.016],
 ['段差ボブ',0,'off',0,0,1.1,.055,-.018,-.017],
 ['ロングツイン',0,'twin',2,.013,1.5,-.023,-.01,.014],
 ['風なびき',0,'right',1.17,.08,1.38,.04,-.008,.042],
 ['黒猫カール',1,'off',0,0,1.29,-.04,.001,.029]
]
// Sleeve volume, skirt flare, hem drop, pleating, asymmetric drape, accent
export const clothes=[
 ['花霞ワンピース',1,1,0,0,0,'#f9cde3'],
 ['セーラー',.88,.95,-.042,.055,0,'#f9f4e6'],
 ['星読みのローブ',1.31,1.2,.174,.025,.07,'#ffd582'],
 ['黒猫メイド',1.19,1.14,.04,.05,0,'#fff6ef'],
 ['桜の小袖',1.47,.92,.138,.012,0,'#ffbcce'],
 ['森のチェック',.94,1.02,.01,.02,0,'#f3d391'],
 ['夜会ドレス',.79,1.32,.15,.018,.14,'#ffcf8c'],
 ['学院制服',.9,1,-.025,.072,0,'#bc3e55'],
 ['白雪ケープ風',1.25,1.09,.094,.025,0,'#f0fbff'],
 ['マリンボーダー',1,.92,-.026,0,0,'#e7f7fb'],
 ['朝顔浴衣',1.38,.86,.161,0,0,'#bbdaff'],
 ['リボンエプロン',1.2,1.08,.035,.04,0,'#fae4cc'],
 ['藤の袴',1.44,1.03,.183,.066,0,'#f9ecff'],
 ['ゴシックレース',1.08,1.26,.088,.043,.048,'#d293b4'],
 ['春の水玉',.96,1.12,-.017,.02,0,'#fffdf2'],
 ['斜め切替',.86,1.1,.061,.012,.095,'#ffc870'],
 ['ミントの格子',1.12,1.05,.032,.038,0,'#dcfff2'],
 ['金糸の礼装',.91,1.17,.145,.035,0,'#ffdb8d'],
 ['すずらん',1.38,1.19,.033,.06,.02,'#ffffff'],
 ['夕暮れグラデ',.82,1.29,.114,.017,.09,'#ffba81'],
 ['月夜の振袖',1.6,.94,.18,.021,.018,'#fae6a6']
]
const cast=[
 ['花霞','643f76','36b9d0','895170',164,50,55,7,15],
 ['澪','292f52','4cacda','283967',157,37,74,19,32],
 ['星乃','9970bd','fee285','352455',171,44,62,0,8],
 ['杏','753b42','92af6d','302738',154,79,78,25,27],
 ['小春','863450','c26671','af364d',160,69,44,15,21],
 ['楓','75432b','79934a','335b4d',167,48,86,6,29],
 ['紗夜','473968','89a2db','522756',175,24,39,0,0],
 ['凛','202337','956349','34425c',161,18,48,4,16],
 ['六花','a4bde4','6daaff','7093c8',152,87,84,17,39],
 ['渚','316e85','148995','1f6194',166,51,70,22,19],
 ['葵','393452','8270c2','42578d',168,36,83,9,9],
 ['胡桃','a45739','db8950','853c36',155,93,67,27,25],
 ['紫乃','70488a','b165ac','592b64',170,14,32,4,7],
 ['紅羽','502331','dc3552','37253e',158,33,61,6,32],
 ['苺','c46474','df7197','b94056',151,96,92,30,42],
 ['灯','a74126','eba32d','754031',172,29,87,12,13],
 ['翠','316861','4ac3a5','35756c',163,63,72,11,34],
 ['伊織','403535','ae7652','303749',177,12,45,1,2],
 ['鈴','728d60','87bb4b','4b876f',156,77,88,21,37],
 ['茜','994348','a74958','743953',169,60,57,9,23],
 ['朔','25233d','ce9c36','2f2956',162,32,41,3,14]
]
export const people=cast.map(([name,h,i,o,height,jaw,eyeWidth,smile,eyes],id)=>({name,config:{person:id,style:id,dress:id,hair:'#'+h,iris:'#'+i,outfit:'#'+o,boots:'#'+h,height,jaw,eyeWidth,smile,eyes,brows:(id*17)%43,lip:smile*2,tint:93,build:40+(id*13)%26,tilt:20+(id*23)%62}}))
export function parts(json,bytes,start,id){
 const labels=new Uint8Array(json.accessors[json.meshes[id].primitives[0].attributes.POSITION].count)
 json.meshes[id].primitives.forEach(({indices},k)=>{
  const a=json.accessors[indices],b=json.bufferViews[a.bufferView]
  const Idx=a.componentType===5123?Uint16Array:Uint32Array
  for(const i of new Idx(bytes,start+(b.byteOffset||0)+(a.byteOffset||0),a.count))labels[i]=k
 })
 return labels
}
const {abs,sin,cos,PI,sign,hypot,atan2}=Math
export function garment(a,f,k,x,y,z){
 const [,sleeve,flare,drop,pleat,slant]=clothes[a.dress]
 const w=abs(x),r=hypot(x,z),t=atan2(x,z)
 if(k===4){
  if(y<1.01){
   const v=1-f(.64,1.01,y),b=1+v*(flare-1+pleat*cos(16*t))
   x*=b;z*=b
   y-=v*(drop+.0017*(a.hem-50)+slant*(a.dress===15?sin(t):cos(t))*.72)
  }else if(w>.15){
   const h=f(.15,.31,w)*(1-f(.51,.595,w)),b=1+(sleeve-1)*h
   y=1.287+(y-1.287)*b;z=-.035+(z+.035)*b
  }
 }
 return [x,y,z]
}
export function coiffure(a,f,k,x,y,z){
 const [,ears,mode,len,spread,side,part,drop,wave]=hair[a.style]
 const s=sign(x),w=abs(x)
 if(k<=5){
  if(!ears)return [0,1.55,0]
  if(ears===2)y+=.044*f(1.56,1.67,y)
 }else if(k<=13){
  const v=1-f(1.455,1.589,y)
  x+=part*v;y-=v*(drop+(a.bangs-50)*.00061)
 }else if(k<=21){
  const v=1-f(1.398,1.54,y)
  y-=(side-1)*.143*v
  x+=s*(wave*v**3+.007*sin(PI*v*2)*v)+(a.style===17?s*.016*v:0)
  if(a.style===17)y+=s*.043*v
  if(side>1.4)z-=.042*v
 }else if(k>=50&&k<=65){
  const v=1-f(1.305,1.586,y),u=1-f(1.395,1.586,y)
  if(mode==='off'||mode==='right'&&s<0||mode==='left'&&s>0)return [0,1.56,0]
  const rear=mode==='back'||mode==='pony'||mode==='half'
  const pony=mode==='pony'||mode==='half'
  if(rear){
   x*=1-(pony?.82:.43)*(.6+.4*u)
   z+=.091+.067*u
  }
  x+=s*(spread+(a.volume-50)*.00085)*u+s*wave*sin(v*PI*2.6)*v
  y-=v*(.271*(len-1)+.0019*(a.tailLength-68))
  if(pony)y+=.04
  if(mode==='half')z+=.03*v
 }else if((k>=78&&k<=85||k>=98&&k<=106)&&mode==='back'){
  const v=1-f(1.412,1.526,y)
  y-=v*.18*len;z+=.08*v
 }
 return [x,y,z]
}
// Paint in the original dress UV islands. Multiply keeps the fabric folds visible.
export function printDress(ctx,a){
 const n=a.dress
 if(!n)return
 ctx.save();ctx.scale(ctx.canvas.width/1024,ctx.canvas.height/1024)
 const base=a.outfit,trim=clothes[n][6],dark='#241e37',cream='#fff7eb'
 function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
 function path(points,c,width=0){
  ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y)
  if(width){ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke()}else{ctx.fillStyle=c;ctx.fill()}
 }
 function circle(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}
 function motif(x,y,r,type,c){
  if(type===0)path(Array.from({length:8},(_,i)=>[x+sin(i*PI/4)*r*(i%2?.22:1),y+cos(i*PI/4)*r*(i%2?.22:1)]),c)
  if(type===1){for(let i=0;i<5;i++)circle(x+sin(2*PI*i/5)*r*.58,y+cos(2*PI*i/5)*r*.58,r*.41,c);circle(x,y,r*.26,'#f6c261')}
  if(type===2)circle(x,y,r,c)
 }
 function stripe(y,h,c){rect(0,y,1024,h,c)}
 ctx.globalAlpha=.88
 if([1,7,9,12,16].includes(n))rect(0,0,1024,513,cream)
 if([3,11].includes(n)){
  path([[450,280],[573,280],[609,510],[415,510]],cream)
  path([[428,540],[596,540],[704,902],[610,928],[512,937],[413,928],[320,902]],cream)
  for(let i=0;i<=20;i++)circle(320+i*19.2,902+36*sin(i*PI/20),13,cream)
  if(n===11)for(let s of [-1,1]){rect(456+s*83,708,111,84,base);motif(511+s*83,750,21,1,trim)}
 }
 if([5,7,16].includes(n)){
  ctx.save();ctx.beginPath();ctx.rect(0,n===5?260:540,1024,970);ctx.clip()
  for(let i=-16;i<33;i++){
   ctx.globalAlpha=.38;stripe(i*64,15,dark);rect(i*64,0,15,1024,dark)
   ctx.globalAlpha=.8;stripe(i*64+25,3,trim);rect(i*64+25,0,3,1024,trim)
   if(n===16)path([[i*64,512],[i*64+512,1024]],cream,3)
  }ctx.restore()
 }
 if(n===9){for(let i=0;i<8;i++)stripe(306+i*25,9,base);for(let y of [816,855,896])stripe(y,18,trim)}
 if(n===15){for(let i=-4;i<8;i++)path([[i*210,535],[i*210+142,535],[i*210+392,987],[i*210+250,987]],i%2?dark:trim)}
 if([2,6,8,13,19,20].includes(n)){
  const g=ctx.createLinearGradient(0,540,0,980);g.addColorStop(0,'transparent');g.addColorStop(1,n===19?trim:dark);stripe(540,445,g)
 }
 if([2,4,6,8,10,13,14,18,19,20].includes(n)){
  let flower=[4,10,18].includes(n)
  for(let j=0;j<7;j++)for(let i=0;i<16;i++){
   let x=i*64+j%2*32,y=586+j*55
   if(n===4&&i%4!==j%4||n===6&&j<5||n===18&&j<4)continue
   if(n===10)y+=20*sin(i*.83)
   ctx.globalAlpha=n===14?.74:.55+.38*sin(i*7+j)
   motif(x,y,n===14?8:6+6*(1+cos(i*4+j)),n===14?2:flower?1:0,trim)
  }
 }
 ctx.globalAlpha=.94
 for(const x of [0,755]){rect(x,453,269,74,[3,8,13,18].includes(n)?cream:base);rect(x,461,269,6,trim);rect(x,505,269,6,trim)}
 if([1,7,9,16].includes(n)){
  path([[397,260],[627,260],[512,394]],base)
  path([[442,262],[582,262],[512,351]],cream)
  path([[403,269],[512,382],[621,269]],trim,5)
  path([[512,373],[467,456],[512,439],[555,456]],n===1?'#c63652':trim)
 }else if([4,10,12,20].includes(n)){
  for(let s of [-1,1])path([[512+75*s,262],[512-62*s,470]],trim,26)
  path([[587,262],[450,470]],base,11)
  rect(268,439,487,76,n===12?base:trim);rect(268,470,487,9,n===12?trim:base)
 }else{
  if([8,13,18].includes(n)){
   for(let i=0;i<16;i++)circle(432+10*i,303+44*sin(i*PI/15),13,trim)
  }else path([[438,260],[512,336],[586,260]],trim,12)
  for(let i=0;i<5;i++){
   if([6,13].includes(n))for(let s of [-1,1])path([[512+26*s,364+25*i],[512-26*s,389+25*i]],trim,4)
   else for(let dx of n===17?[-32,32]:[0])circle(512+dx,366+i*27,5,trim)
  }
  if([2,3,5,11,13,14,18,19].includes(n))for(const s of [-1,1])path([[512,332],[512+s*52,309],[512+s*47,354],[512,332]],n===3||n===11?base:trim)
  circle(512,332,10,trim);circle(512,332,6,base)
 }
 rect(305,511,425,11,trim)
 for(let i=0;i<(n%3)+1;i++)stripe(956-i*13,5,trim)
 if([3,8,11,13,18].includes(n))for(let i=0;i<65;i++)circle(i*16,971,11,trim)
 if([2,6,17,20].includes(n))for(let i=0;i<32;i++)path([[i*32,942],[i*32+16,906],[i*32+32,942]],trim,3)
 ctx.restore()
}
