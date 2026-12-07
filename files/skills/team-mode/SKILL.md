---
name: team-mode
description: 팀 모드를 켜고 끄는 프로젝트별 스위치. 켜면 사소하지 않은 작업을 요청 없이도 agent-team으로 자동 라우팅하고, 끄면 명시 요청 시에만 팀을 쓴다. "팀 모드 켜", "팀 모드 꺼", "자동 팀", "팀 온오프", "/team on|off|status" 요청에 사용한다.
---

# team-mode — 팀 모드 온오프

상태 파일: `<프로젝트>/.helpy/team.json` (프로젝트별 1개, 다른 프로젝트와 분리)

```json
{"version":1,"enabled":true,"since":"ISO","budget":{"workers":6,"rounds":3},
 "note":"","updatedAt":"ISO"}
```

## 1. 동작 규칙

| 모드 | 요청 | 행동 |
|---|---|---|
| on | 사소하지 않은 작업 | **요청 없이** agent-team 라우팅 (T0 판정이면 혼자) |
| on | 단발 질문·1파일 수정 | T0. 팀 만들지 않음 |
| off | 아무 작업 | 팀 쓰지 않음. 단 `/team` 명시 호출은 예외 |
| 파일 없음 | 아무 작업 | off 로 간주 |

- 모드는 **판정 근거**다. 런타임이 강제하는 잠금이 아니다. 그래서 on이어도 T0 게이트가 항상 먼저다.
- 모드 예산(`workers`, `rounds`)이 있으면 agent-team 기본 상한을 덮어쓴다.
- 잘못 켜져 사고가 날 것 같으면 즉시 `off`. 진행 중 라운드는 현재 것만 마치고 멈춘다.

## 2. 명령

```bash
python3 skills/team-mode/scripts/team_mode.py status --dir . [--json]
python3 skills/team-mode/scripts/team_mode.py on     --dir . [--workers 4] [--rounds 2] [--note "이번 스프린트만"]
python3 skills/team-mode/scripts/team_mode.py off    --dir .
python3 skills/team-mode/scripts/team_mode.py toggle --dir .
python3 skills/team-mode/scripts/team_mode.py reset  --dir . --force   # 손상 복구
```

종료코드: 0 정상, 1 오류. `status`는 off여도 0.

## 3. 확인·복구

- 켠 직후 `status`로 `enabled:true`와 예산을 확인한다.
- 동작이 이상하면 `status --json` → `enabled` 값 확인. 파일이 손상이면 `reset --force`(off로 초기화).
- 세션을 새로 열어도 유지된다(파일 기반). 프로젝트를 옮기면 그 프로젝트 기본값은 off다.

## 4. 안티패턴

| 안티패턴 | 결과 | 교정 |
|---|---|---|
| on 방치 | 사소한 작업까지 팀 비용 | 주제 끝나면 off |
| 예산 없이 on | 워커 6·라운드 3 기본값으로 폭주 | `--workers 3 --rounds 2` |
| 모드를 권한으로 착각 | T0 게이트 무시 | 게이트가 항상 우선 |
| 프로젝트 간 공유 기대 | 다른 폴더는 off | 폴더별로 on |
