"""Ledger werewolf rules, adapted from the original shared/rules.js presets.
Human-only rounds. All public state is explicitly filtered by viewer.
"""
WOLF_ROLES = {"wolf", "darkwolf"}
WOLF_TEAM = WOLF_ROLES | {"madman", "fanatic"}


def slots(n, preset="basic"):
    n = max(4, n)
    r = {"wolf": max(1, n // 4), "seer": 1, "guard": int(n >= 5),
         "medium": int(n >= 7), "madman": int(n >= 8), "baker": 0,
         "fox": 0, "jester": 0, "darkwolf": 0, "fanatic": 0, "villager": 0}
    if preset == "third" and n >= 10:
        r.update(fox=1, jester=1, baker=1)
    elif preset == "advanced" and n >= 10:
        r.update(darkwolf=1, baker=1)
        r["wolf"] -= 1
        if n >= 12:
            r.update(madman=0, fanatic=1)
    r["villager"] = n - sum(r.values())
    return r


def start(r, roles, advance):
    r.update(wolfVersion=2, roles=roles, alive=list(r["players"]), wolfPhase="reveal",
             day=1, votes={}, seerVotes={}, wolfGuardVotes={}, visions={}, wolfChat=[],
             wolfPrivateChat=[], wolfGhostChat=[], wolfVoteHistory=[], wolfReady=[],
             wolfVoteRound=0, wolfCandidates=[], wolfLastExecuted=None, lastNote=None)
    advance(r, 20)


def safe_night(r):
    return r["day"] == 1 and r.get("rules", {}).get("wolfFirstNightSafe", True)


def night_kind(r, k):
    role = r["roles"][k]
    if k not in r["alive"]:
        return None
    if role in WOLF_ROLES:
        return "meet" if safe_night(r) else "attack"
    return {"seer": "see", "guard": "guard"}.get(role)


def targets(r, k):
    if k not in r["alive"]:
        return []
    if r["wolfPhase"] == "vote":
        allowed = r["wolfCandidates"] or r["alive"]
        return [t for t in allowed if t in r["alive"] and t != k]
    if r["wolfPhase"] != "night":
        return []
    kind = night_kind(r, k)
    if kind not in ("attack", "see", "guard"):
        return []
    return [t for t in r["alive"] if t != k and
            (kind != "attack" or r["roles"][t] not in WOLF_ROLES)]


def ready(r):
    alive = r["alive"]
    phase = r["wolfPhase"]
    if phase == "reveal":
        return all(k in r["wolfReady"] for k in alive)
    if phase == "vote":
        return all(k in r["votes"] or not targets(r, k) for k in alive)
    if phase == "night":
        for k in alive:
            kind = night_kind(r, k)
            if kind == "meet" and k not in r["wolfReady"]:
                return False
            if kind in ("attack", "see", "guard") and targets(r, k):
                field = {"attack": "votes", "see": "seerVotes", "guard": "wolfGuardVotes"}[kind]
                if k not in r[field]:
                    return False
        return True
    return False


def winner(r, executed=None):
    alive = r["alive"]
    roles = r["roles"]
    if executed and roles[executed] == "jester":
        return "jester"
    if not alive:
        return "draw"
    wolves = sum(roles[k] in WOLF_ROLES for k in alive)
    if wolves and wolves < len(alive) - wolves:
        return None
    if any(roles[k] == "fox" for k in alive):
        return "fox"
    return "wolf" if wolves else "village"


def winners(r, team):
    if team == "draw":
        return []
    roles = r["roles"]
    if team == "jester":
        ids = [r.get("wolfLastExecuted")]
    elif team == "fox":
        ids = [k for k in r["alive"] if roles[k] == "fox"]
    elif team == "wolf":
        ids = [k for k in r["players"] if roles[k] in WOLF_TEAM]
    else:
        ids = [k for k in r["players"] if roles[k] not in WOLF_TEAM | {"fox", "jester"}]
    return [k for k in ids if k in roles and k not in r["forfeit"]]


def reset_choices(r):
    r.update(votes={}, seerVotes={}, wolfGuardVotes={}, wolfReady=[])


def advance_phase(r, advance, rng):
    """Return winning team or None; caller settles once via existing ledger."""
    rules = r.get("rules", {})
    phase = r["wolfPhase"]
    if phase in ("reveal", "execution"):
        reset_choices(r)
        if phase == "execution":
            r["day"] += 1
        r["wolfPhase"] = "night"
        advance(r, rules.get("wolfNightSeconds", 30))
        return None
    if phase == "night":
        roles = r["roles"]
        living = set(r["alive"])
        dead = set()
        for k, t in r["seerVotes"].items():
            if k in living and t in living:
                r["visions"].setdefault(k, []).append(dict(kind="seer", target=t, wolf=roles[t] == "wolf", day=r["day"]))
                if roles[t] == "fox":
                    dead.add(t)
        guards = {t for k, t in r["wolfGuardVotes"].items() if k in living and t in living}
        attacks = [t for k, t in r["votes"].items() if k in living and t in living and roles[k] in WOLF_ROLES and roles[t] not in WOLF_ROLES]
        if attacks and not safe_night(r):
            count = {t: attacks.count(t) for t in set(attacks)}
            t = rng.choice(sorted(t for t, n in count.items() if n == max(count.values())))
            if t not in guards and roles[t] != "fox":
                dead.add(t)
        r["alive"] = [k for k in r["alive"] if k not in dead]
        r["lastNote"] = dict(kind="night" if dead else "safe", targets=[k for k in r["players"] if k in dead],
                             bread=any(roles[k] == "baker" for k in r["alive"]))
        reset_choices(r)
        result = winner(r)
        if result:
            return result
        r["wolfPhase"] = "day"
        advance(r, rules.get("wolfDaySeconds", 120))
        return None
    if phase == "day":
        reset_choices(r)
        r.update(wolfPhase="vote", wolfVoteRound=0, wolfCandidates=[])
        advance(r, rules.get("wolfVoteSeconds", 30))
        return None
    if phase == "vote":
        votes = {k: t for k, t in r["votes"].items() if k in r["alive"] and t in targets(r, k)}
        counts = {t: list(votes.values()).count(t) for t in set(votes.values())}
        tops = sorted(t for t, n in counts.items() if n == max(counts.values()))
        executed = tops[0] if len(tops) == 1 else None
        r["wolfVoteHistory"].append(dict(day=r["day"], round=r["wolfVoteRound"], votes=votes, executed=executed))
        reset_choices(r)
        if len(tops) > 1 and r["wolfVoteRound"] == 0:
            r.update(wolfVoteRound=1, wolfCandidates=tops, lastNote={"kind": "revote", "targets": tops})
            advance(r, rules.get("wolfVoteSeconds", 30))
            return None
        r["wolfLastExecuted"] = executed
        if executed:
            r["alive"].remove(executed)
            for k in r["alive"]:
                if r["roles"][k] == "medium":
                    r["visions"].setdefault(k, []).append(dict(kind="medium", target=executed, wolf=r["roles"][executed] in WOLF_ROLES, day=r["day"]))
        r["lastNote"] = dict(kind="vote" if executed else "tie", targets=[executed] if executed else [])
        result = winner(r, executed)
        if result:
            return result
        if r["day"] >= 30:
            return "draw"
        r["wolfPhase"] = "execution"
        advance(r, 8)
        return None
    raise ValueError("不明な人狼フェーズです。")


def forfeit(r, k):
    r["forfeit"].append(k)
    r["alive"].remove(k)
    for key in ("votes", "seerVotes", "wolfGuardVotes"):
        r[key] = {p: t for p, t in r[key].items() if p in r["alive"] and t in r["alive"]}
    return winner(r)


def action(r, k, a, d, require):
    """No clock/settlement here; server validates round and step before this call."""
    require(k in r["alive"], "脱落者は能力を使用できません。")
    phase = r["wolfPhase"]
    if a == "room_wolf_ready":
        require(phase == "reveal" or (phase == "night" and night_kind(r, k) == "meet"), "現在は確認操作を行えません。")
        require(k not in r["wolfReady"], "確認済みです。")
        r["wolfReady"].append(k)
        return
    kind = night_kind(r, k) if phase == "night" else "vote" if phase == "vote" else None
    expected = {"attack": "room_wolf_attack", "see": "room_wolf_see", "guard": "room_wolf_guard", "vote": "room_wolf_vote"}.get(kind)
    require(expected is not None and a == expected, "今のフェーズではその操作はできません。")
    target = d.get("target")
    require(isinstance(target, str) and target in targets(r, k), "選択できる相手ではありません。")
    field = {"attack": "votes", "see": "seerVotes", "guard": "wolfGuardVotes", "vote": "votes"}[kind]
    require(k not in r[field], "すでに行動を確定しました。")
    r[field][k] = target


def chat_field(r, k, channel, require):
    if channel == "ghost":
        require(k not in r["alive"], "幽霊チャットは脱落者のみ利用できます。")
        return "wolfGhostChat"
    if channel == "wolves":
        require(k in r["alive"] and r["roles"][k] in WOLF_ROLES and r["wolfPhase"] == "night", "夜の人狼のみ利用できます。")
        return "wolfPrivateChat"
    require(channel == "public" and k in r["alive"] and r["wolfPhase"] == "day", "村の会話は昼の生存者のみ利用できます。")
    return "wolfChat"


def view(r, k):
    role = r["roles"][k]
    live = k in r["alive"]
    kind = night_kind(r, k) if r["wolfPhase"] == "night" else "vote" if r["wolfPhase"] == "vote" else "ready" if r["wolfPhase"] == "reveal" else None
    field = {"attack": "votes", "see": "seerVotes", "guard": "wolfGuardVotes", "vote": "votes", "meet": "wolfReady", "ready": "wolfReady"}.get(kind)
    return dict(wolfVersion=2, role=role, alive=r["alive"], wolfPhase=r["wolfPhase"], day=r["day"],
                lastNote=r["lastNote"], wolfChat=r["wolfChat"],
                wolfPrivateChat=r["wolfPrivateChat"] if role in WOLF_ROLES else [],
                wolfGhostChat=r["wolfGhostChat"] if not live else [],
                wolfVoteHistory=r["wolfVoteHistory"], wolfVoteRound=r["wolfVoteRound"],
                wolfCandidates=r["wolfCandidates"], wolfAction=kind if live else None,
                wolfTargets=targets(r, k), voted=bool(field and k in r[field]),
                visions=r["visions"].get(k, []),
                wolfTeam=[p for p, v in r["roles"].items() if v in WOLF_ROLES] if role in WOLF_ROLES | {"fanatic"} else [],
                wolfCanChat=live and r["wolfPhase"] == "day",
                wolfCanPrivate=live and role in WOLF_ROLES and r["wolfPhase"] == "night")
