#!/usr/bin/env python3
"""팀 모드 온/오프. 상태: <dir>/.helpy/team.json — 프로젝트별 1개.

사용:
  team_mode.py on      --dir . [--workers 6] [--rounds 3] [--note "..." ]
  team_mode.py off     --dir .
  team_mode.py toggle  --dir .
  team_mode.py status  --dir . [--json] [--quiet]
  team_mode.py reset   --dir . --force     # 손상 파일 복구

종료코드: 0 정상, 1 오류. status 는 모드 off 여도 0 (스크립트 분기 편의).
"""
import argparse
import json
import os
import sys
import tempfile
import time
from pathlib import Path

STATE = Path(".helpy") / "team.json"
DEFAULTS = {"workers": 6, "rounds": 3}


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.print_usage(sys.stderr)
        print(f"인자 오류: {message}", file=sys.stderr)
        sys.exit(1)


def sp(d):
    return Path(d).resolve() / STATE


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%S")


def save(p, st):
    p.parent.mkdir(parents=True, exist_ok=True)
    st["updatedAt"] = now()
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".team-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(st, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, p)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def fresh(enabled):
    return {
        "version": 1,
        "enabled": enabled,
        "since": now(),
        "budget": dict(DEFAULTS),
        "note": "",
        "updatedAt": now(),
    }


def load(p, force=False):
    if not p.exists():
        return None
    if p.is_symlink():
        print("team.json 이 심링크다. 안전상 거부한다.", file=sys.stderr)
        sys.exit(1)
    try:
        st = json.loads(p.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as e:
        if force:
            print(f"손상 파일 재생성: {e}", file=sys.stderr)
            return None
        print(f"team.json 손상({e}). `reset --force` 로 복구하라.", file=sys.stderr)
        sys.exit(1)
    if st.get("version") != 1 or not isinstance(st.get("enabled"), bool):
        if force:
            return None
        print("team.json 형식 오류. `reset --force` 로 복구하라.", file=sys.stderr)
        sys.exit(1)
    st.setdefault("budget", dict(DEFAULTS))
    st.setdefault("note", "")
    return st


def show(st, quiet=False):
    if st is None:
        if not quiet:
            print("팀 모드: off (설정 없음)")
        return "off"
    b = st.get("budget", DEFAULTS)
    if not quiet:
        print(
            f"팀 모드: {'on' if st['enabled'] else 'off'} · {st.get('since','')} · "
            f"워커 {b.get('workers',6)} · 라운드 {b.get('rounds',3)}"
            + (f" · 메모 {st['note']}" if st.get("note") else "")
        )
    return "on" if st["enabled"] else "off"


def main():
    ap = Parser()
    ap.add_argument("cmd", choices=["on", "off", "toggle", "status", "reset"])
    ap.add_argument("--dir", default=".")
    ap.add_argument("--workers", type=int)
    ap.add_argument("--rounds", type=int)
    ap.add_argument("--note")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--quiet", action="store_true")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    p = sp(a.dir)

    if a.cmd == "status":
        st = load(p)
        if a.json:
            print(json.dumps(st if st else {"enabled": False, "exists": False},
                             ensure_ascii=False, indent=2))
        else:
            show(st)
        return 0

    if a.cmd == "reset":
        if not a.force:
            print("reset 은 --force 가 필요하다.", file=sys.stderr)
            return 1
        st = load(p, force=True) or fresh(False)
        st["enabled"] = False
        save(p, st)
        print("team.json 재생성 (off)")
        return 0

    st = load(p, force=a.force) or fresh(False)

    if a.cmd == "on":
        if a.workers is not None:
            if not (1 <= a.workers <= 6):
                print("--workers 는 1~6.", file=sys.stderr)
                return 1
            st["budget"]["workers"] = a.workers
        if a.rounds is not None:
            if not (1 <= a.rounds <= 10):
                print("--rounds 는 1~10.", file=sys.stderr)
                return 1
            st["budget"]["rounds"] = a.rounds
        if a.note:
            st["note"] = a.note.strip()[:200]
        if not st["enabled"]:
            st["since"] = now()
        st["enabled"] = True

    elif a.cmd == "off":
        st["enabled"] = False

    elif a.cmd == "toggle":
        st["enabled"] = not st["enabled"]
        if st["enabled"]:
            st["since"] = now()

    save(p, st)
    print(f"팀 모드: {'on' if st['enabled'] else 'off'}  ({p})")
    if st["enabled"]:
        b = st["budget"]
        print(f"예산: 워커 {b['workers']} · 라운드 {b['rounds']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
