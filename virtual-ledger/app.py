import os, json, uuid, datetime, secrets, hmac, time
from collections import defaultdict, deque
from functools import wraps
from flask import Flask, request, jsonify, session, send_from_directory, make_response
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.middleware.proxy_fix import ProxyFix
import psycopg
from psycopg.types.json import Jsonb

app=Flask(__name__,static_folder=None)
app.wsgi_app=ProxyFix(app.wsgi_app,x_proto=1)
app.secret_key=os.environ.get("SESSION_SECRET") or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SECURE=True, SESSION_COOKIE_SAMESITE="Strict", PERMANENT_SESSION_LIFETIME=datetime.timedelta(days=7), MAX_CONTENT_LENGTH=32768)
DB=os.environ.get("DATABASE_URL","")
SETUP=os.environ.get("ADMIN_SETUP_CODE","")
MAX=10**12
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
def newstate(): return {"users":{},"requests":{},"loans":{},"events":[]}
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
def move(s,delta):
    for k,v in delta.items():
        u=member(s,k)
        require(not u.get("deleted"),"削除済みアカウントは決済できません。")
        require(0<=u["balance"]+v<=MAX,"決済条件を満たしていません。")
    for k,v in delta.items(): s["users"][k]["balance"]+=v
def usable(s,id):
    u=member(s,id); require(not u.get("deleted"),"このアカウントは削除済みです。"); require(not u.get("frozen"),"このアカウントは停止中です。"); return u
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
def delete_account(s,actor,target,reason):
    u=member(s,target)
    require(u["role"]!="admin","管理者アカウントは削除できません。")
    require(not u.get("deleted"),"このアカウントは削除済みです。")
    lent,debt=loanstats(s,target)
    require(lent==0 and debt==0,"未返済の貸付・借入を精算してから削除してください。")
    require(u["balance"]==0,"残高を0 Gにしてから削除してください。")
    for r in s["requests"].values():
        if target in r["people"] and r["status"]=="pending":
            r["status"]="cancelled"
            ev(s,actor,"cancel",r["people"],"アカウント削除に伴う申請取消",requestId=r["id"])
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
def practice_finish(s,id,game,own,cpu,rank,extra):
    a,b=rank(own),rank(cpu)
    outcome="win" if a>b else "loss" if a<b else "draw"
    u=s["users"][id]
    stats=u.setdefault("practice",{}).setdefault(game,{"win":0,"loss":0,"draw":0})
    stats[outcome]+=1
    u[outcome]+=1
    result={"game":game,"outcome":outcome,"own":own,"cpu":cpu,"ownRank":a[0],"cpuRank":b[0],**extra}
    u["lastPractice"]=result
    ev(s,id,"practice",[id],("ポーカー" if game=="poker" else "チンチロ")+" / CPU対戦 / "+{"win":"勝ち","loss":"負け","draw":"引き分け"}[outcome],results={id:outcome},practice=result)
def publicuser(s,id):
    u=s["users"][id]; lent,debt=loanstats(s,id)
    return {k:u[k] for k in ["id","name","balance","role","frozen","win","loss","draw"]}|{"lent":lent,"debt":debt,"net":u["balance"]+lent-debt,"deleted":bool(u.get("deleted")),"deletedAt":u.get("deletedAt")}
def view(s,id):
    admin=s["users"][id]["role"]=="admin"
    u=s["users"][id]
    pending=u.get("poker")
    return {"me":publicuser(s,id),"practice":u.get("practice",{}),"lastPractice":u.get("lastPractice"),"poker": {"hand":pending["hand"]} if pending else None,"members":[{"id":u["id"],"name":u["name"]} for u in s["users"].values() if not u["frozen"] and not u.get("deleted") and u["id"]!=id],
    "requests":[r for r in s["requests"].values() if admin or id in r["people"]][::-1],
    "loans":[l for l in s["loans"].values() if admin or id in (l["lender"],l["borrower"])][::-1],
    "events":[e for e in s["events"] if admin or id in e["people"]][-500:][::-1],
    "adminUsers":[publicuser(s,k) for k in s["users"]] if admin else [],
    "names":{k:u["name"] for k,u in s["users"].items()}}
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
            return {"loggedIn":False,"needsAdmin":not any(u["role"]=="admin" for u in s["users"].values())}
        return {"loggedIn":True,**view(s,id)}
    except Exception:
        app.logger.exception("state")
        return jsonify(error="データベースに接続できません。"),503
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
                s["users"][id]={"id":id,"name":name,"password":generate_password_hash(pw),"balance":0,"role":"admin" if a=="setup" else "user","frozen":False,"win":0,"loss":0,"draw":0}
                ev(s,id,"register",[id],"アカウント作成")
            session.clear(); session["id"]=id; session.permanent=True
            ev(s,id,"login",[id],"ログイン"); save(conn,s); return {"ok":True}
        id=session.get("id"); require(id in s["users"],"ログインしてください。"); me=usable(s,id)
        admin=me["role"]=="admin"
        memo=clean(d.get("memo"),200)
        if a=="send":
            to=d.get("to"); require(to!=id); usable(s,to); amt=integer(d.get("amount"),1)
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
            ev(s,id,"request",r["people"],"貸し借り申請 "+str(amt)+" G",requestId=r["id"])
        elif a=="match":
            entries=d.get("entries"); require(isinstance(entries,list) and 2<=len(entries)<=20)
            delta={}; results={}
            for ent in entries:
                require(isinstance(ent,dict)); k=ent.get("id"); usable(s,k); require(k not in delta); delta[k]=integer(ent.get("delta"),-MAX,MAX)
                result=ent.get("result"); require(result in ("win","loss","draw")); results[k]=result
            require(id in delta and sum(delta.values())==0,"参加者全員の収支合計を0 Gにしてください。")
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
                delete_account(s,id,target,memo or "本人による削除")
                if target==id: session.clear()
        elif a in ("adjust","freeze","reverse"):
            require(admin,"管理者権限が必要です。"); require(memo,"理由を入力してください。")
            if a=="adjust":
                k=d.get("to"); member(s,k); amt=integer(d.get("amount"),-MAX,MAX); require(amt!=0)
                move(s,{k:amt}); ev(s,id,"adjust",[k],memo,delta={k:amt})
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
                delta={k:-v for k,v in e["delta"].items()}; move(s,delta)
                if e["kind"]=="match":
                    for k,v in e["results"].items(): s["users"][k][v]-=1
                elif e["kind"]=="repay": l["remaining"]+=e["amount"]
                elif e["kind"]=="loan": del s["loans"][l["id"]]
                e["reversed"]=True
                ev(s,id,"reverse",e["people"],"訂正: "+memo,delta=delta,reverses=e["id"])
        elif a=="practice_poker_start":
            require(not me.get("poker"),"先に進行中のゲームを終了してください。")
            deck=list(range(52)); RNG.shuffle(deck)
            me["poker"]={"hand":deck[:5],"cpu":deck[5:10],"deck":deck[10:]}
            ev(s,id,"practice_start",[id],"ポーカー練習開始")
        elif a=="practice_poker_draw":
            p=me.get("poker"); require(p,"先にゲームを開始してください。")
            chosen=d.get("discard")
            require(isinstance(chosen,list) and all(type(x) is int and 0<=x<5 for x in chosen) and len(set(chosen))==len(chosen),"カード選択が正しくありません。")
            hand=p["hand"][:]; cpu=p["cpu"][:]; deck=p["deck"][:]
            for i in chosen: hand[i]=deck.pop()
            ranks=[c%13 for c in cpu]
            if poker_rank(cpu)[0]<4:
                for i,r in enumerate(ranks):
                    if ranks.count(r)==1: cpu[i]=deck.pop()
            practice_finish(s,id,"poker",hand,cpu,poker_rank,{})
            del me["poker"]
        elif a=="practice_dice":
            own,cpu=dice_turn(),dice_turn()
            practice_finish(s,id,"dice",own[-1],cpu[-1],dice_rank,{"ownRolls":own,"cpuRolls":cpu})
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
