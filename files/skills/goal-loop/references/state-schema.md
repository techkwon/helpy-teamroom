# goal.json 스키마

```json
{
  "version": 1,
  "objective": "한 문장 목표",
  "criteria": [
    {"id": "c1", "text": "검증 가능한 기준", "verified": false, "evidence": ""}
  ],
  "constraints": [],
  "plan": [{"id": 1, "text": "단계", "status": "pending|doing|done|blocked"}],
  "next": "다음 행동 1개",
  "status": "active|paused|done|blocked",
  "budget": {"rounds": 0, "maxRounds": 10, "maxMinutes": 45},
  "createdAt": "ISO8601",
  "updatedAt": "ISO8601",
  "log": [{"t": "ISO8601", "round": 0, "event": "…", "evidence": "…"}]
}
```

## 불변식

- `status=done`은 모든 `criteria[].verified=true`일 때만 가능.
- `check`는 `evidence`가 비면 거부.
- `round`는 `rounds >= maxRounds` 또는 경과 ≥ `maxMinutes`면 exit 2 + `blocked`.
- `log`는 최근 200개만 유지.
- 파일 위치는 항상 `<작업 디렉터리>/.helpy/goal.json` (프로젝트별 1개).

## 왜 파일인가

- 세션이 끊겨도 재개 가능 (컨텍스트 밖 기억).
- 사용자가 직접 열어 검증 가능 (블랙박스 금지).
- 스크립트가 강제하므로 모델이 "완료"를 날조하기 어렵다.
