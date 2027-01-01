// Ability catalogue and deterministic shared cube rewards.
// Only charged abilities can use a held cast; quick taps remain responsive.
const tiers=[
 {name:'普通',color:'#56d9e9',weight:72,powers:['衝撃波','超強打','星弾','扇状弾幕','螺旋弾幕','追尾弾','円環弾幕','障壁','回復','分裂弾','地裂波']},
 {name:'希少',color:'#c594ff',weight:23,powers:['引力','斥力','念動力','重力波','直線光線','星雨','氷結','稲妻','浮遊結界','瞬間移動','旋風','圧縮弾','雷柱','氷嵐']},
 {name:'極希少',color:'#ffd36c',weight:5,powers:['合成弾','時間停止','時空斬撃','転位','修復','飛行','隕石','天衝砲','流星群','震天波','雷嵐','真空断層','星冠弾']}
];
export const abilities=Object.fromEntries(tiers.flatMap((tier,i)=>tier.powers.map(name=>[name,{tier:i,rarity:tier.name,color:tier.color,charge:0}])));
for(const [a,t] of Object.entries({引力:1.15,斥力:.9,合成弾:1.8,重力波:1.2,衝撃波:.85,念動力:.65,超強打:.55,直線光線:.8,星雨:1.1,稲妻:.6,扇状弾幕:.6,螺旋弾幕:.65,時空斬撃:1.05,星弾:.5,時間停止:1.35,瞬間移動:.65,分裂弾:.7,地裂波:.9,旋風:1.1,圧縮弾:1.2,雷柱:1.3,隕石:1.65,氷嵐:.95,天衝砲:2.2,流星群:2.1,震天波:1.85,雷嵐:1.9,真空断層:1.65,星冠弾:1.7}))abilities[a].charge=t;
// Distinct original hand actions and action lengths, shared by server and rig.
const motionGroups={
 punch:['超強打'],pull:['引力','念動力'],push:['斥力','稲妻','直線光線'],combine:['合成弾','圧縮弾','天衝砲'],
 barrage:['星弾','扇状弾幕','螺旋弾幕','追尾弾','円環弾幕','分裂弾','星冠弾','氷嵐'],
 summon:['星雨','隕石','流星群','雷柱','雷嵐'],slash:['時空斬撃','真空断層'],
 wave:['衝撃波','重力波','地裂波','旋風','震天波','氷結'],guard:['障壁','浮遊結界','回復','修復','時間停止','転位','瞬間移動','飛行']
};
for(const [gesture,names] of Object.entries(motionGroups))for(const name of names)Object.assign(abilities[name],{gesture,anim:gesture==='summon'?1.12:gesture==='combine'?1.03:gesture==='wave'?.94:gesture==='slash'?.85:.78});
const fxColors={引力:'#36aaff',斥力:'#ff4c42',合成弾:'#bd6dff',星弾:'#ffe366',扇状弾幕:'#5de6e1',螺旋弾幕:'#f18ae9',追尾弾:'#99ffe8',円環弾幕:'#f8baff',星雨:'#ffce62',氷嵐:'#a5efff',天衝砲:'#fff0b0',流星群:'#ff9b42',震天波:'#ffe8c0',雷嵐:'#cfdfff',真空断層:'#e2caff',星冠弾:'#ffbe66',雷柱:'#fff1a0',圧縮弾:'#63efc5',直線光線:'#83d9ff'};
for(const [name,fxColor] of Object.entries(fxColors))abilities[name].fxColor=fxColor;
export const POWER_CAPACITY=Object.keys(abilities).length;
export function cubeReward(i,j,cycle=0){
 let seed=(Math.imul(i,0x9e3779b1)^Math.imul(j,0x85ebca6b)^Math.imul(cycle+1,0xc2b2ae35))>>>0;
 function rnd(){seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}
 let n=rnd()*100,t=tiers.find(t=>{n-=t.weight;return n<0})||tiers[0],power=t.powers[Math.floor(rnd()*t.powers.length)];
 return {power,...abilities[power]};
}
export const chargeFactor=(a,seconds=0)=>abilities[a]?.charge?Math.min(1,Math.max(0,seconds/abilities[a].charge)):0;
