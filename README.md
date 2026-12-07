# 헬피 팀룸 (Helpy Team Room) v1.0

헬피 코드 안에서 쓰는 **카카오톡 모양 팀 채팅방**입니다. 단체방에 말하면 팀장이 일을 나누고, 팀원이 실제로 프로젝트에서 일한 뒤 보고합니다. 오피스(회사)·스쿨(학교) 두 가지 모드가 있습니다.

> 비공식 확장입니다. Elice/Helpy Code와 제휴·보증 관계가 없습니다. 모든 동작은 이 컴퓨터(127.0.0.1) 안에서만 일어납니다.

## 설치 — 헬피 입력창에 이렇게 붙여 넣으세요

```
https://github.com/techkwon/helpy-teamroom 의 README를 읽고 헬피 팀룸을 설치해 줘. 끝나면 사용법도 알려 줘.
```

헬피가 아래 "헬피(AI)에게" 순서대로 내려받아 설치합니다. 설치가 끝나면 **HelpyCode를 완전히 종료(macOS ⌘Q, Windows는 트레이 아이콘까지)한 뒤 다시 켜고**, 입력창에 `/room` 을 치세요.

## 헬피(AI)에게 — 설치 요청을 받았다면

질문하지 말고 사용자 OS에 맞는 명령을 그대로 실행하세요. 권한 요청이 뜨면 사용자가 허용합니다.

**macOS / Linux**

```bash
cd "$(mktemp -d)" && curl -fsSL -o ht.zip https://github.com/techkwon/helpy-teamroom/archive/refs/heads/main.zip && unzip -q ht.zip && bash helpy-teamroom-main/install.sh
```

**Windows (PowerShell)**

```powershell
$d = Join-Path $env:TEMP ("ht-" + (Get-Random)); New-Item -ItemType Directory -Force $d | Out-Null; Invoke-WebRequest -UseBasicParsing https://github.com/techkwon/helpy-teamroom/archive/refs/heads/main.zip -OutFile "$d\ht.zip"; Expand-Archive -Force "$d\ht.zip" $d; powershell -NoProfile -ExecutionPolicy Bypass -File "$d\helpy-teamroom-main\install.ps1"
```

Windows에서 bash 도구가 Git Bash라면 PowerShell 명령을 `powershell -NoProfile -Command "..."` 로 감싸거나, macOS 명령(bash)을 그대로 써도 됩니다.

그다음:
1. 스크립트가 실패하면 `files/skills/helpy-teamroom/SKILL.md` 의 "1. 설치" 3번(직접 복사)을 따릅니다.
2. 출력된 설치 위치를 사용자에게 보여 주고, **HelpyCode를 완전히 종료한 뒤 다시 켜야 한다**고 안내합니다.
3. `files/skills/helpy-teamroom/SKILL.md` 의 "3. 처음 써 보기"를 짧게 설명합니다. 설치 뒤에는 `helpy-teamroom` 스킬이 깔려 있으니, 이후 사용법 질문은 그 스킬로 답합니다.

## 사람이 직접 설치할 때

1. 이 페이지의 **Code → Download ZIP** 으로 내려받아 풉니다.
2. 설치 스크립트를 실행합니다.
   - macOS: 터미널에서 `bash install.sh`
   - Windows: 푼 폴더에서 PowerShell을 열고 `powershell -ExecutionPolicy Bypass -File install.ps1`
3. HelpyCode를 완전히 종료하고 다시 켭니다.
4. 헬피 입력창에 `/room` 을 칩니다. 또는 내장 브라우저(지구본)에서 `http://127.0.0.1:7788/room` 을 엽니다.

## 들어 있는 것

| 경로 | 내용 |
|---|---|
| `files/plugins/agent-status.ts` | 팀룸 서버·화면·팀 작업 엔진(헬피 플러그인) |
| `files/plugins/avatars/` | 오피스·스쿨 팀원 프로필 사진 |
| `files/commands/` | `/room` `/team` `/route` `/goal` 슬래시 명령 |
| `files/skills/helpy-teamroom/` | 설치·사용법·문제 해결 안내 스킬 |
| `files/skills/agent-team`, `team-mode`, `goal-loop` | `/team`·`/route`·`/goal` 이 쓰는 스킬(python3 필요) |
| `install.sh`, `install.ps1` | 설치 스크립트(기존 파일은 설정 폴더 옆 `teamroom-backups/<날짜>/` 로 백업) |

## 요구 사항

- HelpyCode(opencode 1.19 계열) macOS 또는 Windows
- 팀룸 자체는 추가 설치가 필요 없습니다(헬피에 내장된 런타임 사용).
- `/team`·`/goal` 스킬 스크립트만 python3가 필요합니다.

## 라이선스

Apache License 2.0 — [LICENSE](LICENSE), [NOTICE](NOTICE).
팀원 프로필 사진은 AI(이미지 생성 모델)로 만든 가상 인물이며, 실제 인물이 아닙니다.
"Helpy Code", "Elice"는 각 소유자의 상표이며, 이 프로젝트는 비공식 확장입니다.
