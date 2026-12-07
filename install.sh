#!/usr/bin/env bash
# 헬피 팀룸 설치 (macOS / Linux / Windows Git Bash)
# 사용: bash install.sh            → 자동으로 HelpyCode 설정 폴더를 찾아 설치
#       bash install.sh <설정폴더>  → 직접 지정 (…/opencode/config/opencode 처럼 plugins 가 들어갈 폴더)
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$HERE/files"
[ -f "$SRC/plugins/agent-status.ts" ] || { echo "❌ files/plugins/agent-status.ts 가 없어요. zip을 통째로 푼 폴더에서 실행해 주세요."; exit 1; }

pick() {
  # 1) 직접 지정
  if [ "${1:-}" != "" ]; then echo "$1"; return; fi
  # 2) 헬피 안에서 실행하면 HelpyCode가 넣어 준 XDG_CONFIG_HOME 이 있다
  if [ "${XDG_CONFIG_HOME:-}" != "" ] && echo "$XDG_CONFIG_HOME" | grep -qi helpycode; then echo "$XDG_CONFIG_HOME/opencode"; return; fi
  # 3) OS별 기본 위치
  local c
  for c in \
    "$HOME/Library/Application Support/HelpyCode/opencode/config/opencode" \
    "${APPDATA:-/nonexistent}/HelpyCode/opencode/config/opencode" \
    "${LOCALAPPDATA:-/nonexistent}/HelpyCode/opencode/config/opencode" \
    "$HOME/.config/HelpyCode/opencode/config/opencode"; do
    if [ -d "$(dirname "$(dirname "$c")")" ]; then echo "$c"; return; fi
  done
  echo ""
}

DEST="$(pick "${1:-}")"
if [ -z "$DEST" ]; then
  echo "❌ HelpyCode 설정 폴더를 못 찾았어요. HelpyCode를 한 번 켠 뒤 다시 하거나, 폴더를 직접 지정해 주세요:"
  echo "   bash install.sh \"<HelpyCode 사용자 폴더>/opencode/config/opencode\""
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BK="$(dirname "$DEST")/teamroom-backups/$STAMP"   # 설정 폴더 바깥: 헬피가 옛 스킬·명령을 중복으로 읽지 않게
mkdir -p "$DEST/plugins" "$DEST/commands" "$DEST/command" "$DEST/skills"

backup() { # 덮어쓸 파일·폴더가 이미 있으면 백업
  local rel="$1"
  if [ -e "$DEST/$rel" ]; then mkdir -p "$BK/$(dirname "$rel")"; cp -R "$DEST/$rel" "$BK/$rel"; fi
}

backup plugins/agent-status.ts
backup plugins/avatars
for f in "$SRC"/commands/*.md; do n="$(basename "$f")"; backup "commands/$n"; backup "command/$n"; done
for d in "$SRC"/skills/*/; do n="$(basename "$d")"; backup "skills/$n"; done

cp "$SRC/plugins/agent-status.ts" "$DEST/plugins/agent-status.ts"
rm -rf "$DEST/plugins/avatars"; cp -R "$SRC/plugins/avatars" "$DEST/plugins/avatars"
cp "$SRC"/commands/*.md "$DEST/commands/"
cp "$SRC"/commands/*.md "$DEST/command/"   # 버전에 따라 command/ 를 읽는 경우도 있어 둘 다 넣는다
for d in "$SRC"/skills/*/; do n="$(basename "$d")"; rm -rf "$DEST/skills/$n"; cp -R "$d" "$DEST/skills/$n"; done

echo "✅ 헬피 팀룸 설치 완료"
echo "   설치 위치: $DEST"
[ -d "$BK" ] && echo "   예전 파일 백업: $BK"
echo ""
echo "다음 단계:"
echo "  1) HelpyCode를 완전히 종료(macOS ⌘Q / Windows 트레이까지 종료)한 뒤 다시 켜세요. 창 새로고침으로는 적용되지 않아요."
echo "  2) 헬피 입력창에 /room  → 내장 브라우저(지구본)에 http://127.0.0.1:7788/room 이 열려요."
