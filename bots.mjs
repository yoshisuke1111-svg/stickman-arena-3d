// Lightweight server-side opponents. Every action uses the same movement, attacks and inventory as players.
import {player,spawn,cube,terrain,block,treeAt,visible,attack,startCast,cancelCast,clamp,dist,dropRubble} from './sim.mjs'
import {rubbleAt} from './rubble.mjs'
export const MAX_BOTS=6
const memories=new WeakMap(),names=['アオ','ミドリ','ハル','レン','ユキ','ソラ'],modes=['free','enemy','ally','neutral']
const angle=(x,z)=>Math.atan2(x,-z),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),rand=(a,b)=>a+Math.random()*(b-a)
const memory=s=>{if(!memories.has(s))memories.set(s,new Map());return memories.get(s)}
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
export function editBots(s,ids,difficulty,mode){for(const id of ids||[]){const p=s.players[id];if(!p?.bot)continue;if(Number.isFinite(difficulty))p.bot.difficulty=clamp(Math.round(difficulty),0,100);if(modes.includes(mode))p.bot.mode=mode;memory(s).delete(id)}}
export function removeBots(s,ids,inputs){for(const id of ids||[]){const p=s.players[id];if(!p?.bot)continue;dropRubble(s,p);for(const q of Object.values(s.players)){if(q.holding===id)q.holding='';if(q.grabbedBy===id)q.grabbedBy=''}delete s.players[id];delete inputs[id];memory(s).delete(id)}}
function canTarget(p,q){if(q===p||q.dead||q.hp<=0)return false;const a=p.bot.mode,b=q.bot?.mode;if(a==='neutral')return q.id===p.lastAttacker;if(a==='ally')return b==='enemy'||b==='free';if(a==='enemy')return !q.bot||b==='ally';return b!=='neutral'}
function clear(s,p,yaw,d=2.1){let x=p.x,z=p.z;for(let k=.5;k<=d;k+=.5){x=p.x+Math.sin(yaw)*k;z=p.z-Math.cos(yaw)*k;if(block(s,x,z,p.y+.8)||treeAt(s,x,z,p.y+.8)||rubbleAt(s,x,p.y+.65,z,.1,.45)||terrain(x,z,s)>p.y+.7)return false}return true}
function bestRoute(s,p,desired){for(const offset of [0,.55,-.55,1.05,-1.05,1.75,-1.75,2.8])if(clear(s,p,desired+offset))return desired+offset;return null}
function choose(s,p,m,skill){
 const fov=1.05+skill*.5,range=24+skill*48
 let q=Object.values(s.players).filter(q=>canTarget(p,q)&&dist(p,q)<range&&Math.abs(wrap(angle(q.x-p.x,q.z-p.z)-p.yaw))<fov&&visible(s,p,q,dist(p,q))).sort((a,b)=>dist(p,a)*(a.bot&&p.bot.mode==='free'?.78:1)-dist(p,b)*(b.bot&&p.bot.mode==='free'?.78:1))[0]
 if(q){m.target=q.id;m.lastSeen={x:q.x,z:q.z,y:q.y};m.seen=s.time}
 else{m.target=null;if(s.time-m.seen>2.2)m.lastSeen=null}
 if(!q&&!m.lastSeen){
  let options=[],i0=Math.round(p.x/48),j0=Math.round(p.z/48)
  for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++){let c=cube(i,j),d=dist(p,c);if(!s.taken[c.id]&&d<40&&Math.abs(wrap(angle(c.x-p.x,c.z-p.z)-p.yaw))<1.5&&visible(s,p,{...c,y:c.y-.8},d))options.push({c,d})}
  options.sort((a,b)=>a.d-b.d)
  if(options[0]){m.goal=options[0].c;m.goalUntil=s.time+4}
  else if(!m.goal||s.time>m.goalUntil||Math.hypot(p.x-m.goal.x,p.z-m.goal.z)<3){let a=p.yaw+rand(-1.8,1.8),d=rand(8,25);m.goal={x:p.x+Math.sin(a)*d,z:p.z-Math.cos(a)*d};m.goalUntil=s.time+rand(2,5);m.pause=s.time+rand(0,.65)}
 }
 m.error=rand(-.19,.19)*(1.3-skill);m.strafe=Math.random()<.5?1:-1
 m.next=s.time+rand(.45,.8)+(1-skill)*.45
}
const closePowers=['超強打','衝撃波','重力波','斥力','氷結'],rangePowers=['星弾','扇状弾幕','螺旋弾幕','直線光線','追尾弾','円環弾幕','合成弾','念動力','時空斬撃','稲妻','引力']
export function stepBots(s,inputs,dt){
 for(const p of Object.values(s.players)){
  if(!p.bot)continue;const skill=p.bot.difficulty/100;let m=memory(s).get(p.id)
  if(!m){m={next:0,seen:-100,fire:s.time+rand(.7,2),yaw:p.yaw,error:0,strafe:1,goalUntil:0,pause:0};memory(s).set(p.id,m)}
  const u={x:0,z:0,yaw:p.yaw,pitch:p.pitch||0,near:true,mic:false,last:Date.now()};inputs[p.id]=u
  if(p.dead||p.hp<=0||p.freeze||p.stun>.08||p.grabbedBy||p.dash){if(p.cast)cancelCast(p);m.cast=null;continue}
  if(s.time>=m.next)choose(s,p,m,skill)
  let q=s.players[m.target],seen=!!(q&&!q.dead&&dist(p,q)<24+skill*48&&visible(s,p,q,dist(p,q)))
  if(seen){m.lastSeen={x:q.x,z:q.z,y:q.y};m.seen=s.time}
  const goal=seen?m.lastSeen:m.lastSeen||m.goal
  if(!goal)continue;const d=Math.hypot(p.x-goal.x,p.z-goal.z),facing=angle(goal.x-p.x,goal.z-p.z)
  let desired=facing+(seen?m.error:0);u.yaw=p.yaw+clamp(wrap(desired-p.yaw),-dt*(1.4+skill*2.5),dt*(1.4+skill*2.5));u.pitch=seen?clamp(-Math.atan2(q.y-p.y-.2,Math.max(.5,d)), -1.1,1.1):0
  let moveDir=facing,speed=seen?(d>4?.62:d<1.2?-.28:.38):.38
  if(seen&&d<4&&d>=1.2)moveDir+=m.strafe*(.8+skill*.65)
  if(speed<0){moveDir+=Math.PI;speed=-speed}if(!seen&&(d<1||s.time<m.pause))speed=0
  const route=bestRoute(s,p,moveDir)
  if(route!==null&&speed){u.x=Math.sin(route)*speed;u.z=-Math.cos(route)*speed;u.fast=false}
  if(!p.air&&(route===null||seen&&q.y-p.y>1.2&&d<7)&&s.time>(m.jump||0)){u.jump=true;m.jump=s.time+rand(1.5,3.2)}
  if(p.air)u.recover=Math.random()<skill*.15
  u.guard=!!(seen&&d<5&&q.anim>.1&&Math.abs(wrap(facing-p.yaw))<.85&&Math.sin(s.time*3+p.bot.difficulty)>.65-skill*.5)
  if(m.cast){if(!p.cast){m.cast=null}else if(s.time>=m.cast.until){if(seen||['回復','障壁'].includes(m.cast.power)){p.yaw=u.yaw;p.pitch=u.pitch;attack(s,p,m.cast.power)}else cancelCast(p);m.cast=null;m.fire=s.time+rand(.6,1.2)}continue}
  if(s.time<m.fire||p.cool>0||u.guard)continue
  let a=null;if(p.hp<43&&p.bag['回復'])a='回復';else if(seen&&s.rules.pvp&&Math.abs(wrap(facing-u.yaw))<.26+(.65-skill*.5)){
   if(p.holding||p.heldRubble)a='投げ';else if(d<2.2)a=Math.random()<.16?'投げ':Math.random()<.38?'蹴る':'殴る';else if(skill>=.65&&d>6&&d<25&&Math.random()<.12&&s.time>(p.dashReady||0))a='突進';
   const choices=(d<8?closePowers:rangePowers).filter(k=>p.bag[k])
   if(choices.length&&Math.random()<.24+skill*.35)a=choices[Math.floor(Math.random()*choices.length)]
   if(p.hp<65&&p.bag['障壁']&&Math.random()<.2)a='障壁'
  }
  if(a){p.yaw=u.yaw;p.pitch=u.pitch;if(p.bag[a]&&startCast(s,p,a))m.cast={power:a,until:s.time+rand(.32,.85)+skill*.3};else attack(s,p,a,q?.id);m.fire=s.time+rand(.7,1.3)+(1-skill)*.6}
 }
}
