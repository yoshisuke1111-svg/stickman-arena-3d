// Ability catalogue and deterministic shared cube rewards.
// Only charged abilities can use a held cast; quick taps remain responsive.
const tiers=[
 {name:'普通',color:'#56d9e9',weight:72,powers:['衝撃波','超強打','星弾','扇状弾幕','螺旋弾幕','追尾弾','円環弾幕','障壁','回復','分裂弾','地裂波']},
 {name:'希少',color:'#c594ff',weight:23,powers:['引力','斥力','念動力','重力波','直線光線','星雨','氷結','稲妻','浮遊結界','瞬間移動','旋風','圧縮弾','雷柱']},
 {name:'極希少',color:'#ffd36c',weight:5,powers:['合成弾','時間停止','時空斬撃','転位','修復','飛行','隕石']}
];
export const abilities=Object.fromEntries(tiers.flatMap((tier,i)=>tier.powers.map(name=>[name,{tier:i,rarity:tier.name,color:tier.color,charge:0}])));
for(const [a,t] of Object.entries({引力:1.15,斥力:.9,合成弾:1.8,重力波:1.2,衝撃波:.85,念動力:.65,超強打:.55,直線光線:.8,星雨:1.1,稲妻:.6,扇状弾幕:.6,螺旋弾幕:.65,時空斬撃:1.05,星弾:.5,時間停止:1.35,瞬間移動:.65,分裂弾:.7,地裂波:.9,旋風:1.1,圧縮弾:1.2,雷柱:1.3,隕石:1.65}))abilities[a].charge=t;
export const POWER_CAPACITY=Object.keys(abilities).length;
export function cubeReward(i,j,cycle=0){
 let seed=(Math.imul(i,0x9e3779b1)^Math.imul(j,0x85ebca6b)^Math.imul(cycle+1,0xc2b2ae35))>>>0;
 function rnd(){seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}
 let n=rnd()*100,t=tiers.find(t=>{n-=t.weight;return n<0})||tiers[0],power=t.powers[Math.floor(rnd()*t.powers.length)];
 return {power,...abilities[power]};
}
export const chargeFactor=(a,seconds=0)=>abilities[a]?.charge?Math.min(1,Math.max(0,seconds/abilities[a].charge)):0;
