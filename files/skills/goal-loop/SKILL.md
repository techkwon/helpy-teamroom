---
name: goal-loop
description: 목표를 상태 파일에 고정하고 충족 증거가 쌓일 때까지 라운드로 반복하는 장기 목표 모드. 여러 세션에 걸친 작업, 끝이 불명확한 큰 일, "목표 정해서 끝까지", "될 때까지", "이어서 계속", "/goal" 요청에 사용한다. 단발 질문·짧은 수정에는 쓰지 않는다.
---

# goal-loop — 헬피 장기 목표 모드

버전 1.1 · 상태 파일 `.helpy/goal.json` · 도구 `scripts/goal.py`

## 0. 무엇이 다른가

일반 대화는 "지금 답"을 만든다. goal 모드는 **목표·성공기준·증거·예산**을 파일에 고정하고, 세션이 끊겨도 같은 지점에서 이어간다.

핵심 원칙 3개
1. **기준 없는 목표는 시작하지 않는다.** "잘 만들기"는 기준이 아니다.
2. **증거 없는 충족은 인정하지 않는다.** `check`는 `--evidence` 필수.
3. **예산을 넘기면 멈춘다.** 라운드·시간 상한, 초과 시 `blocked`로 종료.

## 1. 시작 판단

| 입력 | 행동 |
|---|---|
| `/goal` 인자 없음 | 상태 읽고 이어서 진행 (`status` → 다음 행동) |
| `/goal done\|pause\|resume\|clear\|status` | 해당 명령 실행 |
| `/goal <새 목표>` | 기준 3~5개 설계 → `init` → 1라운드 시작 |
| 목표가 1~2스텝 | goal 모드 거부. 그냥 실행 |

## 2. 기준 설계 (가장 중요)

기준은 **검증 가능한 문장**이어야 한다. 각 기준에 증거원을 미리 정한다.

| 나쁜 기준 | 좋은 기준 |
|---|---|
| "코드가 좋아진다" | "`bun test` 전체 통과 (출력 인용)" |
| "문서 정리" | "README 3개 절차가 실제 명령과 일치 (실행 확인)" |
| "성능 개선" | "벤치 1000건 p95 ≤ 200ms (측정 로그)" |

기준 1~6개. **3~5개 권장**. 2개 이하인 목표는 goal 모드가 아니라 일반 실행이 낫다(거부).
6개 이상이면 목표를 쪼갠다(별도 goal).
기준을 **도중에 바꾸는 것은 금지**. `init` 시점에 목표+기준이 해시로 봉인되고, 파일을 직접 고치면 다음 `round`가 exit 2로 중단한다. 틀렸으면 `clear`(아카이브) 후 새 goal로 시작하고, 이전 기준과 새 기준을 나란히 보고한다.

## 3. 루프 (1라운드 = 1사이클)

```
goal.py round                     # 예산 확인 + 목표 봉인 확인 + 라운드 증가
  ↓
계획 1단계 실행 (필요하면 /team 라우팅)
  ↓
검증 실행 (테스트/실행/확인) → 증거 확보 (실행 명령 + 출력 인용, 최소 10자)
  ↓
goal.py check --id cN --evidence "..."   # 증거 있을 때만
goal.py next --text "다음 행동"
  ↓
기준 전부 충족? → goal.py done
예산 소진?      → 즉시 중단, blocked 보고
```

상태 가드: `paused`/`blocked`/`done` 에서는 `round`·`check`·`next`·`plan`·`step`이 거부된다. 이어가려면 `resume`(blocked는 `resume --extend N`). `done`은 `uncheck`로만 다시 연다.

규칙
- 라운드마다 **상태를 갱신**한다. 갱신 없는 반복은 같은 일의 재실행이다.
- 한 라운드에 기준 1개를 닫는 것을 목표로 한다(여러 개 동시 진행 시 증거가 흐려짐).
- 병렬화가 이득이면 라운드 안에서 `/team`을 호출한다. 팀 결과도 **증거**로만 인정한다.
- 사용자가 "멈춰"라고 하면 즉시 `pause`.

## 4. 종료 조건

| 상태 | 조건 | 출력 |
|---|---|---|
| `done` | 모든 기준 `verified` | 기준별 증거 + 변경 요약 |
| `blocked` | 라운드/시간 예산 초과 | 남은 기준, 마지막 시도, 막힌 이유 |
| `paused` | 사용자 중단 | 재개 명령 1줄 |
| 실패 | 검증을 실행할 수 없음 | `미검증`으로 남기고 blocked |

정체(3회 연속 새 사실 0)면 `goal.py block --reason "..."`으로 기록하고 멈춘다. 추측으로 계속 돌지 않는다.
**완료 보고는 증거 인용 없이는 쓰지 않는다.** 실행 못 한 검증은 "미검증(사유)"으로 적는다.

## 5. 도구 명령

```bash
python3 skills/goal-loop/scripts/goal.py init --dir . --objective "..." --criteria "a;b;c" --rounds 10 --minutes 45
python3 skills/goal-loop/scripts/goal.py status --dir . [--json]
python3 skills/goal-loop/scripts/goal.py round --dir .            # 예산 초과 시 exit 2
python3 skills/goal-loop/scripts/goal.py check --dir . --id c1 --evidence "..."
python3 skills/goal-loop/scripts/goal.py next  --dir . --text "..."
python3 skills/goal-loop/scripts/goal.py plan  --dir . --text "..."
python3 skills/goal-loop/scripts/goal.py step  --dir . --id 1 --status done
python3 skills/goal-loop/scripts/goal.py block --dir . --reason "막힌 이유"
python3 skills/goal-loop/scripts/goal.py resume --dir . [--extend 3]   # blocked 해제는 --extend 필수
python3 skills/goal-loop/scripts/goal.py done|pause|clear --dir .      # clear = 아카이브(삭제 아님)
```

종료코드: 0 정상, 1 사용/검증 오류, **2 = 예산·상태·조건 미충족**. 2가 나오면 반복하지 말고 보고한다.

## 6. 안티패턴

| 안티패턴 | 증상 | 교정 |
|---|---|---|
| 목표 드리프트 | 라운드마다 목표가 달라짐 | status의 objective를 매 라운드 재확인 |
| 기준 완화 | 어려우니 기준을 낮춤 | 기준 수정 금지. clear 후 재시작 |
| 증거 날조 | 실행 없이 check | `--evidence`에 실행 출력 인용 강제 |
| 무한 루프 | 같은 실패 반복 | 라운드 상한 + 3회 연속 진전 없으면 `block` |
| 예산 리셋 | clear 후 재init으로 상한 초기화 | clear는 아카이브 + 사용자 요청 있을 때만 |
| 목표 변조 | goal.json 직접 수정 | 봉인 해시 불일치 시 exit 2 |
| 증거 흉내 | "통과" 한 단어 | 10자 미만 거부, 명령·출력 인용 요구 |
| 상태 미갱신 | 세션 끊기면 처음부터 | 매 라운드 `next` 기록 |
| 소작업에 남용 | 목표 1개=1줄 수정 | §1 표에 따라 즉시 거부 |

## 7. 보고 형식

```
[goal] 로그인 리팩터 · 라운드 3/10 · 기준 2/3
c1 테스트 통과        ✓ bun test 12/12
c2 문서 갱신          ✓ README 3절차 실행 확인
c3 세션 만료 처리     ✗ 미착수
다음: 만료 경로에 테스트 추가
예산: 12분/45분 · 남은 라운드 7
```

## 8. 자가검증

```bash
python3 skills/goal-loop/scripts/goal.py init --dir /tmp/g --objective t --criteria "a;b" --rounds 1
python3 skills/goal-loop/scripts/goal.py round --dir /tmp/g   # 0
python3 skills/goal-loop/scripts/goal.py round --dir /tmp/g   # 2 → 정상 동작
```
