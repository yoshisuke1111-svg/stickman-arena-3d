// A planar material cross-section is clipped by an impact's continuous,
// irregular convex contour. Grid keys index material, not fracture shapes.
export const area=p=>Math.abs(p.reduce((a,q,i)=>{let r=p[(i+1)%p.length];return a+q[0]*r[1]-q[1]*r[0]},0))*.5;
export const rectangle=(w,h)=>[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
export function contains(poly,u,v){for(let i=0;i<poly.length;i++){let a=poly[i],b=poly[(i+1)%poly.length];if((b[0]-a[0])*(v-a[1])-(b[1]-a[1])*(u-a[0])<-.0001)return false}return true}
function split(poly,a,b){let inside=[],outside=[],side=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);for(let i=0;i<poly.length;i++){let p=poly[i],q=poly[(i+1)%poly.length],x=side(p),y=side(q);(x>=0?inside:outside).push(p);if((x>=0)!==(y>=0)){let t=x/(x-y),r=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];inside.push(r);outside.push(r)}}return [inside,outside]}
export function subtract(polys,contour){
 let result=[],removed=[];
 for(let p of polys){let remain=p,outs=[];for(let i=0;i<contour.length&&remain.length>=3;i++){let [a,b]=split(remain,contour[i],contour[(i+1)%contour.length]);if(b.length>=3&&area(b)>.0001)outs.push(b);remain=a}
  if(remain.length>=3&&area(remain)>.0001){removed.push(remain);result.push(...outs)}else result.push(p);
 }return {result,removed};
}
export function contour(u,v,r,seed=0){let p=[],n=10,phase=Math.sin(seed*1.731)*.32;for(let i=0;i<n;i++){let theta=i*2*Math.PI/n+phase,scale=1+.055*Math.sin(i*2.11+seed);p.push([u+Math.cos(theta)*r*scale,v+Math.sin(theta)*r*scale])}return p}
export function frame(b){return b.kind==='wallX'?{w:b.step,h:3,t:.44,uv:(x,y,z)=>[z-b.pz,y-b.py,x-b.px],xyz:(u,v,n=0)=>[b.px+n,b.py+v,b.pz+u]}:b.kind==='wallZ'?{w:b.step,h:3,t:.44,uv:(x,y,z)=>[x-b.px,y-b.py,z-b.pz],xyz:(u,v,n=0)=>[b.px+u,b.py+v,b.pz+n]}:{w:b.step,h:b.step,t:.16,uv:(x,y,z)=>[x-b.px,z-b.pz,y-b.py],xyz:(u,v,n=0)=>[b.px+u,b.py+n,b.pz+v]}}
export function materialAt(s,b,x,y,z){let cut=s.cuts?.[b.key];if(!cut)return true;let [u,v]=frame(b).uv(x,y,z);return cut.some(p=>contains(p,u,v))}
export function remainingRatio(s,b){let cut=s.cuts?.[b.key];if(!cut)return 1;let f=frame(b);return cut.reduce((a,p)=>a+area(p),0)/(f.w*f.h)}
