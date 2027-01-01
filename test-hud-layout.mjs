import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {powerLayout} from './hud-layout.mjs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8'),js=readFileSync(new URL('./main.js',import.meta.url),'utf8');
assert(!/id="(?:guard|grab)"/.test(html));
assert(!/\$\('(?:guard|grab)'\)/.test(js));
for(const id of ['punch','kick','run','jump','shoot','powerTray','lootSkills','powerPrev','powerNext'])assert(html.includes('id="'+id+'"'));
const actionSize=h=>Math.min(64,Math.max(49,h*.155));
assert(html.includes('--action:clamp(49px,15.5cqh,64px);--action-gap:6px'));
assert(actionSize(390)>55&&actionSize(390)<65);
const two=powerLayout(684,390,2);
assert(two.keyW>=82&&two.keyH>=65);assert.equal(two.scrolling,false);
for(const [w,h] of [[480,270],[568,320],[684,390],[844,390],[1024,768],[1366,768]]){
 for(let n=1;n<=38;n++){
   const a=powerLayout(w,h,n),maxW=Math.max(a.keyW,Math.floor(Math.min(w*.56,440,w-Math.min(16,Math.max(9,h*.023))*2)));
   assert(a.keyW>=72&&a.keyH>=54);
   assert(a.width+(a.scrolling?78:0)<=maxW+1);
   assert(a.scrolling||a.visibleCols*a.rows>=n);
   const edge=Math.min(16,Math.max(9,h*.023)),action=actionSize(h);
   const trayBottom=edge+38+a.rows*a.keyH+(a.rows-1)*a.gap;
   const actionsTop=h-edge-4-(2*action+6);
   assert(trayBottom<actionsTop,JSON.stringify({w,h,n,trayBottom,actionsTop}));
 }
}
console.log('PASS large combat buttons, removed touch guard/grab, upper-right ability grid, 1–38 powers, phone/tablet layout');
