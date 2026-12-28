export const camps=[[-180,-140],[180,140],[360,-290],[-360,290]]
export function elevation(x,z){
 const dist=Math.min(Math.hypot(x,z)-44,...camps.map(([a,b])=>Math.hypot(x-a,z-b)-21),Math.abs(z)-9)
 const k=Math.max(0,Math.min(1,dist/65))
 return k*k*(3-2*k)*(12+8*Math.sin(.039*x+.012*z)+6*Math.cos(z*.046)+3*Math.sin(.071*x-.068*z)+1.4*Math.cos(.14*z+.093*x))
}
export function terrain(T,scene,cfg,block,rand){
 const patches=[],mat=new T.MeshLambertMaterial({vertexColors:true}),v=new T.Color(),trunks=[],leaves=[],obj=new T.Object3D()
 const palette={春:0x92a862,夏:0x63954a,秋:0xb09a51,冬:0xbac6bc}
 for(let a=-10;a<10;a++)for(let b=-10;b<10;b++){
 const x=a*50,z=b*50,mid=x+25,mz=z+25
 const build=n=>{
 let g=new T.PlaneGeometry(50,50,n,n).rotateX(-Math.PI/2),p=g.attributes.position,colors=[]
 for(let j=0;j<p.count;j++){
 let u=p.getX(j)+mid,w=p.getZ(j)+mz;if(b===0)w=4+w*.92;else if(b===-1)w=-4+w*.92
 let y=elevation(u,w)
 // Match the coarse edge exactly at transitions between terrain resolutions.
 if(n===24){
 const i=j%25,l=Math.floor(j/25)
 if((i===0||i===24)&&l%3){
 const step=(b===0||b===-1?46:50)/24,t=l%3
 y=(elevation(u,w-step*t)*(3-t)+elevation(u,w+step*(3-t))*t)/3
 }else if((l===0||l===24)&&i%3){
 const step=50/24,t=i%3
 y=(elevation(u-step*t,w)*(3-t)+elevation(u+step*(3-t),w)*t)/3
 }}
 p.setXYZ(j,u-mid,y-.012,w-mz)
 v.setHex(Math.abs(w)<=5?0x937b5a:palette[cfg.season]).multiplyScalar(.89+.07*Math.sin(u*1.29+w)+.085*Math.cos(.45*w-u*.3));colors.push(v.r,v.g,v.b)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g
 }
 const mesh=new T.Mesh(build(8),mat);mesh.position.set(mid,0,mz);mesh.receiveShadow=true;patches.push({mesh,build,far:mesh.geometry})
 for(let i=0;i<13;i++){
 let u=x+rand()*50,w=z+rand()*50,h=4+rand()*10
 if(Math.abs(w)<9||Math.hypot(u,w)<48||camps.some(([a,b])=>Math.hypot(u-a,w-b)<21)||Math.abs(u-Math.round(u/180)*180)<3)continue
 let y=elevation(u,w);block(u,w,.44,.44)
 const put=(list,Y,r,H,c)=>{obj.position.set(u,Y,w);obj.scale.set(r,H,r);obj.updateMatrix();list.push([obj.matrix.clone(),c])}
 put(trunks,y+h*.26,.21,h*.64,0x563d32)
 let c=cfg.season==='秋'&&i%3===0?0x9d5627:i%2?0x365f43:0x235443
 put(leaves,y+h*.61,h*.225,h*.72,c);put(leaves,y+h*.83,h*.16,h*.53,c)
 }
 }
 // Bucket trees by location so distant stands never submit triangles.
 for(let [list,g] of [[trunks,new T.CylinderGeometry(1,1,1,6)],[leaves,new T.ConeGeometry(1,1,7)]]){
 let groups=new Map()
 for(let item of list){let e=item[0].elements,k=Math.floor(e[12]/100)*100+Math.floor(e[14]/100);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(item)}
 for(let batch of groups.values()){
 let m=new T.InstancedMesh(g,new T.MeshLambertMaterial(),batch.length);batch.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,new T.Color(c))});scene.add(m)
 }}
 let lastX=Infinity,lastZ=0
 return (x,z)=>{
 if(Math.hypot(lastX-x,lastZ-z)<9)return
 lastX=x;lastZ=z
 for(let p of patches){
 let m=p.mesh,d=Math.hypot(m.position.x-x,m.position.z-z)
 if(d<218&&!m.parent)scene.add(m);if(d>=218&&m.parent)scene.remove(m)
 if(d<76&&m.geometry===p.far)m.geometry=p.build(24)
 if(d>86&&m.geometry!==p.far){m.geometry.dispose();m.geometry=p.far}
 }}
}
