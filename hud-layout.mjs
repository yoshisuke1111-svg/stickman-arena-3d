// Logical landscape dimensions, including portrait devices with a rotated stage.
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export function powerLayout(w,h,count){
 const n=Math.max(1,count),edge=clamp(h*.023,9,16),action=clamp(.132*h,42,54);
 const maxH=Math.floor(h-2*edge-2*action-61),maxW=Math.floor(w*.48-edge);
 const gap=n>20?2:4;
 let best=null;
 for(let cols=1;cols<=n;cols++){
  const rows=Math.ceil(n/cols);
  const keyW=Math.min(60,Math.floor((maxW+gap)/cols)-gap);
  const keyH=Math.min(42,Math.floor((maxH+gap)/rows)-gap);
  if(keyH<1||keyW<1)continue;
  const score=Math.min(keyW/1.35,keyH)*10+Math.min(keyW,60)*.4+keyH*.2-rows*.6-cols*.15- Math.max(0,cols-4)*.8;
  if(!best||score>best.score)best={score,cols,rows,keyW,keyH,gap,width:cols*(keyW+gap)-gap};
 }
 const a=best||{cols:n,rows:1,keyW:1,keyH:1,gap:0,width:n};
 a.font=Math.min(13,Math.floor((a.keyW-3)/4),Math.floor((a.keyH-3)/2.15));
 return a;
}
