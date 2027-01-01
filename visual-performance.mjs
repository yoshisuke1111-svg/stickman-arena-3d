// Rendering-only spatial indexes. Never change the authoritative simulation.
const TILE=48;
export const GROUND_SEGMENTS=209; // 48m distant terrain; near terrain stays at 2m.
const append=(map,key,value)=>{let values=map.get(key);if(!values)map.set(key,values=[]);values.push(value)};
const stamps=map=>new Map([...map].map(([key,entries])=>[key,JSON.stringify(entries.sort((a,b)=>a[0].localeCompare(b[0])))]));
export function terrainTileIndex(craters={},mounds={},step=24){
 const cells=new Map();
 for(const [prefix,values] of [['c',craters],['m',mounds]])for(const [key,n] of Object.entries(values||{})){
  if(!Number.isFinite(n)||n===0)continue;
  const [i,j]=key.split(',').map(Number),x=i*step,z=j*step;
  if(!Number.isFinite(x)||!Number.isFinite(z))continue;
  // Bilinear interpolation can affect an entire step on either side of the node.
  for(let a=Math.floor((x-step)/TILE);a<=Math.floor((x+step)/TILE);a++)
   for(let b=Math.floor((z-step)/TILE);b<=Math.floor((z+step)/TILE);b++)
    append(cells,a+','+b,[prefix+key,n]);
 }
 return stamps(cells);
}
export function damageTileIndex(broken={},cuts={},collapsed={}){
 const cells=new Map(),floors=new Map();
 for(const [prefix,values] of [['b',broken],['c',cuts],['f',collapsed]])for(const [key,value] of Object.entries(values||{})){
  const [id,part]=key.split(':');
  append(cells,id,[prefix+key,value]);
  if(!part||part.startsWith('collapse')||part.startsWith('tree'))continue;
  const f=Number(part.split(',').at(-1));if(!Number.isInteger(f))continue;
  if(!floors.has(id))floors.set(id,new Set());floors.get(id).add(f);
 }
 return {tiles:stamps(cells),floors};
}
export function tileAreaStamp(index,x0,z0,x1,z1){
 let values=[];
 for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
  const k=i+','+j,v=index.get(k);if(v!==undefined)values.push(k+':'+v);
 }
 return values.join('|');
}
// Only upload the used portion of a reserved GPU instance buffer.
export function uploadUsedInstances(mesh){
 if(!mesh.count)return;
 for(const [a,stride] of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]])if(a){
  a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*stride);a.needsUpdate=true;
 }
}
// Use a bounded local visual lead between network packets, not game physics.
export function visualLead(age,limit=.067){return Number.isFinite(age)?Math.min(limit,Math.max(0,age)):0}
export class AdaptiveResolution{
 constructor(mobile=true){this.mobile=mobile;this.scale=mobile?1:1;this.ms=16.7;this.elapsed=0;this.good=0}
 update(dt){
  const ms=Math.min(120,Math.max(4,dt*1000));this.ms+=(ms-this.ms)*.09;this.elapsed+=dt;
  if(this.elapsed<.8)return false;
  this.elapsed=0;let prev=this.scale;
  if(this.ms>34){this.scale=Math.max(.56,this.scale-.13);this.good=0}
  else if(this.ms>24){this.scale=Math.max(.66,this.scale-.065);this.good=0}
  else if(this.ms<18.5){if(++this.good>=3){this.scale=Math.min(this.mobile?1.18:1.25,this.scale+.045);this.good=0}}else this.good=0;
  return Math.abs(prev-this.scale)>.015;
 }
}
export class InputCadence{
 constructor(){this.reset()}
 reset(){this.last='';this.at=-Infinity}
 packet(u,now,force=false){
  const value=JSON.stringify(u);
  if(!force&&value===this.last&&now-this.at<500)return null;
  this.last=value;this.at=now;return '{"u":'+value+'}';
 }
}
