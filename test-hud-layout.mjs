import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {powerLayout} from './hud-layout.mjs';
import {abilities} from './abilities.mjs';
const html=readFileSync('index.html','utf8'),js=readFileSync('main.js','utf8');
assert(!/powerPrev|powerNext|powerBrowse|refreshPowerScroll|world-admin|id="(?:guard|grab)"/.test(html+js));
for(const id of ['punch','kick','run','runLabel','jump','shoot','powerTray','lootSkills','botSwitch'])assert(html.includes('id="'+id+'"'));
assert.equal(new Set(Object.keys(abilities).map(n=>n.slice(0,2))).size,38);
for(const [w,h] of [[480,270],[568,320],[606,353],[684,390],[844,390],[1024,768],[1366,768]]){
 for(let n=1;n<=38;n++){
 const a=powerLayout(w,h,n),edge=Math.min(16,Math.max(9,h*.023)),action=Math.min(54,Math.max(42,h*.132));
 assert(a.cols*a.rows>=n&&a.width+edge<w*.49);
 assert(a.keyW>=24&&a.keyH>=18);
 const top=h-edge-2*action-17-a.rows*(a.keyH+a.gap)+a.gap;
 assert(top>=edge+36);
 if(n<=3)assert.equal(a.rows,1);
 if(n===38)console.log(w,h,a.cols,a.rows,a.keyW,a.keyH,a.font);
 }
}
console.log('PASS one grid, all abilities, no admin entry');
