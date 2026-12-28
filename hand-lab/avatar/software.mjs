// Rasterize the same skinned triangles on devices without a WebGL context.
export function softwareAvatar(T){
 const v=new T.Vector3(),tmp=new T.Vector3(),projection=new T.Matrix4(),col=new T.Color()
 let depth,screen,pixels
 return function render(ctx,rig,cam){
  const w=ctx.canvas.width,h=ctx.canvas.height,mesh=rig.root.children[0],g=mesh.geometry
  rig.root.updateMatrixWorld(true);cam.updateMatrixWorld()
  const p=g.attributes.position,s=g.attributes.skinIndex,rgb=g.attributes.color
  if(!pixels||pixels.width!==w||pixels.height!==h){pixels=ctx.createImageData(w,h);depth=new Float32Array(w*h)}
  if(!screen||screen.length<p.count*3)screen=new Float32Array(p.count*3)
  depth.fill(Infinity);pixels.data.fill(0)
  projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  const transforms=mesh.skeleton.bones.map((b,i)=>new T.Matrix4().multiplyMatrices(b.matrixWorld,mesh.skeleton.boneInverses[i]))
  for(let i=0;i<p.count;i++){
   v.set(0,0,0)
   for(let k=0;k<4;k++){
    const w=g.attributes.skinWeight.array[4*i+k]
    if(w)v.addScaledVector(tmp.fromBufferAttribute(p,i).applyMatrix4(transforms[s.array[i*4+k]]),w)
   }
   v.applyMatrix4(projection)
   screen[3*i]=(1+v.x)*w*.5;screen[3*i+1]=(1-v.y)*h*.5;screen[3*i+2]=v.z
  }
  const idx=g.index.array
  for(let j=0;j<idx.length;j+=3){
   let a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3
   let x=screen[a],y=screen[a+1],z=screen[a+2],u=screen[b]-x,v=screen[b+1]-y,q=screen[c]-x,r=screen[c+1]-y,d=u*r-q*v
   if(Math.abs(d)<.01)continue
   let l=Math.max(0,Math.ceil(x+Math.min(0,u,q))),right=Math.min(w-1,x+Math.max(0,u,q)),top=Math.max(0,Math.ceil(y+Math.min(0,v,r))),bottom=Math.min(h-1,y+Math.max(0,v,r))
   if(l>right||top>bottom)continue
   col.fromBufferAttribute(rgb,idx[j]).convertLinearToSRGB()
   for(let Y=top;Y<=bottom;Y++)for(let X=l;X<=right;X++){
    let U=((X-x)*r-(Y-y)*q)/d,V=((Y-y)*u-(X-x)*v)/d
    if(U<0||V<0||U+V>1)continue
    let Z=z+(screen[b+2]-z)*U+(screen[c+2]-z)*V,i=Y*w+X
    if(Z>=depth[i]||Z< -1||Z>1)continue
    depth[i]=Z;i*=4;pixels.data[i]=col.r*255;pixels.data[i+1]=col.g*255;pixels.data[i+2]=col.b*255;pixels.data[i+3]=255
   }
  }
  ctx.putImageData(pixels,0,0)
 }
}
