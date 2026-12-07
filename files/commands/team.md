---
description: 팀 모드 온오프 + 작업 라우팅 실행. /team on|off|status|toggle, 또는 /team <작업>
---

team-mode 와 agent-team 스킬을 로드하고 실행해라. 인자: $ARGUMENTS

분기(질문하지 말고 판단):
1. 인자 없음 또는 `status` → `team_mode.py status --dir .` 출력. on이면 "작업을 주면 자동 라우팅", off면 사용법 1줄.
2. 첫 토큰이 `on` → `team_mode.py on --dir .` (+ 뒤에 온 `--workers N`/`--rounds N`/`--note` 전달).
3. `off` → `team_mode.py off --dir .`.
4. `toggle` → `team_mode.py toggle --dir .`.
5. `reset` → `team_mode.py reset --dir . --force`.
6. 그 외 = 작업:
   a. 모드 상태를 먼저 읽는다(`status --json`). off여도 `/team` 명시 호출이므로 이번 작업은 팀으로 수행.
   b. agent-team 규칙대로 S1~S8 채점 → 첫 줄 `라우팅: T# 이름 (…합계 …) · 모드 on|off`.
   c. 게이트(합계 ≤6, S2=0, S7=0)면 T0로 혼자 실행하고 이유 1줄.
   d. 아니면 조각 표 3~5줄 후 즉시 병렬 발사. 예산은 team.json 값 우선.
   e. 수집 → 모순 심판 → 검증 실행 → 보고(라우팅/결과/결론/미해결/다음).

불변:
- T0 게이트가 모드보다 우선한다.
- 증거 없는 완료 표기 금지.
- 모드 on 상태에서 작업이 끝나면 그대로 두되, 사용자가 끄면 즉시 off.
