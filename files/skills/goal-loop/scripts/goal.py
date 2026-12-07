#!/usr/bin/env python3
"""goal 상태 관리 (v1.1). 의존성 없음. 상태: <dir>/.helpy/goal.json

불변식
  - 목표·기준은 init 시점에 봉인(objectiveSeal). 변경 감지 시 중단.
  - done 은 모든 기준의 verified=True + evidence 비어있지 않음 일 때만.
  - round 는 예산(라운드/시간) 초과 시 exit 2 + blocked.
  - paused/blocked 상태에서는 상태 변경 명령 거부(resume 예외).
  - clear 는 삭제가 아니라 아카이브(.helpy/archive/).

종료코드: 0 정상, 1 사용/검증 오류, 2 예산·조건 미충족
"""
import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
from pathlib import Path

STATE = Path(".helpy") / "goal.json"
ARCHIVE = Path(".helpy") / "archive"
MAX_EVIDENCE = 2000
MIN_EVIDENCE = 10


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%S")


def die(msg, code=1):
    print(msg, file=sys.stderr)
    sys.exit(code)


def seal(obj):
    return hashlib.sha256(obj.encode("utf-8")).hexdigest()[:16]


def state_path(d):
    return (Path(d).resolve() / STATE)


def load(d):
    p = state_path(d)
    if not p.exists():
        die("목표 없음. `goal.py init`으로 시작하라.")
    if p.is_symlink():
        die("goal.json 이 심링크다. 안전상 거부한다.")
    try:
        g = json.loads(p.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        die(f"goal.json 손상: {e}. archive 백업을 확인하라.")
    except OSError as e:
        die(f"goal.json 읽기 실패: {e}")
    validate(g)
    return p, g


def validate(g):
    req = ["version", "objective", "objectiveSeal", "criteria", "plan", "next", "status", "budget", "createdAt"]
    missing = [k for k in req if k not in g]
    if missing:
        die(f"스키마 오류: 필수 키 없음 {missing}")
    if g["version"] != 1:
        die(f"지원하지 않는 version: {g['version']}")
    if not isinstance(g["criteria"], list) or not g["criteria"]:
        die("스키마 오류: criteria 비었음")
    ids = [c.get("id") for c in g["criteria"]]
    if len(ids) != len(set(ids)):
        die("스키마 오류: 기준 id 중복")
    for c in g["criteria"]:
        if not {"id", "text", "verified", "evidence"} <= set(c):
            die(f"스키마 오류: 기준 {c.get('id')} 필드 누락")
        if c["verified"] and not str(c.get("evidence", "")).strip():
            die(f"스키마 오류: 기준 {c['id']} 가 증거 없이 검증됨")
    b = g["budget"]
    if not isinstance(b.get("rounds"), int) or not isinstance(b.get("maxRounds"), int) or not isinstance(b.get("maxMinutes"), int):
        die("스키마 오류: budget 은 정수여야 한다")
    if g["status"] not in ("active", "paused", "done", "blocked"):
        die(f"스키마 오류: status={g['status']}")
    if g["objectiveSeal"] != seal(g["objective"]):
        die("목표가 봉인 이후 변경되었다. `clear` 후 새 goal로 시작하고 그 사실을 보고하라.", 2)


def save(p, g):
    g["updatedAt"] = now()
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".goal-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(g, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, p)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def log(g, event, evidence=""):
    g.setdefault("log", []).append(
        {"t": now(), "round": g["budget"]["rounds"], "event": event, "evidence": str(evidence)[:MAX_EVIDENCE]}
    )
    g["log"] = g["log"][-200:]


def elapsed(g):
    try:
        return int((time.time() - time.mktime(time.strptime(g["createdAt"], "%Y-%m-%dT%H:%M:%S"))) / 60)
    except Exception:
        return 0


def require_active(g, allow=()):
    if g["status"] not in ("active",) + allow:
        if g["status"] == "paused":
            die("일시정지 상태다. `resume` 후 진행하라.", 2)
        if g["status"] == "blocked":
            die("중단(blocked) 상태다. `resume --extend N` 또는 `clear` 하라.", 2)
        if g["status"] == "done":
            die("완료 상태다. 이어가려면 `uncheck --id` 로 다시 열어라.", 2)
        die(f"상태 {g['status']} 에서는 실행할 수 없다.", 2)


def summary(g):
    crit = g["criteria"]
    done = sum(1 for c in crit if c["verified"])
    b = g["budget"]
    lines = [
        f"[{g['status']}] {g['objective']}",
        f"기준 {done}/{len(crit)} · 라운드 {b['rounds']}/{b['maxRounds']} · 경과 {elapsed(g)}분/{b['maxMinutes']}분",
        f"다음: {g.get('next') or '(미정)'}",
        "기준:",
    ]
    for c in crit:
        mark = "x" if c["verified"] else " "
        ev = f"  ← {c['evidence']}" if c.get("evidence") else ""
        lines.append(f"  [{mark}] {c['id']} {c['text']}{ev}")
    plan = g.get("plan") or []
    if plan:
        lines.append("계획:")
        lines += [f"  [{p['status']}] {p['id']} {p['text']}" for p in plan]
    tail = g.get("log") or []
    if tail:
        lines.append("최근:")
        lines += [f"  {x['t']} r{x['round']} {x['event']} {x.get('evidence','')[:60]}" for x in tail[-3:]]
    return "\n".join(lines)


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.print_usage(sys.stderr)
        die(f"인자 오류: {message}", 1)


def main():
    ap = Parser()
    ap.add_argument("cmd")
    ap.add_argument("--dir", default=".")
    ap.add_argument("--objective")
    ap.add_argument("--criteria")
    ap.add_argument("--rounds", type=int, default=10)
    ap.add_argument("--minutes", type=int, default=45)
    ap.add_argument("--extend", type=int, default=0)
    ap.add_argument("--reason")
    ap.add_argument("--text")
    ap.add_argument("--id")
    ap.add_argument("--status", choices=["pending", "doing", "done", "blocked"])
    ap.add_argument("--evidence", default="")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    cmd = a.cmd

    if cmd == "init":
        obj = (a.objective or "").strip()
        raw = [x.strip() for x in (a.criteria or "").split(";") if x.strip()]
        if not obj:
            die("--objective 가 필요하다.")
        if not raw:
            die("--criteria 가 필요하다(최소 1개).")
        if len(raw) > 6:
            die("기준은 최대 6개. 목표를 쪼개라.")
        if a.rounds < 1 or a.minutes < 1:
            die("--rounds/--minutes 는 1 이상.")
        p = state_path(a.dir)
        if p.exists():
            die("이미 목표가 있다. 이어가려면 status, 새로 시작하려면 clear.")
        crit = [{"id": f"c{i}", "text": t, "verified": False, "evidence": ""} for i, t in enumerate(raw, 1)]
        g = {
            "version": 1,
            "objective": obj,
            "objectiveSeal": seal(obj),
            "criteria": crit,
            "constraints": [],
            "plan": [],
            "next": "",
            "status": "active",
            "budget": {"rounds": 0, "maxRounds": a.rounds, "maxMinutes": a.minutes},
            "createdAt": now(),
            "updatedAt": now(),
            "log": [],
        }
        log(g, "init", f"{len(crit)} criteria")
        save(p, g)
        print(f"목표 생성: {obj} (기준 {len(crit)}개, 라운드 {a.rounds}, {a.minutes}분)")
        if len(crit) < 3:
            print("주의: 기준이 3개 미만이다. 단발 작업이면 goal 모드를 쓰지 않는 편이 낫다.")
        return 0

    p, g = load(a.dir)

    if cmd == "status":
        print(json.dumps(g, ensure_ascii=False, indent=2) if a.json else summary(g))
        return 0

    if cmd == "round":
        require_active(g)
        b = g["budget"]
        if b["rounds"] >= b["maxRounds"]:
            log(g, "budget-exhausted", f"rounds {b['rounds']}")
            g["status"] = "blocked"
            save(p, g)
            die(f"중단: 라운드 예산 소진({b['rounds']}/{b['maxRounds']}). 남은 기준을 보고하라.", 2)
        if elapsed(g) >= b["maxMinutes"]:
            log(g, "budget-exhausted", f"minutes {elapsed(g)}")
            g["status"] = "blocked"
            save(p, g)
            die(f"중단: 시간 예산 소진({elapsed(g)}/{b['maxMinutes']}분).", 2)
        b["rounds"] += 1
        log(g, "round", a.text or "")
        save(p, g)
        print(f"라운드 {b['rounds']}/{b['maxRounds']}")
        return 0

    if cmd == "check":
        require_active(g)
        ev = (a.evidence or "").strip()
        if not a.id:
            die("--id 가 필요하다.")
        if len(ev) < MIN_EVIDENCE:
            die(f"증거가 너무 짧다(최소 {MIN_EVIDENCE}자). 실행한 명령과 출력 일부를 인용하라.")
        for c in g["criteria"]:
            if c["id"] == a.id:
                c["verified"] = True
                c["evidence"] = ev[:MAX_EVIDENCE]
                log(g, f"check {a.id}", ev)
                save(p, g)
                print(f"{a.id} 충족: {c['evidence']}")
                left = [x["id"] for x in g["criteria"] if not x["verified"]]
                print("모든 기준 충족. `done`으로 종료하라." if not left else f"남은 기준: {', '.join(left)}")
                return 0
        die(f"기준 {a.id} 없음")

    if cmd == "uncheck":
        if g["status"] == "blocked":
            die("blocked 에서는 해제할 수 없다. resume --extend 후 하라.", 2)
        for c in g["criteria"]:
            if c["id"] == a.id:
                c["verified"] = False
                c["evidence"] = ""
                if g["status"] == "done":
                    g["status"] = "active"
                    log(g, "reopen", "기준 해제로 완료 취소")
                log(g, f"uncheck {a.id}")
                save(p, g)
                print(f"{a.id} 해제")
                return 0
        die(f"기준 {a.id} 없음")

    if cmd == "next":
        require_active(g)
        if not (a.text or "").strip():
            die("--text 가 필요하다.")
        g["next"] = a.text.strip()[:300]
        log(g, "next", g["next"])
        save(p, g)
        print("다음:", g["next"])
        return 0

    if cmd == "plan":
        require_active(g)
        if not (a.text or "").strip():
            die("--text 가 필요하다.")
        nid = max([x["id"] for x in g.get("plan", [])], default=0) + 1
        g.setdefault("plan", []).append({"id": nid, "text": a.text.strip()[:300], "status": "pending"})
        log(g, "plan", a.text.strip()[:300])
        save(p, g)
        print(f"계획 {nid} 추가")
        return 0

    if cmd == "step":
        require_active(g)
        if not a.status:
            die("--status 가 필요하다(pending|doing|done|blocked).")
        for x in g.get("plan", []):
            if str(x["id"]) == str(a.id):
                x["status"] = a.status
                log(g, f"step {a.id}", a.status)
                save(p, g)
                print(f"{a.id} → {a.status}")
                return 0
        die(f"계획 {a.id} 없음")

    if cmd == "done":
        require_active(g)
        left = [c["id"] for c in g["criteria"] if not c["verified"] or not c["evidence"].strip()]
        if left:
            print(f"미충족 기준: {', '.join(left)} — 완료 불가.", file=sys.stderr)
            die("완료 불가", 2)
        g["status"] = "done"
        log(g, "done")
        save(p, g)
        print("목표 완료. 증거:")
        for c in g["criteria"]:
            print(f"  {c['id']} {c['text']} ← {c['evidence']}")
        return 0

    if cmd == "pause":
        require_active(g)
        g["status"] = "paused"
        log(g, "pause")
        save(p, g)
        print("일시정지. `resume`으로 재개.")
        return 0

    if cmd == "resume":
        if g["status"] == "active":
            print(summary(g))
            return 0
        if g["status"] == "done":
            die("완료된 목표다. 이어가려면 uncheck 로 다시 열어라.", 2)
        if g["status"] == "blocked":
            if a.extend < 1:
                die("blocked 해제에는 --extend N(추가 라운드) 이 필요하다. 이유와 함께 보고하라.", 2)
            g["budget"]["maxRounds"] += a.extend
        g["status"] = "active"
        log(g, "resume", f"extend={a.extend}" if a.extend else "")
        save(p, g)
        print(summary(g))
        return 0

    if cmd == "block":
        if not (a.reason or "").strip():
            die("--reason 이 필요하다(막힌 이유를 기록).")
        g["status"] = "blocked"
        log(g, "blocked", a.reason.strip())
        save(p, g)
        print("중단 기록:", a.reason.strip())
        return 0

    if cmd == "clear":
        dst = Path(a.dir).resolve() / ARCHIVE
        dst.mkdir(parents=True, exist_ok=True)
        target = dst / f"goal-{time.strftime('%Y%m%d-%H%M%S')}.json"
        shutil.move(str(p), str(target))
        print(f"아카이브: {target}")
        return 0

    die(f"알 수 없는 명령: {cmd}")


if __name__ == "__main__":
    sys.exit(main())
