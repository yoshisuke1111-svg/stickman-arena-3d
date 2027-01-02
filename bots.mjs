// Lightweight server-side opponents. Every action uses the same movement, attacks and inventory as players.
import {MAX_HP,prepareCounter,player,spawn,cube,terrain,block,treeAt,visible,attack,startCast,cancelCast,clamp,dist,dropRubble} from './sim.mjs'
import {rubbleAt} from './rubble.mjs'
import {abilities} from './abilities.mjs'
export const MAX_BOTS=6
const memories=new WeakMap(),names=['アオ','ミドリ','ハル','レン','ユキ','ソラ'],modes=['free','enemy','ally','neutral']
const angle=(x,z)=>Math.atan2(x,-z),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),rand=(a,b)=>a+Math.random()*(b-a)

const CLOSE=24

export function addBots(s,count=1,difficulty=30,mode='free',appearance=a=>a){
 const created=[];const n=Math.min(MAX_BOTS-Object.values(s.players).filter(p=>p.bot).length,clamp(Math.floor(+count||0),0,MAX_BOTS))
 for(let i=0;i<n;i++){
  const k=s.nextObject++,id='bot-'+k,slot=k%names.length,p=player(id,appearance({name:'BOT・'+names[slot],preset:slot+1,style:slot+1,outfit:slot+2,coat:['#497c9d','#607c66','#b27d52','#886da0','#72899e','#8b6353'][slot],height:1,width:1}))
  p.weapon='';p.bot={difficulty:clamp(Math.round(Number.isFinite(+difficulty)?+difficulty:30),0,100),mode:modes.includes(mode)?mode:'free'}
  const loc=[[0,-18],[0,18],[-48,-6],[0,32],[0,-34],[-48,12]][slot];spawn(p,...loc,s);p.yaw=rand(-Math.PI,Math.PI);s.players[id]=p;created.push(p)
 }
 // Let new free agents notice a nearby opponent rather than always chase a human.
 for(const p of created){if(p.bot.mode!=='free')continue;const q=created.filter(q=>q!==p&&q.bot.mode==='free').sort((a,b)=>dist(p,a)-dist(p,b))[0];if(q)p.yaw=angle(q.x-p.x,q.z-p.z)+rand(-.35,.35)}
}
export function editBots(s,ids,difficulty,mode){for(const id of ids||[]){const p=s.players[id];if(!p?.bot)continue;if(Number.isFinite(difficulty))p.bot.difficulty=clamp(Math.round(difficulty),0,100);if(modes.includes(mode))p.bot.mode=mode;cancelCast(p);memories.delete(p)}}
export function removeBots(s,ids,inputs){for(const id of ids||[]){const p=s.players[id];if(!p?.bot)continue;dropRubble(s,p);for(const q of Object.values(s.players)){if(q.holding===id)q.holding='';if(q.grabbedBy===id)q.grabbedBy=''}delete s.players[id];delete inputs[id];memories.delete(p)}}
function canTarget(p,q){if(q===p||q.dead||q.hp<=0)return false;const a=p.bot.mode,b=q.bot?.mode;if(a==='neutral')return q.id===p.lastAttacker;if(a==='ally')return b==='enemy'||b==='free';if(a==='enemy')return !q.bot||b==='ally';return b!=='neutral'}
function clear(s,p,yaw,d=2.1){let x=p.x,z=p.z;for(let k=.5;k<=d;k+=.5){x=p.x+Math.sin(yaw)*k;z=p.z-Math.cos(yaw)*k;if(block(s,x,z,p.y+.8)||treeAt(s,x,z,p.y+.8)||rubbleAt(s,x,p.y+.65,z,.1,.45)||terrain(x,z,s)>p.y+.7)return false}return true}
function bestRoute(s,p,desired){for(const offset of [0,.55,-.55,1.05,-1.05,1.75,-1.75,2.8])if(clear(s,p,desired+offset))return desired+offset;return null}
const countBag=p=>Object.values(p.bag||{}).reduce((a,b)=>a+b,0);
function choose(s,p,m,skill){
 const fov=1.20+skill*.42,range=55+skill*137;
 let q=Object.values(s.players).filter(q=>canTarget(p,q)&&dist(p,q)<range&&(dist(p,q)<12+skill*30||Math.abs(wrap(angle(q.x-p.x,q.z-p.z)-p.yaw))<fov)&&visible(s,p,q,dist(p,q))).sort((a,b)=>dist(p,a)*(a.bot&&p.bot.mode==='free'?.70:1.15)-dist(p,b)*(b.bot&&p.bot.mode==='free'?.70:1.15))[0];
 if(!q&&m.target&&s.time-m.seen<5+skill*20){const old=s.players[m.target];if(old&&canTarget(p,old)&&dist(p,old)<range*1.4){m.visible=false; m.next=s.time+.25;return}}
 if(q){m.target=q.id;m.lastSeen={x:q.x,z:q.z,y:q.y};m.seen=s.time;m.visible=true}else{m.target=null;m.visible=false;if(s.time-m.seen>5+skill*20)m.lastSeen=null}
 const held=countBag(p),d=q?dist(p,q):Infinity;
 // Commit to a nearby cube even when another combatant is visible. No free
 // powers: pickup and consumption are still entirely in the authoritative tick.
 if(m.loot&&(s.taken[m.loot.id]||s.time>m.lootUntil||held>=12||d<=CLOSE||m.lastSeen&&m.loot&&dist(p,m.loot)>7))m.loot=null;
 if(!m.loot&&held<8&&(!m.lastSeen||q&&d>CLOSE)&&(held===0||Math.random()<.55)){
  let options=[],i0=Math.round(p.x/48),j0=Math.round(p.z/48);
  for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++){let c=cube(i,j),d=dist(p,c);if(s.taken[c.id]||d>57||q&&(d>7||dist(c,q)>=dist(p,q)))continue;let clear=visible(s,p,{...c,y:terrain(c.x,c.z,s)},d);
   if(clear||d<19)options.push({c,d:d+(clear?0:20)})}
  options.sort((a,b)=>a.d-b.d);if(options[0]){m.loot=options[0].c;m.lootUntil=s.time+5.5}
 }
 if(!m.loot&&!q&&!m.lastSeen&&(!m.goal||s.time>m.goalUntil||Math.hypot(p.x-m.goal.x,p.z-m.goal.z)<3)){let a=p.yaw+rand(-1.9,1.9),d=rand(12,36);m.goal={x:p.x+Math.sin(a)*d,z:p.z-Math.cos(a)*d};m.goalUntil=s.time+rand(2,5);m.pause=s.time+rand(0,.40)}
 m.error=rand(-.21,.21)*(1.3-skill);m.strafe=Math.random()<.5?1:-1;m.next=s.time+(d<=CLOSE?.18:rand(.32,.58)+(1-skill)*.24);
}
const closePowers=['超強打','衝撃波','重力波','斥力','氷結','地裂波','圧縮弾'],rangePowers=['星弾','扇状弾幕','螺旋弾幕','直線光線','追尾弾','円環弾幕','合成弾','念動力','時空斬撃','稲妻','引力','分裂弾','地裂波','旋風','圧縮弾','雷柱','隕石','星雨','氷嵐','天衝砲','流星群','震天波','雷嵐','真空断層','星冠弾']
const rangeLimits={合成弾:72,時間停止:29,超強打:3.8,衝撃波:32,重力波:35,氷結:25,念動力:24,引力:44,旋風:55,地裂波:48,時空斬撃:45,星雨:50,隕石:85,天衝砲:75,流星群:85,震天波:50,雷嵐:80,真空断層:65,星冠弾:60};
const offense=[...new Set([...closePowers,...rangePowers,'時間停止'])]
function assaultPower(s,p,q,d){
 if(p.bot.difficulty===100&&p.bag['引力']&&p.bag['斥力']&&s.fields.length<12&&s.shots.length<240&&!s.fields.some(f=>f.owner===p.id&&f.type==='引力'&&f.life>0))return '引力'
 if(p.bot.difficulty===100&&p.bag['斥力']&&s.fields.some(f=>f.owner===p.id&&f.type==='引力'&&f.life>0))return '斥力'
 const usable=offense.filter(k=>p.bag[k]&&d<=(rangeLimits[k]||48)&&
   (k!=='時間停止'||!s.stops.some(v=>v.owner===p.id&&v.until>s.time))&&
   (k!=='合成弾'||s.shots.length<240))
 if(!q.freeze&&usable.includes('時間停止')&&usable.length>1)return '時間停止'
 if(!q.freeze&&usable.includes('氷結'))return '氷結'
 if(usable.includes('超強打'))return '超強打'
 const other=usable.filter(k=>k!==p.lastCastPower)
 const pool=other.length?other:usable
 return pool[Math.floor(Math.random()*pool.length)]
}
export function stepBots(s,inputs,dt){
 for(const p of Object.values(s.players)){
  if(!p.bot)continue;const skill=p.bot.difficulty/100;let m=memories.get(p)
  if(!m){m={next:0,seen:-100,fire:s.time+rand(.7,2),yaw:p.yaw,error:0,strafe:1,goalUntil:0,pause:0,loot:null,visible:false,sightAt:0,routeAt:0,abilityAt:s.time+rand(1.5,3.5)};memories.set(p,m)}
  const u={x:0,z:0,yaw:p.yaw,pitch:p.pitch||0,near:true,mic:false,last:Date.now()};inputs[p.id]=u
  prepareCounter(p,null)
  if(p.dead||p.hp<=0||p.freeze||p.stun>.08||p.grabbedBy||p.dash){if(p.cast)cancelCast(p);m.cast=null;continue}
  // Telegraph a counter only while facing an incoming player.
  if(s.rules.pvp&&!p.cool&&!p.cast&&!p.holding&&!p.heldRubble){
   const threat=Object.values(s.players).find(q=>{
    if(q.bot||!q.dash||!canTarget(p,q))return false
    const x=p.x-q.x,z=p.z-q.z,d=Math.hypot(x,z)
    return d<6+skill*10&&Math.abs(p.y-q.y)<3&&q.dash.x*x+q.dash.z*z>d*.92&&
      Math.abs(wrap(angle(-x,-z)-p.yaw))<.65+skill*.95&&visible(s,p,q,dist(p,q))
   })
   if(threat){
    if(m.incoming!==threat.dash){m.incoming=threat.dash;m.react=s.time+.14*(1-skill)}
    if(s.time>=m.react){prepareCounter(p,threat);u.guard=true;u.yaw=angle(threat.x-p.x,threat.z-p.z);continue}
   }
  }
  if(s.time>=m.next)choose(s,p,m,skill)
  let q=s.players[m.target];if(s.time>m.sightAt){m.visible=!!(q&&!q.dead&&dist(p,q)<55+skill*137&&visible(s,p,q,dist(p,q)));m.sightAt=s.time+.16}
  let seen=!!(q&&canTarget(p,q)&&m.visible&&dist(p,q)<55+skill*137)
  if(seen){m.lastSeen={x:q.x,z:q.z,y:q.y};m.seen=s.time}
  const distance=seen?dist(p,q):Infinity
  if(distance<=CLOSE){m.engaged=q.id;m.pursueUntil=s.time+3}
  const combo=skill===1&&p.bag['斥力']&&s.fields.find(f=>f.owner===p.id&&f.type==='引力'&&f.life>0);
  const assault=seen&&s.rules.pvp&&((m.engaged===q.id&&s.time<m.pursueUntil&&distance<=42)||(skill===1&&distance<44&&(combo||p.bag['引力']&&p.bag['斥力'])))
  if(m.loot&&(s.taken[m.loot.id]||assault))m.loot=null;
  if(m.cast&&!seen&&!m.lastSeen){cancelCast(p);m.cast=null}
  const looting=!!m.loot&&!m.cast;const goal=looting?m.loot:seen?{x:q.x+(q.vx||0)*skill*.22,z:q.z+(q.vz||0)*skill*.22,y:q.y}:m.lastSeen||m.goal
  if(!goal)continue;const d=Math.hypot(p.x-goal.x,p.z-goal.z),facing=angle(goal.x-p.x,goal.z-p.z)
  let desired=facing+(seen&&!looting?m.error:0);u.yaw=p.yaw+clamp(wrap(desired-p.yaw),-dt*(1.4+skill*2.5),dt*(1.4+skill*2.5));u.pitch=seen&&!looting?clamp(-Math.atan2(q.y-p.y-.2,Math.max(.5,d)), -1.1,1.1):0
  let moveDir=facing,speed=looting?.70:seen?(d>5?1:d<1.2?-.28:.65):m.lastSeen?.95:.44
  if(!looting&&seen&&d<4&&d>=1.2)moveDir+=m.strafe*(.8+skill*.65)
  if(speed<0){moveDir+=Math.PI;speed=-speed}if(!looting&&!seen&&(d<1||s.time<m.pause))speed=0
  if(s.time>=m.routeAt||Math.abs(wrap(moveDir-(m.routeDir||0)))>.7){m.route=bestRoute(s,p,moveDir);m.routeAt=s.time+.15;m.routeDir=moveDir}const route=m.route
  if(route!==null&&speed){u.x=Math.sin(route)*speed;u.z=-Math.cos(route)*speed;u.fast=!looting&&d>5&&(seen||!!m.lastSeen)}
  if(!p.air&&(route===null||seen&&q.y-p.y>1.2&&d<7)&&s.time>(m.jump||0)){u.jump=true;m.jump=s.time+rand(1.5,3.2)}
  if(p.air)u.recover=Math.random()<skill*.15
  u.guard=!!(!looting&&seen&&d<5&&q.anim>.1&&Math.abs(wrap(facing-p.yaw))<.85&&Math.sin(s.time*3+p.bot.difficulty)>.65-skill*.5)
  if(m.cast){
   if(!p.cast){m.cast=null;continue}
   if(s.time>=m.cast.until){
    const power=m.cast.power
    const support=['回復','障壁','飛行','浮遊結界','修復','瞬間移動'].includes(power)
    if(support||(seen&&s.rules.pvp&&distance<=(rangeLimits[power]||48)&&Math.abs(wrap(facing-u.yaw))<.65&&
       (power!=='合成弾'||s.shots.length<240))){
     p.yaw=u.yaw;p.pitch=u.pitch;if(power==='斥力'&&combo){p.yaw=angle(combo.x-p.x,combo.z-p.z);p.pitch=-Math.atan2(combo.y-p.y-1.18,Math.hypot(combo.x-p.x,combo.z-p.z))}attack(s,p,power)
    }else cancelCast(p)
    m.cast=null;m.fire=s.time+rand(1,1.6);m.abilityAt=s.time+rand(4.5,7.0)*(1.2-skill*.4)
   }
   continue
  }
  if(assault&&!p.holding&&!p.heldRubble&&p.cool<=0&&Math.abs(wrap(facing-u.yaw))<.58){
   const power=assaultPower(s,p,q,distance)
   if(power&&startCast(s,p,power)){
    u.guard=false
    const delay=Math.max(.16,(abilities[power]?.charge||.4)*(.52-.24*skill))
    m.cast={power,until:s.time+delay}
    continue
   }
  }
  if((!assault&&s.time<m.fire)||p.cool>0||u.guard)continue
  let a=null;
  if(p.hp<=MAX_HP-30&&p.bag['回復']&&s.time>m.abilityAt)a='回復';
  else if(!looting&&seen&&s.rules.pvp&&Math.abs(wrap(facing-u.yaw))<.58){
   if(p.holding||p.heldRubble)a='投げ';else if(d<2.1)a=Math.random()<.13?'投げ':Math.random()<.32?'蹴る':'殴る';

   const choices=[...new Set(d<8?[...closePowers,...rangePowers]:rangePowers)].filter(k=>p.bag[k]&&d<(rangeLimits[k]||48));
   if(!assault&&choices.length&&s.time>m.abilityAt&&Math.random()<.40+skill*.28)a=choices[Math.floor(Math.random()*choices.length)];
   if(p.hp<MAX_HP*.56&&p.bag['障壁']&&s.time>m.abilityAt&&Math.random()<.25)a='障壁';
   if(!a&&p.bag['浮遊結界']&&q.y>p.y+4&&s.time>m.abilityAt)a='浮遊結界';
   if(!a&&p.bag['飛行']&&q.y>p.y+5&&s.time>m.abilityAt)a='飛行';
  }
  if(a){p.yaw=u.yaw;p.pitch=u.pitch;if(p.bag[a]&&startCast(s,p,a)){
    // Telegraph a cast and give people time to dodge. Rarely full charge at level 30.
    m.cast={power:a,until:s.time+Math.max(.25,(abilities[a]?.charge||.4)*rand(.30,.7+skill*.28))};
   }else attack(s,p,a,q?.id);m.fire=s.time+rand(.65,1.15)+(1-skill)*.75;
  }else m.fire=s.time+rand(.16,.55);

 }
}
