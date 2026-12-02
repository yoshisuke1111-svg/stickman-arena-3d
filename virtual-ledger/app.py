import os, json, uuid, datetime, secrets, hmac, time
from collections import defaultdict, deque
from functools import wraps
from flask import Flask, request, jsonify, session, send_from_directory, make_response
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.middleware.proxy_fix import ProxyFix
import psycopg
import shogi
import wolf_engine
from psycopg.types.json import Jsonb

app=Flask(__name__,static_folder=None)
app.wsgi_app=ProxyFix(app.wsgi_app,x_proto=1)
app.secret_key=os.environ.get("SESSION_SECRET") or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SECURE=True, SESSION_COOKIE_SAMESITE="Strict", PERMANENT_SESSION_LIFETIME=datetime.timedelta(days=7), MAX_CONTENT_LENGTH=32768)
DB=os.environ.get("DATABASE_URL","")
SETUP=os.environ.get("ADMIN_SETUP_CODE","")
MAX=10**12
POLICY_VERSION='2026-12-01-v1'
RNG=secrets.SystemRandom()
BASE=os.path.dirname(os.path.abspath(__file__))
attempts=defaultdict(deque)
class Invalid(Exception): pass
def require(test,msg="入力内容を確認してください。"):
    if not test: raise Invalid(msg)
def uid(): return uuid.uuid4().hex
def now(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def clean(x,n=100): return str(x or "").strip()[:n]
def integer(x,minimum=0,maximum=MAX):
    require(type(x) is int and minimum<=x<=maximum,"金額や数値が正しくありません。")
    return x
def newstate(): return {"users":{},"requests":{},"loans":{},"events":[],"registrationApprovalRequired":True}
def registration_approval_required(s):
    return s.get("registrationApprovalRequired",True) is not False
def connect(): return psycopg.connect(DB,connect_timeout=8)
def load(lock=False):
    conn=connect()
    try:
        conn.execute("CREATE TABLE IF NOT EXISTS ledger_state (id integer PRIMARY KEY, data jsonb NOT NULL)")
        conn.execute("INSERT INTO ledger_state VALUES (1,%s) ON CONFLICT DO NOTHING",(Jsonb(newstate()),))
        row=conn.execute("SELECT data FROM ledger_state WHERE id=1"+(" FOR UPDATE" if lock else "")).fetchone()
        return conn,row[0]
    except Exception:
        conn.close()
        raise
def save(conn,s): conn.execute("UPDATE ledger_state SET data=%s WHERE id=1",(Jsonb(s),)); conn.commit()
def member(s,id): 
    require(isinstance(id,str) and id in s["users"],"参加者が見つかりません。")
    return s["users"][id]
def ev(s,actor,kind,people,detail,**extra):
    e={"id":uid(),"at":now(),"actor":actor,"kind":kind,"people":list(dict.fromkeys(people)),"detail":detail,**extra}
    s["events"].append(e)
    return e
def move(s,delta,allow_debt=False,settlement=False):
    for k,v in delta.items():
        u=member(s,k)
        require(not u.get("deleted"),"削除済みアカウントは決済できません。")
        if v==0: continue
        if v<0 and not allow_debt:
            require(u["balance"]+v>=0,"残高が不足しています。必要な銭を確認してください。")
            require(settlement or not outgoing_locked(s,k),"対戦中の送金・報酬確保・返済は終了後に行ってください。")
        require(u["balance"]+v>=-MAX,"残高の下限を超えます。")
        require(u["balance"]+v+payout_headroom(s,k)+task_headroom(s,k)<=MAX,"残高と対戦・依頼の受取予定額が上限を超えます。")
    for k,v in delta.items(): s["users"][k]["balance"]+=v
def usable(s,id):
    u=member(s,id); require(not u.get("deleted"),"このアカウントは削除済みです。"); require(not u.get("frozen"),"このアカウントは停止中です。"); require(not u.get("pendingApproval"),"管理者の登録承認をお待ちください。"); return u
def tasks(s):
    return s.setdefault("tasks",{})

TASK_ACTIVE=("open","claimed","submitted")

def task_headroom(s,id):
    total=0
    for t in s.get("tasks",{}).values():
        if t["official"]:
            if t["submissions"].get(id,{}).get("status")=="submitted": total+=t["reward"]
        elif not peer_answers_task(t) and t["status"] in TASK_ACTIVE:
            if t["owner"]==id: total+=t["reward"]
            if t.get("worker")==id: total+=t["reward"]
    return total

def task_can_receive(s,id,reward):
    u=usable(s,id)
    require(u["balance"]+payout_headroom(s,id)+task_headroom(s,id)+reward<=MAX,"報酬を受け取ると残高上限を超えます。")

def task_text(x,n,label):
    require(isinstance(x,str) and 1<=len(x.strip())<=n,label+"は1〜"+str(n)+"文字で入力してください。")
    return x.strip()

def task_cancel_player(s,t,actor,reason):
    require(not t["official"] and t["status"] in TASK_ACTIVE,"終了済みの依頼です。")
    t["status"]="cancelled"; t["reason"]=reason
    people=[t["owner"]]+([t["worker"]] if t.get("worker") else [])
    move(s,{t["owner"]:t["reward"]})
    ev(s,actor,"task_refund",people,"依頼取消・返金: "+t["title"]+" / "+reason,delta={t["owner"]:t["reward"]},taskId=t["id"])

def task_cleanup(s,actor,target,force):
    for t in tasks(s).values():
        if t["official"]:
            sub=t["submissions"].get(target)
            if sub and sub["status"]=="submitted":
                if not force: raise Invalid("確認待ちの公式課題を取り下げてから削除してください。")
                sub.update(status="rejected",reason="アカウント削除")
        elif peer_answers_task(t):
            sub=t["submissions"].get(target)
            if sub and sub["status"]=="submitted":
                require(force,"確認待ちの回答を取り下げてから削除してください。")
                sub.update(status="rejected",reason="回答者アカウント削除")
            if t["owner"]==target and (t["status"]=="open" or any(v["status"]=="submitted" for v in t["submissions"].values())):
                require(force,"募集中・確認待ちの依頼を終了してから削除してください。")
                t.update(status="cancelled",reason="依頼主アカウント削除")
                for v in t["submissions"].values():
                    if v["status"]=="submitted": v.update(status="rejected",reason="依頼主アカウント削除")
                ev(s,actor,"task_update",[target,*t["submissions"]],"依頼主削除により募集終了: "+t["title"],taskId=t["id"])
        elif t["status"] in TASK_ACTIVE:
            if t["owner"]==target:
                require(force,"募集中・進行中の依頼を終了してから削除してください。")
                task_cancel_player(s,t,actor,"依頼者アカウント削除")
            elif t.get("worker")==target:
                require(force,"担当中の依頼から辞退してから削除してください。")
                t.update(status="open",worker=None,submission="",reason="担当者アカウント削除")
                ev(s,actor,"task_update",[t["owner"],target],"担当者削除により再募集: "+t["title"],taskId=t["id"])

def feedback_action(s,id,a,d,admin):
    store=s.setdefault("feedback",{})
    if a=="feedback_submit":
        body=task_text(d.get("body"),1500,"改善案")
        u=member(s,id)
        require(time.time()-u.get("lastFeedback",0)>=15,"改善案の連続送信は15秒以上空けてください。")
        require(len(store)<2000,"改善案の保存上限です。管理者にお問い合わせください。")
        key=uid()
        store[key]={"id":key,"sender":id,"body":body,"at":now(),"read":False}
        u["lastFeedback"]=time.time()
        return
    require(admin,"管理者権限が必要です。")
    key=d.get("feedback")
    require(isinstance(key,str) and key in store,"改善案が見つかりません。")
    if a=="feedback_read":
        read=d.get("read")
        require(type(read) is bool,"確認状態が正しくありません。")
        store[key]["read"]=read
    elif a=="feedback_delete":
        require(d.get("confirm")=="DELETE","削除を確認してください。")
        del store[key]
    else: raise Invalid("不明な改善案操作です。")

def feedback_view(s):
    return [{**v,"senderName":s["users"].get(v["sender"],{}).get("name","削除済み")} for v in sorted(s.get("feedback",{}).values(),key=lambda v:v["at"],reverse=True)]

def task_view(s,id,admin):
    out=[]
    for t in sorted(tasks(s).values(),key=lambda t:t["at"],reverse=True):
        official=t["official"]
        if official:
            own=t["submissions"].get(id)
            if not admin and t["status"]!="open" and not own: continue
            item={k:t[k] for k in ("id","title","body","reward","official","status","at")}
            item["mine"]=own
            if admin: item["submissions"]=[{"user":k,"name":member(s,k)["name"],**v} for k,v in t["submissions"].items()]
        elif peer_answers_task(t):
            own=t["submissions"].get(id)
            mine_owner=id==t["owner"]
            if not admin and not mine_owner and not own and t["status"]!="open": continue
            item={k:t[k] for k in ("id","title","body","reward","official","status","at","owner")}
            item.update(peerMode="answers",ownerName=member(s,t["owner"])["name"],mineOwner=mine_owner,mineWorker=bool(own),mine=own,responseCount=sum(v["status"] in ("submitted","approved") for v in t["submissions"].values()),reason=t.get("reason",""))
            if admin or mine_owner:
                item["submissions"]=[{"user":k,"name":member(s,k)["name"],"deleted":bool(member(s,k).get("deleted")),**v} for k,v in sorted(t["submissions"].items(),key=lambda p:p[1]["at"])]
        else:
            involved=id in (t["owner"],t.get("worker"))
            if not admin and not involved and t["status"]!="open": continue
            item={k:t[k] for k in ("id","title","body","reward","official","status","at","owner")}
            item["ownerName"]=member(s,t["owner"])["name"]
            item["mineOwner"]=id==t["owner"]
            item["mineWorker"]=id==t.get("worker")
            if admin or involved:
                item["worker"]=t.get("worker")
                item["workerName"]=member(s,t["worker"])["name"] if t.get("worker") else ""
                item["submission"]=t.get("submission","")
                item["reason"]=t.get("reason","")
        out.append(item)
    return out

def peer_answers_task(t):
    return not t["official"] and t.get("peerMode")=="answers"

def peer_answer_action(s,id,a,d,t,admin):
    owner=t["owner"]; key=t["id"]; reward=t["reward"]
    submissions=t["submissions"]
    reason=clean(d.get("reason"),300)
    if a=="task_submit":
        require(id!=owner and t["status"]=="open","回答できる依頼ではありません。")
        usable(s,owner)
        old=submissions.get(id,{})
        require(old.get("status") not in ("submitted","approved"),"回答は確認待ち、または報酬受取済みです。")
        require(len(submissions)<500 or id in submissions,"回答人数の上限に達しました。")
        require(old.get("attempts",0)<20,"再提出回数の上限に達しました。")
        answer=task_text(d.get("answer"),3000,"回答")
        submissions[id]={"answer":answer,"status":"submitted","at":now(),"attempts":old.get("attempts",0)+1}
        ev(s,id,"task_update",[id,owner],"依頼への回答: "+t["title"],taskId=key)
        return
    if a=="task_withdraw":
        sub=submissions.get(id)
        require(sub and sub["status"]=="submitted","取り下げられる回答がありません。")
        sub.update(status="rejected",reason="本人による取り下げ")
        ev(s,id,"task_update",[id,owner],"回答の取り下げ: "+t["title"],taskId=key)
        return
    if a=="task_close":
        require((id==owner or admin) and t["status"]=="open","募集を終了できません。")
        t["status"]="closed"
        ev(s,id,"task_update",[owner],"依頼の募集終了: "+t["title"],taskId=key)
        return
    if a=="task_cancel":
        require((id==owner or admin) and t["status"] in ("open","closed"),"この依頼を取り消す権限がありません。")
        require(reason,"取消理由を入力してください。")
        t.update(status="cancelled",reason=reason)
        for sub in submissions.values():
            if sub["status"]=="submitted": sub.update(status="rejected",reason="依頼取消: "+reason)
        ev(s,id,"task_update",[owner,*submissions],"依頼取消: "+t["title"]+" / "+reason,taskId=key)
        return
    require(a in ("task_approve","task_return") and id==owner and t["status"] in ("open","closed"),"回答の採用・支払いは依頼主のみ可能です。")
    who=d.get("user")
    require(isinstance(who,str) and who!=owner,"回答者を確認してください。")
    sub=submissions.get(who)
    require(sub and sub["status"]=="submitted","この回答は確認済みです。")
    if a=="task_return":
        require(reason,"差し戻し理由を入力してください。")
        sub.update(status="rejected",reason=reason)
        ev(s,id,"task_update",[owner,who],"回答差し戻し: "+t["title"]+" / "+reason,taskId=key)
        return
    usable(s,who)
    require(s["users"][owner]["balance"]>=reward,"報酬の支払いに必要な残高が不足しています。残高を回復してから採用してください。")
    delta={owner:-reward,who:reward}
    move(s,delta)
    sub.update(status="approved",reason=reason,paidAt=now(),amount=reward)
    ev(s,id,"task_reward",[owner,who],"回答採用・依頼報酬: "+t["title"],delta=delta,taskId=key)

def task_action(s,id,a,d,admin):
    store=tasks(s)
    if a=="task_create":
        official=d.get("official",False)
        require(type(official) is bool and (not official or admin),"公式課題の作成には管理者権限が必要です。")
        title=task_text(d.get("title"),80,"タイトル")
        body=task_text(d.get("body"),3000,"課題・依頼内容")
        reward=integer(d.get("reward"),1,1000000)
        require(len(store)<1000,"依頼・課題の保存上限に達しました。")
        require(sum(t["official"]==official and t["owner"]==id and t["status"] in TASK_ACTIVE for t in store.values())<(100 if official else 10),"公開中の課題・依頼の上限に達しました。")
        key=uid()
        if not official: require(s["users"][id]["balance"]>=0,"マイナス残高では報酬付き依頼を募集できません。")
        store[key]={"id":key,"official":official,"owner":id,"title":title,"body":body,"reward":reward,"status":"open","at":now(),"submissions":{},"worker":None,"submission":"","reason":""}
        if not official: store[key]["peerMode"]="answers"
        ev(s,id,"task_create",[id],("公式課題: " if official else "回答募集（採用時支払い）: ")+title,taskId=key)
        return
    key=d.get("task")
    require(isinstance(key,str) and key in store,"課題・依頼が見つかりません。")
    t=store[key]; reward=t["reward"]; owner=t["owner"]
    reason=clean(d.get("reason"),300)
    if t["official"]:
        if a=="task_close":
            require(admin and t["status"]=="open","公式課題を終了できません。")
            t["status"]="closed"
            ev(s,id,"task_update",[id],"公式課題の募集終了: "+t["title"],taskId=key)
            return
        if a=="task_submit":
            require(id!=owner and t["status"]=="open","提出できる公式課題ではありません。")
            old=t["submissions"].get(id,{})
            require(old.get("status") not in ("submitted","approved"),"確認待ち、または報酬受取済みです。")
            require(len(t["submissions"])<500 or id in t["submissions"],"提出人数の上限です。")
            require(old.get("attempts",0)<20,"再提出回数の上限に達しました。")
            answer=task_text(d.get("answer"),3000,"回答")
            task_can_receive(s,id,reward)
            t["submissions"][id]={"answer":answer,"status":"submitted","at":now(),"attempts":old.get("attempts",0)+1}
            ev(s,id,"task_update",[id,owner],"公式課題提出: "+t["title"],taskId=key)
            return
        if a=="task_withdraw":
            sub=t["submissions"].get(id)
            require(sub and sub["status"]=="submitted","取り下げる回答がありません。")
            sub.update(status="rejected",reason="本人による取り下げ")
            ev(s,id,"task_update",[id,owner],"公式課題の提出取り下げ: "+t["title"],taskId=key)
            return
        require(admin and a in ("task_approve","task_return"),"公式課題の確認権限がありません。")
        who=d.get("user")
        require(isinstance(who,str),"提出者が正しくありません。")
        sub=t["submissions"].get(who)
        require(sub and sub["status"]=="submitted","この回答は確認済みです。")
        if a=="task_approve":
            usable(s,who)
            sub.update(status="approved",reason=reason)
            move(s,{who:reward})
            ev(s,id,"task_reward",[who,owner],"公式課題の報酬: "+t["title"],delta={who:reward},taskId=key)
        else:
            require(reason,"差し戻し理由を入力してください。")
            sub.update(status="rejected",reason=reason)
            ev(s,id,"task_update",[who,owner],"公式課題差し戻し: "+t["title"]+" / "+reason,taskId=key)
        return
    if peer_answers_task(t):
        peer_answer_action(s,id,a,d,t,admin)
        return
    worker=t.get("worker")
    if a=="task_claim":
        require(t["status"]=="open" and id!=owner,"引き受けられる依頼ではありません。")
        usable(s,owner); task_can_receive(s,id,reward)
        require(sum(not x["official"] and x.get("worker")==id and x["status"] in ("claimed","submitted") for x in store.values())<5,"担当中の依頼は5件までです。")
        t.update(worker=id,status="claimed",reason="",submission="")
        ev(s,id,"task_update",[id,owner],"依頼引受: "+t["title"],taskId=key)
    elif a=="task_submit":
        require(t["status"]=="claimed" and worker==id,"担当中の依頼だけ提出できます。")
        t.update(submission=task_text(d.get("answer"),3000,"提出内容"),status="submitted",reason="")
        ev(s,id,"task_update",[id,owner],"依頼完了報告: "+t["title"],taskId=key)
    elif a=="task_withdraw":
        require(t["status"] in ("claimed","submitted") and worker==id,"担当中の依頼ではありません。")
        t.update(worker=None,status="open",submission="",reason="担当者辞退")
        ev(s,id,"task_update",[id,owner],"依頼辞退・再募集: "+t["title"],taskId=key)
    elif a=="task_cancel":
        require(admin or (id==owner and t["status"]=="open"),"担当者がいる依頼は管理者への相談が必要です。")
        require(reason,"取消理由を入力してください。")
        task_cancel_player(s,t,id,reason)
    elif a in ("task_approve","task_return"):
        require((admin or id==owner) and t["status"]=="submitted" and worker and worker!=id,"提出の確認権限がありません。")
        if a=="task_approve":
            usable(s,worker)
            t.update(status="done",reason=reason)
            move(s,{worker:reward})
            ev(s,id,"task_reward",[owner,worker],"依頼報酬: "+t["title"],delta={worker:reward},taskId=key)
        else:
            require(reason,"差し戻し理由を入力してください。")
            t.update(status="claimed",reason=reason)
            ev(s,id,"task_update",[owner,worker],"依頼差し戻し: "+t["title"]+" / "+reason,taskId=key)
    else: raise Invalid("不明な依頼操作です。")

def loanstats(s,id):
    lent=sum(l["remaining"] for l in s["loans"].values() if l["lender"]==id)
    debt=sum(l["remaining"] for l in s["loans"].values() if l["borrower"]==id)
    return lent,debt
def rename_account(s,actor,target,new_name,reason):
    u=member(s,target)
    require(not u.get("deleted"),"削除済みアカウントは変更できません。")
    require(isinstance(new_name,str),"名前を入力してください。")
    new_name=new_name.strip()
    require(1<=len(new_name)<=24,"名前は1〜24文字にしてください。")
    require(not any(k!=target and v["name"].casefold()==new_name.casefold() for k,v in s["users"].items()),"この名前は使用できません。")
    old=u["name"]
    require(old!=new_name,"現在と異なる名前を入力してください。")
    u["name"]=new_name
    ev(s,actor,"rename",[target],old+" → "+new_name+((" / "+reason) if reason else ""),oldName=old,newName=new_name)
def delete_account(s,actor,target,reason,admin_cleanup=False):
    u=member(s,target)
    require(u["role"]!="admin","管理者アカウントは削除できません。")
    require(not u.get("deleted"),"このアカウントは削除済みです。")
    lent,debt=loanstats(s,target)
    require(lent==0 and debt==0,"未返済の貸付・借入を精算してから削除してください。")
    require(u["balance"]>=0,"マイナス残高を解消してから削除してください。")
    require(admin_cleanup or not outgoing_locked(s,target),"精算前の対戦を終了してから削除してください。")
    task_cleanup(s,actor,target,admin_cleanup)
    r=room_of(s,target)
    if not admin_cleanup:
        require(u["balance"]==0,"残高を0銭にしてから削除してください。")
        require(not r or r["phase"]!="playing","対戦が終了してから削除してください。")
    if r:
        if r["phase"]=="playing":
            room_refund(s,r,actor,"管理者によるアカウント削除に伴う中止")
        room_leave(s,r,target)
    if admin_cleanup and u["balance"]!=0:
        old=u["balance"]
        move(s,{target:-old})
        ev(s,actor,"account_balance_clear",[target],"管理者によるアカウント削除に伴う仮想残高の消去 / "+reason,delta={target:-old})
    for r in s["requests"].values():
        if target in r["people"] and r["status"]=="pending":
            r["status"]="cancelled"
            ev(s,actor,"cancel",r["people"],"アカウント削除に伴う申請取消",requestId=r["id"])
    for c in s.get("chatRooms",{}).values():
        if target in c["members"]: c["members"].remove(target)
        if c["owner"]==target:
            c["owner"]=c["members"][0] if c["members"] else None
            if c["owner"] is None: c["closed"]=True
    u["trainingConsent"]=False
    for chat in chat_rooms(s).values():
        for m in chat["messages"]:
            if m["sender"]==target: m.pop("trainingOK",None)
    u["deleted"]=True
    u["deletedAt"]=now()
    u["frozen"]=True
    u["password"]=""
    u.pop("poker",None)
    ev(s,actor,"delete_account",[target],u["name"]+" / "+reason)
def poker_rank(hand):
    ranks=[c%13+2 for c in hand]
    suits=[c//13 for c in hand]
    counts={r:ranks.count(r) for r in set(ranks)}
    groups=sorted(((n,r) for r,n in counts.items()),reverse=True)
    straight=5 if set(ranks)=={14,2,3,4,5} else max(ranks) if len(counts)==5 and max(ranks)-min(ranks)==4 else 0
    flush=len(set(suits))==1
    if straight and flush: return (8,straight)
    if groups[0][0]==4: return (7,groups[0][1],groups[1][1])
    if groups[0][0]==3 and groups[1][0]==2: return (6,groups[0][1],groups[1][1])
    if flush: return (5,*sorted(ranks,reverse=True))
    if straight: return (4,straight)
    if groups[0][0]==3: return (3,groups[0][1],*sorted((r for r in ranks if counts[r]==1),reverse=True))
    if groups[0][0]==2 and groups[1][0]==2: return (2,groups[0][1],groups[1][1],groups[2][1])
    if groups[0][0]==2: return (1,groups[0][1],*sorted((r for r in ranks if counts[r]==1),reverse=True))
    return (0,*sorted(ranks,reverse=True))
def dice_rank(d):
    a,b,c=sorted(d)
    if a==c: return (6,0) if a==1 else (5,a)
    if [a,b,c]==[4,5,6]: return (4,0)
    if a==b: return (3,c)
    if b==c: return (3,a)
    if [a,b,c]==[1,2,3]: return (0,0)
    return (1,0)
def dice_turn():
    rolls=[]
    for _ in range(3):
        d=[RNG.randint(1,6) for _ in range(3)]
        rolls.append(d)
        if dice_rank(d)[0]!=1: break
    return rolls
def game_luck(s,id):
    return max(-100,min(100,member(s,id).get("gameLuck",0)))
def game_choose(s,id,first,generate,score):
    luck=game_luck(s,id)
    if luck==0 or RNG.randrange(100)>=abs(luck): return first
    choices=[first,generate(),generate()]
    return (max if luck>0 else min)(choices,key=score)
def game_dice(s,r,id):
    forced=r.get("gmDice",{}).pop(id,None)
    if forced is not None:
        rolls=[forced]
        while len(rolls)<3 and dice_rank(rolls[-1])[0]==1:
            rolls.append([RNG.randint(1,6) for _ in range(3)])
        return rolls
    return game_choose(s,id,dice_turn(),dice_turn,lambda rolls:dice_rank(rolls[-1]))
def game_deal(s,deck,id):
    hand=game_choose(s,id,list(reversed(deck[-5:])),lambda:RNG.sample(deck,5),poker_rank)
    for c in hand: deck.remove(c)
    return hand
def game_draw(s,r,id,indices):
    if not indices: return
    queued=r.setdefault("gmCards",{})
    own=queued.get(id,[])
    fixed=own[:len(indices)]
    reserved={c for cards in queued.values() for c in cards}
    deck=r["deck"]; discarded=r.setdefault("pokerDiscard",[])
    needed=len(indices)-len(fixed)
    if any(c not in deck for c in fixed) or sum(c not in reserved for c in deck)<needed:
        deck.extend(discarded); discarded.clear(); RNG.shuffle(deck)
    pool=[c for c in deck if c not in reserved]
    require(all(c in deck for c in fixed) and len(pool)>=needed,"交換可能なカードが不足しています。")
    hand=r["hands"][id]
    def candidate(extra):
        out=hand[:]
        for i,c in zip(indices,fixed+extra): out[i]=c
        return out
    base=list(reversed(pool[-needed:])) if needed else []
    extra=game_choose(s,id,base,lambda:RNG.sample(pool,needed),lambda x:poker_rank(candidate(x))) if needed else []
    old=[hand[i] for i in indices]
    for i,c in zip(indices,fixed+extra):
        deck.remove(c); hand[i]=c
    discarded.extend(old)
    if own:
        rest=own[len(fixed):]
        if rest: queued[id]=rest
        else: queued.pop(id,None)
def wolf_slots(n,preset="basic"):
    return wolf_engine.slots(n,preset)
def wolf_deal(r,people):
    slots=wolf_slots(len(people),r.get("rules",{}).get("wolfPreset","basic"))
    assigned={}
    # Reservations are single-round; ignore departed players and excess slots after membership changes.
    for k,role in r.pop("gmRoles",{}).items():
        if k in people and role in slots and slots[role]>0:
            assigned[k]=role; slots[role]-=1
    remaining=[k for k in people if k not in assigned]
    roles=[role for role,n in slots.items() for _ in range(n)]
    RNG.shuffle(roles)
    assigned.update(zip(remaining,roles))
    return assigned
def daifugo_strength(hand):
    ranks=[rank_card(c) for c in hand]
    return (sum(ranks)+2*sum(c%13==6 for c in hand)+sum(max(0,ranks.count(v)-1) for v in set(ranks)))/len(hand)
def daifugo_deal(s,people):
    def sample():
        deck=list(range(52)); RNG.shuffle(deck)
        return {k:sorted(deck[i::len(people)],key=lambda c:(rank_card(c),c//13)) for i,k in enumerate(people)}
    baseline=sample()
    luck={k:game_luck(s,k) for k in people}
    mean=sum(luck.values())/len(people)
    weights={k:v-mean for k,v in luck.items()}
    spread=max(luck.values())-min(luck.values())
    if spread==0 or RNG.random()>=min(1,spread/100): return baseline
    candidates=[baseline]+[sample() for _ in range(1+int(spread/10))]
    return max(candidates,key=lambda deal:sum(weights[k]*daifugo_strength(deal[k]) for k in people))
def gm_action(s,actor,a,d,admin):
    require(admin,"管理者権限が必要です。")
    if a=="gm_luck_all":
        value=integer(d.get("luck"),-100,100)
        for u in s["users"].values():
            if not u.get("deleted") and not u.get("frozen"): u["gameLuck"]=value
        return
    target=d.get("target")
    require(isinstance(target,str),"対象を選択してください。")
    u=usable(s,target)
    if a=="gm_luck":
        value=integer(d.get("luck"),-100,100)
        u["gameLuck"]=value
        return
    code=d.get("code")
    require(isinstance(code,str),"部屋を選択してください。")
    r=s.get("rooms",{}).get(code)
    if a=="gm_role":
        require(r and r["game"]=="wolf" and r["phase"]=="lobby" and target in r["players"],"待機中の人狼部屋と参加者を選択してください。")
        require(d.get("roundId")==r["roundId"],"対戦が更新されました。")
        role=d.get("role")
        require(role in ("random","wolf","seer","villager"),"役職を選択してください。")
        q=r.setdefault("gmRoles",{})
        for k in list(q):
            if k not in r["players"]: q.pop(k,None)
        if role=="random": q.pop(target,None)
        else:
            slots=wolf_slots(len(r["players"]),r.get("rules",{}).get("wolfPreset","basic"))
            require(sum(v==role for k,v in q.items() if k!=target)<slots[role],"この役職の指定枠がいっぱいです。")
            q[target]=role
        return
    require(r and r["phase"]=="playing" and target in r["players"],"進行中の部屋と参加者を選択してください。")
    require(d.get("roundId")==r["roundId"],"対戦が更新されました。")
    require(target not in r.get("done",[]) and target not in r.get("forfeit",[]),"操作済みの参加者です。")
    if a in ("gm_dice","gm_dice_clear"):
        require(r["game"]=="dice","チンチロの部屋を選択してください。")
        require(target not in r.get("rolls",{}),"すでにサイコロを振っています。")
        q=r.setdefault("gmDice",{})
        if a=="gm_dice":
            roll=d.get("roll")
            require(isinstance(roll,list) and len(roll)==3 and all(type(x) is int and 1<=x<=6 for x in roll),"出目は1〜6を3個指定してください。")
            q[target]=roll
        else:
            q.pop(target,None)
    elif a in ("gm_card","gm_card_clear"):
        require(r["game"]=="poker" and not r.get("pokerLocked",False),"交換可能なポーカーの部屋を選択してください。")
        require(r.get("pokerStage")!="bet2","カード交換は終了しています。")
        q=r.setdefault("gmCards",{})
        if a=="gm_card":
            c=integer(d.get("card"),0,51)
            free=set(r.get("deck",[])+r.get("pokerDiscard",[]))
            reserved={v for cards in q.values() for v in cards}
            require(c in free and c not in reserved,"そのカードは使用中または指定済みです。")
            require(len(q.get(target,[]))<3,"次回交換の指定は3枚までです。")
            q.setdefault(target,[]).append(c)
        else:
            q.pop(target,None)
    else: raise Invalid("不明な管理操作です。")
def gm_view(s):
    rooms=[]
    for r in s.get("rooms",{}).values():
        if not ((r["phase"]=="playing" and r["game"] in ("poker","dice")) or (r["phase"]=="lobby" and r["game"]=="wolf")): continue
        row={"code":r["code"],"title":r["title"],"game":r["game"],"roundId":r["roundId"],"players":r["players"],"done":r.get("done",[]),"forfeit":r.get("forfeit",[])}
        if r["game"]=="wolf":
            row.update(roles=r.get("gmRoles",{}),slots=wolf_slots(len(r["players"]),r.get("rules",{}).get("wolfPreset","basic")))
        elif r["game"]=="dice":
            row["dice"]=r.get("gmDice",{})
            row["rolled"]=list(r.get("rolls",{}))
        else:
            row["cards"]=r.get("gmCards",{})
            reserved={c for cards in row["cards"].values() for c in cards}
            row["free"]=sorted(set(r.get("deck",[])+r.get("pokerDiscard",[]))-reserved)
            row["locked"]=r.get("pokerLocked",False) or r.get("pokerStage")=="bet2"
        rooms.append(row)
    return {"users":[{"id":k,"name":u["name"],"luck":game_luck(s,k)} for k,u in s["users"].items() if not u.get("deleted") and not u.get("frozen")],"rooms":rooms}
def room_of(s,id):
    return next((r for r in s.get("rooms",{}).values() if id in r["players"]),None)
def sequential_dice(r):
    return r["game"]=="dice" and r.get("rules",{}).get("diceMode")=="sequential"

def dice_limits(r):
    # Up to three hifumi penalties (2 each), plus a 5x loss against each opponent.
    limit=11*r["stake"]*(len(r["players"])-1)
    return limit,limit

def dice_single_roll(s,r,id):
    forced=r.get("gmDice",{}).pop(id,None)
    if forced is not None: return forced
    generate=lambda: [RNG.randint(1,6) for _ in range(3)]
    return game_choose(s,id,generate(),generate,dice_rank)

def dice_multiplier(rank):
    return {6:5,5:3,4:2}.get(rank[0],1)

def dice_settlement(r):
    people=r["players"]
    stake=r["stake"]
    rolls=r.get("rolls",{})
    ranks={k:((-1,0) if k in r["forfeit"] or not rolls.get(k) else dice_rank(rolls[k][-1])) for k in people}
    counts={k:sum(dice_rank(d)[0]==0 for d in rolls.get(k,[])) for k in people}
    normal={k:0 for k in people}
    penalty={k:0 for k in people}
    for i,a in enumerate(people):
        for b in people[i+1:]:
            if ranks[a]!=ranks[b]:
                winner,loser=(a,b) if ranks[a]>ranks[b] else (b,a)
                amount=stake*dice_multiplier(ranks[winner])
                normal[winner]+=amount
                normal[loser]-=amount
            amount=2*stake*(counts[b]-counts[a])
            penalty[a]+=amount
            penalty[b]-=amount
    net={k:normal[k]+penalty[k] for k in people}
    return ranks,counts,normal,penalty,net

def sequential_dice_finish(s,r,actor):
    if not all(k in r["done"] for k in r["players"]): return
    people=list(r["players"])
    ranks,counts,normal,penalty,net=dice_settlement(r)
    reserve=r["scoreReserve"]
    require(sum(net.values())==0 and all(-reserve<=v<=r["scoreMaxGain"] for v in net.values()),"チンチロの精算範囲が正しくありません。")
    active=[k for k in people if k not in r["forfeit"]]
    winners=[k for k in active if ranks[k]==max(ranks[x] for x in active)] if active else []
    outcomes={k:("draw" if len(winners)>1 else "win") if k in winners else "loss" for k in people}
    r["phase"]="finished"; r["deadline"]=0
    escrow=round_escrow(r)
    payout={k:escrow+net[k] for k in people}
    if any(payout.values()): move(s,payout,allow_debt=True,settlement=True)
    rows=[]
    for k in people:
        u=s["users"][k]
        u[outcomes[k]]+=1
        stats=u.setdefault("roomStats",{}).setdefault("dice",{"win":0,"loss":0,"draw":0})
        stats[outcomes[k]]+=1
        rows.append({"id":k,"outcome":outcomes[k],"rank":list(ranks[k]),"rolls":r["rolls"].get(k,[]),"forfeit":k in r["forfeit"],"hifumiCount":counts[k],"hifumiPaid":2*r["stake"]*counts[k]*(len(people)-1),"hifumiReceived":2*r["stake"]*sum(counts[x] for x in people if x!=k),"hifumiNet":penalty[k],"normalNet":normal[k],"net":net[k],"payout":payout[k]})
    r["result"]={"cancelled":False,"diceSequential":True,"winners":winners,"rows":rows,"base":r["stake"],"reserve":escrow}
    series_record(r)
    r["ready"]=[]
    ev(s,actor,"room_result",people,room_label(r)+" / 倍率別精算",delta=payout,net=net,normal=normal,hifumi=penalty,results=outcomes,room=r["code"],roundId=r["roundId"])

def sequential_dice_action(s,r,id,a,d):
    if a=="room_timeout":
        require(time.time()>=r["deadline"],"まだ制限時間内です。")
        for k in r["players"]:
            if k not in r["done"]:
                r["done"].append(k)
                if not r["rolls"].get(k): r["forfeit"].append(k)
        sequential_dice_finish(s,r,id)
        return
    require(time.time()<r["deadline"],"制限時間が終了しました。時間切れを処理してください。")
    require(id not in r["done"],"すでに操作を確定しました。")
    history=r["rolls"].setdefault(id,[])
    if a=="room_forfeit":
        r["forfeit"].append(id)
    elif a=="room_roll":
        require(len(history)<3,"振れるのは3回までです。")
        roll=dice_single_roll(s,r,id)
        history.append(roll)
        # Each hifumi remains payable even if the player rolls again.
        if dice_rank(roll)[0]==0:
            ev(s,id,"dice_hifumi",[id],"ヒフミの支払義務発生（終了時精算）",amount=2*r["stake"]*(len(r["players"])-1),room=r["code"],roundId=r["roundId"])
        if len(history)<3 and dice_rank(roll)[0]<4: return
    elif a=="room_dice_keep":
        require(history,"まずサイコロを振ってください。")
    else: raise Invalid("不明なチンチロ操作です。")
    r["done"].append(id)
    sequential_dice_finish(s,r,id)

def score_limits(r):
    # Maximum loss and gain for any participant in this round.
    if sequential_dice(r): return dice_limits(r)
    q=r.get("rules",{})
    if not q.get("balanceMode",False): return 0,0
    if r["game"]=="wolf": return q["lossScore"],q["winScore"]
    if r["game"]=="daifugo":
        scores=q["rankScores"][:len(r["players"])]
        return max(0,-min(scores)),max(0,max(scores))
    if r["game"] in ("rps","ttt","shogi"):
        n=q.get("duelScore",0)
        return n,n
    if r["game"]=="poker":
        n=q["stack"]
        return n,n*(len(r["players"])-1)
    return 0,0

def round_entry(r):
    loss,gain=score_limits(r)
    if r["game"]=="dice": return r["stake"]
    if r["game"]=="poker" and (loss or gain): return min(loss,max(1,r.get("rules",{}).get("ante",10)))
    return loss or int(gain>0)

def round_escrow(r):
    return r.get("scoreEscrow",r.get("scoreReserve",r["stake"]))

def outgoing_locked(s,id):
    r=room_of(s,id)
    return bool(r and r["phase"]=="playing" and r.get("scoreEscrow",r.get("scoreReserve",0))<r.get("scoreReserve",0))

def registration_watch(s):
    # Review only existing ledger and registration records, not devices or private chats.
    current=datetime.datetime.now(datetime.timezone.utc)
    windows=(("10分",10,3),("1時間",60,5),("24時間",1440,8))
    cutoffs={label:(current-datetime.timedelta(minutes=minutes)).isoformat() for label,minutes,_ in windows}
    week=(current-datetime.timedelta(days=7)).isoformat()
    created={}
    for e in s["events"]:
        if e["kind"]=="register":
            created.setdefault(e["actor"],e["at"])
    counts=[{"label":label,"count":sum(at>=cutoffs[label] for at in created.values()),"threshold":threshold} for label,_,threshold in windows]
    alerts=[{"label":x["label"],"count":x["count"],"threshold":x["threshold"]} for x in counts if x["count"]>=x["threshold"]]
    recent={k:at for k,at in created.items() if at>=week and k in s["users"]}
    watched={k:at for k,at in created.items() if k in s["users"] and (at>=week or s["users"][k].get("pendingApproval") and not s["users"][k].get("deleted"))}
    stats={k:{"sent":0,"received":0,"sendCount":0,"receiveCount":0,"gameNet":0,"gameCount":0,"reward":0,"lastActivity":None,"sentTo":{}} for k in watched}
    for e in s["events"]:
        kind=e["kind"]; at=e.get("at","")
        if kind in ("login","logout","register","send","room_result","task_reward","loan","repay","registration_approved"):
            for k in e.get("people",[]):
                if k in stats and (stats[k]["lastActivity"] or "")<at: stats[k]["lastActivity"]=at
        if e.get("reversed") or kind not in ("send","room_result","task_reward"): continue
        changes=e.get("net",{}) if kind=="room_result" else e.get("delta",{})
        for k,v in changes.items():
            if k not in stats: continue
            x=stats[k]
            if kind=="send":
                if v<0:
                    x["sent"]-=v; x["sendCount"]+=1
                    for j,w in changes.items():
                        if w>0: x["sentTo"][j]=x["sentTo"].get(j,0)+w
                elif v>0: x["received"]+=v; x["receiveCount"]+=1
            elif kind=="room_result":
                x["gameNet"]+=v; x["gameCount"]+=1
            elif kind=="task_reward" and v>0: x["reward"]+=v
    rows=[]
    for k,at in sorted(watched.items(),key=lambda p:p[1],reverse=True):
        u=s["users"][k]; x=stats[k]
        try: age=max(0,int((current-datetime.datetime.fromisoformat(at)).total_seconds()//60))
        except (TypeError,ValueError): age=None
        flags=[]
        if u["balance"]<0: flags.append("マイナス残高")
        if x["sent"]>=500 and x["sentTo"] and max(x["sentTo"].values())*5>=4*x["sent"]: flags.append("送金先の集中（500銭以上・80%以上）")
        if x["gameNet"]>=1000: flags.append("対戦純増1,000銭以上")
        destinations=[{"id":j,"name":s["users"].get(j,{}).get("name","不明"),"amount":v} for j,v in sorted(x["sentTo"].items(),key=lambda p:p[1],reverse=True)[:3]]
        rows.append({"id":k,"name":u["name"],"registeredAt":at,"ageMinutes":age,"balance":u["balance"],"pending":bool(u.get("pendingApproval")),"deleted":bool(u.get("deleted")),"frozen":bool(u.get("frozen")),"flags":flags,**{key:v for key,v in x.items() if key!="sentTo"},"topDestinations":destinations})
    return {"approvalRequired":registration_approval_required(s),"counts":counts,"alerts":alerts,"recentCount":len(recent),"pendingCount":sum(bool(u.get("pendingApproval")) and not u.get("deleted") for u in s["users"].values()),"rows":rows,"periodDays":7,"checkedAt":current.isoformat()}

def review_accounts(s):
    # Heuristic alerts, never automatic accusations or penalties.
    users=s["users"]
    today=datetime.datetime.now(datetime.timezone.utc)
    cutoff=(today-datetime.timedelta(hours=24)).isoformat()
    week=(today-datetime.timedelta(days=7)).isoformat()
    created={e["actor"]:e["at"] for e in s["events"] if e["kind"]=="register"}
    gains={}; incoming={}; opponents={}
    for e in s["events"]:
        if e.get("reversed"): continue
        at=e.get("at",""); kind=e["kind"]
        if at<week: continue
        if kind=="room_result":
            changes=e.get("net",{})
        elif kind in ("send","task_reward","task_escrow","task_refund","loan","repay"):
            changes=e.get("delta",{})
        else: continue
        for k,v in changes.items():
            if at>=cutoff: gains[k]=gains.get(k,0)+v
            if v<=0: continue
            if kind=="send":
                others=[j for j,w in changes.items() if w<0 and created.get(j,"")>=week]
                incoming.setdefault(k,set()).update(others)
            elif kind=="room_result":
                for j,w in changes.items():
                    if w<0:
                        counts=opponents.setdefault(k,{})
                        counts[j]=counts.get(j,0)+1
    result=[]
    for k,u in users.items():
        if u.get("deleted"): continue
        flags=[]; balance=u["balance"]; growth=gains.get(k,0)
        if balance<0: flags.append({"kind":"negative","text":"マイナス残高 "+str(balance)+"銭"})
        if growth>=1000 and growth>=max(1,balance-growth):
            flags.append({"kind":"growth","text":"24時間の取引・対戦による純増 "+str(growth)+"銭"})
        fresh=len(incoming.get(k,set()))
        if fresh>=2: flags.append({"kind":"transfers","text":"7日以内に作成された "+str(fresh)+"アカウントから送金"})
        repeated=[(j,n) for j,n in opponents.get(k,{}).items() if n>=3 and j in users and users[j]["balance"]<0]
        for j,n in repeated[:5]: flags.append({"kind":"repeat","text":"現在マイナスの "+users[j]["name"]+" から7日間に "+str(n)+"回の対戦利益"})
        if flags: result.append({"id":k,"name":u["name"],"balance":balance,"growth":growth,"flags":flags})
    return sorted(result,key=lambda x:(x["balance"]>=0,-len(x["flags"]),x["balance"]))

def payout_headroom(s,id):
    r=room_of(s,id)
    if not r or r["phase"]!="playing": return 0
    if "scoreReserve" in r:
        return round_escrow(r)+r["scoreMaxGain"]
    return r["stake"]*len(r["players"])

def settle_scores(s,r,rows,field="score"):
    # Only new rounds with explicitly agreed balance rules are settled.
    if "scoreReserve" not in r: return None
    reserve=r["scoreReserve"]; gain=r["scoreMaxGain"]
    delta={x["id"]:x[field] for x in rows}
    require(set(delta)==set(r["players"]),"対戦結果の参加者が一致しません。")
    require(all(-reserve<=v<=gain for v in delta.values()),"対戦結果が設定範囲を超えています。")
    require(r["phase"]=="finished","終了した対戦のみ決済できます。")
    move(s,{k:round_escrow(r)+v for k,v in delta.items()},allow_debt=True,settlement=True)
    for x in rows: x["balanceDelta"]=delta[x["id"]]
    return delta
def duel_requires_ready(r):
    return r["game"] in ("rps","ttt","shogi")

def series_length(r):
    if r["game"] not in ("dice","poker"): return 1
    # Legacy rooms keep their previous one-round contract until reconfigured.
    n=r.get("rules",{}).get("seriesRounds",1)
    return n if type(n) is int and 1<=n<=10 else 1

def series_record(r):
    series=r.get("series")
    z=r.get("result",{})
    if not series or z.get("cancelled") or r["game"] not in ("dice","poker"): return
    records=series["rounds"]
    if any(x["roundId"]==r["roundId"] for x in records): return
    require(len(records)<series["limit"],"連戦の回数が上限に達しました。")
    records.append({"roundId":r["roundId"],"number":len(records)+1,
                    "rows":[{"id":x["id"],"outcome":x["outcome"],"net":x.get("net",0),"forfeit":bool(x.get("forfeit"))} for x in z["rows"]],
                    "winners":list(z["winners"])})

def series_open(r):
    series=r.get("series")
    return bool(series and not series.get("stopped") and len(series["rounds"])<series["limit"])

def series_public(r):
    series=r.get("series")
    if not series: return None
    totals={}
    for match in series["rounds"]:
        for x in match["rows"]:
            row=totals.setdefault(x["id"],{"id":x["id"],"net":0,"win":0,"loss":0,"draw":0})
            row["net"]+=x["net"]
            row[x["outcome"]]+=1
    return {"id":series["id"],"limit":series["limit"],"completed":len(series["rounds"]),
            "current":len(series["rounds"])+(1 if r["phase"]=="playing" else 0),
            "rounds":series["rounds"],"totals":list(totals.values()),
            "stopped":bool(series.get("stopped")),"stopReason":series.get("stopReason",""),
            "canContinue":r["phase"]=="finished" and not r.get("result",{}).get("cancelled") and series_open(r)}

def room_join_version(r):
    return r.get("joinVersion",r["code"])

def room_summary(r):
    out={k:r[k] for k in ["code","game","title","host","players","ready","phase","capacity","stake","round","roundId","deadline"]}|{"pot":r["stake"]*len(r["players"]),"done":list(r.get("done",[])),"forfeit":list(r.get("forfeit",[])),"rules":r.get("rules",{}),"step":r.get("step",0)}
    if r["game"]=="wolf": out["wolfSlots"]=wolf_slots(len(r["players"]),r.get("rules",{}).get("wolfPreset","basic"))
    out["requiresReady"]=duel_requires_ready(r)
    out["seriesRounds"]=series_length(r)
    out["series"]=series_public(r)
    out["diceSequential"]=sequential_dice(r)
    if out["diceSequential"]: out["pot"]=dice_limits(r)[0]*len(r["players"])
    out["balanceMode"]=bool(r.get("rules",{}).get("balanceMode",False))
    out["scoreReserve"],out["scoreMaxGain"]=score_limits(r)
    out["entryAmount"]=round_entry(r)
    out["escrowAmount"]=round_escrow(r) if r["phase"]=="playing" else round_entry(r)
    if out["diceSequential"]: out["pot"]=out["escrowAmount"]*len(r["players"])
    if practice_poker(r):
        out.update(practicePoker=True,stake=0,rules=poker_rules(r))
        if r["phase"]=="playing": out["poker"]=poker_public(r)
    return out
def room_view(s,id):
    r=room_of(s,id)
    if not r: return None
    out=room_summary(r)
    if r["phase"]=="playing":
        out["hand"]=r.get("hands",{}).get(id)
        out["ownRolls"]=r.get("rolls",{}).get(id)
        if r["game"]=="ttt": out.update(board=r["board"],turn=r["turn"])
        if r["game"]=="rps": out["ownChoice"]=r.get("choices",{}).get(id)
        if r["game"]=="shogi":
            b=shogi_board(r)
            out.update(sfen=b.sfen(),colors=r["colors"],turn=r["turn"],legalMoves=[m.usi() for m in b.legal_moves] if id==r["turn"] else [],drawOffer=r.get("drawOffer"),check=b.is_check(),lastMove=r["shogiMoves"][-1] if r["shogiMoves"] else None)
        if r["game"]=="daifugo":
            out.update(turn=r["turn"],pile=r["pile"],ranking=r["ranking"],passed=r["passed"],reversedOrder=r["reversedOrder"],lastPlayer=r.get("lastPlayer"),counts={k:len(v) for k,v in r["hands"].items()})
        if r["game"]=="wolf":
            if r.get("wolfVersion")==2:
                out.update(wolf_engine.view(r,id))
            else:
                role=r["roles"][id]
                out.update(role=role,alive=r["alive"],wolfPhase=r["wolfPhase"],day=r["day"],lastNote=r["lastNote"],wolfChat=r["wolfChat"],voted=id in r["votes"] or id in r["seerVotes"],visions=r["visions"].get(id,[]),wolfTeam=[k for k,v in r["roles"].items() if v=="wolf"] if role=="wolf" else [])
    if r["game"] in ("poker","daifugo"):
        out["tableActions"]=r.get("tableActions",[])
    if r["phase"]=="finished":
        out["result"]=r.get("result")
    return out
GAME_NAMES={"poker":"5枚ドローポーカー","dice":"チンチロ","rps":"じゃんけん","ttt":"三目並べ","shogi":"将棋","daifugo":"大富豪","wolf":"人狼"}
def advanced_game(r):
    return r["game"] in ("daifugo","wolf")
def advanced_min(game):
    return 4 if game=="wolf" else 3 if game=="daifugo" else 2
def advanced_config(d,game):
    balance=d.get("balanceMode",False)
    require(type(balance) is bool,"残高反映の設定が正しくありません。")
    if game=="dice": return {"diceMode":"sequential","seriesRounds":integer(d.get("seriesRounds",10),1,10)}
    if game=="poker":
        stack=integer(d.get("stack",1000),100,10000)
        ante=integer(d.get("ante",10),0,stack//4)
        minbet=integer(d.get("minBet",20),1,stack//2)
        drawmode=d.get("drawMode","repeat")
        require(drawmode in ("single","repeat"),"交換ルールを選択してください。")
        return {"stack":stack,"ante":ante,"minBet":minbet,"drawMode":drawmode,"balanceMode":balance,"seriesRounds":integer(d.get("seriesRounds",10),1,10)}
    if game in ("rps","ttt","shogi"):
        rules={"duelScore":integer(d.get("duelScore",0),0,1000),"balanceMode":balance}
        if game=="shogi": rules["turnSeconds"]=integer(d.get("turnSeconds",120),30,600)
        return rules
    if game=="daifugo":
        scores=d.get("rankScores",[30,10,0,-10,-20,-30])
        require(isinstance(scores,list) and len(scores)==6,"順位別スコアを6個入力してください。")
        scores=[integer(v,-100000,100000) for v in scores]
        require(all(scores[i]>=scores[i+1] for i in range(5)),"順位別スコアは上位から降順にしてください。")
        return {"rankScores":scores,"balanceMode":balance}
    if game=="wolf":
        preset=d.get("wolfPreset","basic")
        require(preset in ("basic","third","advanced"),"配役設定を選択してください。")
        safe=d.get("wolfFirstNightSafe",True)
        require(type(safe) is bool,"初夜設定を確認してください。")
        return {"winScore":integer(d.get("winScore",20),0,100000),"lossScore":integer(d.get("lossScore",10),0,100000),"balanceMode":balance,
                "wolfPreset":preset,"wolfFirstNightSafe":safe,
                "wolfDaySeconds":integer(d.get("wolfDaySeconds",120),10,600),
                "wolfNightSeconds":integer(d.get("wolfNightSeconds",30),5,120),
                "wolfVoteSeconds":integer(d.get("wolfVoteSeconds",30),5,120)}
    return {}
def rank_card(c):
    return (c%13-1)%13
def next_player(r,after,candidates):
    order=r["players"]
    for i in range(1,len(order)+1):
        k=order[(order.index(after)+i)%len(order)]
        if k in candidates: return k
    return None
def advanced_finish(s,r,actor,ranking=None,team=None):
    people=list(r["players"]); rows=[]; outcomes={}
    r["phase"]="finished"; r["deadline"]=0; r["done"]=people; r["ready"]=[]
    if ranking is not None:
        for i,k in enumerate(ranking):
            score=r["rules"]["rankScores"][i]
            outcome="win" if i==0 else "loss"
            rows.append({"id":k,"outcome":outcome,"place":i+1,"score":score,"forfeit":k in r.get("forfeit",[])})
            outcomes[k]=outcome
        winners=ranking[:1]
    else:
        winners=wolf_engine.winners(r,team) if r.get("wolfVersion")==2 else [k for k in people if ("wolf" if r["roles"][k]=="wolf" else "village")==team and k not in r["forfeit"]]
        for k in people:
            won=k in winners
            draw=team=="draw" and k not in r["forfeit"]
            outcome="win" if won else "draw" if draw else "loss"
            rows.append({"id":k,"outcome":outcome,"role":r["roles"][k],"score":r["rules"]["winScore"] if won else 0 if draw else -r["rules"]["lossScore"],"forfeit":k in r["forfeit"]})
            outcomes[k]=outcome
    for row in rows:
        u=s["users"][row["id"]]; stats=u.setdefault("roomStats",{}).setdefault(r["game"],{"win":0,"loss":0,"draw":0})
        stats[row["outcome"]]+=1
        u[row["outcome"]]+=1
    net=settle_scores(s,r,rows)
    r["result"]={"cancelled":False,"winners":winners,"rows":rows,"scoresOnly":True,"team":team,"balanceApplied":net is not None}
    if r["game"]=="wolf" and r.get("wolfVersion")==2: r["result"]["voteHistory"]=r["wolfVoteHistory"]
    ev(s,actor,"room_result",people,room_label(r)+" / 対戦終了"+("（残高反映）" if net is not None else "（練習）"),results=outcomes,scores={x["id"]:x["score"] for x in rows},room=r["code"],roundId=r["roundId"],**({"delta":{k:round_escrow(r)+v for k,v in net.items()},"net":net} if net is not None else {}))
def adv_step(r,seconds):
    r["step"]=r.get("step",0)+1
    r["deadline"]=int(time.time())+seconds
def daifugo_remaining(r):
    return [k for k in r["players"] if k not in r["ranking"] and k not in r["forfeit"]]
def daifugo_advance(s,r,actor):
    live=daifugo_remaining(r)
    if len(live)<=1:
        advanced_finish(s,r,actor,ranking=r["ranking"]+live+list(reversed(r["forfeit"])))
        return
    eligible=[k for k in live if k not in r["passed"] and k!=r.get("lastPlayer")]
    if not eligible:
        lead=r.get("lastPlayer")
        r["pile"]=[]; r["passed"]=[]; r["lastPlayer"]=None
        r["turn"]=lead if lead in live else next_player(r,lead or actor,live)
    else:
        r["turn"]=next_player(r,actor,eligible)
    adv_step(r,90)
def table_action(r,actor,kind,**public):
    # Presentation-only history of accepted public actions. Never include
    # the identity of exchanged poker cards, deck contents or private choices.
    r["tableSeq"]=r.get("tableSeq",0)+1
    row={"seq":r["tableSeq"],"actor":actor,"kind":kind,**public}
    history=r.setdefault("tableActions",[])
    history.append(row)
    r["tableActions"]=history[-24:]

def daifugo_action(s,r,id,a,d):
    require(r["turn"]==id,"あなたの手番ではありません。")
    if a=="room_df_pass":
        require(bool(r["pile"]),"場が空のときはパスできません。")
        r["passed"].append(id)
        table_action(r,id,"pass")
    elif a=="room_df_play":
        cards=d.get("cards")
        require(isinstance(cards,list) and 1<=len(cards)<=4 and all(type(c) is int and c in r["hands"][id] for c in cards) and len(set(cards))==len(cards),"手札を選択してください。")
        rank=rank_card(cards[0])
        require(all(rank_card(c)==rank for c in cards),"同じ数字のカードを出してください。")
        if r["pile"]:
            previous=rank_card(r["pile"][0])
            require(len(cards)==len(r["pile"]) and (rank<previous if r["reversedOrder"] else rank>previous),"場より強い同じ枚数のカードを出してください。")
        r["hands"][id]=[c for c in r["hands"][id] if c not in cards]
        r["pile"]=cards; r["lastPlayer"]=id
        table_action(r,id,"play",cards=list(cards),eight=cards[0]%13+2==8,revolution=len(cards)==4)
        if len(cards)==4: r["reversedOrder"]=not r["reversedOrder"]
        if not r["hands"][id]: r["ranking"].append(id)
        # 8 cut clears the pile and returns lead to the player if still active.
        if cards[0]%13+2==8:
            live=daifugo_remaining(r)
            r["pile"]=[]; r["passed"]=[]; r["lastPlayer"]=None
            if len(live)<=1: advanced_finish(s,r,id,ranking=r["ranking"]+live+list(reversed(r["forfeit"]))); return
            r["turn"]=id if id in live else next_player(r,id,live)
            adv_step(r,90); return
    else: raise Invalid("不明な大富豪操作です。")
    daifugo_advance(s,r,id)
def wolf_check(s,r,actor):
    wolves=[k for k in r["alive"] if r["roles"][k]=="wolf"]
    if not wolves: advanced_finish(s,r,actor,team="village"); return True
    if len(wolves)>=len(r["alive"])-len(wolves): advanced_finish(s,r,actor,team="wolf"); return True
    return False
def unique_vote(votes):
    counts=defaultdict(int)
    for k in votes.values(): counts[k]+=1
    if not counts: return None
    best=max(counts.values()); tops=[k for k,v in counts.items() if v==best]
    return tops[0] if len(tops)==1 else None
def wolf_phase(s,r,actor):
    if r.get("wolfVersion")==2:
        team=wolf_engine.advance_phase(r,adv_step,RNG)
        if team is not None: advanced_finish(s,r,actor,team=team)
        return
    if r["wolfPhase"]=="day":
        target=unique_vote(r["votes"])
        if target in r["alive"]: r["alive"].remove(target); r["lastNote"]={"kind":"vote","target":target}
        else: r["lastNote"]={"kind":"tie","target":None}
        if wolf_check(s,r,actor): return
        r["wolfPhase"]="night"; r["votes"]={}; r["seerVotes"]={}
        adv_step(r,45)
    else:
        for k,t in r["seerVotes"].items():
            r["visions"].setdefault(k,[]).append({"target":t,"wolf":r["roles"][t]=="wolf","day":r["day"]})
        target=unique_vote(r["votes"])
        if target in r["alive"]: r["alive"].remove(target); r["lastNote"]={"kind":"night","target":target}
        else: r["lastNote"]={"kind":"safe","target":None}
        if wolf_check(s,r,actor): return
        r["day"]+=1; r["wolfPhase"]="day"; r["votes"]={}; r["seerVotes"]={}
        adv_step(r,120)
def wolf_ready(r):
    if r.get("wolfVersion")==2: return wolf_engine.ready(r)
    if r["wolfPhase"]=="day": return all(k in r["votes"] for k in r["alive"])
    return all(k in r["votes"] for k in r["alive"] if r["roles"][k]=="wolf") and all(k in r["seerVotes"] for k in r["alive"] if r["roles"][k]=="seer")
def wolf_action(s,r,id,a,d):
    if r.get("wolfVersion")==2:
        if a=="room_wolf_chat":
            field=wolf_engine.chat_field(r,id,d.get("channel","public"),require)
            msg=d.get("text")
            require(isinstance(msg,str) and 1<=len(msg.strip())<=400,"1〜400文字の発言にしてください。")
            u=member(s,id)
            require(time.time()-u.get("lastWolfChat",0)>=0.7,"連続送信は少し間隔を空けてください。")
            u["lastWolfChat"]=time.time()
            r[field].append({"sender":id,"text":msg.strip(),"at":now()})
            r[field]=r[field][-100:]
            return
        wolf_engine.action(r,id,a,d,require)
        if wolf_engine.ready(r): wolf_phase(s,r,id)
        return
    require(id in r["alive"],"脱落者は操作できません。")
    if a=="room_wolf_chat":
        require(r["wolfPhase"]=="day","昼のみ会話できます。")
        msg=d.get("text")
        require(isinstance(msg,str) and 1<=len(msg.strip())<=400,"1〜400文字の発言にしてください。")
        u=member(s,id)
        require(time.time()-u.get("lastWolfChat",0)>=0.7,"連続送信は少し間隔を空けてください。")
        u["lastWolfChat"]=time.time()
        r["wolfChat"].append({"sender":id,"text":msg.strip(),"at":now()})
        r["wolfChat"]=r["wolfChat"][-100:]
        return
    target=d.get("target")
    require(isinstance(target,str) and target in r["alive"] and target!=id,"生存中の相手を選んでください。")
    if a=="room_wolf_vote":
        require(r["wolfPhase"]=="day" and id not in r["votes"],"昼の投票は1回です。")
        r["votes"][id]=target
    elif a=="room_wolf_attack":
        require(r["wolfPhase"]=="night" and r["roles"][id]=="wolf" and r["roles"][target]!="wolf" and id not in r["votes"],"襲撃できません。")
        r["votes"][id]=target
    elif a=="room_wolf_see":
        require(r["wolfPhase"]=="night" and r["roles"][id]=="seer" and id not in r["seerVotes"],"占いは1回です。")
        r["seerVotes"][id]=target
    else: raise Invalid("不明な人狼操作です。")
    if wolf_ready(r): wolf_phase(s,r,id)
def advanced_start(s,r,people):
    r["step"]=0
    if r["game"]=="daifugo":
        r["hands"]=daifugo_deal(s,people)
        r["ranking"]=[]; r["pile"]=[]; r["passed"]=[]; r["lastPlayer"]=None; r["reversedOrder"]=False
        r["turn"]=next(k for k in people if 40 in r["hands"][k])
        adv_step(r,90)
    else:
        wolf_engine.start(r,wolf_deal(r,people),adv_step)
def advanced_action(s,r,id,a,d):
    require(d.get("step")==r.get("step"),"進行状況が変わりました。更新してください。")
    if a=="room_timeout":
        require(time.time()>=r["deadline"],"まだ制限時間内です。")
        if r["game"]=="wolf": wolf_phase(s,r,id)
        else:
            turn=r["turn"]
            if r["pile"]: daifugo_action(s,r,turn,"room_df_pass",{})
            else:
                hand=r["hands"].get(turn,[])
                require(bool(hand),"手札がありません。")
                daifugo_action(s,r,turn,"room_df_play",{"cards":[min(hand,key=lambda c:rank_card(c) if not r["reversedOrder"] else -rank_card(c))]})
        return
    require(time.time()<r["deadline"],"時間切れです。")
    if a=="room_forfeit":
        require(id not in r["forfeit"],"すでに棄権しています。")
        if r["game"]=="daifugo":
            require(id in daifugo_remaining(r),"すでに順位が確定しています。")
            r["forfeit"].append(id)
            table_action(r,id,"fold")
            live=daifugo_remaining(r)
            if len(live)<=1: advanced_finish(s,r,id,ranking=r["ranking"]+live+list(reversed(r["forfeit"])))
            elif r["turn"]==id: daifugo_advance(s,r,id)
        else:
            require(id in r["alive"],"すでに脱落しています。")
            if r.get("wolfVersion")==2:
                team=wolf_engine.forfeit(r,id)
                if team is not None: advanced_finish(s,r,id,team=team)
                elif wolf_engine.ready(r): wolf_phase(s,r,id)
                return
            r["forfeit"].append(id); r["alive"].remove(id)
            r["votes"].pop(id,None); r["seerVotes"].pop(id,None)
            r["votes"]={k:t for k,t in r["votes"].items() if t in r["alive"]}
            r["seerVotes"]={k:t for k,t in r["seerVotes"].items() if t in r["alive"]}
            if not wolf_check(s,r,id) and wolf_ready(r): wolf_phase(s,r,id)
        return
    if r["game"]=="daifugo": daifugo_action(s,r,id,a,d)
    else: wolf_action(s,r,id,a,d)
def room_label(r):
    return GAME_NAMES[r["game"]]
def mini_game(r):
    return r["game"] in ("rps","ttt")
def ttt_winner(board):
    for a,b,c in ((0,1,2),(3,4,5),(6,7,8),(0,3,6),(1,4,7),(2,5,8),(0,4,8),(2,4,6)):
        if board[a] and board[a]==board[b]==board[c]: return board[a]
    return None
def room_leave(s,r,id):
    require(r["phase"]!="playing","対戦中は退出できません。棄権してください。")
    if id in r["players"]: r["players"].remove(id)
    if r.get("series") and series_open(r): r["series"].update(stopped=True,stopReason="参加者が退出したため連戦終了")
    r["ready"]=[]
    if not r["players"]:
        del s["rooms"][r["code"]]
    else:
        if r["host"]==id: r["host"]=r["players"][0]
        if r["phase"]=="finished" and not r.get("series"): room_reset(r)
        r.get("gmRoles",{}).pop(id,None)
def practice_poker(r):
    return r["game"]=="poker" and (r.get("pokerMode")=="practice" or r["phase"]=="lobby")
def poker_rules(r):
    return {"stack":1000,"ante":10,"minBet":20,"drawMode":"single"}|r.get("rules",{})
def poker_live(r):
    return [k for k in r["players"] if k not in r["forfeit"]]
def poker_limit(r,k):
    return poker_rules(r)["stack"]-r["pokerPaid"][k]+r["pokerBet"][k]
def poker_public(r):
    return {"stage":r["pokerStage"],"turn":r["turn"],"paid":r["pokerPaid"],"bets":r["pokerBet"],"high":r["pokerHigh"],"minRaise":r["pokerRaise"],"pending":r["pokerPending"],"stack":poker_rules(r)["stack"],"pot":sum(r["pokerPaid"].values()),"exchangeOpen":r.get("pokerStage")=="repeat" and not r.get("pokerLocked",False),"exchanged":bool(r.get("pokerExchanged",False)),"exchangeCounts":r.get("pokerExchangeCounts",{}),"dealer":r.get("pokerDealer") }
def poker_finish(s,r,actor):
    active=poker_live(r); people=r["players"]
    if not active:
        room_refund(s,r,actor,"全員棄権"); return
    paid=r["pokerPaid"]; pot=sum(paid.values())
    showdown=len(active)>1
    ranks={k:poker_rank(r["hands"][k]) for k in active} if showdown else {}
    winners=[k for k in active if ranks[k]==max(ranks.values())] if showdown else active
    share,rem=divmod(pot,len(winners))
    payout={k:0 for k in people}
    for i,k in enumerate(winners): payout[k]=share+int(i<rem)
    outcomes={k:("draw" if len(winners)>1 else "win") if k in winners else "loss" for k in people}
    rows=[]
    for k in people:
        outcome=outcomes[k]; u=s["users"][k]; u[outcome]+=1
        stats=u.setdefault("roomStats",{}).setdefault("poker",{"win":0,"loss":0,"draw":0})
        stats[outcome]+=1
        row={"id":k,"outcome":outcome,"paid":paid[k],"payout":payout[k],"net":payout[k]-paid[k],"forfeit":k in r["forfeit"]}
        if k in ranks: row.update(rank=list(ranks[k]),hand=r["hands"][k])
        rows.append(row)
    r.update(phase="finished",deadline=0,done=list(people),ready=[],result={"cancelled":False,"winners":winners,"rows":rows,"pot":pot,"practiceChips":True})
    r.pop("deck",None)
    net=settle_scores(s,r,rows,"net")
    r["result"]["balanceApplied"]=net is not None
    series_record(r)
    ev(s,actor,"room_result",people,"ポーカー / "+("残高反映" if net is not None else "練習対戦終了"),results=outcomes,chips={k:payout[k]-paid[k] for k in people},room=r["code"],roundId=r["roundId"],**({"delta":{k:round_escrow(r)+v for k,v in net.items()},"net":net} if net is not None else {}))
def poker_begin_stage(s,r,actor,stage):
    active=poker_live(r)
    if len(active)<=1: poker_finish(s,r,actor); return
    r["pokerStage"]=stage
    r["pokerPending"]=list(active)
    r["pokerBet"]={k:0 for k in r["players"]}
    r["pokerHigh"]=0
    r["pokerRaise"]=poker_rules(r)["minBet"]
    if stage not in ("draw","repeat") and not any(r["pokerPaid"][k]<poker_rules(r)["stack"] for k in active):
        if stage=="bet1": poker_begin_stage(s,r,actor,"draw")
        else: poker_finish(s,r,actor)
        return
    r["turn"]=next_player(r,r["pokerDealer"],active)
    adv_step(r,90)
def poker_continue(s,r,actor):
    active=poker_live(r)
    if len(active)<=1: poker_finish(s,r,actor); return
    pending=[k for k in r["pokerPending"] if k in active]
    r["pokerPending"]=pending
    if not pending:
        stage=r["pokerStage"]
        if stage=="repeat" and not r.get("pokerLocked",False):
            r["pokerPending"]=list(active)
            r["turn"]=next_player(r,actor,active)
            r["pokerExchanged"]=False
            adv_step(r,90)
            return
        if stage=="bet1": poker_begin_stage(s,r,actor,"draw")
        elif stage=="draw": poker_begin_stage(s,r,actor,"bet2")
        else: poker_finish(s,r,actor)
        return
    r["turn"]=next_player(r,actor,pending)
    r["pokerExchanged"]=False
    adv_step(r,90)
def poker_start(s,r,actor):
    people=r["players"]; rules=poker_rules(r)
    r["pokerMode"]="practice"; r["rules"]=rules; r["stake"]=0
    deck=list(range(52)); RNG.shuffle(deck)
    r["hands"]={k:game_deal(s,deck,k) for k in people}; r["deck"]=deck
    r["pokerPaid"]={k:rules["ante"] for k in people}
    r["pokerDealer"]=people[(r["round"]-1)%len(people)]
    r["step"]=0
    r["pokerLocked"]=False; r["pokerExchanged"]=False; r["pokerDiscard"]=[]; r["pokerExchangeCounts"]={k:0 for k in people}
    poker_begin_stage(s,r,actor,"repeat" if rules["drawMode"]=="repeat" else "bet1")
def poker_action(s,r,id,a,d):
    require(d.get("step")==r.get("step"),"進行状況が変わりました。更新してください。")
    actor=r["turn"]
    if a=="room_timeout":
        require(time.time()>=r["deadline"],"まだ制限時間内です。")
        r["forfeit"].append(actor)
        table_action(r,actor,"timeout_fold")
        poker_continue(s,r,actor); return
    require(time.time()<r["deadline"],"時間切れです。")
    require(id==actor and id in r["pokerPending"] and id in poker_live(r),"あなたの手番ではありません。")
    stage=r["pokerStage"]
    if stage=="repeat" and a=="room_draw":
        require(not r.get("pokerLocked",False) and not r.get("pokerExchanged",False),"交換は締め切られたか、この手番で交換済みです。")
        chosen=d.get("discard")
        require(isinstance(chosen,list) and 1<=len(chosen)<=3 and all(type(i) is int and 0<=i<5 for i in chosen) and len(set(chosen))==len(chosen),"1〜3枚を選んでください。")
        game_draw(s,r,id,chosen)
        r["pokerExchanged"]=True
        counts=r.setdefault("pokerExchangeCounts",{}); counts[id]=counts.get(id,0)+1
        table_action(r,id,"exchange",count=len(chosen))
        r["step"]+=1
        return
    if stage=="repeat" and a=="room_poker_close":
        require(not r.get("pokerLocked",False) and r["pokerHigh"]==0,"ベットがある場合はコールしてください。")
        r["pokerLocked"]=True
        table_action(r,id,"close_exchange")
        r["pokerPending"]=[k for k in poker_live(r) if k!=id]
        poker_continue(s,r,id)
        return
    if a=="room_forfeit":
        r["forfeit"].append(id)
        table_action(r,id,"fold")
    elif stage=="draw":
        require(a=="room_draw","カード交換を選択してください。")
        chosen=d.get("discard")
        require(isinstance(chosen,list) and len(chosen)<=3 and all(type(i) is int and 0<=i<5 for i in chosen) and len(set(chosen))==len(chosen),"交換できるカードは0〜3枚です。")
        game_draw(s,r,id,chosen)
        if chosen:
            counts=r.setdefault("pokerExchangeCounts",{}); counts[id]=counts.get(id,0)+1
        table_action(r,id,"exchange",count=len(chosen))
    else:
        bet=r["pokerBet"][id]; high=r["pokerHigh"]; limit=poker_limit(r,id)
        if a=="room_poker_check":
            require(bet==high,"コールまたはフォールドしてください。")
            table_action(r,id,"check")
        elif a=="room_poker_call":
            require(high>bet and high<=limit,"コールできません。")
            r["pokerPaid"][id]+=high-bet; r["pokerBet"][id]=high
            table_action(r,id,"call",amount=high-bet)
            if stage=="repeat" and not r.get("pokerLocked",False):
                r["pokerLocked"]=True
                # Give every other active player a final opportunity, even if they acted before the first call.
                r["pokerPending"]=[k for k in poker_live(r) if k!=id]
                poker_continue(s,r,id)
                return
        elif a=="room_poker_raise":
            target=integer(d.get("target"),high+1,limit)
            increase=target-high
            require(increase>=r["pokerRaise"] or target==limit,"最低ベット・レイズ額に達していません。")
            # Equal starting stacks and equal matched contributions avoid side pots.
            require(all(target<=poker_limit(r,k) for k in poker_live(r)),"対戦チップの上限を超えています。")
            r["pokerPaid"][id]+=target-bet; r["pokerBet"][id]=target
            r["pokerHigh"]=target
            table_action(r,id,"raise" if high else "bet",amount=target-bet,total=target)
            r["pokerRaise"]=max(r["pokerRaise"],increase)
            r["pokerPending"]=[k for k in poker_live(r) if k!=id]
            poker_continue(s,r,id); return
        else: raise Invalid("不明なポーカー操作です。")
    r["pokerPending"]=[k for k in r["pokerPending"] if k!=id]
    poker_continue(s,r,id)
def duel_finish(s,r,actor,winner=None,reason="対戦終了"):
    people=r["players"]; score=r.get("rules",{}).get("duelScore",0)
    rows=[]; outcomes={}
    for k in people:
        outcome="draw" if winner is None else "win" if k==winner else "loss"
        outcomes[k]=outcome
        u=s["users"][k]; u[outcome]+=1
        stats=u.setdefault("roomStats",{}).setdefault(r["game"],{"win":0,"loss":0,"draw":0})
        stats[outcome]+=1
        rows.append({"id":k,"outcome":outcome,"score":0 if not winner else score if k==winner else -score,"forfeit":k in r.get("forfeit",[])})
    z={"cancelled":False,"winners":[winner] if winner else list(people),"rows":rows,"scoresOnly":True,"duel":True,"reason":reason}
    if r["game"]=="ttt": z["board"]=r["board"]
    if r["game"]=="rps":
        for row in rows: row["choice"]=r.get("choices",{}).get(row["id"])
    if r["game"]=="shogi": z.update(sfen=shogi_board(r).sfen(),colors=r["colors"],moves=len(r["shogiMoves"]))
    r.update(phase="finished",deadline=0,done=list(people),ready=[],result=z)
    net=settle_scores(s,r,rows)
    z["balanceApplied"]=net is not None
    ev(s,actor,"room_result",people,room_label(r)+" / "+reason,results=outcomes,scores={x["id"]:x["score"] for x in rows},room=r["code"],roundId=r["roundId"],**({"delta":{k:round_escrow(r)+v for k,v in net.items()},"net":net} if net is not None else {}))
def shogi_board(r):
    b=shogi.Board()
    for usi in r["shogiMoves"]: b.push_usi(usi)
    return b
def shogi_start(r):
    r["shogiMoves"]=[]; r["colors"]=r["players"][:] if r["round"]%2 else list(reversed(r["players"]))
    r["turn"]=r["colors"][0]; r["step"]=0; r["drawOffer"]=None
    r["shogiPositions"]=[shogi.Board().sfen().rsplit(" ",1)[0]]; r["shogiChecks"]=[]
    adv_step(r,r["rules"]["turnSeconds"])
def shogi_action(s,r,id,a,d):
    require(d.get("step")==r.get("step"),"盤面が更新されました。")
    if a=="room_timeout":
        require(time.time()>=r["deadline"],"まだ制限時間内です。")
        loser=r["turn"]; r["forfeit"].append(loser)
        duel_finish(s,r,id,next(k for k in r["players"] if k!=loser),"時間切れ"); return
    require(time.time()<r["deadline"],"時間切れです。")
    if a=="room_forfeit":
        r["forfeit"].append(id); duel_finish(s,r,id,next(k for k in r["players"] if k!=id),"投了"); return
    if a=="room_shogi_draw":
        if r.get("drawOffer") and r["drawOffer"]!=id:
            duel_finish(s,r,id,reason="合意による引き分け")
        else: r["drawOffer"]=id
        return
    require(a=="room_shogi_move" and id==r["turn"],"あなたの手番ではありません。")
    usi=d.get("move")
    require(isinstance(usi,str) and len(usi) in (4,5),"指し手が正しくありません。")
    b=shogi_board(r)
    try: m=shogi.Move.from_usi(usi)
    except (ValueError,IndexError,KeyError,TypeError): raise Invalid("指し手が正しくありません。")
    require(m in b.legal_moves,"その手は指せません。")
    b.push(m); r["shogiMoves"].append(usi); r["shogiChecks"].append([id,b.is_check()])
    pos=b.sfen().rsplit(" ",1)[0]; r["shogiPositions"].append(pos)
    if b.is_checkmate() or b.is_stalemate(): duel_finish(s,r,id,id,"詰み・合法手なし"); return
    if b.is_fourfold_repetition():
        occurrences=[i for i,x in enumerate(r["shogiPositions"]) if x==pos]
        checks=r["shogiChecks"][occurrences[-4]:] if len(occurrences)>=4 else []
        for k in r["players"]:
            own=[v for who,v in checks if who==k]
            if own and all(own):
                duel_finish(s,r,id,next(x for x in r["players"] if x!=k),"連続王手の千日手"); return
        duel_finish(s,r,id,reason="千日手"); return
    if len(r["shogiMoves"])>=512: duel_finish(s,r,id,reason="512手・引き分け"); return
    r["turn"]=r["colors"][int(b.turn)]; r["drawOffer"]=None
    adv_step(r,r["rules"]["turnSeconds"])
def room_reset(r):
    for k in ("hands","deck","rolls","choices","board","turn","result","done","forfeit","ranking","pile","passed","lastPlayer","reversedOrder","roles","alive","wolfPhase","day","votes","seerVotes","visions","wolfChat","wolfVersion","wolfPrivateChat","wolfGhostChat","wolfVoteHistory","wolfReady","wolfGuardVotes","wolfVoteRound","wolfCandidates","wolfLastExecuted","lastNote","step","pokerMode","pokerStage","pokerPending","pokerPaid","pokerBet","pokerHigh","pokerRaise","pokerDealer","pokerLocked","pokerExchanged","pokerDiscard","pokerExchangeCounts","gmDice","gmCards","gmRoles","shogiMoves","colors","drawOffer","shogiPositions","shogiChecks","scoreReserve","scoreMaxGain","scoreEscrow","tableSeq","tableActions"):
        r.pop(k,None)
    r["ready"]=[]
    r["phase"]="lobby"
    r["deadline"]=0
    if r["game"]=="poker": r["stake"]=0; r["rules"]=poker_rules(r)
    if r["game"]=="dice": r["rules"]={"diceMode":"sequential","seriesRounds":series_length(r)}
    r.pop("series",None)
def room_refund(s,r,actor,reason):
    people=list(r["players"]); stake=r["stake"]
    r["phase"]="finished"; r["deadline"]=0
    refund=round_escrow(r)
    delta={k:refund for k in people}
    if refund: move(s,delta)
    r["result"]={"cancelled":True,"reason":reason,"rows":[],"winners":[]}
    if r.get("series"): r["series"].update(stopped=True,stopReason=reason)
    r["ready"]=[]
    r.pop("deck",None)
    ev(s,actor,"room_refund",people,room_label(r)+" / "+reason,delta=delta,room=r["code"],roundId=r["roundId"])
def room_finish(s,r,actor):
    if not all(k in r["done"] for k in r["players"]): return
    active=[k for k in r["players"] if k not in r["forfeit"]]
    if not active:
        room_refund(s,r,actor,"全員棄権のため返金")
        return
    is_poker=r["game"]=="poker"
    values={}
    if r["game"]=="ttt":
        winner=ttt_winner(r["board"])
        winners=active if len(active)==1 or not winner else [winner]
    elif r["game"]=="rps":
        if len(active)==1: winners=active
        else:
            x,y=active
            a,b=r["choices"][x],r["choices"][y]
            winners=active if a==b else [x if (a-b)%3==1 else y]
    else:
        values={k:poker_rank(r["hands"][k]) if is_poker else dice_rank(r["rolls"][k][-1]) for k in active}
        best=max(values.values())
        winners=[k for k in active if values[k]==best]
    if r["game"] in ("rps","ttt"):
        duel_finish(s,r,actor,winners[0] if len(winners)==1 else None); return
    people=list(r["players"]); stake=r["stake"]; pot=stake*len(people)
    share,rem=divmod(pot,len(winners))
    payout={k:0 for k in people}
    for i,k in enumerate(winners): payout[k]=share+int(i<rem)
    r["phase"]="finished"; r["deadline"]=0
    if stake: move(s,payout)
    outcomes={k:("draw" if len(winners)>1 else "win") if k in winners else "loss" for k in people}
    rows=[]
    for k in people:
        u=s["users"][k]; u[outcomes[k]]+=1
        stats=u.setdefault("roomStats",{}).setdefault(r["game"],{"win":0,"loss":0,"draw":0})
        stats[outcomes[k]]+=1
        row={"id":k,"outcome":outcomes[k],"payout":payout[k],"net":payout[k]-stake,"forfeit":k in r["forfeit"]}
        if r["game"]=="rps" and k in r.get("choices",{}): row["choice"]=r["choices"][k]
        if k in values:
            row["rank"]=list(values[k])
            if is_poker: row["hand"]=r["hands"][k]
            else: row["rolls"]=r["rolls"][k]
        rows.append(row)
    r["result"]={"cancelled":False,"winners":winners,"rows":rows,"pot":pot}
    if r["game"]=="ttt": r["result"]["board"]=r["board"]
    r["ready"]=[]
    r.pop("deck",None)
    ev(s,actor,"room_result",people,room_label(r)+" / 対戦終了",delta=payout,results=outcomes,net={k:payout[k]-stake for k in people},room=r["code"],roundId=r["roundId"])
def room_config(d):
    game=d.get("game")
    require(game in GAME_NAMES,"ゲームを選択してください。")
    mini=game in ("poker","rps","ttt","shogi","daifugo","wolf")
    capacity=integer(d.get("capacity"),advanced_min(game),30 if game=="wolf" else 2 if game in ("rps","ttt","shogi") else 6)
    stake=integer(d.get("stake",0),0,0 if mini else 10**9)
    title=clean(d.get("title"),30) or GAME_NAMES[game]+"部屋"
    return game,capacity,stake,title
def start_room_round(s,r,id):
    people=list(r["players"])
    if r["game"]!="dice": r["stake"]=0
    if r["game"]=="poker": r["rules"]=poker_rules(r)
    if r["game"]=="shogi": r["rules"]={"duelScore":0,"turnSeconds":120}|r.get("rules",{})
    stake=r["stake"]
    require(len(people)>=advanced_min(r["game"]),"参加人数が不足しています。")
    if duel_requires_ready(r): require(set(r["ready"])==set(people),"1対1の対戦には双方の合意が必要です。")
    reserve,gain=score_limits(r)
    balance_mode=sequential_dice(r) or (bool(r.get("rules",{}).get("balanceMode",False)) and r["game"]!="dice")
    entry=round_entry(r)
    escrow=min(entry,reserve) if balance_mode else stake
    for k in people:
        u=usable(s,k)
        needed=entry
        maximum_gain=gain if balance_mode else stake*(len(people)-1)
        if needed:
            require(u["balance"]>=needed,u["name"]+" の残高が最大減点・掛け金に足りません。設定を下げるか練習モードにしてください。")
        if maximum_gain:
            require(u["balance"]+task_headroom(s,k)+maximum_gain<=MAX,u["name"]+" の最大受取額が残高上限を超えます。設定を下げてください。")
    delta={k:-escrow for k in people}
    if any(delta.values()): move(s,delta)
    r.pop("scoreReserve",None); r.pop("scoreMaxGain",None); r.pop("scoreEscrow",None)
    if balance_mode: r.update(scoreReserve=reserve,scoreMaxGain=gain,scoreEscrow=escrow)
    r.update({"phase":"playing","round":r["round"]+1,"roundId":uid(),"deadline":int(time.time())+180,"done":[],"forfeit":[],"ready":[]})
    r.pop("result",None)
    r.pop("tableSeq",None); r.pop("tableActions",None)
    if advanced_game(r):
        advanced_start(s,r,people)
    elif r["game"]=="poker":
        poker_start(s,r,id)
    elif r["game"]=="shogi":
        shogi_start(r)
    elif r["game"]=="dice":
        r["rolls"]={}
    elif r["game"]=="rps":
        r["choices"]={}
    else:
        r["board"]=[None]*9
        r["turn"]=people[(r["round"]-1)%2]
    if balance_mode: ev(s,id,"room_stake",people,room_label(r)+" / 基準額の確保",delta=delta,room=r["code"],roundId=r["roundId"])
    elif advanced_game(r) or r["game"] in ("poker","shogi","rps","ttt"): ev(s,id,"room_start",people,room_label(r)+" / 練習対戦開始",room=r["code"],roundId=r["roundId"])
    else: ev(s,id,"room_stake",people,room_label(r)+" / 掛け金確保",delta=delta,room=r["code"],roundId=r["roundId"])


def room_action(s,id,a,d,admin,memo):
    rooms=s.setdefault("rooms",{})
    r=room_of(s,id)
    if a=="room_create":
        require(not r,"すでに部屋に参加しています。")
        require(len(rooms)<1000,"部屋数の上限に達しました。")
        game,cap,stake,title=room_config(d)
        while True:
            code="".join(RNG.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
            if code not in rooms: break
        rooms[code]={"code":code,"game":game,"capacity":cap,"stake":stake,"title":title,"host":id,"players":[id],"ready":[],"phase":"lobby","round":0,"roundId":"","deadline":0,"joinVersion":uid(),"rules":advanced_config(d,game)}
        ev(s,id,"room_create",[id],room_label(rooms[code])+" / 部屋作成",room=code)
        return
    if a=="room_join":
        require(not r,"すでに部屋に参加しています。")
        code=clean(d.get("code"),12).upper()
        r=rooms.get(code); require(r and r["phase"]=="lobby","参加可能な部屋が見つかりません。")
        require(len(r["players"])<r["capacity"],"部屋が満員です。")
        if not duel_requires_ready(r):
            require(d.get("joinVersion")==room_join_version(r),"部屋の条件を確認してから参加してください。")
        entry=round_entry(r)
        if entry: require(s["users"][id]["balance"]>=entry,"対戦に必要な残高が不足しています。")
        r["players"].append(id); r["ready"]=[]
        ev(s,id,"room_join",[id],room_label(r)+" / 部屋参加",room=code)
        return
    if a=="room_admin_cancel":
        require(admin,"管理者権限が必要です。")
        r=rooms.get(clean(d.get("code"),12).upper())
        require(r and r["phase"]=="playing","進行中の部屋がありません。")
        require(memo,"取消理由を入力してください。")
        room_refund(s,r,id,"管理者取消: "+memo)
        return
    require(r,"部屋に参加してください。")
    require(d.get("code")==r["code"],"部屋が変更されました。")
    phase=r["phase"]
    if a=="room_leave":
        ev(s,id,"room_leave",[id],room_label(r)+" / 退出",room=r["code"])
        room_leave(s,r,id)
        return
    if a=="room_settings":
        require(r["host"]==id and phase=="lobby","設定を変更できるのは待機中の部屋主だけです。")
        require(duel_requires_ready(r) or len(r["players"])==1,"他の参加者がいる間は対戦条件を変更できません。")
        game,cap,stake,title=room_config(d)
        require(game==r["game"],"ゲームの種類は変更できません。")
        require(cap>=len(r["players"]),"定員は現在の人数以上にしてください。")
        r.update({"capacity":cap,"stake":stake,"title":title,"ready":[],"joinVersion":uid(),"rules":advanced_config(d,game)})
        ev(s,id,"room_settings",r["players"],"部屋設定変更",room=r["code"])
        return
    if a=="room_ready":
        require(phase=="lobby","待機中のみ準備できます。")
        require(duel_requires_ready(r),"このゲームでは準備完了操作は不要です。")
        require(type(d.get("ready")) is bool,"準備状態が正しくありません。")
        if d["ready"]:
            stake=round_entry(r)
            if stake: require(s["users"][id]["balance"]>=stake,"有償対戦には基準額以上の残高が必要です。マイナス残高では参加できません。")
            if id not in r["ready"]: r["ready"].append(id)
        elif id in r["ready"]: r["ready"].remove(id)
        return
    if a=="room_next":
        require(r["host"]==id and phase=="finished","部屋主のみ次の対戦を準備できます。")
        require(not series_open(r),"連戦を終了するか、次の戦へ進んでください。")
        room_reset(r)
        return
    if a=="room_series_stop":
        require(phase=="finished" and d.get("roundId")==r["roundId"] and series_open(r),"終了できる連戦がありません。")
        r["series"].update(stopped=True,stopReason="参加者が連戦終了を選択")
        return
    if a=="room_series_next":
        require(r["host"]==id and phase=="finished" and d.get("roundId")==r["roundId"],"部屋主のみ次の戦を開始できます。")
        require(series_open(r) and not r.get("result",{}).get("cancelled"),"連戦は終了しました。")
        series=r["series"]
        room_reset(r)
        r["series"]=series
        start_room_round(s,r,id)
        return
    if a=="room_start":
        require(r["host"]==id and phase=="lobby","部屋主のみ開始できます。")
        if r["game"] in ("dice","poker") and series_length(r)>1:
            r["series"]={"id":uid(),"limit":series_length(r),"rounds":[],"stopped":False}
        start_room_round(s,r,id)
        return
    require(phase=="playing" and d.get("roundId")==r["roundId"],"対戦が終了したか、更新されています。")
    if sequential_dice(r):
        sequential_dice_action(s,r,id,a,d); return
    if r["game"]=="poker" and r.get("pokerMode")=="practice":
        poker_action(s,r,id,a,d); return
    if r["game"]=="shogi":
        shogi_action(s,r,id,a,d); return
    if advanced_game(r):
        advanced_action(s,r,id,a,d); return
    if a=="room_timeout":
        require(time.time()>=r["deadline"],"まだ制限時間内です。")
        if r["game"]=="ttt":
            r["forfeit"]=[r["turn"]]; r["done"]=list(r["players"])
        else:
            for k in r["players"]:
                if k not in r["done"]:
                    r["done"].append(k); r["forfeit"].append(k)
        room_finish(s,r,id)
        return
    require(time.time()<r["deadline"],"制限時間が終了しました。時間切れを処理してください。")
    require(id not in r["done"],"すでに操作を確定しました。")
    if a=="room_forfeit":
        r["forfeit"].append(id)
        if r["game"]=="ttt":
            r["done"]=list(r["players"]); room_finish(s,r,id); return
    elif a=="room_rps":
        require(r["game"]=="rps","じゃんけんの部屋ではありません。")
        r["choices"][id]=integer(d.get("choice"),0,2)
    elif a=="room_ttt":
        require(r["game"]=="ttt" and r["turn"]==id,"あなたの手番ではありません。")
        pos=integer(d.get("pos"),0,8)
        require(r["board"][pos] is None,"すでに置かれています。")
        r["board"][pos]=id
        if ttt_winner(r["board"]) or all(r["board"]):
            r["done"]=list(r["players"]); room_finish(s,r,id)
        else:
            r["turn"]=next(k for k in r["players"] if k!=id)
            r["deadline"]=int(time.time())+180
        return
    elif a=="room_draw":
        require(r["game"]=="poker","ポーカーではありません。")
        chosen=d.get("discard")
        require(isinstance(chosen,list) and len(chosen)<=3 and all(type(x) is int and 0<=x<5 for x in chosen) and len(set(chosen))==len(chosen),"交換できるカードは0〜3枚です。")
        game_draw(s,r,id,chosen)
    elif a=="room_roll":
        require(r["game"]=="dice","チンチロではありません。")
        r["rolls"][id]=game_dice(s,r,id)
    else:
        raise Invalid("不明な部屋操作です。")
    r["done"].append(id)
    room_finish(s,r,id)

def publicuser(s,id):
    u=s["users"][id]; lent,debt=loanstats(s,id)
    return {k:u[k] for k in ["id","name","balance","role","frozen","win","loss","draw"]}|{"lent":lent,"debt":debt,"net":u["balance"]+lent-debt,"deleted":bool(u.get("deleted")),"deletedAt":u.get("deletedAt"),"pendingApproval":bool(u.get("pendingApproval"))}
def chat_general():
    return {"code":"GENERAL","title":"全体チャット","owner":None,"public":True,"members":[],"messages":[],"closed":False,"created":"","last":""}
def chat_rooms(s):
    rooms=s.setdefault("chatRooms",{})
    if "GENERAL" not in rooms: rooms["GENERAL"]=chat_general()
    return rooms
def chat_allowed(r,id):
    return r["code"]=="GENERAL" or id in r["members"]
def chat_listable(r,id):
    return not r["closed"] and (r["public"] or bool(r.get("keyHash")) or chat_allowed(r,id))
def roster(s):
    return [{"id":k,"name":u["name"],"frozen":bool(u.get("frozen"))} for k,u in s["users"].items() if not u.get("deleted")]
def chat_summary(r,id):
    joined=chat_allowed(r,id)
    visible=r["public"] or joined
    return {k:r[k] for k in ("code","title","owner","public","closed","created")}|{"last":r["last"] if visible else "","joined":joined,"keyed":bool(r.get("keyHash")),"memberCount":(len(r["members"]) if r["code"]!="GENERAL" else None) if visible else None,"messageCount":len(r["messages"]) if visible else 0}
def chat_view(s,id):
    rooms=chat_rooms(s)
    return [chat_summary(r,id) for r in rooms.values() if chat_listable(r,id)]
def chat_messages(s,id,code):
    r=chat_rooms(s).get(code)
    require(r,"チャット部屋が見つかりません。")
    admin=member(s,id)["role"]=="admin"
    require(admin or (not r["closed"] and chat_allowed(r,id)),"チャット部屋に参加してください。")
    messages=[]
    for m in r["messages"][-200:]:
        item={k:v for k,v in m.items() if k not in ("trainingOK","trainingVersion") and (k!="text" or not m.get("removed"))}
        if m.get("removed"): item["text"]="（削除されたメッセージ）"
        messages.append(item)
    return {"room":chat_summary(r,id),"messages":messages,"members":[k for k in r["members"] if k in s["users"] and not s["users"][k].get("deleted")] if admin else [],"roster":roster(s) if admin else []}
def chat_action(s,id,a,d,admin,memo):
    rooms=chat_rooms(s)
    if a=="chat_create":
        title=d.get("title")
        require(isinstance(title,str) and 1<=len(title.strip())<=40,"部屋名は1〜40文字にしてください。")
        public=d.get("public")
        require(type(public) is bool,"公開設定が正しくありません。")
        first=d.get("first")
        require(isinstance(first,str) and 1<=len(first.strip())<=1000,"最初の一言は1〜1000文字にしてください。")
        key=d.get("key","")
        if not public: require(isinstance(key,str) and 4<=len(key.strip())<=64,"鍵ワードは4〜64文字にしてください。")
        require(sum(1 for r in rooms.values() if not r["closed"])<100,"チャット部屋の上限に達しています。")
        require(sum(1 for r in rooms.values() if r["owner"]==id and not r["closed"])<10,"作成できる部屋は10個までです。")
        while True:
            code="".join(RNG.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(8))
            if code not in rooms: break
        stamp=now()
        rooms[code]={"code":code,"title":title.strip(),"owner":id,"public":public,"members":[id],"messages":[{"id":uid(),"sender":id,"senderName":member(s,id)["name"],"text":first.strip(),"at":stamp,"removed":False,"trainingOK":bool(public and member(s,id).get("policyVersion")==POLICY_VERSION and member(s,id).get("trainingConsent",False)),"trainingVersion":POLICY_VERSION}],"closed":False,"created":stamp,"last":stamp}
        if not public: rooms[code]["keyHash"]=generate_password_hash(key.strip())
        ev(s,id,"chat_create",[id],"チャット部屋作成: "+title.strip(),chat=code)
        return {"chatCode":code}
    code=clean(d.get("code"),12).upper()
    r=rooms.get(code)
    require(r,"チャット部屋が見つかりません。")
    if a=="chat_close":
        require(code!="GENERAL","全体チャットは閉鎖できません。")
        require(admin or r["owner"]==id,"部屋主または管理者のみ閉鎖できます。")
        require(not r["closed"],"閉鎖済みです。")
        r["closed"]=True
        ev(s,id,"chat_close",[id],"チャット部屋閉鎖: "+r["title"]+((" / "+memo) if memo else ""),chat=code)
        return {}
    if a=="chat_remove":
        m=next((x for x in r["messages"] if x["id"]==d.get("message")),None)
        require(m and not m.get("removed"),"メッセージが見つかりません。")
        require(admin or (not r["closed"] and chat_allowed(r,id) and (r["owner"]==id or m["sender"]==id)),"削除権限がありません。")
        m["removed"]=True
        m["text"]=""
        ev(s,id,"chat_remove",[id,m["sender"]],"チャットメッセージ削除",chat=code,messageId=m["id"])
        return {}
    require(not r["closed"],"この部屋は閉鎖されています。")
    if a=="chat_join":
        if code!="GENERAL" and id not in r["members"]:
            require(len(r["members"])<100,"定員に達しています。")
            if r.get("keyHash"):
                q=attempts["chat-key:"+id]
                t=time.monotonic()
                while q and t-q[0]>60: q.popleft()
                require(len(q)<8,"鍵ワードの試行が多すぎます。1分後にお試しください。")
                q.append(t)
                key=d.get("key","")
                require(isinstance(key,str) and len(key)<=64 and check_password_hash(r["keyHash"],key.strip()),"鍵ワードが違います。")
            r["members"].append(id)
            ev(s,id,"chat_join",[id],"チャット部屋参加: "+r["title"],chat=code)
        return {"chatCode":code}
    require(chat_allowed(r,id),"チャット部屋に参加してください。")
    if a=="chat_leave":
        require(code!="GENERAL","全体チャットは退出操作不要です。")
        require(r["owner"]!=id,"部屋主は部屋を閉鎖してください。")
        r["members"].remove(id)
        ev(s,id,"chat_leave",[id],"チャット部屋退出: "+r["title"],chat=code)
    elif a=="chat_send":
        text=d.get("text")
        require(isinstance(text,str) and 1<=len(text.strip())<=1000,"メッセージは1〜1000文字にしてください。")
        text=text.strip()
        recent=member(s,id).get("lastChat",0)
        require(time.time()-recent>=0.6,"連続送信は少し間隔を空けてください。")
        member(s,id)["lastChat"]=time.time()
        r["messages"].append({"id":uid(),"sender":id,"senderName":member(s,id)["name"],"text":text,"at":now(),"removed":False,"trainingOK":bool(r["public"] and not r.get("keyHash") and member(s,id).get("policyVersion")==POLICY_VERSION and member(s,id).get("trainingConsent",False)),"trainingVersion":POLICY_VERSION})
        r["messages"]=r["messages"][-200:]
        r["last"]=now()
    else:
        raise Invalid("不明なチャット操作です。")
    return {}

def view(s,id):
    admin=s["users"][id]["role"]=="admin"
    u=s["users"][id]
    related={id}
    if admin: related.update(s["users"])
    else:
        r=room_of(s,id)
        if r: related.update(r["players"])
        for e in s["events"]:
            if id in e["people"] and e["kind"] not in ("login","logout","register","password"):
                related.update(e["people"]); related.add(e["actor"])
        for r in s["requests"].values():
            if id in r["people"]: related.update(r["people"]); related.add(r["actor"])
        for l in s["loans"].values():
            if id in (l["lender"],l["borrower"]): related.update((l["lender"],l["borrower"]))
    return {"me":publicuser(s,id)|{"trainingConsent":bool(u.get("trainingConsent",False)),"policyVersion":u.get("policyVersion","")},"policyVersion":POLICY_VERSION,"room":room_view(s,id),"roomStats":u.get("roomStats",{}),"chats":chat_view(s,id),"roster":roster(s) if admin else [],"adminChats":[chat_summary(r,id) for r in chat_rooms(s).values()] if admin else [],"adminRooms":[room_summary(r) for r in s.get("rooms",{}).values()] if admin else [],"members":[{"id":u["id"],"name":u["name"]} for u in s["users"].values() if admin and not u["frozen"] and not u.get("deleted") and u["id"]!=id],
    "tasks":task_view(s,id,admin),
    "adminFeedback":feedback_view(s) if admin else [],
    "adminReview":review_accounts(s) if admin else [],
    "adminRegistrationWatch":registration_watch(s) if admin else None,
    "requests":[r for r in s["requests"].values() if admin or id in r["people"]][::-1],
    "loans":[l for l in s["loans"].values() if admin or id in (l["lender"],l["borrower"])][::-1],
    "events":[e for e in s["events"] if (admin or id in e["people"]) and e["kind"] not in ("login","logout")][-500:][::-1],
    "personalEvents":[e for e in s["events"] if id in e["people"] and e["kind"] not in ("login","logout","register","password")][-500:][::-1],
    "adminLoginEvents":[e for e in s["events"] if e["kind"] in ("login","logout")][-500:][::-1] if admin else [],
    "adminUsers":[publicuser(s,k)|{"controls":{"label":"運","value":game_luck(s,k),"action":"gm_luck","field":"luck","url":"/admin/game-controls?target="+k}} for k in s["users"]] if admin else [],
    "adminControlPage":"/admin/game-controls" if admin else None,
    "names":{k:u["name"] for k,u in s["users"].items() if k in related}}
@app.after_request
def headers(r):
    r.headers["Cache-Control"]="no-store"
    r.headers["X-Content-Type-Options"]="nosniff"
    r.headers["X-Frame-Options"]="DENY"
    r.headers["Referrer-Policy"]="no-referrer"
    r.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    return r
@app.get("/")
def home(): return send_from_directory(BASE,"index.html")
@app.get("/admin")
def admin_page(): return send_from_directory(BASE,"index.html")
GM_PAGE = "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><title>LEDGER 管理ツール</title><style>*{box-sizing:border-box}body{margin:0;background:#101e29;color:#eef5f8;font:15px system-ui,sans-serif}main{max-width:650px;margin:auto;padding:18px}a{color:#9de4d0}h1{font-size:23px}h2{font-size:18px}section{border:1px solid #405565;border-radius:16px;padding:16px;margin:14px 0;background:#1d303c}label{display:block;margin:12px 0}select,input,button{font:inherit;border:1px solid #526979;border-radius:10px;color:#f2f7fa;background:#152632;min-height:48px;padding:10px;width:100%}button{background:#315044;font-weight:bold;cursor:pointer;touch-action:manipulation}button:active{opacity:.8}button:disabled{opacity:.45}small,p{color:#b9cdd6}#notice{position:sticky;top:0;padding:12px;background:#294b42;border-radius:10px;z-index:1;display:none}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.dice{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.danger{background:#492f38}input[type=range]{padding:0;min-height:44px;accent-color:#78cfb8}output{font-size:23px;font-weight:bold;color:#93e0ce}.small{font-size:13px}h2{margin-top:0}#roundControls[hidden],#diceControls[hidden],#cardControls[hidden]{display:none}body{background:#1b1e23;color:#e7e9ed}a{color:#aecbf0}section{background:#242930;border-color:#41474f;border-radius:4px}select,input,button{background:#1c2026;color:#e7e9ed;border-color:#555c66;border-radius:4px}button{background:#343b44}button.danger{background:#30292b;color:#ffc4bf;border-color:#865c5d}small,p{color:#b7bec7}#notice{background:#303943;border-radius:4px;border:1px solid #5b6b7b}input[type=range]{accent-color:#a9c8ed}output{color:#aecbf0}</style></head><body><main><a href=\"/admin\">← 管理者画面</a><h1>ゲーム管理ツール</h1><div id=\"notice\" role=\"status\"></div><section><h2>参加者ごとの運補正</h2><label>対象<select id=\"account\"></select></label><div>設定値：<output id=\"luckValue\">0</output></div><input id=\"luck\" type=\"range\" min=\"-100\" max=\"100\" value=\"0\" aria-label=\"運補正\"><p class=\"small\">−100〜＋100。0が通常。チンチロ・ポーカー・大富豪のランダム処理に適用。人狼は下の役職指定で設定。</p><div class=\"grid\"><button id=\"saveLuck\">保存</button><button id=\"zeroLuck\">0に戻す</button></div><div class=\"grid\" style=\"margin-top:9px\"><button id=\"allLuck\">全員に適用</button><button id=\"allZero\">全員を0に戻す</button></div></section><section><h2>対戦・役職設定</h2><button id=\"reload\">一覧を更新</button><label>部屋<select id=\"room\"></select></label><div id=\"roundControls\" hidden><label>対象参加者<select id=\"player\"></select></label><p id=\"summary\" class=\"small\"></p><div id=\"diceControls\" hidden><h2>次の出目</h2><div class=\"dice\" id=\"diceInputs\"></div><div id=\"presets\" class=\"grid\" style=\"margin:12px 0\"></div><div class=\"grid\"><button id=\"saveDice\">次の1回に適用</button><button id=\"clearDice\" class=\"danger\">指定解除</button></div></div><div id=\"roleControls\" hidden><h2>次回の役職</h2><p id=\"roleSlots\" class=\"small\"></p><label>役職<select id=\"wolfRole\"><option value=\"random\">ランダム</option><option value=\"villager\">村人</option><option value=\"seer\">占い師</option><option value=\"wolf\">人狼</option></select></label><button id=\"saveRole\">次回に適用</button><p class=\"small\">開始時に配布される1回分の指定。未指定者はランダム。</p></div><div id=\"cardControls\" hidden><h2>次のカード交換</h2><label>未使用カード<select id=\"card\"></select></label><p id=\"queued\" class=\"small\"></p><div class=\"grid\"><button id=\"saveCard\">交換に1枚追加</button><button id=\"clearCard\" class=\"danger\">指定解除</button></div><p class=\"small\">次回交換時に選択した枚数まで消費。残りは次回以降に適用されます。</p></div></div></section><p class=\"small\">ゲーム内の操作専用。現金・景品・外部交換には使用できません。送金と残高の取引記録は従来どおり保存されます。</p></main><script>\nconst $=id=>document.getElementById(id);let data={users:[],rooms:[]},busy=false,initialTarget=new URLSearchParams(location.search).get('target')||'';\nfunction notice(t){$('notice').textContent=t;$('notice').style.display='block'}\nfunction options(el,items,value){el.replaceChildren();for(const [v,t] of items){const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o)}if(items.some(([v])=>String(v)===String(value)))el.value=value}\nfunction person(id){return data.users.find(u=>u.id===id)}\nfunction room(){return data.rooms.find(r=>r.code===$('room').value)}\nfunction face(c){let n=c%13+2;return ({11:'J',12:'Q',13:'K',14:'A'}[n]||n)+['♠','♥','♦','♣'][Math.floor(c/13)]}\nfunction syncLuck(){$('luck').value=person($('account').value)?.luck??0;$('luckValue').value=$('luck').value}\nfunction syncRoom(){let r=room(),old=$('player').value||initialTarget;$('roundControls').hidden=!r;if(!r)return;options($('player'),r.players.filter(k=>person(k)&&!r.done.includes(k)&&!r.forfeit.includes(k)&&!r.rolled?.includes(k)).map(k=>[k,person(k).name]),old);syncPlayer()}\nfunction syncPlayer(){let r=room(),id=$('player').value;if(!r)return;$('diceControls').hidden=r.game!=='dice';$('cardControls').hidden=r.game!=='poker';$('roleControls').hidden=r.game!=='wolf';$('summary').textContent=id?'対象：'+person(id)?.name:'操作可能な参加者はいません';let roll=r.dice?.[id];if(roll)roll.forEach((n,i)=>$('d'+i).value=n);$('summary').textContent+=(roll?' / 予約済み '+roll.join('-'):'');if(r.game==='wolf'){$('wolfRole').value=r.roles?.[id]||'random';$('roleSlots').textContent='役職枠：人狼 '+r.slots.wolf+' / 占い師 '+r.slots.seer+' / 村人 '+r.slots.villager;$('saveRole').disabled=!id}if(r.game==='poker'){options($('card'),(r.free||[]).map(c=>[c,face(c)]),$('card').value);$('queued').textContent='予約：'+((r.cards?.[id]||[]).map(face).join('、')||'なし')+(r.locked?' / 交換終了':'');$('saveCard').disabled=r.locked||!id||!r.free?.length}}\nasync function load(){try{let response=await fetch('/api/admin/game-controls',{cache:'no-store'});let j=await response.json();if(!response.ok)throw Error(j.error||'取得失敗');let old=$('account').value||initialTarget,rc=$('room').value||j.rooms.find(r=>r.players.includes(initialTarget))?.code||'';data=j;options($('account'),j.users.map(u=>[u.id,u.name+'（'+u.luck+'）']),old);options($('room'),j.rooms.map(r=>[r.code,r.title+' / '+r.code]),rc);syncLuck();syncRoom();initialTarget=''}catch(e){notice(e.message)}}\nasync function action(action,fields){if(busy)return;busy=true;try{let r=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})});let j=await r.json();if(!r.ok)throw Error(j.error||'操作失敗');notice('設定を保存しました');await load()}catch(e){notice(e.message)}finally{busy=false}}\nfunction roundAction(a,extra={}){let r=room(),target=$('player').value;if(!r||!target){notice('部屋と対象を選択してください');return}action(a,{code:r.code,roundId:r.roundId,target,...extra})}\nfor(let i=0;i<3;i++){let e=document.createElement('select');e.id='d'+i;e.setAttribute('aria-label','サイコロ'+(i+1));options(e,Array.from({length:6},(_,j)=>[j+1,j+1]),1);$('diceInputs').append(e)}\nfor(const [label,roll] of [['ピンゾロ',[1,1,1]],['ゾロ目',[6,6,6]],['シゴロ',[4,5,6]],['ヒフミ',[1,2,3]],['目なし',[1,3,5]],['ランダム',null]]){let b=document.createElement('button');b.textContent=label;b.onclick=()=>{let v=roll||Array.from({length:3},()=>Math.floor(Math.random()*6)+1);v.forEach((x,i)=>$('d'+i).value=x)};$('presets').append(b)}\n$('account').onchange=syncLuck;$('luck').oninput=()=>$('luckValue').value=$('luck').value;$('saveLuck').onclick=()=>action('gm_luck',{target:$('account').value,luck:Number($('luck').value)});$('zeroLuck').onclick=()=>action('gm_luck',{target:$('account').value,luck:0});$('allLuck').onclick=()=>{if(confirm('全参加者に同じ運補正を設定しますか？'))action('gm_luck_all',{luck:Number($('luck').value)})};$('allZero').onclick=()=>{if(confirm('全参加者の運補正を0に戻しますか？'))action('gm_luck_all',{luck:0})};$('saveRole').onclick=()=>roundAction('gm_role',{role:$('wolfRole').value});$('room').onchange=syncRoom;$('player').onchange=syncPlayer;$('reload').onclick=load;$('saveDice').onclick=()=>roundAction('gm_dice',{roll:[0,1,2].map(i=>Number($('d'+i).value))});$('clearDice').onclick=()=>roundAction('gm_dice_clear');$('saveCard').onclick=()=>roundAction('gm_card',{card:Number($('card').value)});$('clearCard').onclick=()=>roundAction('gm_card_clear');load();\n</script></body></html>"
@app.get("/admin/game-controls")
@app.get("/api/admin/game-controls")
def gm_page():
    conn=None
    try:
        conn,s=load()
        id=session.get("id")
        require(isinstance(id,str) and id in s["users"] and usable(s,id)["role"]=="admin","管理者権限が必要です。")
        if request.path.startswith("/api/"): return gm_view(s)
        return make_response(GM_PAGE,200,{"Content-Type":"text/html; charset=utf-8"})
    except Invalid as e: return jsonify(error=str(e)),403
    except Exception:
        app.logger.exception("gm_page")
        return jsonify(error="取得に失敗しました。"),503
    finally:
        if conn: conn.close()
@app.get("/api/admin/training-export")
def training_export():
    conn=None
    try:
        conn,s=load()
        id=session.get("id")
        require(isinstance(id,str) and id in s["users"] and usable(s,id)["role"]=="admin","管理者権限が必要です。")
        # Export only opt-in public messages, grouped into consecutive eligible blocks.
        # No account identifiers, room names, timestamps or keys are included.
        blocks=[]
        for r in chat_rooms(s).values():
            if not r["public"] or r.get("keyHash") or r["closed"]: continue
            block=[]; speakers={}
            for m in r["messages"]:
                u=s["users"].get(m["sender"],{})
                if m.get("trainingVersion")!=POLICY_VERSION or u.get("policyVersion")!=POLICY_VERSION or not m.get("trainingOK") or not u.get("trainingConsent") or u.get("deleted") or m.get("removed") or not m.get("text"):
                    if block: blocks.append({"messages":block})
                    block=[]; speakers={}
                    continue
                k=m["sender"]
                if k not in speakers: speakers[k]="speaker_"+str(len(speakers)+1)
                block.append({"speaker":speakers[k],"text":m["text"]})
            if block: blocks.append({"messages":block})
        body="".join(json.dumps(b,ensure_ascii=False)+"\n" for b in blocks)
        return make_response(body,200,{"Content-Type":"application/x-ndjson; charset=utf-8","Content-Disposition":'attachment; filename="consented-public-chat.jsonl"'})
    except Invalid as e: return jsonify(error=str(e)),403
    except Exception:
        app.logger.exception("training_export")
        return jsonify(error="書き出しに失敗しました。"),503
    finally:
        if conn: conn.close()
TERMS_PAGE = "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>利用規約</title><style>*{box-sizing:border-box}body{margin:0;background:#101d28;color:#ecf2f6;font:16px/1.8 system-ui,sans-serif}main{max-width:740px;margin:auto;padding:24px 20px 48px}a{color:#8de2c6}h1{font-size:25px}h2{font-size:18px;margin-top:28px}small{color:#bacad5}section{border:1px solid #405765;background:#1b2e3b;padding:15px;border-radius:12px;margin:18px 0}button{font:inherit;background:#285849;color:#fff;border:1px solid #638f7e;border-radius:8px;padding:10px 16px;min-height:44px}#status{color:#a5ded0}body{background:#1b1e23;color:#e7e9ed}a{color:#aecbf0}small{color:#b7bec7}section{background:#242930;border-color:#41474f;border-radius:4px}button{background:#3f638d;border-color:#6385af;border-radius:4px}#status{color:#a4d0a1}</style></head><body><main><a href=\"/\">← ゲームセンター</a><h1>利用規約</h1><small>制定：2026年12月1日</small><h2>1. サービスの目的</h2><p>本サイトは仲間同士のゲーム、交流及び会話AIの研究・開発を目的とした娯楽サービスです。</p><h2>2. ゲーム内通貨「銭」</h2><p>銭、対戦チップ及びスコアは本サイト内だけで使用する架空の数値です。現実の通貨、暗号資産、預金、金銭債権その他の換金可能な財産を表すものではありません。現金での購入、換金、景品との交換、サイト外の金銭の支払いや受領、対戦結果に基づく現実の精算を禁止します。現実の金銭を賭けないでください。</p><h2>3. ゲーム・アカウントの管理</h2><p>運営者はゲームの内容、進行、設定、判定及びゲーム内通貨を運営上必要に応じて調整することがあります。不具合、迷惑行為や不正な登録がある場合は利用制限、対戦の中止、アカウントの停止や削除を行う場合があります。対戦結果やデータの永久保存を保証するものではありません。</p><h2>4. 禁止事項</h2><p>他者への嫌がらせ、なりすまし、大量のアカウント作成、無断アクセス、他人の個人情報や秘密の投稿、法令に反する行為を禁止します。</p><h2>5. チャットの取扱い</h2><p>公開チャットの発言は、本人が利用目的を確認し許可した場合、会話AIの研究・開発・学習・評価に利用されることがあります。詳しくは<a href=\"/privacy\">プライバシーポリシー</a>をご確認ください。学習への協力を希望しない場合もゲームやチャットを利用できます。</p><h2>6. 規約の変更・お問い合わせ</h2><p>利用目的等の重要な変更はサイト上で案内し、必要に応じて改めて確認を求めます。お問い合わせはサイト運営者にご連絡ください。</p></main></body></html>"
PRIVACY_PAGE = "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>プライバシーポリシー</title><style>*{box-sizing:border-box}body{margin:0;background:#101d28;color:#ecf2f6;font:16px/1.8 system-ui,sans-serif}main{max-width:740px;margin:auto;padding:24px 20px 48px}a{color:#8de2c6}h1{font-size:25px}h2{font-size:18px;margin-top:28px}small{color:#bacad5}section{border:1px solid #405765;background:#1b2e3b;padding:15px;border-radius:12px;margin:18px 0}button{font:inherit;background:#285849;color:#fff;border:1px solid #638f7e;border-radius:8px;padding:10px 16px;min-height:44px}#status{color:#a5ded0}body{background:#1b1e23;color:#e7e9ed}a{color:#aecbf0}small{color:#b7bec7}section{background:#242930;border-color:#41474f;border-radius:4px}button{background:#3f638d;border-color:#6385af;border-radius:4px}#status{color:#a4d0a1}</style></head><body><main><a href=\"/\">← ゲームセンター</a><h1>プライバシーポリシー</h1><small>制定：2026年12月1日</small><h2>1. 取得する情報と利用目的</h2><p>登録名、認証用情報、利用記録、ゲームの結果、ゲーム内通貨の記録、チャットの発言を、認証、ゲームの提供、通信、障害対応、迷惑行為の防止及び管理に使用します。管理者は運営上必要な範囲でチャットを確認できます。</p><h2>2. AIの研究・学習への利用</h2><p>利用規約・本ポリシーを確認して学習への協力を許可した利用者について、許可後に公開チャットへ投稿した発言を、会話AIの開発、学習及び評価用のデータとして利用することがあります。鍵付きチャット、同意前の発言、削除された発言、許可のない発言は対象外です。</p><p>学習用の出力ではアカウントID、登録名、部屋名、投稿日時を除きます。ただし本文に書いた個人情報は含まれる可能性があります。本名、住所、電話番号、学校名、パスワード、他者の個人情報などは投稿しないでください。外部サービスにデータを提供して学習を行う場合は、必要な説明と手続きを別途行います。</p><h2>3. 保存とアクセス</h2><p>通常のチャットは各部屋の直近200件を保持する仕組みです。運営記録は管理や不具合対応に必要な期間保持される場合があります。学習用の出力は管理者の認証を必要とします。学習への協力は任意で、撤回後は今後の出力対象から除外します。既に出力したデータや学習済みモデルから完全に除去できない場合があります。</p><h2>4. 利用の停止・問い合わせ</h2><p>学習への協力を停止したい場合はログインした状態で以下のボタンを使用できます。情報の確認、訂正、削除、学習データに関する問い合わせはサイト運営者へご連絡ください。</p><section><button id=\"stop\">AI学習への協力を停止する</button><p id=\"status\" role=\"status\"></p></section><script>document.getElementById('stop').onclick=async()=>{const e=document.getElementById('status');try{const r=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'training_consent',allowed:false})});const j=await r.json();e.textContent=r.ok?'今後の学習用出力から除外しました。':j.error||'ログインしてください。'}catch(x){e.textContent='通信に失敗しました。'}}</script></main></body></html>"
@app.get("/terms")
def terms_page(): return make_response(TERMS_PAGE,200,{"Content-Type":"text/html; charset=utf-8"})
@app.get("/privacy")
def privacy_page(): return make_response(PRIVACY_PAGE,200,{"Content-Type":"text/html; charset=utf-8"})
@app.get("/health")
def health(): return {"running":True,"databaseConfigured":bool(DB)}
@app.get("/api/state")
def state():
    if not DB: return jsonify(error="データベース接続が未設定です。管理者が Render の環境変数 DATABASE_URL を設定してください。",setup=True),503
    conn=None
    try:
        conn,s=load()
        id=session.get("id")
        if id not in s["users"] or s["users"][id]["frozen"] or s["users"][id].get("deleted"):
            session.clear()
            return {"loggedIn":False,"needsAdmin":not any(u["role"]=="admin" for u in s["users"].values()),"policyVersion":POLICY_VERSION}
        if s["users"][id].get("pendingApproval"): return {"loggedIn":True,"pendingApproval":True,"me":publicuser(s,id)}
        return {"loggedIn":True,**view(s,id)}
    except Exception:
        app.logger.exception("state")
        return jsonify(error="データベースに接続できません。"),503
    finally:
        if conn: conn.close()
@app.get("/api/admin/registration-watch")
def admin_registration_watch():
    conn=None
    try:
        conn,s=load()
        id=session.get("id")
        require(id in s["users"],"ログインしてください。")
        require(usable(s,id)["role"]=="admin","管理者権限が必要です。")
        return registration_watch(s)
    except Invalid as e: return jsonify(error=str(e)),403
    except Exception:
        app.logger.exception("registration_watch")
        return jsonify(error="登録状況を取得できません。"),503
    finally:
        if conn: conn.close()
@app.get("/api/room/preview")
def room_preview():
    conn=None
    try:
        conn,s=load()
        id=session.get("id")
        usable(s,id)
        require(not room_of(s,id),"すでに部屋に参加しています。")
        code=clean(request.args.get("code"),12).upper()
        r=s.get("rooms",{}).get(code)
        require(r and r["phase"]=="lobby","参加可能な部屋が見つかりません。")
        require(len(r["players"])<r["capacity"],"部屋が満員です。")
        out=room_summary(r)
        allowed=("code","title","game","capacity","stake","rules","diceSequential","balanceMode","scoreReserve","scoreMaxGain","entryAmount","requiresReady","seriesRounds")
        return {k:out[k] for k in allowed}|{"playerCount":len(r["players"]),"joinVersion":room_join_version(r)}
    except Invalid as e: return jsonify(error=str(e)),400
    except Exception:
        app.logger.exception("room_preview")
        return jsonify(error="部屋情報を取得できません。"),503
    finally:
        if conn: conn.close()
@app.get("/api/chat/inbox")
def chat_inbox():
    conn=None
    try:
        conn,s=load()
        id=session.get("id")
        require(id in s["users"],"ログインしてください。")
        usable(s,id)
        out=[]
        for r in chat_rooms(s).values():
            if not chat_listable(r,id): continue
            item=chat_summary(r,id)
            # Public previews are visible to logged-in users; private previews only to members.
            if r["public"] or chat_allowed(r,id):
                messages=[m for m in r["messages"] if not m.get("removed")]
                if chat_allowed(r,id): item["markers"]=[{"id":m["id"],"at":m["at"],"sender":m["sender"]} for m in messages[-200:]]
                if messages:
                    m=messages[-1]
                    item["preview"]={"id":m["id"],"at":m["at"],"sender":m["sender"],"senderName":m["senderName"],"text":m["text"][:160]}
                else: item["preview"]=None
            out.append(item)
        return {"rooms":out}
    except Invalid as e:
        return jsonify(error=str(e)),403
    except Exception:
        app.logger.exception("chat_inbox")
        return jsonify(error="チャット一覧を取得できません。"),503
    finally:
        if conn: conn.close()
@app.get("/api/chat/<code>")
def chat_read(code):
    conn=None
    try:
        conn,s=load()
        id=session.get("id")
        require(id in s["users"],"ログインしてください。")
        usable(s,id)
        return chat_messages(s,id,code.upper())
    except Invalid as e:
        return jsonify(error=str(e)),403
    except Exception:
        app.logger.exception("chat_read")
        return jsonify(error="チャットを取得できません。"),503
    finally:
        if conn: conn.close()
@app.post("/api/action")
def action():
    if not DB: return jsonify(error="データベース接続が未設定です。"),503
    if request.headers.get("Origin") != request.host_url.rstrip("/") or not request.is_json:
        return jsonify(error="許可されていないリクエストです。"),403
    d=request.get_json(silent=True)
    if not isinstance(d,dict): return jsonify(error="入力が正しくありません。"),400
    a=d.get("action"); conn=None
    try:
        if a in ("login","register","setup"):
            key=request.remote_addr or "unknown"; t=time.monotonic(); q=attempts[key]
            while q and t-q[0]>600: q.popleft()
            require(len(q)<30,"試行回数が多すぎます。10分後にお試しください。"); q.append(t)
        conn,s=load(True)
        if a=="logout":
            id=session.get("id")
            if id in s["users"]: ev(s,id,"logout",[id],"ログアウト")
            session.clear(); save(conn,s); return {"ok":True}
        if a in ("login","register","setup"):
            name=clean(d.get("name"),32); pw=d.get("password")
            require(isinstance(pw,str) and 8<=len(pw)<=128,"パスワードは8〜128文字にしてください。")
            require(1<=len(name)<=24,"名前は1〜24文字にしてください。")
            existing=next((u for u in s["users"].values() if u["name"].casefold()==name.casefold()),None)
            if a=="login":
                require(existing and not existing.get("deleted") and not existing["frozen"] and check_password_hash(existing["password"],pw),"名前またはパスワードが違います。")
                id=existing["id"]
            else:
                require(not existing,"この名前は使用できません。")
                if a=="setup":
                    require(SETUP and isinstance(d.get("code"),str) and hmac.compare_digest(SETUP,d["code"]) and not any(u["role"]=="admin" for u in s["users"].values()),"管理者登録コードが無効です。")
                id=uid()
                s["users"][id]={"id":id,"name":name,"password":generate_password_hash(pw),"balance":0,"role":"admin" if a=="setup" else "user","frozen":False,"pendingApproval":a!="setup" and registration_approval_required(s),"win":0,"loss":0,"draw":0}
                if d.get("policyVersion")==POLICY_VERSION and type(d.get("trainingAllowed")) is bool:
                    s["users"][id].update(policyVersion=POLICY_VERSION,policyAcceptedAt=now(),trainingConsent=d["trainingAllowed"])
                ev(s,id,"register",[id],"アカウント作成")
            session.clear(); session["id"]=id; session.permanent=True
            ev(s,id,"login",[id],"ログイン"); save(conn,s); return {"ok":True}
        id=session.get("id"); require(id in s["users"],"ログインしてください。"); me=usable(s,id)
        admin=me["role"]=="admin"
        memo=clean(d.get("memo"),200)
        require(a not in ("loan","match"),"新規の貸し借り・手動勝敗登録は終了しました。送金をご利用ください。")
        if a=="registration_approval_setting":
            require(admin,"管理者権限が必要です。")
            required=d.get("required")
            require(type(required) is bool,"設定値が正しくありません。")
            old=registration_approval_required(s)
            s["registrationApprovalRequired"]=required
            if old!=required:
                ev(s,id,"registration_approval_setting",[id],"新規登録の承認制を"+("オン" if required else "オフ")+"に変更",before=old,after=required)
        elif a=="approve_registration":
            require(admin,"管理者権限が必要です。")
            target=d.get("to"); u=member(s,target)
            require(u.get("pendingApproval") and not u.get("deleted") and not u.get("frozen"),"承認待ちのアカウントを選択してください。")
            u["pendingApproval"]=False
            ev(s,id,"registration_approved",[target],"アカウント登録承認")
        elif a=="send":
            to=d.get("to")
            if "recipient" in d:
                recipient=d.get("recipient")
                require(isinstance(recipient,str) and 1<=len(recipient.strip())<=24,"送金先の名前を入力してください。")
                to=next((k for k,u in s["users"].items() if not u.get("deleted") and not u.get("frozen") and u["name"].casefold()==recipient.strip().casefold()),None)
            require(to!=id and to in s["users"],"送金先を確認してください。")
            usable(s,to); amt=integer(d.get("amount"),1)
            move(s,{id:-amt,to:amt})
            ev(s,id,"send",[id,to],memo or "送金",delta={id:-amt,to:amt})
        elif a=="loan":
            other=d.get("to"); require(other!=id); usable(s,other); amt=integer(d.get("amount"),1)
            rate=integer(d.get("rate",0),0,100); total=amt+(amt*rate+99)//100; require(total<=MAX)
            due=clean(d.get("due"),10)
            if due:
                try: datetime.date.fromisoformat(due)
                except ValueError: raise Invalid("返済期限が正しくありません。")
            direction=d.get("direction"); require(direction in ("borrow","lend"))
            lender,borrower=(id,other) if direction=="lend" else (other,id)
            r={"id":uid(),"kind":"loan","actor":id,"people":[id,other],"approved":[id],"status":"pending","at":now(),"lender":lender,"borrower":borrower,"amount":amt,"total":total,"rate":rate,"due":due,"memo":memo}
            s["requests"][r["id"]]=r
            ev(s,id,"request",r["people"],"貸し借り申請 "+str(amt)+"銭",requestId=r["id"])
        elif a=="match":
            entries=d.get("entries"); require(isinstance(entries,list) and 2<=len(entries)<=20)
            delta={}; results={}
            for ent in entries:
                require(isinstance(ent,dict)); k=ent.get("id"); usable(s,k); require(k not in delta); delta[k]=integer(ent.get("delta"),-MAX,MAX)
                result=ent.get("result"); require(result in ("win","loss","draw")); results[k]=result
            require(id in delta and sum(delta.values())==0,"参加者全員の収支合計を0銭にしてください。")
            game=clean(d.get("game"),50); require(game,"ゲーム名を入力してください。")
            r={"id":uid(),"kind":"match","actor":id,"people":list(delta),"approved":[id],"status":"pending","at":now(),"delta":delta,"results":results,"game":game,"memo":memo}
            s["requests"][r["id"]]=r; ev(s,id,"request",r["people"],game+" の勝敗申請",requestId=r["id"])
        elif a in ("approve","reject","cancel"):
            r=s["requests"].get(d.get("request")); require(r and r["status"]=="pending","この申請は終了しています。")
            if a=="cancel":
                require(admin or r["actor"]==id,"操作権限がありません。")
                r["status"]="cancelled"; ev(s,id,"cancel",r["people"],"申請を取り消し",requestId=r["id"])
            else:
                require(id in r["people"] and id not in r["approved"],"操作権限がありません。")
                if a=="reject":
                    r["status"]="rejected"; ev(s,id,"reject",r["people"],"申請を拒否",requestId=r["id"])
                else:
                    r["approved"].append(id)
                    ev(s,id,"approve",r["people"],"申請を承認",requestId=r["id"])
                    if set(r["approved"])==set(r["people"]):
                        for k in r["people"]: usable(s,k)
                        if r["kind"]=="loan":
                            delta={r["lender"]:-r["amount"],r["borrower"]:r["amount"]}; move(s,delta)
                            l={k:r[k] for k in ["id","lender","borrower","amount","total","rate","due","memo"]}|{"remaining":r["total"],"at":now()}
                            s["loans"][l["id"]]=l
                            ev(s,id,"loan",r["people"],"貸し借り成立",delta=delta,loanId=l["id"])
                        else:
                            move(s,r["delta"])
                            for k,v in r["results"].items(): s["users"][k][v]+=1
                            ev(s,id,"match",r["people"],r["game"]+" "+r["memo"],delta=r["delta"],results=r["results"],requestId=r["id"])
                        r["status"]="approved"
        elif a=="repay":
            l=s["loans"].get(d.get("loan")); require(l and l["borrower"]==id,"返済権限がありません。")
            amt=integer(d.get("amount"),1); require(amt<=l["remaining"],"返済額が残額を超えています。")
            delta={id:-amt,l["lender"]:amt}; move(s,delta); l["remaining"]-=amt
            ev(s,id,"repay",[id,l["lender"]],memo or "返済",delta=delta,loanId=l["id"],amount=amt)
        elif a in ("rename_self","delete_self","rename_user","delete_user"):
            if a in ("rename_user","delete_user"):
                require(admin,"管理者権限が必要です。")
                target=d.get("to")
                require(memo,"理由を入力してください。")
            else:
                target=id
                old=d.get("password")
                require(isinstance(old,str) and len(old)<=128 and check_password_hash(me["password"],old),"現在のパスワードが違います。")
            if a in ("rename_self","rename_user"):
                rename_account(s,id,target,d.get("name"),memo)
            else:
                require(d.get("confirm")=="DELETE","削除を確認してください。")
                delete_account(s,id,target,memo or "本人による削除",admin_cleanup=(a=="delete_user" and admin and d.get("cleanup") is True))
                if target==id: session.clear()
        elif a in ("adjust","freeze","reverse"):
            require(admin,"管理者権限が必要です。"); require(memo,"理由を入力してください。")
            if a=="adjust":
                k=d.get("to"); u=member(s,k)
                require(not u.get("deleted"),"削除済みアカウントは調整できません。")
                mode=d.get("mode","delta")
                require(mode in ("delta","set"),"残高調整方式が正しくありません。")
                amount=integer(d.get("amount"),-MAX,MAX)
                old=u["balance"]
                amt=amount-old if mode=="set" else amount
                require(amt!=0,"残高が変わりません。")
                require(amt>=0 or not outgoing_locked(s,k),"精算前の対戦を終了・中止してから残高を減らしてください。")
                move(s,{k:amt},allow_debt=True)
                ev(s,id,"adjust",[k],memo,delta={k:amt},before=old,after=u["balance"])
            elif a=="freeze":
                k=d.get("to"); u=member(s,k); require(not u.get("deleted"),"削除済みアカウントは復帰できません。"); require(u["role"]!="admin","管理者は停止できません。"); u["frozen"]=not u["frozen"]
                ev(s,id,"freeze",[k],("停止: " if u["frozen"] else "解除: ")+memo)
            else:
                e=next((x for x in s["events"] if x["id"]==d.get("event")),None)
                require(e and e["kind"] in ("send","match","adjust","repay","loan") and not e.get("reversed"),"この記録は訂正できません。")
                if e["kind"]=="loan":
                    l=s["loans"].get(e["loanId"]); require(l and l["remaining"]==l["total"],"返済済みの貸付は先に返済記録を訂正してください。")
                    require(not any(x["kind"]=="repay" and x.get("loanId")==l["id"] and not x.get("reversed") for x in s["events"]),"先に返済を訂正してください。")
                if e["kind"]=="repay":
                    l=s["loans"].get(e["loanId"]); require(l and l["remaining"]+e["amount"]<=l["total"])
                require(not any(member(s,k).get("deleted") for k in e["people"]),"削除済みアカウントに関係する取引は訂正できません。")
                delta={k:-v for k,v in e["delta"].items()}
                if e["kind"]=="adjust":
                    require(all(v>=0 or not outgoing_locked(s,k) for k,v in delta.items()),"精算前の対戦を終了・中止してから訂正してください。")
                    move(s,delta,allow_debt=True)
                else: move(s,delta)
                if e["kind"]=="match":
                    for k,v in e["results"].items(): s["users"][k][v]-=1
                elif e["kind"]=="repay": l["remaining"]+=e["amount"]
                elif e["kind"]=="loan": del s["loans"][l["id"]]
                e["reversed"]=True
                ev(s,id,"reverse",e["people"],"訂正: "+memo,delta=delta,reverses=e["id"])
        elif isinstance(a,str) and a.startswith("feedback_"):
            feedback_action(s,id,a,d,admin)
        elif isinstance(a,str) and a.startswith("task_"):
            task_action(s,id,a,d,admin)
        elif isinstance(a,str) and a.startswith("gm_"):
            gm_action(s,id,a,d,admin)
        elif isinstance(a,str) and a.startswith("chat_"):
            extra=chat_action(s,id,a,d,admin,memo)
            save(conn,s)
            return {"ok":True,**extra}
        elif isinstance(a,str) and a.startswith("room_"):
            room_action(s,id,a,d,admin,memo)
        elif a=="accept_policy":
            require(d.get("version")==POLICY_VERSION,"最新版の利用規約を確認してください。")
            allowed=d.get("trainingAllowed")
            require(type(allowed) is bool,"利用目的の選択が正しくありません。")
            me["policyVersion"]=POLICY_VERSION
            me["policyAcceptedAt"]=now()
            require(not allowed or me.get("policyVersion")==POLICY_VERSION,"最新版の利用規約を確認してください。")
            me["trainingConsent"]=allowed
            if not allowed:
                for chat in chat_rooms(s).values():
                    for m in chat["messages"]:
                        if m["sender"]==id: m.pop("trainingOK",None)
        elif a=="training_consent":
            allowed=d.get("allowed")
            require(type(allowed) is bool,"設定値が正しくありません。")
            me["trainingConsent"]=allowed
            if not allowed:
                for chat in chat_rooms(s).values():
                    for m in chat["messages"]:
                        if m["sender"]==id: m.pop("trainingOK",None)
        elif a=="password":
            pw=d.get("newPassword"); old=d.get("password")
            require(isinstance(old,str) and len(old)<=128 and check_password_hash(me["password"],old),"現在のパスワードが違います。")
            require(isinstance(pw,str) and 8<=len(pw)<=128,"新しいパスワードは8〜128文字にしてください。")
            me["password"]=generate_password_hash(pw); ev(s,id,"password",[id],"パスワード変更")
        else: raise Invalid("不明な操作です。")
        save(conn,s); return {"ok":True}
    except Invalid as e: return jsonify(error=str(e)),400
    except Exception:
        app.logger.exception("action")
        return jsonify(error="処理に失敗しました。再度お試しください。"),500
    finally:
        if conn: conn.close()
if __name__=="__main__": app.run(host="0.0.0.0",port=int(os.environ.get("PORT",8080)))
