# 참고 자료 (2026-12-07 접근)

이 문서는 **패턴 요약**이며, 아래 프로젝트의 코드·문서를 복사하지 않았다.
인용은 1문장 이하의 번역/요약이고 출처를 밝힌다.

## 라이선스 요약

| 프로젝트 | 저장소 | 라이선스 | 이 문서에서 가져온 것 |
|---|---|---|---|
| OpenAI Swarm | https://github.com/openai/swarm | MIT | handoff 개념 |
| OpenAI Agents SDK | https://github.com/openai/openai-agents-python | MIT | agents-as-tools, handoff |
| Microsoft AutoGen | https://github.com/microsoft/autogen | **CC BY 4.0** (저장소 루트 기준) | 팀 프리셋(RoundRobin·Selector·Swarm) |
| Microsoft Magentic-One | https://github.com/microsoft/autogen (문서) | **CC BY 4.0** | task ledger·progress ledger |
| CrewAI | https://github.com/crewAIInc/crewAI | MIT | Crews/Flows, sequential·hierarchical |
| LangGraph | https://github.com/langchain-ai/langgraph | MIT | 상태 그래프·내구성 |
| Google ADK (Python) | https://github.com/google/adk-python | Apache-2.0 | Workflow fan-out/fan-in, Task API |
| mcp-agent | https://github.com/lastmile-ai/mcp-agent | Apache-2.0 | router·orchestrator-workers·evaluator-optimizer·map-reduce |
| Anthropic, Building Effective Agents | https://www.anthropic.com/engineering/building-effective-agents | © Anthropic (요약·링크만) | 패턴 분류 |
| Anthropic 다중 에이전트 연구 시스템 | https://www.anthropic.com/engineering/multi-agent-research-system | © Anthropic (요약·링크만) | 오케스트레이터-워커, 비용 추정 |

## 무엇을 반영했나

- Swarm/Agents SDK → T5 handoff, T4 router. handoff 시 시스템 프롬프트만 교체되고 히스토리는 유지된다는 점.
- AutoGen → T6(라운드로빈/선택자), T9(magentic). 원문 경고 "단순 작업은 단일 에이전트로 시작"을 게이트로 채택.
- Magentic-One → T9 원장(사실/가정/미확인), 재계획.
- CrewAI → T2/T3 구분, T1 pipeline, "자율성이 필요 없는 곳엔 결정적 흐름".
- LangGraph → T1/T3 상태 전달, 중단 후 재개 가능한 보고.
- ADK 2.0 → T2 fan-out/fan-in, T3 계층, 재시도 1회 상한.
- mcp-agent → T4, T8, T10.
- Anthropic 연구 → 게이트, 비용 추정(약 4배/10배), "대부분의 코딩 작업은 다중 에이전트 부적합".
- 커뮤니티 실무 정리 → 권한 축소, 쓰기 영역 분리, 소유권 락.

## 라이선스 주의

- AutoGen 저장소 루트는 CC BY 4.0이다. 패키지별 라이선스는 다를 수 있으므로 코드를 실제로 차용할 때는 해당 패키지의 LICENSE를 다시 확인한다.
- CC BY 4.0은 **출처 표시**를 요구한다. 이 문서는 프로젝트명·URL·라이선스를 표기하고, 인용은 1문장 이하 번역으로 제한했다.
- MIT/Apache-2.0 프로젝트는 코드를 복사할 경우 저작권 고지와 라이선스 사본 첨부가 필요하다. 현재 이 문서에는 코드 복사가 없다.

## NOTICE

- 이 스킬/스크립트는 **독립 작성물**이며 위 프로젝트들의 코드를 포함하지 않는다.
- 위 프로젝트 이름은 설명 목적으로만 사용했고, 상표권자와 제휴 관계가 없다.
- 라이선스 원문은 각 저장소의 `LICENSE` 파일을 따르며, 이 문서는 그 내용을 재배포하지 않는다.
- 인용 문장이 필요한 경우 원문과 출처를 함께 표기한다.
