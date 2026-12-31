// Adapted from the user's shrine-vr/rigid.cjs: material impulses, local broad phase,
// Coulomb friction, quiet-supported sleep. The city supplies its own geometry.
const density=d=>d.wood?620:d.kind===2?1450:2250;
const rad=d=>Math.max(.05,Math.cbrt((d.sx||d.size)*(d.sy||d.size)*(d.sz||d.size))*.52);
const heightRad=d=>Math.max(.04,(Math.abs(Math.sin(d.rz))*(d.sx||d.size)+Math.abs(Math.cos(d.rz)*Math.cos(d.rx))*(d.sy||d.size)+Math.abs(Math.cos(d.rz)*Math.sin(d.rx))*(d.sz||d.size))*.5);
const inv=d=>1/Math.max(.1,density(d)*(d.sx||d.size)*(d.sy||d.size)*(d.sz||d.size)*.64);
const wake=d=>{d.sleep=0;d.quiet=0};
function contact(a,b,nx,ny,nz,overlap){
 const vx=a.vx-(b?.vx||0),vy=a.vy-(b?.vy||0),vz=a.vz-(b?.vz||0),speed=vx*nx+vy*ny+vz*nz;
 if(b?.sleep&&speed<-.55)wake(b);
 const ia=inv(a),ib=b&&!b.sleep?inv(b):0,fa=ia/(ia+ib),fb=1-fa,push=Math.max(0,overlap-.002);
 a.x+=nx*push*fa;a.y+=ny*push*fa;a.z+=nz*push*fa;
 if(ib){b.x-=nx*push*fb;b.y-=ny*push*fb;b.z-=nz*push*fb}
 if(ny>.55)a.support=true;if(b&&ny<-.55)b.support=true;if(speed>=0)return;
 const e=a.wood?.28:a.kind===2?.055:.13,j=-speed*(1+(speed<-.65?e:0));
 const tx=vx-nx*speed,ty=vy-ny*speed,tz=vz-nz*speed,mu=a.wood?.52:a.kind===2?.91:.71;
 const f=Math.min(1,j*mu/Math.max(.00001,Math.hypot(tx,ty,tz)));
 const x=j*nx-tx*f,y=j*ny-ty*f,z=j*nz-tz*f;
 a.vx+=x*fa;a.vy+=y*fa;a.vz+=z*fa;if(ib){b.vx-=x*fb;b.vy-=y*fb;b.vz-=z*fb}
 const roll=f*.5/rad(a);a.spinX=(a.spinX||0)+(ny*tz-nz*ty)*roll;a.spinZ=(a.spinZ||0)+(nx*ty-ny*tx)*roll;
}
export function stepRubble(s,dt,floor,wall){
 const cells=new Map(),cell=x=>Math.floor(x/3),key=(x,z)=>x+','+z;
 for(const a of s.debris){a.support=false;if(!a.sleep){
  const r=rad(a);a.vy-=s.rules.gravity*dt;const oldX=a.x,oldZ=a.z;
  a.x=Math.max(-4999,Math.min(4999,a.x+a.vx*dt));a.z=Math.max(-4999,Math.min(4999,a.z+a.vz*dt));a.y+=a.vy*dt;
  a.rx+=(a.spinX||0)*dt;a.rz+=(a.spinZ||0)*dt;
  if(wall(s,a.x,a.z,a.y)){if(!wall(s,oldX,a.z,a.y)){a.x=oldX;a.vx*=-.2}else if(!wall(s,a.x,oldZ,a.y)){a.z=oldZ;a.vz*=-.2}else{a.x=oldX;a.z=oldZ;a.vx*=-.2;a.vz*=-.2}}
  const h=heightRad(a),g=floor(s,a.x,a.z,a.y+h);
  if(a.y<g+h){a.y=g+h;contact(a,null,0,1,0,0);a.support=true}
 }
 const k=key(cell(a.x),cell(a.z));if(!cells.has(k))cells.set(k,[]);cells.get(k).push(a);
 }
 for(const a of s.debris){if(a.sleep)continue;const cx=cell(a.x),cz=cell(a.z);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const b of cells.get(key(cx+i,cz+j))||[]){if(a===b||!b.sleep&&b.id<=a.id)continue;const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z,d=Math.hypot(x,y,z),r=rad(a)+rad(b);if(d<r){if(d<1e-6)contact(a,b,1,0,0,r);else contact(a,b,x/d,y/d,z/d,r-d)}}}
 for(const a of s.debris){if(a.sleep)continue;if(a.support){const damp=Math.exp(-dt*7);a.spinX=(a.spinX||0)*damp;a.spinZ=(a.spinZ||0)*damp;if(Math.hypot(a.vx,a.vy,a.vz)<.5){a.quiet=(a.quiet||0)+dt;if(a.quiet>.32){a.sleep=1;a.vx=a.vy=a.vz=a.spinX=a.spinZ=0}continue}}a.quiet=0}
}
