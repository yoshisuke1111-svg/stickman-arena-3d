export const defaults={height:170,build:100,legs:100,arms:100,hair:'ボブ',hairColor:'#392934',skin:'#f5c6a5',eyes:'#417379',top:'羽織',coat:'#396b6c',bottom:'袴',cloth:'#343451',shoes:'#442f35',accessory:'花飾り',face:'笑顔',glasses:false,eyeSize:100,eyeSpace:100,accent:"#bb4354",trim:"#e7b363"};
export const choices={hair:['ボブ','ショート','ロング','ポニーテール'],top:['羽織','シャツ','パーカー'],bottom:['袴','長ズボン','スカート'],accessory:['花飾り','なし','ベレー帽'],face:['笑顔','普通','驚き']};
export const ranges={height:[130,205],build:[75,135],legs:[85,115],arms:[85,115],eyeSize:[80,115],eyeSpace:[90,110]};
export function normalize(input){
 const out={...defaults};
 for(const [k,d] of Object.entries(out)){let v=input?.[k];if(ranges[k]){if(Number.isFinite(v))out[k]=Math.max(ranges[k][0],Math.min(ranges[k][1],v))}
 else if(choices[k]?choices[k].includes(v):typeof d==='boolean'?typeof v==='boolean':typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v))out[k]=v}
 return out
}
export const readAvatar=()=>{try{return normalize(JSON.parse(localStorage.getItem('hana-avatar-v1')))}catch{return normalize()}};
export function dimensions(a){const h=a.height/100;return {height:h,radius:.14*h*a.build/100,hip:.465*h*a.legs/100,arm:.354*h*a.arms/100,eye:.93*h}}
// Camera-space pose, local metres. Project the same rig for previews and gameplay.
export function pose(a,time,action='待機'){
 const {height:h,hip,arm}=dimensions(a),w=h*a.build/100,S=Math.sin(time*6.5),stride=action==='歩行'?S*.15*h:action==='走行'?Math.sin(time*10)*.23*h:0,sit=action==='着席',y=sit?hip*.57:hip+Math.abs(stride)*.083,neck=y+(.77*h-hip);
 const parts=[],point=(x,y,z)=>[x,y,z],oval=(p,rx,ry,c,tag='')=>parts.push({p,rx,ry,c,tag}),line=(p,q,r,c)=>parts.push({p,q,r,c});
 for(let i of [-1,1]){
 const x=i*w*.061,foot=[x,.048*h,sit?.25*h:i*stride],knee=[x,(y+foot[1])*.49+(sit?.103*h:0),sit?.235*h:foot[2]*.48+.018*h];
 line([x,y,0],knee,w*.052,a.cloth);line(knee,foot,w*.043,a.bottom==='スカート'?a.skin:a.cloth);oval([x,.037*h,foot[2]+.024*h],.054*w,.037*h,a.shoes);
 const wave=action==='手振り'&&i===1,shoulder=[i*.121*w,neck-.035*h,0],elbow=[i*w*(wave?.235:.154),neck-arm*(wave?.22:.55),-i*stride*.45],hand=[i*w*(wave?.24+.064*Math.sin(time*9):.16),wave?neck+arm*.26:neck-arm,-i*stride*.93+.027*h];
 line(shoulder,elbow,w*.046,a.coat);line(elbow,hand,w*(a.top==='羽織'?.052:.035),a.top==='シャツ'?a.skin:a.coat);oval(hand,w*.031,h*.043,a.skin)
 }
 line([0,y,0],[0,neck-.077*h,0],w*.119,a.coat);
 if(a.bottom!=='長ズボン')parts.push({p:[0,y,.015],skirt:true,rx:.165*w,ry:(a.bottom==='袴'?.34:.17)*h,c:a.cloth});
 oval([0,neck,0],.048*h,.07*h,a.skin);oval([0,neck-.057*h,.017*h],.111*w,.049*h,a.top==='パーカー'?a.coat:'#fff3df');
 oval([0,y+.014*h,.038*h],.128*w,.029*h,a.top==='羽織'?'#cb8a56':a.cloth);
 let face=[0,neck+.109*h,0];
 if(a.hair!=='ショート')oval([0,face[1]-(a.hair==='ロング'?.14:.035)*h,-.062*h],.133*h,(a.hair==='ロング'?.23:.135)*h,a.hairColor);
 if(a.hair==='ポニーテール')oval([0,face[1]-.068*h,-.164*h],.07*h,.16*h,a.hairColor);
 oval(face,h*.121,h*.129,a.skin,'face');return parts
}
export function drawAvatar(ctx,a,time,action,angle,baseX,baseY,scale,mouth=0){
 const si=Math.sin(angle),co=Math.cos(angle),P=([x,y,z])=>[baseX+(x*co+z*si)*scale,baseY-y*scale,z*co-x*si];
 const aHeight=a.height/100;const parts=pose(a,time,action).map(o=>({...o,p:P(o.p),q:o.q&&P(o.q)}));parts.sort((a,b)=>{const depth=o=>o.skirt?.055:o.q&&o.p[1]<aHeight*.6?-.03:o.p[2];return depth(a)-depth(b)});
 ctx.save();ctx.lineCap='round';
 function oval(x,y,w,h,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,7);ctx.fill()}
 for(const o of parts){let [x,y]=o.p,w=o.rx*scale,h=o.ry*scale;
 if(o.q){ctx.strokeStyle=o.c;ctx.lineWidth=o.r*scale*2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(...o.q.slice(0,2));ctx.stroke();continue}
 if(o.skirt){ctx.fillStyle=o.c;ctx.beginPath();ctx.moveTo(x-w*.69,y);ctx.lineTo(x+w*.69,y);ctx.lineTo(x+w,y+h);ctx.lineTo(x-w,y+h);ctx.fill();continue}
 let g=ctx.createRadialGradient(x-w*.3,y-h*.5,0,x,y,Math.max(w,h)*1.5);g.addColorStop(0,o.c);g.addColorStop(1,'#'+o.c.slice(1).match(/../g).map(x=>Math.round(parseInt(x,16)*.72).toString(16).padStart(2,'0')).join(''));oval(x,y,w,h,g);
 if(o.tag==='face'){
 oval(x,y-h*.1,w*1.1,h*1.05,a.hairColor);
 if(co>-.05){const X=x+si*w*.65;oval(X,y+h*.1,w*(.68+.26*co),h*.89,a.skin);
 for(let i of [-1,1]){let u=X+i*w*.395*co;if(co<.28&&i*si>0)continue;
 oval(u,y+h*.21,w*.154,h*.207,'#fffcf9');oval(u,y+h*.22,w*.112,h*.174,a.eyes);oval(u,y+h*.24,w*.065,h*.12,'#282132');oval(u-w*.03,y+h*.145,w*.045,h*.05,'white');oval(u,y+h*.49,w*.15,h*.055,'#e7998e');
 if(a.glasses){ctx.strokeStyle='#392936';ctx.lineWidth=w*.04;ctx.beginPath();ctx.arc(u,y+.22*h,w*.245,0,7);ctx.stroke()}}
 ctx.strokeStyle='#963f4b';ctx.lineWidth=w*.039;ctx.beginPath();ctx.moveTo(X-w*.14,y+.57*h);ctx.quadraticCurveTo(X,y+h*(a.face==='笑顔'?.78:.57),X+w*.14,y+.57*h);ctx.stroke();if(a.face==='驚き'||mouth>.06)oval(X,y+.63*h,w*.1,h*Math.max(.09,mouth*.22),'#8c3548');
 for(let i=-3;i<=3;i++)oval(x+i*w*.255,y-h*(.56+.08*Math.cos(i*2)),w*.27,h*.39,a.hairColor)}
 if(a.accessory==='ベレー帽')oval(x-w*.1,y-h*.92,w*1.13,h*.39,a.coat);
 if(a.accessory==='花飾り'){for(let i=0;i<5;i++)oval(x+w*(.83+.13*Math.cos(i*1.257)),y+h*(-.46+.13*Math.sin(i*1.257)),w*.11,w*.11,'#ffd2dc');oval(x+w*.83,y-h*.46,w*.08,w*.08,'#dc912e')}
 }}
 ctx.restore()
}
