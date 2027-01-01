// Original shoulder-space choreography. All points are fractions of the
// avatar's actual arm length. Each entry includes preparation, release,
// follow-through, return; different techniques don't share a generic thrust.
import {abilities} from './abilities.mjs';
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
const blend=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],smooth(t)));
const idle=(s,fp)=>fp?[s*.25,-.04,.79,.10]:[s*.07,-.87,.16,.10];
// x,y,z relative to shoulder, fourth value is hand opening. All paths are
// mirrored only where symmetry is intended. Right hand acts independently.
function frames(name,side,s,fp){
 const group=abilities[name]?.gesture||'guard',right=side==='right',rest=idle(s,fp);
 const passive=fp?[s*.22,-.10,.64,.12]:[s*.12,-.76,.21,.15];
 if(group==='punch'){return right?{charge:[[s*.27,-.10,.52,.12],[s*.42,.05,.28,.03]],release:[[s*.39,.04,.30,.03],[-s*.04,.13,.98,.02],[s*.08,.04,.88,.04],[s*.18,-.08,.63,.12],rest]}:{charge:[passive,[s*.16,.04,.63,.13]],release:[passive,[s*.15,.03,.70,.12],passive,passive,rest]}}
 if(group==='pull'){
  return right?{charge:[[s*.20,.02,.72,.78],[s*.11,.13,.89,.92]],release:[[s*.09,.09,.90,.92],[s*.01,.08,.93,.87],[-s*.08,.10,.48,.38],[s*.21,-.04,.68,.15],rest]}:{charge:[passive,[s*.13,-.14,.64,.22]],release:[passive,[s*.11,-.08,.67,.26],passive,passive,rest]}
 }
 if(group==='push'){
  return right?{charge:[[s*.18,-.07,.56,.35],[s*.15,.12,.46,.52]],release:[[s*.13,.12,.47,.52],[s*.05,.08,.95,.96],[s*.07,.05,.89,.86],[s*.14,-.05,.64,.28],rest]}:{charge:[passive,[s*.19,-.12,.45,.28]],release:[passive,[s*.24,-.12,.55,.25],passive,passive,rest]}
 }
 if(group==='combine'){
  // Hands approach one another before releasing the projected energy.
  return {charge:[[s*.36,-.10,.54,.85],[-s*.24,.09,.65,.72]],release:[[-s*.24,.09,.62,.72],[-s*.08,.10,.96,.98],[s*.31,.07,.78,.90],[s*.23,-.12,.61,.30],rest]}
 }
 if(group==='barrage'){
  return right?{charge:[[s*.36,-.02,.69,.65],[s*.55,.15,.64,.93]],release:[[s*.52,.10,.65,.90],[.02,.08,.96,.95],[-s*.28,.01,.67,.88],[s*.25,-.04,.68,.45],rest]}:{charge:[[s*.22,-.10,.57,.50],[s*.42,.08,.58,.80]],release:[[s*.40,.05,.57,.79],[s*.25,.17,.74,.94],[-s*.16,-.01,.83,.88],[s*.26,-.08,.60,.33],rest]}
 }
 if(group==='summon'){
  return right?{charge:[[s*.34,.12,.62,.80],[s*.28,.61,.55,.97]],release:[[s*.28,.57,.54,.93],[s*.12,.24,.84,.94],[s*.04,-.18,.90,.75],[s*.23,-.08,.64,.22],rest]}:{charge:[passive,[s*.31,.02,.59,.56]],release:[[s*.28,.02,.59,.65],[s*.19,.18,.73,.74],[s*.19,-.09,.64,.44],passive,rest]}
 }
 if(group==='slash'){
  return right?{charge:[[s*.42,.10,.66,.56],[s*.69,.20,.34,.68]],release:[[s*.69,.18,.37,.66],[s*.13,.12,.96,.82],[-s*.64,.05,.60,.78],[-s*.16,-.09,.68,.25],rest]}:{charge:[passive,[s*.20,-.04,.66,.34]],release:[passive,[s*.30,-.02,.67,.48],passive,passive,rest]}
 }
 if(group==='wave'){
  return {charge:[[s*.28,-.08,.62,.72],[s*.59,.22,.58,.91]],release:[[s*.58,.21,.58,.92],[-s*.12,.03,.93,.97],[s*.62,-.18,.72,.90],[s*.31,-.12,.57,.32],rest]}
 }
 return {charge:[[s*.21,-.08,.63,.66],[-s*.10,.14,.72,.76]],release:[[-s*.10,.14,.72,.76],[s*.22,.17,.90,.93],[s*.31,.06,.68,.75],[s*.22,-.08,.63,.30],rest]}
}
export function techniqueHand(name,side,s,fp,charging,t){
 if(!name||!abilities[name])return null;
 const f=frames(name,side,s,fp);t=Math.max(0,Math.min(1,t||0));
 if(charging)return blend(f.charge[0],f.charge[1],t);
 const times=[0,.14,.44,.72,1];let i=0;while(i<times.length-2&&t>times[i+1])i++;
 return blend(f.release[i],f.release[i+1],(t-times[i])/(times[i+1]-times[i]));
}
