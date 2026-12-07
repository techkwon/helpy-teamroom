---
description: 장기 목표 모드. 목표·성공기준·증거·예산을 .helpy/goal.json에 고정하고 끝까지 반복 실행
---

goal-loop 스킬을 로드하고 실행해라. 인자: $ARGUMENTS

분기 규칙(질문하지 말고 판단):
1. 인자가 비었거나 `status` → `goal.py status --dir .` 실행 후 다음 행동 1개를 즉시 수행.
2. `done|pause|resume|clear` → 해당 명령 실행. `done`이 exit 2면 미충족 목록을 보고.
3. `resume` → 상태 출력 후 계속. blocked면 `resume --extend N`(확장 라운드) 필요.
4. 그 외 = 새 목표:
   a. 성공 기준 3~5개를 "검증 가능한 문장 + 증거원"으로 설계하고 한 줄씩 제시.
   b. `goal.py init --dir . --objective "..." --criteria "a;b;c"` 실행.
   c. 곧바로 1라운드 시작: `round` → 계획 1단계 실행 → 검증 → `check --id cN --evidence "..."` → `next`.
   d. 기준 전부 충족 시 `done`, 예산 초과(exit 2) 시 즉시 중단하고 blocked 보고.
   e. 3회 연속 진전 없음 → `block --reason` 기록 후 선택지 2개 제시.

불변 규칙:
- 기준은 시작 후 수정 금지. 틀렸으면 clear 후 재시작하고 보고.
- 증거 없는 `check` 금지. 증거는 실행 명령+출력 인용 10자 이상. 실행 못 한 검증은 "미검증(사유)".
- paused/blocked/done 에서는 상태 변경 명령 금지. done은 uncheck로만 재개.
- 매 라운드 `next`를 갱신. 갱신 없는 반복 금지.
- 병렬 이득이 있으면 라운드 안에서 /team을 호출하되, 팀 결과도 증거일 때만 인정.
- 3회 연속 진전 없음(새 사실 0) → blocked로 멈추고 선택지 2개 제시.
- 완료 보고에는 기준별 증거 인용 필수.
