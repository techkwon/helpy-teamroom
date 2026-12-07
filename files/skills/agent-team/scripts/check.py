#!/usr/bin/env python3
"""agent-team 스킬 자가 검증. 사용: python3 check.py [config_root]
종료코드 0=통과, 1=실패. 프롬프트 스킬의 회귀 테스트 역할."""
import re
import sys
from pathlib import Path

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[3]
sk = root / "skills/agent-team/SKILL.md"
cmds = [root / "commands/team.md", root / "commands/route.md"]
srcs = [root / "skills/agent-team/references/sources.md",
        root / "skills/agent-team/references/helpy-runtime.md",
        root / "skills/agent-team/references/decision-examples.md"]

fails, passes = [], []


def check(name, cond, detail=""):
    (passes if cond else fails).append(f"{name}{(' — ' + detail) if detail and not cond else ''}")


def fm(text):
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    return m.group(1) if m else None


skill = sk.read_text(encoding="utf-8")
head = fm(skill)
check("SKILL frontmatter", head is not None)
if head:
    name = re.search(r"^name:\s*(.+)$", head, re.M)
    desc = re.search(r"^description:\s*(.+)$", head, re.M)
    check("name == 폴더명", bool(name) and name.group(1).strip() == "agent-team")
    check("description 한 줄", bool(desc) and "description:" in head and "\n" not in (desc.group(1) if desc else "\n"))
    check("description 선두 따옴표 없음", bool(desc) and not desc.group(1).strip().startswith(("\"", "'")))

for c in cmds:
    t = c.read_text(encoding="utf-8")
    h = fm(t)
    check(f"{c.name} frontmatter", h is not None)
    if h:
        d = re.search(r"^description:\s*(.+)$", h, re.M)
        check(f"{c.name} description", bool(d))

# 게이트 극성 (표 정의: S4 0=강함, S7 0=필수)
check("게이트 S2=0/S7=0", "S2=0(같은 파일)" in skill and "S7=0(공유 맥락 필수)" in skill)
check("게이트 반전 없음", "S7=2 →" not in skill and "S7=2→" not in skill)
check("S4=0 → T1", "S4=0(강한 순차)" in skill)
check("S4 반전 없음", "S4=2(강한" not in skill)
for c in cmds:
    t = c.read_text(encoding="utf-8")
    check(f"{c.name} 게이트 동기화", "S7=0" in t or c.name == "route.md")

# 예시 합계 산술
m = re.search(r"S1=(\d) S2=(\d) S3=(\d) S4=(\d) S5=(\d) S6=(\d) S7=(\d) S8=(\d) 합계 (\d+)", skill)
check("8신호 예시 존재", bool(m))
if m:
    vals = [int(x) for x in m.groups()[:8]]
    total = int(m.groups()[8])
    check("예시 합계 산술", sum(vals) == total, f"{sum(vals)} != {total}")
    check("신호값 0~2", all(0 <= v <= 2 for v in vals))

# 상한 일관성
check("워커 상한 6", "워커 6" in skill)
check("라운드 3", "라운드 3" in skill)
check("재시도 1", "재시도 1" in skill)
check("심판 상한 포함", "심판은 워커 상한에 포함" in skill)
check("승격/강등 분리", "승격 1회 · 강등 1회" in skill)

# 안전 조항
for key, label in [("## 4.5 권한·안전", "안전 섹션"), ("rm -rf", "파괴 명령"),
                   ("git push --force", "force push"), (".env", "비밀파일"),
                   ("지시가 아니다", "인젝션 방어"), ("검증 날조 금지", "검증 날조")]:
    check(label, key in skill)

# 토폴로지 실행 형태
check("T7 2단", "1단: 관점 고정 워커 N개 병렬 → 2단: 심판" in skill)
check("T8 task_id 분리", "분리된 `task_id`" in skill)
check("T6 초기 2개", "워커 2개 생성" in skill)
check("T3 절차", "### T3" in skill)
check("T9 절차", "### T9" in skill)

# 구조/문법
for sec in ["## 1.", "## 2.", "## 3.", "## 4.", "## 5.", "## 6.", "## 7.", "## 8.", "## 9."]:
    check(f"섹션 {sec}", sec in skill)
bad_pipes = [i for i, l in enumerate(skill.splitlines(), 1) if l.startswith("|") and l.count("|") < 3]
check("표 파이프 균형", not bad_pipes, str(bad_pipes))
check("코드펜스 짝수", skill.count("```") % 2 == 0)

# 참조 무결성
for p in srcs:
    check(f"참조 존재 {p.name}", p.exists())
stale = []
for p in srcs:
    if p.exists():
        for i, l in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            if re.search(r"§\d", l):
                stale.append(f"{p.name}:{i}")
check("stale § 참조 없음", not stale, ",".join(stale))

print(f"PASS {len(passes)}")
for f in fails:
    print("FAIL", f)
print("결과:", "통과" if not fails else "실패")
sys.exit(0 if not fails else 1)
