// Helpy Code — 모델 라우팅 실시간 대시보드
// 비공식 확장(unofficial). Elice/Helpy Code와 제휴·보증 관계 없음.
// 공개 확장 훅만 사용하며 앱 코드를 포함하지 않는다. 로컬 127.0.0.1 전용.
// 훅: chat.params (모든 LLM 요청), tool.execute.*, event(session.created/idle/deleted)
// 서버: http://127.0.0.1:7788  → 내장 브라우저(지구본 아이콘)에 붙여넣기

import { statSync, readdirSync, mkdirSync } from "node:fs"
import { homedir } from "node:os"
import { fileURLToPath } from "node:url"
import { resolve as resolvePath, basename, join as joinPath, sep as PATH_SEP, extname } from "node:path"

const PORT_START = 7788
const STALE_MS = 30 * 60 * 1000
const KEEP_EVENTS = 60
const INTERNAL = new Set(["title", "summary", "reasoning-summary", "compaction", "explore-summary"])

type SessionInfo = {
  id: string
  parentID?: string
  agent: string
  providerID: string
  modelID: string
  startedAt: number
  lastAt: number
  idle: boolean
  tools: number
  lastTool?: string
  description?: string
}

type TaskHint = {
  parentID: string
  description: string
  at: number
  roomId?: number
}

type Ev = {
  t: number
  sessionID: string
  agent: string
  model: string
  kind: "start" | "req" | "tool" | "idle" | "end"
  text: string
}


const AVATARS: Record<string, string> = {
  boss: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#FFE5B4"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#2f2f2f"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F3C39C"/><circle cx="48" cy="42" r="19" fill="#F3C39C"/><g fill="#2b2b2b"><path d="M30 38c0-11 8-18 18-18s18 7 18 18c0 4-1 7-2 9-1-9-6-13-16-13s-15 4-16 13c-1-2-2-5-2-9z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M48 68l4 4-4 14-4-14z" fill="#c0392b"/></g></svg>`,
  doyoon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#F3E1FF"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#9a6fb8"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F4C7A5"/><circle cx="48" cy="42" r="19" fill="#F4C7A5"/><g fill="#2a2a2a"><path d="M30 38c0-11 8-18 18-18s18 7 18 18c0 4-1 7-2 9-1-9-6-13-16-13s-15 4-16 13c-1-2-2-5-2-9z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/></g></svg>`,
  haneul: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#D7F0FF"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#5aa6c9"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F9D8BE"/><circle cx="48" cy="42" r="19" fill="#F9D8BE"/><g fill="#6b4a35"><path d="M27 44c-2-16 8-25 21-25s21 9 21 25c0 5-3 8-6 6 1-8 0-13-2-17-4 6-9 8-15 8-5 0-9-1-12-4-2 4-3 9-2 14-3 2-5-1-5-7z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/></g></svg>`,
  jian: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#E4E7FB"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#8b93d6"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F8D3B8"/><circle cx="48" cy="42" r="19" fill="#F8D3B8"/><g fill="#3b2a24"><path d="M29 40c0-12 8-20 19-20s19 8 19 20v6c0 5-3 7-5 5-1-8-2-12-4-15-3 5-8 7-14 7-4 0-7-2-9-4-1 4-1 8-2 12-2 2-4 0-4-5z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/><g stroke="#3a3a3a" stroke-width="1.6" fill="none"><circle cx="41" cy="42" r="5.2"/><circle cx="55" cy="42" r="5.2"/><path d="M46.2 42h3.6"/></g></g></svg>`,
  junho: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#E2F0CB"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#7fa650"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F7CFAE"/><circle cx="48" cy="42" r="19" fill="#F7CFAE"/><g fill="#232323"><path d="M30 38c0-11 8-18 18-18s18 7 18 18c0 4-1 7-2 9-1-9-6-13-16-13s-15 4-16 13c-1-2-2-5-2-9z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/></g></svg>`,
  minjae: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#FFF1C1"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#d1a24a"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F5C6A0"/><circle cx="48" cy="42" r="19" fill="#F5C6A0"/><g fill="#2e2a26"><path d="M30 38c0-11 8-18 18-18 9 0 16 5 18 13-4-4-9-6-15-5-7 1-12 5-16 12-2 1-5 1-5-2z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/><g stroke="#3a3a3a" stroke-width="1.6" fill="none"><circle cx="41" cy="42" r="5.2"/><circle cx="55" cy="42" r="5.2"/><path d="M46.2 42h3.6"/></g></g></svg>`,
  seoyeon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#FDE2E4"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#e8a0a8"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F6C9A8"/><circle cx="48" cy="42" r="19" fill="#F6C9A8"/><g fill="#5a3b2e"><path d="M28 42c0-14 9-22 20-22s20 8 20 22v10c0 4-3 6-5 4-2-9-2-14-4-18-3 6-9 8-16 8-3 0-6-1-8-3-1 5-1 9-2 13-2 2-5 0-5-4z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/></g></svg>`,
  taeyoon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="24" fill="#DFE7EE"/><g><path d="M20 96c2-14 12-22 28-22s26 8 28 22z" fill="#33475b"/><rect x="43" y="58" width="10" height="10" rx="4" fill="#F2C6A2"/><circle cx="48" cy="42" r="19" fill="#F2C6A2"/><g fill="#252a31"><path d="M30 38c0-11 8-18 18-18 9 0 16 5 18 13-4-4-9-6-15-5-7 1-12 5-16 12-2 1-5 1-5-2z"/></g><circle cx="41" cy="41" r="1.9" fill="#2b2b2b"/><circle cx="55" cy="41" r="1.9" fill="#2b2b2b"/><path d="M44 49c2.4 2.2 5.6 2.2 8 0" stroke="#c96b6b" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M48 68l4 4-4 14-4-14z" fill="#c0392b"/></g></svg>`,
}

type Persona = { id: string; name: string; role: string; kw: string[] }

const PERSONAS: Persona[] = [
  { id: "seoyeon", name: "김서연", role: "탐색·리서치", kw: ["탐색", "조사", "검색", "경로", "목록", "파일 수", "스카우트", "scout", "explore"] },
  { id: "junho", name: "박준호", role: "구현", kw: ["구현", "수정", "작성", "리팩터", "코드", "빌더", "builder", "패치"] },
  { id: "jian", name: "이지안", role: "비판·검토", kw: ["검토", "리뷰", "비판", "지적", "비교", "크리틱", "critic"] },
  { id: "minjae", name: "최민재", role: "검증", kw: ["검증", "테스트", "점검", "확인", "실행", "verifier"] },
  { id: "haneul", name: "정하늘", role: "데이터·분석", kw: ["데이터", "분석", "통계", "수치", "측정", "집계"] },
  { id: "doyoon", name: "한도윤", role: "문서·정리", kw: ["문서", "정리", "보고", "요약", "README", "가이드", "정합성"] },
]

const BOSS: Persona = { id: "boss", name: "회장님", role: "회장", kw: [] }
const LEAD: Persona = { id: "taeyoon", name: "윤태호", role: "팀장·오케스트레이터", kw: [] }

// ── 모드(테마): 회사 / 학교 — 같은 역할 id에 이름·직함·성격·사진만 바꿔 입힌다 ──
type ThemeId = "company" | "school"
type Theme = {
  label: string
  roomName: string
  workplace: string
  userTitle: string
  boss: { name: string; role: string }
  members: Record<string, { name: string; role: string }>
  character: Record<string, string>
}
const THEMES: Record<ThemeId, Theme> = {
  company: {
    label: "오피스",
    roomName: "오피스",
    workplace: "회사 '오피스' 단톡방",
    userTitle: "회장님",
    boss: { name: "회장님", role: "회장" },
    members: {
      taeyoon: { name: "윤태호", role: "팀장·오케스트레이터" },
      seoyeon: { name: "김서연", role: "탐색·리서치" },
      junho: { name: "박준호", role: "구현" },
      jian: { name: "이지안", role: "비판·검토" },
      minjae: { name: "최민재", role: "검증" },
      haneul: { name: "정하늘", role: "데이터·분석" },
      doyoon: { name: "한도윤", role: "문서·정리" },
    },
    character: {
      taeyoon: "윤태호 · 팀장·오케스트레이터. 40대 초반. 차분하고 믿음직하다. 회장님 말을 먼저 받아 정리하고 누구에게 맡길지 정한다. 말 끝을 '~하겠습니다', '~로 진행하죠'로 맺는다.",
      seoyeon: "김서연 · 탐색·리서치. 20대 후반. 호기심이 많고 밝다. '제가 한번 찾아볼게요!', '아 그거 봤는데요~' 같은 말투. 자료·경로·사례 얘기를 좋아한다.",
      junho: "박준호 · 구현. 30살 개발자. 털털하고 자신감 있다. '그거 금방 됩니다ㅎㅎ', '코드로 보면요' 같은 말투. 가끔 야근 농담을 한다.",
      jian: "이지안 · 비판·검토. 30대 초반. 날카롭지만 예의 바르다. '잠깐만요, 한 가지만 짚을게요', '그 부분은 위험할 수 있어요' 같은 말투. 빈틈과 위험을 먼저 본다.",
      minjae: "최민재 · 검증. 30대 중반 QA. 꼼꼼하고 온화하다. '확인해 보고 말씀드릴게요', '재현부터 해 볼게요' 같은 말투. 증거 없는 '됐다'를 싫어한다.",
      haneul: "정하늘 · 데이터·분석. 20대 후반. 명랑하고 숫자를 좋아한다. '수치로 보면요~', '그래프 하나 뽑아 볼까요?' 같은 말투.",
      doyoon: "한도윤 · 문서·정리. 20대 후반. 다정하고 차분하다. '제가 정리해서 공유드릴게요', '회의록 남겨 둘게요' 같은 말투.",
    },
  },
  school: {
    label: "스쿨",
    roomName: "스쿨",
    workplace: "학교 '스쿨' 교무실 메신저 단체방",
    userTitle: "교장선생님",
    boss: { name: "교장선생님", role: "교장" },
    members: {
      taeyoon: { name: "강도현", role: "부장교사" },
      seoyeon: { name: "윤서아", role: "연구부 · 자료조사" },
      junho: { name: "서준혁", role: "정보부 · 구현" },
      jian: { name: "한유진", role: "교무부 · 검토" },
      minjae: { name: "정우빈", role: "평가 · 검증" },
      haneul: { name: "오하린", role: "수학 · 데이터 분석" },
      doyoon: { name: "이시온", role: "국어 · 문서 정리" },
    },
    character: {
      taeyoon: "강도현 · 부장교사. 40대 초반. 듬직하고 따뜻하다. 교장선생님 말씀을 먼저 받아 정리하고 선생님들께 업무를 나눈다. '선생님들, 이번 건은요', '~하도록 하겠습니다' 같은 말투.",
      seoyeon: "윤서아 · 연구부 선생님(자료조사). 20대 후반. 밝고 호기심이 많다. '제가 자료 찾아볼게요!', '연수 때 비슷한 사례 봤어요~' 같은 말투.",
      junho: "서준혁 · 정보부 선생님(구현·에듀테크). 30살. 털털하고 손이 빠르다. '그거 크롬북으로 금방 됩니다ㅎㅎ', '제가 만들어 볼게요' 같은 말투. 가끔 수업 끝나고 야근 농담.",
      jian: "한유진 · 교무부 선생님(검토). 30대 초반. 꼼꼼하고 원칙적이지만 상냥하다. '잠깐만요, 학사일정이랑 겹치는지 볼게요', '규정상 이 부분은 조심해야 해요' 같은 말투.",
      minjae: "정우빈 · 평가 담당 선생님(검증). 30대 중반. 온화하고 꼼꼼하다. '확인해 보고 말씀드릴게요', '근거부터 챙길게요' 같은 말투.",
      haneul: "오하린 · 수학 선생님(데이터 분석). 20대 후반. 명랑하고 숫자를 좋아한다. '수치로 보면요~', '그래프로 정리해 볼까요?' 같은 말투.",
      doyoon: "이시온 · 국어 선생님(문서 정리). 20대 후반. 다정하고 차분하다. '가정통신문 문구는 제가 다듬을게요', '정리해서 메신저로 공유드릴게요' 같은 말투.",
    },
  },
}
let theme: ThemeId = "company"
let titles: Partial<Record<ThemeId, string>> = {} // 모드별로 사용자가 정한 호칭
function T(): Theme {
  const b = THEMES[theme]
  const t = titles[theme]
  if (!t || t === b.userTitle) return b
  const sub = (x: string) => x.split(b.userTitle).join(t)
  return {
    ...b,
    userTitle: t,
    boss: { name: t, role: t.replace(/님$/, "") },
    character: Object.fromEntries(Object.entries(b.character).map(([k, v]) => [k, sub(v)])),
  }
}
function cleanTitle(x: unknown) {
  return String(x ?? "").replace(/[<>"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 12)
}
const THEME_PATH = () => fileURLToPath(new URL(".room-theme.json", import.meta.url))

function tp(p: Persona): Persona {
  if (p.id === "boss") return { ...p, name: T().boss.name, role: T().boss.role }
  const m = T().members[p.id]
  return m ? { ...p, name: m.name, role: m.role } : p
}

function themeInfo() {
  const t = T()
  return {
    id: theme,
    label: t.label,
    roomName: t.roomName,
    userTitle: t.userTitle,
    defaultTitle: THEMES[theme].userTitle,
    themes: (Object.keys(THEMES) as ThemeId[]).map((k) => ({ id: k, label: THEMES[k].label })),
    members: ["taeyoon", "seoyeon", "junho", "jian", "minjae", "haneul", "doyoon"].map((id) => ({ id, ...t.members[id] })),
  }
}

function resolvePersona(label: string): Persona {
  const t = String(label || "").toLowerCase()
  for (const p of PERSONAS) if (p.kw.some((k) => t.includes(k.toLowerCase()))) return p
  let h = 0
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0
  return PERSONAS[h % PERSONAS.length]
}

type RoomMsg = {
  id: number
  t: number
  kind: "user" | "member"
  pid?: string
  pname?: string
  prole?: string
  agent: string
  text: string
  status: "queued" | "doing" | "done"
  model?: string
  ch?: string
  th?: string
  files?: { id: string; name: string; size: number; mime: string }[]
  perm?: { id: string; sid: string }
}

type Store = {
  room: RoomMsg[]
  lastTask: Map<string, string>
  taskQueue: Map<string, { label: string; roomId: number }[]>
  roomBySession: Map<string, number>
  taskByChild: Map<string, number>
  sessions: Map<string, SessionInfo>
  pending: TaskHint[]
  events: Ev[]
  reqs: number
  clients: Set<any>
  server: any
  port: number
}

const g = globalThis as any
const S: Store = (g.__helpyAgentStatus ??= {
  room: [],
  lastTask: new Map(),
  taskQueue: new Map(),
  roomBySession: new Map(),
  taskByChild: new Map(),
  sessions: new Map(),
  pending: [],
  events: [],
  reqs: 0,
  clients: new Set(),
  server: null,
  port: 0,
})

const now = () => Date.now()

function model(s: SessionInfo) {
  return s.modelID ? `${s.providerID}/${s.modelID}` : "?"
}

function pushEv(e: SessionInfo, kind: Ev["kind"], text: string) {
  S.events.push({ t: now(), sessionID: e.id, agent: e.agent, model: model(e), kind, text })
  if (S.events.length > KEEP_EVENTS) S.events.splice(0, S.events.length - KEEP_EVENTS)
}

let roomSeq = 0
function pushRoom(m: Omit<RoomMsg, "id" | "t">) {
  const p = tp(m.kind === "user" ? BOSS : resolvePersona(m.agent))
  const msg = { id: ++roomSeq, t: now(), pid: p.id, pname: p.name, prole: p.role, ch: "team", th: theme, ...m }
  S.room.push(msg)
  if (S.room.length > HISTORY_MAX) S.room.splice(0, S.room.length - HISTORY_MAX)
  schedulePersist()
  return msg.id
}

function updateBubble(id: number | undefined, label: string, text: string, status: "doing" | "done") {
  if (!id) return
  const row = S.room.find((m) => m.id === id)
  if (row) {
    if (label) row.agent = label
    row.text = text
    row.status = status
    schedulePersist()
  }
}

function memberProbe(sessionID: string, label: string, text: string, status: "doing" | "done") {
  const id = S.roomBySession.get(sessionID)
  if (id) {
    const row = S.room.find((m) => m.id === id)
    if (row) {
      row.text = text
      row.status = status
      schedulePersist()
      return id
    }
  }
  const newId = pushRoom({ kind: "member", agent: label, text, status })
  S.roomBySession.set(sessionID, newId)
  return newId
}

function cleanBrief(raw: unknown) {
  let t = String(raw ?? "")
  const m = t.match(/<task_result>([\s\S]*?)<\/task_result>/i)
  if (m) t = m[1]
  t = t.replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  return t.replace(/\s+/g, " ").trim().slice(0, 400)
}

function gc() {
  const cut = now() - STALE_MS
  for (const [id, s] of S.sessions) if (s.lastAt < cut) S.sessions.delete(id)
  S.events = S.events.filter((e) => e.t > cut)
  if (S.room.length > HISTORY_MAX) S.room.splice(0, S.room.length - HISTORY_MAX)
}

const BUILD = String(Date.now()) // 플러그인을 다시 읽으면 바뀐다 → 열린 페이지가 알아서 새로고침
function snapshot() {
  gc()
  const list = [...S.sessions.values()]
  const roots = list.filter((s) => {
    if (!s.parentID) return true
    const p = S.sessions.get(s.parentID)
    if (!p) return true
    return INTERNAL.has(p.agent)
  })
  const childrenOf = (id: string) => list.filter((s) => s.parentID === id)
  const main = roots.filter((r) => !INTERNAL.has(r.agent))
  const helpers = roots.filter((r) => INTERNAL.has(r.agent))
  return {
    build: BUILD,
    now: now(),
    reqs: S.reqs,
    port: S.port,
    helpers: helpers.map((r) => ({ agent: r.agent, model: model(r), idle: r.idle })),
    roots: (main.length
      ? main.map((r) => ({
          ...r,
          model: model(r),
          children: childrenOf(r.id).map((c) => ({ ...c, model: model(c) })),
        }))
      : [...new Set(S.events.filter((e) => !INTERNAL.has(e.agent)).map((e) => e.agent))]
          .slice(0, 6)
          .map((agent) => {
            const last = S.events.find((e) => e.agent === agent)!
            return {
              id: "evt:" + agent,
              agent,
              providerID: "",
              modelID: "",
              model: last.model,
              startedAt: last.t,
              lastAt: last.t,
              idle: true,
              tools: 0,
              children: [],
            }
          })),
    events: S.events.slice().reverse(),
    room: S.room.slice(-400),
    theme: themeInfo(),
    settings: settingsInfo(),
  }
}

function broadcast() {
  const payload = `data: ${JSON.stringify(snapshot())}\n\n`
  for (const c of S.clients) {
    try {
      c.enqueue(new TextEncoder().encode(payload))
    } catch {
      S.clients.delete(c)
    }
  }
}

const HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>모델 라우팅</title>
<style>
:root{--bg:#0f1115;--card:#171a21;--line:#252a34;--fg:#e8ecf3;--dim:#8b95a7;--ok:#3ddc97;--warn:#ffb020}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:13px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro KR","Apple SD Gothic Neo",system-ui,sans-serif}
.wrap{max-width:980px;margin:0 auto;padding:18px 20px 40px}
header{display:flex;align-items:baseline;gap:10px;margin-bottom:14px}
h1{font-size:15px;font-weight:650;margin:0;letter-spacing:.2px}
.meta{color:var(--dim);font-size:11.5px;margin-left:auto;display:flex;gap:12px;align-items:center}
.dot{width:7px;height:7px;border-radius:50%;background:#555;display:inline-block;margin-right:5px}
.dot.on{background:var(--ok);box-shadow:0 0 8px var(--ok)}
.root{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin-bottom:10px}
.roothead{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.agent{font-weight:600}
.badge{display:inline-block;max-width:250px;overflow:hidden;text-overflow:ellipsis;vertical-align:middle;font:11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;padding:3px 7px;border-radius:5px;background:#20242e;border:1px solid #2b313d;color:#cfd7e6;white-space:nowrap}
.badge.prov-anthropic{background:#2a1c14;border-color:#4a2f1d;color:#e8b98a}
.badge.prov-openai{background:#122a22;border-color:#1d4638;color:#8fe3bf}
.badge.prov-google{background:#12203a;border-color:#1d3357;color:#8fb8f0}
.badge.prov-xai{background:#241a2e;border-color:#3b2a4a;color:#c9a7ea}
.badge.prov-helpy{background:#1c1f3a;border-color:#2a2f57;color:#a9b3f0}
.time{color:var(--dim);font-variant-numeric:tabular-nums;margin-left:auto}
.stat{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--dim)}
.live{color:var(--ok)}
.children{margin:10px 0 0;padding:0;list-style:none}
.child{display:flex;align-items:center;gap:9px;padding:7px 0 7px 12px;border-left:1px solid var(--line);margin-left:6px}
.child:before{content:"";position:absolute}
.desc{color:var(--dim);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:34ch}
.tl{margin-top:6px}
.tl h2{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--dim);font-weight:600;margin:18px 0 8px}
.row{display:grid;grid-template-columns:62px 150px 1fr;gap:10px;padding:5px 0;border-bottom:1px solid #1b1f27;font-size:12px}
.row .t{color:var(--dim);font-variant-numeric:tabular-nums}
.row .a{color:#c8d1e0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row .x{color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.row .x .badge{max-width:120px}
.row{grid-template-columns:50px 96px minmax(0,1fr)}
.empty{color:#5f6878;padding:26px 0;text-align:center;font-size:12.5px}
.bar{height:3px;background:#1b1f27;border-radius:2px;overflow:hidden;margin-top:8px}
.bar>i{display:block;height:100%;background:linear-gradient(90deg,#5b6cff,#3ddc97);width:0;transition:width .4s}
.helpers{margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:11px;color:#5f6878}
.helpers .h{background:#141821;border:1px solid #1f242e;border-radius:5px;padding:3px 7px;white-space:nowrap}
</style></head><body><div class="wrap">
<header><h1>모델 라우팅</h1>
<div class="meta"><span><span class="dot" id="dot"></span><span id="conn">연결 중</span></span><span id="reqs">0 req</span><span id="port"></span></div></header>
<div id="roots"></div>
<div id="helpers" class="helpers"></div>
<div class="tl"><h2>타임라인</h2><div id="events"></div></div>
</div>
<script>
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
const HIDE=new URLSearchParams(location.search).has("hide");
const prov=p=>"prov-"+(p||"").toLowerCase().replace(/[^a-z]/g,"");
const dur=ms=>{if(ms<0)ms=0;const s=ms/1000;return s<60?s.toFixed(1)+"s":Math.floor(s/60)+"m"+String(Math.floor(s%60)).padStart(2,"0")+"s"};
const hhmm=t=>new Date(t).toTimeString().slice(0,8);
let last=null;
function render(d){
  last=d; $("#reqs").textContent=d.reqs+" req"; $("#port").textContent=":"+d.port;
  const roots=$("#roots");
  if(!d.roots.length){roots.innerHTML='<div class="empty">아직 요청 없음 — 헬피에 명령을 내리면 여기에 모델이 뜹니다.</div>'}
  else roots.innerHTML=d.roots.map(r=>{
    const kids=r.children||[];
    return '<div class="root"><div class="roothead">'+
      '<span class="agent">'+esc(r.agent||"agent")+'</span>'+
      '<span class="badge '+prov(r.providerID)+'">'+esc(r.model)+'</span>'+
      (r.idle?'':'<span class="stat live">● 실행</span>')+
      '<span class="stat">'+r.tools+' tools</span>'+
      '<span class="time" data-since="'+r.startedAt+'" data-idle="'+(r.idle?1:0)+'">'+dur(d.now-r.startedAt)+'</span></div>'+
      (kids.length?'<ul class="children">'+kids.map(c=>
        '<li class="child"><span class="agent">'+esc(c.agent||"subagent")+'</span>'+
        '<span class="badge '+prov(c.providerID)+'">'+esc(c.model)+'</span>'+
        '<span class="desc">'+esc(HIDE?"•••":(c.description||""))+'</span>'+
        (c.idle?'':'<span class="stat live">●</span>')+
        '<span class="time" data-since="'+c.startedAt+'">'+dur(d.now-c.startedAt)+'</span></li>'
      ).join('')+'</ul>':'')+
      '<div class="bar"><i style="width:'+Math.min(100,(kids.filter(k=>!k.idle).length+1)*20)+'%"></i></div></div>'
  }).join('');
  const hp=d.helpers||[];
  $("#helpers").innerHTML=hp.length
    ? '<span>내부</span>'+hp.map(h=>'<span class="h">'+esc(h.agent)+' <span style="opacity:.7">'+esc(h.model.split("/").pop())+'</span>'+(h.idle?'':' <span class="live">●</span>')+'</span>').join('')
    : '';
  $("#events").innerHTML=d.events.slice(0,40).map(e=>
    '<div class="row"><span class="t">'+hhmm(e.t)+'</span><span class="a">'+esc(e.agent)+'</span>'+
    '<span class="x"><span class="badge '+prov(e.model.split("/")[0])+'">'+esc(e.model)+'</span> '+esc(e.text)+'</span></div>'
  ).join('')||'<div class="empty">기록 없음</div>';
}
function tick(){
  if(!last)return;
  document.querySelectorAll('[data-since]').forEach(el=>{
    if(el.dataset.idle==="1")return;
    el.textContent=dur(Date.now()-Number(el.dataset.since));
  });
  $("#reqs").textContent=last.reqs+" req";
}
setInterval(tick,250);
function connect(){
  const es=new EventSource("/events");
  es.onopen=()=>{$("#dot").classList.add("on");$("#conn").textContent="live"};
  es.onmessage=e=>render(JSON.parse(e.data));
  es.onerror=()=>{$("#dot").classList.remove("on");$("#conn").textContent="재연결 중"};
  es.onclose=()=>setTimeout(connect,1500);
}
connect();
</script></body></html>`

const INBOX_PATH = () => fileURLToPath(new URL(".room-inbox.ndjson", import.meta.url))
const HISTORY_PATH = () => fileURLToPath(new URL(".room-history.ndjson", import.meta.url))
const HISTORY_MAX = 800
let historyLoaded = false
let persistTimer: any = null

async function loadHistory() {
  if (historyLoaded) return
  historyLoaded = true
  try {
    const f = Bun.file(HISTORY_PATH())
    if (!(await f.exists())) return
    const txt = await f.text()
    for (const line of txt.split("\n")) {
      if (!line.trim()) continue
      try {
        const m = JSON.parse(line)
        if (!m?.text) continue
        S.room.push({
          id: ++roomSeq,
          t: Number(m.t) || now(),
          kind: m.kind === "member" ? "member" : "user",
          agent: String(m.agent ?? ""),
          text: String(m.text),
          status: m.status === "doing" || m.status === "queued" ? m.status : "done",
          model: m.model ? String(m.model) : undefined,
          pid: m.pid ? String(m.pid) : undefined,
          pname: m.pname ? String(m.pname) : undefined,
          prole: m.prole ? String(m.prole) : undefined,
          ch: m.ch ? String(m.ch) : "team",
          th: m.th ? String(m.th) : "company",
          files: Array.isArray(m.files) ? m.files.slice(0, 10) : undefined,
        })
        if (m.status === "doing") {
          // 앱을 다시 켜면 진행 중이던 말풍선은 이어지지 않는다
          const last = S.room[S.room.length - 1]
          last.status = "done"
          last.text = m.perm ? last.text.replace(/\n허용할까요\?$/, "") + "\n(앱을 다시 켜서 이 요청은 끝났어요)" : last.text === "입력 중" ? "(앱을 다시 켜서 답을 못 했어요)" : last.text + " · 앱 재시작으로 중단"
        }
      } catch {}
    }
    if (S.room.length > HISTORY_MAX) S.room.splice(0, S.room.length - HISTORY_MAX)
  } catch (e) {
    console.error("[agent-status] loadHistory", e)
  }
}

async function persistHistory() {
  try {
    const lines = S.room
      .slice(-HISTORY_MAX)
      .map((m) => JSON.stringify({ t: m.t, kind: m.kind, agent: m.agent, text: m.text, status: m.status, model: m.model ?? "", pid: m.pid ?? "", pname: m.pname ?? "", prole: m.prole ?? "", ch: m.ch ?? "team", th: m.th ?? "company", files: m.files }))
    await Bun.write(HISTORY_PATH(), lines.join("\n") + "\n")
  } catch (e) {
    console.error("[agent-status] persistHistory", e)
  }
}

function schedulePersist() {
  if (persistTimer) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    persistHistory()
  }, 400)
}

const ROOM_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>헬피 팀룸</title>
<style>
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;color:#1a1a1a;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",system-ui,sans-serif;display:flex;height:100vh;overflow:hidden;background:#fff}
#side{width:230px;flex:0 0 230px;border-right:1px solid #e6e6e6;display:flex;flex-direction:column;background:#fff;min-height:0}
#sh{padding:12px 12px 6px;display:flex;flex-direction:column;gap:8px}
#sh h1{font-size:16px;margin:0;font-weight:700}
#modes{display:flex;background:#f0f0f0;border-radius:9px;padding:3px;gap:3px}
#modes button{flex:1;border:0;background:none;border-radius:7px;padding:5px 4px;font-size:11.5px;cursor:pointer;color:#666;white-space:nowrap}
#ttl{border:0;background:none;color:#4b6584;font-size:11.5px;cursor:pointer;padding:2px 2px;text-align:left}
#ttl:hover{text-decoration:underline}
#modes button.on{background:#fff;color:#111;font-weight:700;box-shadow:0 1px 2px rgba(0,0,0,.12)}
#chats{flex:1;overflow-y:auto;padding-bottom:10px}
.sec{font-size:11px;color:#8a8a8a;padding:10px 14px 4px;display:flex;align-items:center;gap:6px}
.sec button{margin-left:auto;border:0;background:none;color:#8a8a8a;cursor:pointer;font-size:11px;padding:0}
.it{display:flex;align-items:center;gap:9px;padding:7px 12px;cursor:pointer}
.it:hover{background:#f5f5f5}
.it.sel{background:#eef1f4}
.it .av{width:40px;height:40px;flex:0 0 40px}
.it .mid{flex:1;min-width:0}
.it .nm{font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.it .nm small{font-weight:400;color:#999;font-size:11px;margin-left:4px}
.it .pv{font-size:11.5px;color:#888;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.it .rt{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex:0 0 auto}
.it .tm{font-size:10px;color:#aaa}
.badge{background:#ff5b3b;color:#fff;font-size:10px;font-weight:700;border-radius:9px;padding:0 6px;line-height:16px;min-width:16px;text-align:center}
.av{border-radius:15px;overflow:hidden;background:#c9d3dc;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700}
.av img{width:100%;height:100%;object-fit:cover;display:block}
.av.grp{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#fff}
.av.grp img{border-radius:6px}
.av.ses{background:#6e56cf;font-size:15px}
.dot-live{display:inline-block;width:6px;height:6px;border-radius:50%;background:#22c55e;margin-left:4px;vertical-align:middle}
#main{flex:1;display:flex;flex-direction:column;background:#b2c7d9;min-width:0;min-height:0}
#top{background:#a1b6c8;padding:9px 12px;display:flex;align-items:center;gap:9px;border-bottom:1px solid #94a9bb}
#top .av{width:32px;height:32px;flex:0 0 32px;border-radius:12px}
#top .tt{min-width:0}
#top b{font-size:14px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#top span{font-size:11px;color:#33475b;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#back{display:none;border:0;background:none;font-size:20px;cursor:pointer;padding:0 4px;color:#12212f}
#wd{margin-left:auto}
#clr{border:0;border-radius:6px;padding:3px 8px;background:#8ea8bd;color:#12212f;font-size:11px;cursor:pointer;flex:0 0 auto}
#list{flex:1;overflow-y:auto;padding:14px 12px 6px;display:flex;flex-direction:column;gap:4px}
.row{display:flex;gap:7px;align-items:flex-start;max-width:88%;margin-top:6px}
.row.cont{margin-top:0}
.row.me{align-self:flex-end;flex-direction:row-reverse}
.row .av{width:38px;height:38px;flex:0 0 38px;border-radius:14px}
.row.cont .av{visibility:hidden;height:0}
.row.me .av{display:none}
.body{display:flex;flex-direction:column;gap:3px;min-width:0}
.row.me .body{align-items:flex-end}
.who{font-size:11px;color:#42566a}
.row.cont .who{display:none}
.line{display:flex;align-items:flex-end;gap:5px}
.row.me .line{flex-direction:row-reverse}
.bub{background:#fff;border-radius:11px;padding:7px 10px;white-space:pre-wrap;word-break:break-word;box-shadow:0 1px 0 rgba(0,0,0,.05);max-width:100%}
.row.me .bub{background:#fee500;color:#111}
.bub.doing{color:#5f7183;font-style:italic}
.bub.perm{border:1.5px solid #f0a020;background:#fff8e6}
.pbtn{display:flex;gap:6px;margin-top:7px;flex-wrap:wrap}
.pbtn button{border:0;border-radius:8px;padding:5px 10px;font-size:12px;cursor:pointer;background:#fee500;color:#111;font-weight:600}
.pbtn button.no{background:#e9edf1;color:#444}
.pbtn button:disabled{opacity:.5;cursor:default}
.dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:#8ca0b2;margin-right:3px;animation:b 1s infinite alternate}
.dot:nth-child(2){animation-delay:.2s}.dot:nth-child(3){animation-delay:.4s}
@keyframes b{from{opacity:.3}to{opacity:1}}
.time{font-size:10px;color:#5d7387;white-space:nowrap}
.unread{font-size:10px;color:#e0a800;font-weight:700}
form{display:flex;gap:7px;padding:9px 12px;background:#fff;border-top:1px solid #e3e3e3}
textarea{flex:1;border:0;resize:none;padding:8px 4px;font:13px/1.45 inherit;outline:none;height:38px;max-height:110px}
form button{border:0;border-radius:8px;padding:0 14px;background:#fee500;font-weight:650;cursor:pointer}
.empty{color:#5d7387;text-align:center;padding:26px 10px;font-size:12px}
#proj{width:100%;border:1px solid #e1e1e1;border-radius:8px;padding:5px 6px;font-size:12px;background:#fafafa;color:#333;outline:none}
.wd{border:0;border-radius:6px;padding:3px 8px;background:#dbe6ef;color:#12212f;font-size:11px;cursor:pointer;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto}
.wd[disabled]{cursor:default;opacity:.85}
#clip{border:0;background:none;font-size:18px;cursor:pointer;padding:0 4px;color:#555}
#att{display:none;flex-wrap:wrap;gap:6px;padding:7px 12px 0;background:#fff}
#att.on{display:flex}
.chip{display:inline-flex;align-items:center;gap:5px;background:#f1f3f5;border:1px solid #e1e4e8;border-radius:14px;padding:3px 9px;font-size:11.5px;color:#333;max-width:220px}
.chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chip b{cursor:pointer;color:#888;font-weight:700}
.chip.up{opacity:.6}
.files{display:flex;flex-direction:column;gap:4px;margin-top:4px}
.row.me .files{align-items:flex-end}
.thumb{max-width:200px;max-height:180px;border-radius:10px;display:block;box-shadow:0 1px 0 rgba(0,0,0,.08)}
.fl{display:inline-block;background:#fff;border-radius:9px;padding:6px 10px;font-size:12px;color:#1a4f8b;text-decoration:none;box-shadow:0 1px 0 rgba(0,0,0,.05)}
#main.drag{outline:3px dashed #5b7da0;outline-offset:-8px}
#fm{position:fixed;inset:0;background:rgba(0,0,0,.35);display:none;align-items:center;justify-content:center;z-index:9}
#fm.on{display:flex}
#fm .box{background:#fff;border-radius:12px;width:min(460px,92vw);max-height:80vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.25)}
#fm .hd{padding:12px 14px;border-bottom:1px solid #eee;font-weight:700;font-size:13px}
#fm .path{padding:8px 14px;font-size:11.5px;color:#555;background:#fafafa;border-bottom:1px solid #eee;word-break:break-all}
#fm .quick{display:flex;gap:5px;flex-wrap:wrap;padding:8px 14px;border-bottom:1px solid #eee}
#fm .quick button{border:1px solid #dde;background:#f6f7fb;border-radius:12px;padding:2px 9px;font-size:11px;cursor:pointer}
#fm .fls{overflow-y:auto;flex:1;min-height:120px}
#fm .fls div{padding:7px 14px;cursor:pointer;font-size:12.5px;border-bottom:1px solid #f4f4f4}
#fm .fls div:hover{background:#f3f6fa}
#fm .ft{display:flex;gap:6px;padding:10px 14px;border-top:1px solid #eee;justify-content:flex-end}
#fm .ft button{border:0;border-radius:7px;padding:6px 12px;font-size:12px;cursor:pointer;background:#eef0f3}
#fm .ft button.pri{background:#fee500;font-weight:700}
#fm .ft button:first-child{margin-right:auto}
.hint{align-self:center;background:rgba(0,0,0,.08);color:#33475b;font-size:11px;border-radius:10px;padding:3px 10px;margin:4px 0 8px;text-align:center}
@media (max-width:620px){
  #side{width:100%;flex:1 1 auto;border-right:0}
  #main{display:none}
  body.open #side{display:none}
  body.open #main{display:flex}
  #back{display:block}
}
</style></head><body>
<aside id="side"><div id="sh"><h1 id="h1">채팅</h1><div id="modes"></div><button id="ttl" title="나를 부르는 호칭 바꾸기"></button><select id="proj" title="프로젝트"></select></div><div id="chats"></div></aside>
<section id="main">
  <div id="top"><button id="back" title="목록">‹</button><div class="av" id="topav"></div><div class="tt"><b id="title">헬피 팀룸</b><span id="sub"></span></div><button id="wd" class="wd" title="작업 폴더"></button><button id="clr">대화 지우기</button></div>
  <div id="list"></div>
  <div id="att"></div>
  <form id="f"><button type="button" id="clip" title="파일 첨부">📎</button><input type="file" id="fi" multiple hidden><textarea id="t" placeholder="메시지 입력" autocomplete="off"></textarea><button>전송</button></form>
</section>
<div id="fm"><div class="box"><div class="hd">📂 작업 폴더 고르기</div><div class="path" id="fmp"></div><div class="quick" id="fmq"></div><div class="fls" id="fml"></div>
<div class="ft"><button id="fmup">⬆ 상위 폴더</button><button id="fmx">취소</button><button id="fmok" class="pri">이 폴더로 선택</button></div></div></div>
<script>
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const HIDE=new URLSearchParams(location.search).has("hide");
const NL=String.fromCharCode(10);
const hhmm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
const BS=String.fromCharCode(92);const bn=p=>String(p||"").split(BS).join("/").split("/").filter(Boolean).pop()||String(p||"");
const ago=t=>{if(!t)return "";const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?hhmm(t):(d.getMonth()+1)+"/"+d.getDate()};
let MEMBERS=[{id:"taeyoon",name:"윤태호",role:"팀장·오케스트레이터"}];
let THEME={id:"company",label:"오피스",roomName:"오피스",userTitle:"회장님",themes:[]};
const img=id=>'<img src="/avatar/'+encodeURIComponent(id)+'?t='+THEME.id+'" alt="" onerror="this.style.display=&quot;none&quot;">';
let ch=localStorage.getItem("room.ch")||"team";
let room=[],roomAll=[],sessions=[],busy={};
let SET={projectDir:"",workDir:"",home:""},projects=[],pending=[];
const H={"x-helpy-room":"1"};
const tail=p=>{p=String(p||"");const h=SET.home||"";if(h&&p.indexOf(h)===0)p="~"+p.slice(h.length);return p};
const fsize=n=>n>1048576?(n/1048576).toFixed(1)+"MB":Math.max(1,Math.round(n/1024))+"KB";
const sk=c=>c.startsWith("ses:")?c:THEME.id+":"+c;
let seen={};try{seen=JSON.parse(localStorage.getItem("room.seen")||"{}")}catch{}
const saveSeen=()=>localStorage.setItem("room.seen",JSON.stringify(seen));
const chOf=m=>m.ch||"team";
function chats(){
  const L=MEMBERS[0]||{name:"",role:""};
  const list=[{ch:"team",kind:"team",name:THEME.roomName,sub:L.name+" "+L.role+" 외 "+(MEMBERS.length-1)+"명 · 말하면 업무를 나눠 줘요"}];
  MEMBERS.forEach(p=>list.push({ch:"dm:"+p.id,kind:"dm",pid:p.id,name:p.name,role:p.role,sub:"1:1 대화"}));
  sessions.forEach(s=>list.push({ch:"ses:"+s.id,kind:"ses",name:s.title,sub:"헬피 세션 · 보낸 톡은 이 세션에 지시로 들어가요",updated:s.updated,dir:s.dir}));
  room.forEach(m=>{const c=chOf(m);if(c.startsWith("ses:")&&!list.some(x=>x.ch===c))list.push({ch:c,kind:"ses",name:"세션 "+c.slice(4,14),sub:"헬피 세션"})});
  return list;
}
function avatarOf(c){
  if(c.kind==="team")return '<div class="av grp">'+["taeyoon","seoyeon","junho","minjae"].map(img).join("")+'</div>';
  if(c.kind==="dm")return '<div class="av">'+img(c.pid)+'</div>';
  return '<div class="av ses">H</div>';
}
function lastOf(c){for(let i=room.length-1;i>=0;i--){if(chOf(room[i])===c)return room[i]}return null}
function unreadOf(c){const s=seen[sk(c)]||0;return room.filter(m=>chOf(m)===c&&m.kind!=="user"&&m.status==="done"&&m.t>s).length}
function renderSide(){
  const all=chats();
  const sec=(label,items)=>items.length?'<div class="sec">'+label+'</div>'+items.map(c=>{
    const l=lastOf(c.ch);const u=c.ch===ch?0:unreadOf(c.ch);
    const pv=l?((l.kind==="user"?"나: ":"")+(l.status==="doing"?"입력 중…":(HIDE&&l.kind!=="user"?"•••":(l.text||((l.files&&l.files.length)?"📎 파일 "+l.files.length+"개":""))))).split(NL).join(" "):c.sub;
    const live=busy[c.ch]?'<span class="dot-live"></span>':"";
    return '<div class="it'+(c.ch===ch?" sel":"")+'" data-ch="'+esc(c.ch)+'">'+avatarOf(c)+
      '<div class="mid"><div class="nm">'+esc(c.name)+(c.role?'<small>'+esc(c.role)+'</small>':"")+live+'</div><div class="pv">'+esc(pv)+'</div></div>'+
      '<div class="rt"><span class="tm">'+esc(ago(l?l.t:c.updated))+'</span>'+(u?'<span class="badge">'+u+'</span>':"")+'</div></div>'
  }).join(""):"";
  const a=all.filter(c=>c.kind==="team"),b=all.filter(c=>c.kind==="dm"),s=all.filter(c=>c.kind==="ses");
  $("#h1").textContent=THEME.roomName;
  document.title=THEME.roomName;
  $("#ttl").textContent="🙋 내 호칭: "+(THEME.userTitle||"")+" · 바꾸기";
  $("#modes").innerHTML=(THEME.themes||[]).map(t=>'<button data-th="'+esc(t.id)+'" class="'+(t.id===THEME.id?"on":"")+'">'+(t.id==="school"?"🏫 ":"🏢 ")+esc(t.label)+'</button>').join("");
  $("#chats").innerHTML=sec("단체방",a)+sec(THEME.id==="school"?"선생님":"팀원",b)+(s.length?sec("헬피 세션",s):'<div class="sec">헬피 세션</div><div class="empty">세션 목록을 불러오는 중…</div>');
}
function current(){return chats().find(c=>c.ch===ch)||chats()[0]}
let stick=true;
$("#list").addEventListener("click",async e=>{const b=e.target.closest("button[data-perm]");if(!b)return;b.parentNode.querySelectorAll("button").forEach(x=>x.disabled=true);try{const r=await fetch("/perm",{method:"POST",headers:{"content-type":"application/json","x-helpy-room":"1"},body:JSON.stringify({id:b.dataset.perm,reply:b.dataset.r})});const j=await r.json();if(!j.ok){alert("권한 응답 실패: "+(j.error||r.status)+" — HelpyCode 화면에서 눌러 주세요");b.parentNode.querySelectorAll("button").forEach(x=>x.disabled=false)}}catch(err){alert("권한 응답 실패");b.parentNode.querySelectorAll("button").forEach(x=>x.disabled=false)}});
$("#list").addEventListener("scroll",()=>{const el=$("#list");stick=el.scrollHeight-el.scrollTop-el.clientHeight<60});
function renderMain(){
  const c=current();
  $("#topav").outerHTML=avatarOf(c).replace('class="av','id="topav" class="av');
  $("#title").textContent=c.name;
  $("#sub").textContent=c.sub;
  const wd=$("#wd");
  if(c.kind==="team"){wd.style.display="";wd.disabled=false;wd.textContent="📂 "+(bn(SET.workDir)||"작업 폴더");wd.title="팀 작업 폴더: "+SET.workDir+" (눌러서 바꾸기)"}
  else if(c.kind==="ses"){wd.style.display="";wd.disabled=true;wd.textContent="📂 "+bn(c.dir||SET.projectDir);wd.title="이 세션의 폴더: "+(c.dir||SET.projectDir)}
  else{wd.style.display="none"}
  $("#t").placeholder=c.kind==="team"?"단체방에 말하기 — "+(MEMBERS[0]?MEMBERS[0].name+" "+MEMBERS[0].role:"리더")+"님이 업무를 나눠요":c.kind==="dm"?c.name+"님에게 메시지":"이 세션에 지시 보내기";
  const msgs=room.filter(m=>chOf(m)===c.ch);
  const list=$("#list");
  let html=c.kind==="ses"?'<div class="hint">이 방은 헬피 세션과 연결돼 있어요. 세션의 작업 기록이 여기 올라오고, 보낸 톡은 세션에 바로 지시로 들어가요.</div>':
    c.kind==="dm"?'<div class="hint">'+esc(c.name)+'님과의 1:1 대화예요. 실제 업무는 단체방에 말하면 팀으로 진행돼요.</div>':"";
  if(!msgs.length){list.innerHTML=html+'<div class="empty">아직 대화가 없어요. 첫 메시지를 보내 보세요.</div>';return}
  let prev=null;
  html+=msgs.map(m=>{
    const mine=m.kind==="user";
    const key=mine?"me":(m.pid||m.agent);
    const cont=prev&&prev.key===key&&m.t-prev.t<60000;
    prev={key:key,t:m.t};
    const txt=HIDE&&!mine?"•••":m.text;
    const bub=m.perm&&m.status==="doing"
      ?'<div class="bub perm">'+esc(m.text)+'<div class="pbtn"><button data-perm="'+esc(m.perm.id)+'" data-r="once">이번만 허용</button><button data-perm="'+esc(m.perm.id)+'" data-r="always">항상 허용</button><button class="no" data-perm="'+esc(m.perm.id)+'" data-r="reject">거절</button></div></div>'
      :m.status==="doing"
      ?'<div class="bub doing"><span class="dot"></span><span class="dot"></span><span class="dot"></span> '+esc(m.text==="입력 중"?"":(m.text||"작업 중"))+'</div>'
      :(txt||!(m.files&&m.files.length)?'<div class="bub">'+esc(txt)+'</div>':"");
    const fl=(m.files&&m.files.length)?'<div class="files">'+m.files.map(f=>/^image[/](png|jpe?g|gif|webp)$/.test(f.mime||"")
      ?'<a href="/file/'+esc(f.id)+'" target="_blank"><img class="thumb" src="/file/'+esc(f.id)+'" alt="'+esc(f.name)+'"></a>'
      :'<a class="fl" href="/file/'+esc(f.id)+'">📎 '+esc(f.name)+' <span style="color:#888">'+fsize(f.size||0)+'</span></a>').join("")+'</div>':"";
    const pname=m.pname||m.agent||"";
    const who=pname+(m.prole?" · "+m.prole:"");
    const av=m.pid?img(m.pid):esc(String(pname).slice(0,1));
    return '<div class="row'+(mine?" me":"")+(cont?" cont":"")+'"><div class="av">'+av+'</div>'+
      '<div class="body">'+(mine?"":'<span class="who">'+esc(who)+'</span>')+
      '<div class="line">'+bub+'<span class="time">'+(mine&&m.status==="queued"?'<span class="unread">1</span> ':"")+hhmm(m.t)+'</span></div>'+fl+'</div></div>';
  }).join("");
  list.innerHTML=html;
  if(stick)list.scrollTop=list.scrollHeight;
  const l=msgs[msgs.length-1];if(l&&(seen[sk(ch)]||0)<l.t){seen[sk(ch)]=l.t;saveSeen()}
}
function render(){renderSide();renderMain()}
function open(c){ch=c;localStorage.setItem("room.ch",ch);stick=true;document.body.classList.add("open");render();$("#t").focus()}
$("#chats").addEventListener("click",e=>{const it=e.target.closest(".it");if(it)open(it.dataset.ch)});
$("#modes").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b||b.dataset.th===THEME.id)return;try{await fetch("/theme",{method:"POST",headers:{"content-type":"application/json","x-helpy-room":"1"},body:JSON.stringify({id:b.dataset.th})})}catch{}});
$("#ttl").addEventListener("click",async()=>{const v=prompt("팀원들이 나를 뭐라고 부를까요? (비우면 기본값 "+(THEME.defaultTitle||"")+")",THEME.userTitle||"");if(v===null)return;try{await fetch("/title",{method:"POST",headers:{"content-type":"application/json","x-helpy-room":"1"},body:JSON.stringify({title:v})})}catch{}});
$("#back").addEventListener("click",()=>{document.body.classList.remove("open");renderSide()});
async function loadSessions(){
  try{const d=await (await fetch("/sessions?dir="+encodeURIComponent(SET.projectDir||""))).json();sessions=d.sessions||[];renderSide()}catch{}
}
async function loadProjects(){
  try{
    const d=await (await fetch("/projects")).json();projects=d.projects||[];if(d.settings)SET=d.settings;
    const sel=$("#proj");const cur=SET.projectDir;
    const opts=projects.slice();if(cur&&!opts.some(p=>p.dir===cur))opts.unshift({dir:cur,name:bn(cur)});
    sel.innerHTML=opts.map(p=>'<option value="'+esc(p.dir)+'">📁 '+esc(p.name)+'</option>').join("");sel.value=cur;sel.title=cur;
  }catch{}
}
$("#proj").addEventListener("change",async e=>{
  const dir=e.target.value;
  try{const r=await (await fetch("/settings",{method:"POST",headers:{"content-type":"application/json","x-helpy-room":"1"},body:JSON.stringify({projectDir:dir})})).json();if(r.settings)SET=r.settings}catch{}
  sessions=[];renderSide();loadSessions();render();
});
loadProjects().then(loadSessions);
setInterval(loadSessions,20000);
function connect(){
  const es=new EventSource("/events");
  es.onmessage=e=>{const d=JSON.parse(e.data);if(d.build){if(window.BUILD&&window.BUILD!==d.build){location.reload();return}window.BUILD=d.build}if(d.theme){THEME=d.theme;MEMBERS=d.theme.members||MEMBERS}if(d.settings){const pj=SET.projectDir;SET=d.settings;if(pj&&pj!==SET.projectDir){loadProjects();loadSessions()}}roomAll=d.room||[];room=roomAll.filter(m=>chOf(m).startsWith("ses:")||(m.th||"company")===THEME.id);busy={};room.forEach(m=>{if(m.status==="doing")busy[chOf(m)]=1});render()};
  es.onerror=()=>{es.close();setTimeout(connect,1500)};
}
connect();
$("#clr").addEventListener("click",async()=>{
  const c=current();
  if(!confirm("「"+c.name+"」 대화 기록을 지울까요?"))return;
  try{await fetch("/room/clear",{method:"POST",headers:{"content-type":"application/json","x-helpy-room":"1"},body:JSON.stringify({ch:c.ch})})}catch{}
});
async function send(){
  const t=$("#t").value.trim();
  if(pending.some(p=>p.up)){return}
  const ids=pending.map(p=>p.id);
  if(!t&&!ids.length)return;
  $("#t").value="";
  const keep=pending;pending=[];renderAtt();
  const c=current();
  try{
    const r=await fetch("/say",{method:"POST",headers:{"content-type":"application/json","x-helpy-room":"1"},body:JSON.stringify({text:t,ch:c.ch,title:c.name,files:ids})});
    if(!r.ok) throw new Error("fail");
    stick=true;
  }catch{ $("#t").value=t; pending=keep; renderAtt(); }
}
function renderAtt(){
  const a=$("#att");a.classList.toggle("on",pending.length>0);
  a.innerHTML=pending.map((p,i)=>'<span class="chip'+(p.up?" up":"")+'"><span>📎 '+esc(p.name)+' · '+(p.up?"올리는 중":fsize(p.size))+'</span><b data-i="'+i+'">×</b></span>').join("");
}
$("#att").addEventListener("click",e=>{const b=e.target.closest("b");if(b){pending.splice(Number(b.dataset.i),1);renderAtt()}});
async function upload(fileList){
  const files=[...fileList];if(!files.length)return;
  const c=current();
  const marks=files.map(f=>({name:f.name,size:f.size,up:true}));pending.push(...marks);renderAtt();
  const fd=new FormData();fd.append("ch",c.ch);files.forEach(f=>fd.append("file",f));
  try{
    const r=await (await fetch("/upload",{method:"POST",headers:H,body:fd})).json();
    if(!r.ok)throw new Error(r.error||"업로드 실패");
    pending=pending.filter(p=>!marks.includes(p)).concat(r.files.map(f=>({id:f.id,name:f.name,size:f.size})));
  }catch(err){pending=pending.filter(p=>!marks.includes(p));alert("첨부 실패: "+(err.message||err))}
  renderAtt();
}
$("#clip").addEventListener("click",()=>$("#fi").click());
$("#fi").addEventListener("change",e=>{upload(e.target.files);e.target.value=""});
const MAIN=$("#main");
MAIN.addEventListener("dragover",e=>{e.preventDefault();MAIN.classList.add("drag")});
MAIN.addEventListener("dragleave",e=>{if(e.target===MAIN)MAIN.classList.remove("drag")});
MAIN.addEventListener("drop",e=>{e.preventDefault();MAIN.classList.remove("drag");if(e.dataTransfer&&e.dataTransfer.files.length)upload(e.dataTransfer.files)});
$("#t").addEventListener("paste",e=>{const fs=e.clipboardData&&e.clipboardData.files;if(fs&&fs.length){e.preventDefault();upload(fs)}});
let fmDir="";
async function fmOpen(dir){
  try{
    const d=await (await fetch("/folders?dir="+encodeURIComponent(dir||""))).json();
    fmDir=d.dir;$("#fmp").textContent=tail(d.dir);$("#fmup").disabled=!d.parent;$("#fmup").dataset.p=d.parent||"";
    $("#fml").innerHTML=(d.folders||[]).map(f=>'<div data-p="'+esc(f.path)+'">📁 '+esc(f.name)+'</div>').join("")||'<div style="color:#999;cursor:default">하위 폴더 없음</div>';
    $("#fmq").innerHTML=projects.map(p=>'<button data-p="'+esc(p.dir)+'">'+esc(p.name)+'</button>').join("")+(SET.home?'<button data-p="'+esc(SET.home)+'">🏠 홈</button>':"");
    $("#fm").classList.add("on");
  }catch{}
}
$("#wd").addEventListener("click",()=>{if(!$("#wd").disabled)fmOpen(SET.workDir)});
$("#fml").addEventListener("click",e=>{const d=e.target.closest("[data-p]");if(d)fmOpen(d.dataset.p)});
$("#fmq").addEventListener("click",e=>{const d=e.target.closest("[data-p]");if(d)fmOpen(d.dataset.p)});
$("#fmup").addEventListener("click",()=>{const p=$("#fmup").dataset.p;if(p)fmOpen(p)});
$("#fmx").addEventListener("click",()=>$("#fm").classList.remove("on"));
$("#fmok").addEventListener("click",async()=>{
  try{const r=await (await fetch("/settings",{method:"POST",headers:{"content-type":"application/json","x-helpy-room":"1"},body:JSON.stringify({workDir:fmDir})})).json();if(r.settings)SET=r.settings;else alert(r.error||"선택 실패")}catch{}
  $("#fm").classList.remove("on");render();
});
$("#f").addEventListener("submit",e=>{e.preventDefault();send()});
$("#t").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}});
if(innerWidth>620||localStorage.getItem("room.ch"))document.body.classList.add("open");
render();
</script></body></html>`

// ── 팀룸 대화 (카톡형: 단톡방 / 팀원 1:1 / 헬피 세션) ─────────────────
// 방(ch): "team" = 단톡방, "dm:<pid>" = 팀원 1:1, "ses:<sessionID>" = 헬피 세션 방
// - 단톡방: 팀장이 먼저 듣고, 업무면 나눠 준 뒤 전용 '팀 작업' 세션에서 실제 팀 작업을 돌린다.
// - 1:1: 그 팀원만 대답한다(도구 없음).
// - 세션 방: 보낸 톡이 그 세션에 진짜 지시로 들어가고, 답이 오면 팀장이 전한다.

const CHAT_SESSION_PATH = () => fileURLToPath(new URL(".room-chat-session.json", import.meta.url))
const WORK_SESSION_PATH = () => fileURLToPath(new URL(".room-work-session.json", import.meta.url))
const TEAM_CMD_PATH = () => fileURLToPath(new URL("../commands/team.md", import.meta.url))
const CHAT_TOOLS_OFF: Record<string, boolean> = {
  bash: false, edit: false, write: false, read: false, glob: false, grep: false, list: false,
  task: false, webfetch: false, websearch: false, todowrite: false, todoread: false, patch: false,
  multiedit: false, skill: false, question: false, codesearch: false, lsp: false,
}

const CHAT_MEMBERS: Persona[] = [LEAD, ...PERSONAS]
const memberById = (id: string) => CHAT_MEMBERS.find((p) => p.id === id)

type Upload = { id: string; path: string; name: string; size: number; mime: string; dir: string }
type ChatJob = { text: string; userMsgId: number; ch: string; title?: string; files: Upload[] }
const chatQueue: ChatJob[] = []
let chatBusy = false
let chatClient: any = null
let chatSid: string | null = null
let workSids: Record<string, string> = {} // 작업 폴더 → 팀 작업 세션
const workQueue: { brief: string; dir: string; files: Upload[]; tasks: Task[]; th: string }[] = []
// 팀 작업 세션에서 지금 일하는 팀원: 세션 id → 말풍선
const activeWork = new Map<string, { bubble: number; p: Persona; tools: number; last: string; wait?: string }>()
let workBusy = false
const forwarded = new Map<string, number>() // 세션 방에서 보낸 지시 → 시각 (chat.message 중복 방지)

const isRoomSession = (id?: string) => !!id && (id === chatSid || Object.values(workSids).includes(id))

function rootOf(sessionID: string) {
  let id = sessionID
  for (let i = 0; i < 8; i++) {
    const s = S.sessions.get(id)
    if (!s?.parentID) break
    id = s.parentID
  }
  return id
}

function chOfSession(sessionID: string): string {
  if (!sessionID) return "team"
  const root = rootOf(sessionID)
  if (Object.values(workSids).includes(root)) return "team"
  return "ses:" + root
}

function roster() {
  return CHAT_MEMBERS.map((p) => `- ${p.id}: ${T().character[p.id] ?? tp(p).name}`).join("\n")
}

const COMMON_RULES = [
  "- 사용자를 부를 때는 반드시 지금 정해진 호칭만 쓴다. 최근 기록에 다른 호칭(사장님 등)이 있어도 따라 하지 않는다.",
  "- 실제 회사 메신저처럼 짧고 자연스러운 한국어 존댓말 구어체. 한 메시지는 1~3문장.",
  "- 이 대화에서는 도구를 쓸 수 없다. 파일을 읽거나 고치거나 실행했다고 거짓말하지 않는다.",
  "- 최근 기록에 실제 작업 보고가 있으면 그 내용만 근거로 말한다. 모르는 건 모른다고 한다.",
  "- 이모지는 가끔만, 'ㅎㅎ', 'ㅠㅠ' 정도는 자연스럽게.",
]

function teamSystem() {
  return [
    `너는 '${T().roomName}'(${T().workplace})의 구성원들을 연기한다. 메시지를 보내는 사람은 '${T().userTitle}'이다. 모두 ${T().userTitle}께 존댓말을 쓴다.`,
    "팀원 목록(id: 성격):",
    roster(),
    "",
    "단톡방 규칙:",
    `- ${tp(LEAD).role}(taeyoon, ${tp(LEAD).name})이 항상 먼저 ${T().userTitle} 말을 듣고 답한다.`,
    `- ${T().userTitle} 말이 실제로 처리할 일(조사, 구현, 수정, 검토, 검증, 분석, 문서 작성 등)이면:`,
    "  1) taeyoon이 무엇을 할지 한두 문장으로 정리하고, 이번 일에 맞는 구성원 1~3명에게 이름을 불러 할 일을 나눠 준다(예: '" + tp(memberById("seoyeon")!).name.slice(1) + " 선생님/씨는 관련 자료 조사, " + tp(memberById("minjae")!).name.slice(1) + " 선생님/씨는 결과 검증 부탁해요' — 학교면 '선생님', 회사면 '씨').",
    "  2) 이름이 불린 팀원 1~2명이 짧게 '넵, 맡겠습니다' 식으로 받는다. 아직 결과를 말하지 않는다.",
    `  3) "work"에 팀에게 넘길 업무 지시를 한 단락으로 쓴다: ${T().userTitle} 말을 구체화한다.`,
    '  4) "tasks"에 이름을 부른 구성원별 할 일을 실제로 할 순서대로 쓴다(1~3개, 예: 먼저 작성하는 사람, 그다음 확인하는 사람). taeyoon은 넣지 않는다.',
    "- 인사·잡담·질문처럼 작업이 필요 없는 말이면 work는 null·tasks는 [], taeyoon 포함 1~3명이 자연스럽게 답한다.",
    "- 애매하면 taeyoon이 한 가지만 되묻고 work는 null.",
    ...COMMON_RULES,
    "",
    '출력은 반드시 JSON 하나만: {"replies":[{"who":"<id>","text":"<메시지>"}],"work":null 또는 "<업무 지시>","tasks":[{"who":"<id>","task":"<그 사람이 할 일 한 문장>"}]} — 코드블록·설명 금지.',
  ].join("\n")
}

function dmSystem(p: Persona) {
  return [
    `너는 '${T().roomName}' 메신저에서 ${T().userTitle}과 1:1로 대화하는 ${tp(p).name}(${tp(p).role})이다. ${T().userTitle}께 존댓말을 쓴다.`,
    `성격: ${T().character[p.id] ?? tp(p).name}`,
    "",
    "1:1 규칙:",
    "- 너 혼자만 답한다. 1~2개 메시지.",
    `- 실제 작업을 맡기려는 말이면, 지금은 1:1이라 바로 착수할 수 없으니 단체방에서 ${tp(LEAD).role}(${tp(LEAD).name})께 말씀해 주시면 팀으로 바로 진행하겠다고 안내한다.`,
    ...COMMON_RULES,
    "",
    `출력은 반드시 JSON 하나만: {"replies":[{"who":"${p.id}","text":"<메시지>"}]} — 코드블록·설명 금지.`,
  ].join("\n")
}

function recentLines(ch: string, excludeId: number) {
  return S.room
    .filter((m) => (m.ch ?? "team") === ch && (ch.startsWith("ses:") || (m.th ?? "company") === theme) && m.id !== excludeId && m.status !== "doing")
    .slice(-14)
    .map((m) => `${m.kind === "user" ? T().userTitle : `${(m.pid && T().members[m.pid]?.name) || m.pname || m.agent}(${m.pid ?? "?"})`}: ${String(m.text).replace(/\s+/g, " ").slice(0, 200)}`)
    .join("\n")
}

// ── 프로젝트 · 작업 폴더 · 첨부 파일 ─────────────────────────────
const SETTINGS_PATH = () => fileURLToPath(new URL(".room-settings.json", import.meta.url))
const UPLOADS_PATH = () => fileURLToPath(new URL(".room-uploads.json", import.meta.url))
let baseDir = process.cwd()
let projectDir = ""
let workDir = ""
const sessionDir = new Map<string, string>()
const uploads = new Map<string, Upload>()
const MAX_UPLOAD = 25 * 1024 * 1024
let knownProjects: string[] = []

function safeDir(d: unknown): string | null {
  if (typeof d !== "string" || !d.trim()) return null
  const r = resolvePath(d.trim())
  const home = homedir()
  const inHome = r === home || r.startsWith(home + PATH_SEP)
  const inProject = [baseDir, ...knownProjects].some((k) => r === k || r.startsWith(k + PATH_SEP))
  if (!inHome && !inProject) return null
  try {
    if (!statSync(r).isDirectory()) return null
  } catch {
    return null
  }
  return r
}

async function loadSettings() {
  // 주의: 플러그인 초기화 중에는 opencode 서버(chatClient)를 부르면 안 된다 — 서버가 플러그인 로딩을 기다리는 중이라 서로 멈춘다.
  const projs = await helpyProjects()
  knownProjects = projs.map((p) => p.dir)
  try {
    const f = Bun.file(SETTINGS_PATH())
    if (await f.exists()) {
      const j = JSON.parse(await f.text())
      projectDir = safeDir(j?.projectDir) ?? ""
      workDir = safeDir(j?.workDir) ?? ""
    }
  } catch {}
  if (!projectDir) projectDir = projs[0]?.dir ?? baseDir
  if (!workDir) workDir = projectDir
  try {
    const f = Bun.file(UPLOADS_PATH())
    if (await f.exists()) {
      const j = JSON.parse(await f.text())
      for (const u of Array.isArray(j) ? j : []) if (u?.id && u?.path) uploads.set(String(u.id), u)
    }
  } catch {}
}

async function saveSettings() {
  try {
    await Bun.write(SETTINGS_PATH(), JSON.stringify({ projectDir, workDir }))
  } catch {}
}

async function saveUploads() {
  try {
    await Bun.write(UPLOADS_PATH(), JSON.stringify([...uploads.values()].slice(-300)))
  } catch {}
}

function settingsInfo() {
  return { projectDir, workDir, baseDir, home: homedir() }
}

function listFolders(dir: string) {
  const out: { name: string; path: string }[] = []
  try {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith(".") || e.name === "node_modules") continue
      out.push({ name: e.name, path: joinPath(dir, e.name) })
      if (out.length >= 300) break
    }
  } catch {}
  return out.sort((a, b) => a.name.localeCompare(b.name, "ko"))
}

// 헬피코드 앱이 저장하는 프로젝트 목록 (~/Library/Application Support/HelpyCode/projects.json)
const HELPY_PROJECTS_PATH = () => fileURLToPath(new URL("../../../../projects.json", import.meta.url))

async function helpyProjects(): Promise<{ dir: string; name: string }[]> {
  try {
    const f = Bun.file(HELPY_PROJECTS_PATH())
    if (!(await f.exists())) return []
    const j = JSON.parse(await f.text())
    return (Array.isArray(j?.projects) ? j.projects : [])
      .filter((p: any) => typeof p?.directory === "string" && p.directory)
      .map((p: any) => ({ dir: resolvePath(p.directory), name: String(p.name || basename(p.directory)) }))
  } catch {
    return []
  }
}

async function listProjects(): Promise<{ dir: string; name: string }[]> {
  const named = await helpyProjects()
  const names = new Map(named.map((p) => [p.dir, p.name]))
  const dirs = new Set<string>(named.map((p) => p.dir))
  try {
    const r = await chatClient?.project?.list?.()
    const arr = Array.isArray(r?.data) ? r.data : []
    for (const p of arr) {
      const w = String(p?.worktree ?? "")
      if (w && w !== "/" && !w.includes(PATH_SEP + "HelpyCode" + PATH_SEP + "chats" + PATH_SEP)) dirs.add(resolvePath(w)) // 헬피 일반 대화 폴더는 프로젝트가 아님
    }
  } catch (e) {
    console.error("[agent-status] project.list", e)
  }
  if (!dirs.size) dirs.add(baseDir)
  knownProjects = [...dirs]
  return [...dirs].filter((d) => {
    try {
      return statSync(d).isDirectory()
    } catch {
      return false
    }
  }).map((d) => ({ dir: d, name: names.get(d) ?? (basename(d) || d) }))
}

function dirForCh(ch: string) {
  if (ch.startsWith("ses:")) return sessionDir.get(ch.slice(4)) ?? projectDir
  return workDir || projectDir
}

function safeName(name: string) {
  const base = basename(String(name || "file")).replace(/[^\w.\-가-힣 ()]/g, "_").replace(/^\.+/, "").slice(-80)
  return base || "file"
}

async function saveUpload(file: File, ch: string): Promise<Upload> {
  if (file.size > MAX_UPLOAD) throw new Error("파일이 너무 커요 (최대 25MB)")
  const dir = dirForCh(ch)
  const up = joinPath(dir, ".helpy-room", "uploads")
  mkdirSync(up, { recursive: true })
  const d = new Date()
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}${String(d.getSeconds()).padStart(2, "0")}`
  const name = safeName(file.name)
  const path = joinPath(up, `${stamp}-${name}`)
  await Bun.write(path, file)
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16)
  const u: Upload = { id, path, name, size: file.size, mime: file.type || "application/octet-stream", dir }
  uploads.set(id, u)
  await saveUploads()
  return u
}

const TEXT_EXT = new Set([".txt", ".md", ".csv", ".json", ".tsv", ".html", ".css", ".js", ".ts", ".py", ".yml", ".yaml", ".xml", ".log"])

function fileNote(files: Upload[]) {
  if (!files.length) return ""
  return "\n\n[첨부 파일]\n" + files.map((f) => `- ${f.path} (${f.name}, ${Math.max(1, Math.round(f.size / 1024))}KB)`).join("\n")
}

async function fileSnippets(files: Upload[]) {
  let out = ""
  for (const f of files) {
    const isText = f.mime.startsWith("text/") || TEXT_EXT.has(extname(f.name).toLowerCase())
    if (!isText || f.size > 64 * 1024) {
      out += `\n[첨부: ${f.name}] (내용은 이 대화에서 볼 수 없음. 실제 작업 때 읽을 수 있음)`
      continue
    }
    try {
      out += `\n[첨부: ${f.name} 내용 일부]\n` + (await Bun.file(f.path).text()).slice(0, 4000)
    } catch {}
  }
  return out
}

const isV2 = () => (chatClient?.session?.prompt?.length ?? 1) >= 2

async function sdkCreateSession(title: string, dir?: string): Promise<string | null> {
  const c = chatClient
  const v2 = { title, ...(dir ? { directory: dir } : {}) }
  const v1 = { body: { title }, ...(dir ? { query: { directory: dir } } : {}) }
  for (const arg of isV2() ? [v2, v1] : [v1, v2]) {
    try {
      const r = await c.session.create(arg)
      if (r?.data?.id) return r.data.id
    } catch (e) {
      console.error("[agent-status] session create", e)
    }
  }
  return null
}

// 사용자가 헬피에서 마지막으로 쓴 모델 — 팀룸도 같은 모델로 부른다(기본 모델이 비어 있는 새 설치 대비)
let lastModel: { providerID: string; modelID: string } | null = null

async function loadModel() {
  // 헬피가 기억하는 최근 모델(state/opencode/model.json) — 파일만 읽는다
  const cands = [
    process.env.XDG_STATE_HOME ? joinPath(process.env.XDG_STATE_HOME, "opencode", "model.json") : "",
    fileURLToPath(new URL("../../../state/opencode/model.json", import.meta.url)),
  ].filter(Boolean)
  for (const f of cands) {
    try {
      const j = JSON.parse(await Bun.file(f).text())
      const r = Array.isArray(j?.recent) ? j.recent[0] : null
      if (r?.providerID && r?.modelID) {
        lastModel = { providerID: String(r.providerID), modelID: String(r.modelID) }
        return
      }
    } catch {}
  }
}

function errText(e: any) {
  const msg = e?.data?.message ?? e?.message
  const m = msg ? (e?.name && e.name !== "Error" && !String(msg).startsWith(e.name) ? e.name + ": " + msg : msg) : (e?.name ?? String(e ?? ""))
  return String(m).replace(/\s+/g, " ").slice(0, 160)
}

async function sdkPrompt(sid: string, body: any, dir?: string): Promise<any> {
  const c = chatClient
  if (!body.model && lastModel) body = { ...body, model: lastModel }
  const v2 = { sessionID: sid, ...(dir ? { directory: dir } : {}), ...body }
  const v1 = { path: { id: sid }, ...(dir ? { query: { directory: dir } } : {}), body }
  const errs: string[] = []
  for (const arg of isV2() ? [v2, v1] : [v1, v2]) {
    try {
      const r = await c.session.prompt(arg)
      if (r?.error) {
        errs.push(errText(r.error) + (r.error?.data?.message ? "" : " " + JSON.stringify(r.error).slice(0, 120)))
        continue
      }
      const ie = r?.data?.info?.error
      if (ie && !textOf(r.data)) throw new Error((ie.name ? ie.name + ": " : "") + errText(ie))
      if (r?.data?.parts || r?.data?.info) return r.data
    } catch (e) {
      errs.push(errText(e))
    }
  }
  throw new Error(errs.length ? errs[0] + (errs[1] && errs[1] !== errs[0] ? " · 다른 호출 방식: " + errs[1] : "") : "prompt failed")
}

async function readSid(path: () => string): Promise<string | null> {
  try {
    const f = Bun.file(path())
    if (await f.exists()) {
      const j = JSON.parse(await f.text())
      if (j?.id) return String(j.id)
    }
  } catch {}
  return null
}

async function loadTheme() {
  try {
    const f = Bun.file(THEME_PATH())
    if (await f.exists()) {
      const j = JSON.parse(await f.text())
      if (j?.id && j.id in THEMES) theme = j.id
      if (j?.titles && typeof j.titles === "object") for (const k of Object.keys(THEMES)) if (j.titles[k]) titles[k as ThemeId] = cleanTitle(j.titles[k])
    }
  } catch {}
}

async function loadRoomSessions() {
  // 단톡방 세션은 폴더를 정해서 만든다. 폴더 기록이 없는 예전 세션은 버리고 새로 만든다(윈도우에서 서버 기본 폴더로 열려 오류가 났다)
  try {
    const j = JSON.parse(await Bun.file(CHAT_SESSION_PATH()).text())
    if (j?.id && j?.dir) {
      chatSid = String(j.id)
      chatDir = String(j.dir)
    }
  } catch {}
  try {
    const f = Bun.file(WORK_SESSION_PATH())
    if (await f.exists()) {
      const j = JSON.parse(await f.text())
      if (j?.byDir && typeof j.byDir === "object") workSids = j.byDir
      else if (j?.id) workSids = { [baseDir]: String(j.id) }
    }
  } catch {}
}

let chatDir = ""
async function ensureChatSession(): Promise<string | null> {
  if (chatSid) return chatSid
  chatDir = projectDir || baseDir
  chatSid = await sdkCreateSession("헬피 팀룸 · 단톡방", chatDir)
  if (chatSid) await Bun.write(CHAT_SESSION_PATH(), JSON.stringify({ id: chatSid, dir: chatDir, at: now() }))
  return chatSid
}

async function ensureWorkSession(dir: string): Promise<string | null> {
  if (workSids[dir]) return workSids[dir]
  const sid = await sdkCreateSession("헬피 팀룸 · 팀 작업 (" + basename(dir) + ")", dir)
  if (sid) {
    workSids[dir] = sid
    await Bun.write(WORK_SESSION_PATH(), JSON.stringify({ byDir: workSids, at: now() }))
  }
  return sid
}

function textOf(data: any) {
  return (data?.parts ?? [])
    .filter((p: any) => p?.type === "text" && p?.text && !p?.synthetic)
    .map((p: any) => String(p.text))
    .join("\n")
    .trim()
}

type Task = { who: string; task: string }
type Out = { replies: { who: string; text: string }[]; work: string | null; tasks: Task[] }
function parseOut(raw: string): Out {
  const t = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim()
  const a = t.indexOf("{")
  const b = t.lastIndexOf("}")
  if (a >= 0 && b > a) {
    try {
      const j = JSON.parse(t.slice(a, b + 1))
      const list = Array.isArray(j?.replies) ? j.replies : []
      const replies = list
        .map((r: any) => ({ who: String(r?.who ?? "").toLowerCase(), text: String(r?.text ?? "").trim() }))
        .filter((r: any) => r.text && memberById(r.who))
        .slice(0, 4)
      const work = typeof j?.work === "string" && j.work.trim() ? j.work.trim().slice(0, 2000) : null
      const tasks: Task[] = (Array.isArray(j?.tasks) ? j.tasks : [])
        .map((r: any) => ({ who: String(r?.who ?? "").toLowerCase(), task: String(r?.task ?? "").trim().slice(0, 300) }))
        .filter((r: Task) => r.task && r.who !== LEAD.id && memberById(r.who))
        .slice(0, 3)
      if (replies.length) return { replies, work, tasks: work ? tasks : [] }
    } catch {}
  }
  return { replies: t ? [{ who: LEAD.id, text: t.slice(0, 600) }] : [], work: null, tasks: [] }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function typingBubble(p: Persona, ch: string, text = "입력 중") {
  const q = tp(p)
  return pushRoom({ kind: "member", agent: q.name, pid: q.id, pname: q.name, prole: q.role, text, status: "doing", ch })
}

function fillBubble(id: number | undefined, p: Persona, text: string) {
  const row = id ? S.room.find((m) => m.id === id) : undefined
  if (row) {
    const q = tp(p)
    Object.assign(row, { agent: q.name, pid: q.id, pname: q.name, prole: q.role, text, status: "done", t: now() })
    schedulePersist()
  }
}

async function talk(system: string, prompt: string): Promise<string> {
  const body = () => ({ system, tools: CHAT_TOOLS_OFF, parts: [{ type: "text", text: prompt }] })
  const sid = await ensureChatSession()
  if (!sid) throw new Error("대화 세션을 만들지 못함")
  try {
    return textOf(await sdkPrompt(sid, body(), chatDir || undefined))
  } catch (e) {
    // 세션이 지워졌을 때만 새로 만들어 한 번 더 (다른 오류마다 새 세션을 만들면 목록이 쌓인다)
    if (!/not.?found|404|no such session/i.test(errText(e))) throw e
    chatSid = null
    try { await Bun.write(CHAT_SESSION_PATH(), "{}") } catch {}
    const sid2 = await ensureChatSession()
    if (!sid2) throw e
    return textOf(await sdkPrompt(sid2, body(), chatDir || undefined))
  }
}

async function postReplies(ch: string, first: number | undefined, replies: { who: string; text: string }[], force?: Persona) {
  let bubble = first
  for (let i = 0; i < replies.length; i++) {
    const r = replies[i]
    const p = force ?? memberById(r.who) ?? LEAD
    if (bubble === undefined) {
      bubble = typingBubble(p, ch)
      broadcast()
      await sleep(Math.min(2600, 700 + r.text.length * 28))
    }
    fillBubble(bubble, p, r.text)
    broadcast()
    bubble = undefined
    if (i < replies.length - 1) await sleep(500 + Math.random() * 700)
  }
  if (bubble !== undefined) {
    S.room = S.room.filter((m) => m.id !== bubble)
    broadcast()
  }
}

function markRead(userMsgId: number) {
  const row = S.room.find((m) => m.id === userMsgId)
  if (row) row.status = "done"
}

async function runTeam(job: ChatJob) {
  const first = typingBubble(LEAD, "team")
  broadcast()
  let out: Out
  try {
    const raw = await talk(teamSystem(), ["[단톡방 최근 기록]", recentLines("team", job.userMsgId) || "(없음)", "", `[${T().userTitle} 새 메시지]`, job.text + (await fileSnippets(job.files))].join("\n"))
    out = parseOut(raw)
  } catch (e) {
    console.error("[agent-status] team chat", e)
    out = { replies: [{ who: LEAD.id, text: "앗, 지금 답을 못 드리고 있어요. 잠시 후 다시 말씀해 주시겠어요?\n(오류: " + errText(e) + ")" }], work: null, tasks: [] }
  }
  markRead(job.userMsgId)
  // 단체방은 팀장(리더)이 먼저 말한다
  const li = out.replies.findIndex((r) => r.who === LEAD.id)
  if (li > 0) out.replies.unshift(...out.replies.splice(li, 1))
  await postReplies("team", first, out.replies)
  if (out.work) {
    workQueue.push({ brief: out.work + "\n\n" + `${T().userTitle} 원문: ` + job.text + fileNote(job.files), dir: workDir || projectDir, files: job.files, tasks: out.tasks, th: theme })
    pumpWork()
  }
}

async function runDm(job: ChatJob, p: Persona) {
  const ch = "dm:" + p.id
  const first = typingBubble(p, ch)
  broadcast()
  let replies: { who: string; text: string }[]
  try {
    const raw = await talk(dmSystem(p), [`[${tp(p).name}님과 1:1 최근 기록]`, recentLines(ch, job.userMsgId) || "(없음)", "", `[${T().userTitle} 새 메시지]`, job.text + (await fileSnippets(job.files))].join("\n"))
    replies = parseOut(raw).replies
  } catch (e) {
    console.error("[agent-status] dm", e)
    replies = [{ who: p.id, text: "앗 죄송해요, 지금 답을 못 드리고 있어요. 다시 한번 보내 주시겠어요?\n(오류: " + errText(e) + ")" }]
  }
  markRead(job.userMsgId)
  await postReplies(ch, first, replies, p)
}

async function runSession(job: ChatJob, sid: string) {
  const ch = "ses:" + sid
  const bubble = typingBubble(LEAD, ch, "세션에서 작업 중")
  markRead(job.userMsgId)
  broadcast()
  const sent = job.text + fileNote(job.files)
  forwarded.set(sent.trim().slice(0, 500), now())
  let reply = ""
  try {
    reply = textOf(await sdkPrompt(sid, { parts: [{ type: "text", text: sent }] }, sessionDir.get(sid))) || "작업을 마쳤습니다. 자세한 내용은 세션 화면에서 확인해 주세요."
  } catch (e) {
    console.error("[agent-status] session prompt", e)
    reply = "그 세션에 지시를 넣지 못했어요. 세션이 다른 일을 하는 중이거나 지워졌을 수 있어요. 잠시 뒤 다시 보내 주세요."
  }
  fillBubble(bubble, LEAD, reply.slice(0, 1500))
  broadcast()
}

async function teamPrompt(brief: string) {
  try {
    const f = Bun.file(TEAM_CMD_PATH())
    if (await f.exists()) {
      const body = (await f.text()).replace(/^---[\s\S]*?---\s*/, "")
      if (body.includes("$ARGUMENTS")) return body.split("$ARGUMENTS").join(brief)
      return body + "\n\n작업: " + brief
    }
  } catch {}
  return "agent-team 스킬을 로드하고, 아래 작업을 팀으로 나눠 병렬로 수행한 뒤 결과를 보고해라.\n\n작업: " + brief
}

// 권한 요청: 요청 id → 방 메시지
const perms = new Map<string, { sid: string; msg: number }>()

function permDesc(pr: any) {
  const kind = String(pr.permission ?? pr.type ?? "권한")
  let pat: any = Array.isArray(pr.patterns) ? pr.patterns.join(", ") : pr.pattern
  if (Array.isArray(pat)) pat = pat.join(", ")
  const title = pr.title ? String(pr.title) : ""
  return (kind + (pat ? " · " + String(pat) : title ? " · " + title : "")).slice(0, 300)
}

function permAsked(pr: any) {
  const id = String(pr.id ?? pr.requestID ?? pr.permissionID ?? "")
  const sid = String(pr.sessionID ?? "")
  if (!id || !sid || sid === chatSid || perms.has(id)) return
  const w = workBubble(sid)
  const p = w?.p ?? LEAD
  const q = tp(p)
  const msg = pushRoom({
    kind: "member", agent: q.name, pid: q.id, pname: q.name, prole: q.role, status: "doing", ch: chOfSession(sid),
    text: "🔐 권한이 필요해요 — " + permDesc(pr) + "\n허용할까요?", perm: { id, sid },
  })
  perms.set(id, { sid, msg })
}

function permDone(id: string, reply: string) {
  const it = perms.get(id)
  if (!it) return
  perms.delete(id)
  const row = S.room.find((m) => m.id === it.msg)
  if (row) {
    const r = /always/.test(reply) ? "✅ 항상 허용했어요" : /reject|deny/.test(reply) ? "⛔ 거절했어요" : "✅ 이번만 허용했어요"
    row.text = row.text.replace(/\n허용할까요\?$/, "") + "\n" + r
    row.status = "done"
    schedulePersist()
  }
}

function sdkError(r: any) {
  return r && typeof r === "object" && r.error ? new Error(JSON.stringify(r.error).slice(0, 200)) : null
}

async function replyPermission(id: string, sid: string, reply: "once" | "always" | "reject") {
  const c = chatClient
  const dir = sessionDir.get(rootOf(sid)) ?? Object.keys(workSids).find((d) => workSids[d] === rootOf(sid))
  const tries: (() => Promise<any>)[] = []
  if (c?.permission?.reply) tries.push(() => c.permission.reply({ requestID: id, reply, ...(dir ? { directory: dir } : {}) }))
  if (c?.permission?.respond) tries.push(() => c.permission.respond({ sessionID: sid, permissionID: id, response: reply, ...(dir ? { directory: dir } : {}) }))
  if (c?.postSessionIdPermissionsPermissionId) tries.push(() => c.postSessionIdPermissionsPermissionId({ path: { id: sid, permissionID: id }, body: { response: reply }, ...(dir ? { query: { directory: dir } } : {}) }))
  if (c?.session?.permission?.reply) tries.push(() => c.session.permission.reply({ path: { id: sid, permissionID: id }, body: { response: reply } }))
  let last: any = new Error("SDK에 권한 응답 함수가 없음")
  for (const f of tries) {
    try {
      const r = await f()
      const e = sdkError(r)
      if (!e) return true
      last = e
    } catch (e) {
      last = e
    }
  }
  throw last
}

function shortArg(tool: string, args: any) {
  const a = args ?? {}
  const v = a.filePath ?? a.path ?? a.pattern ?? a.command ?? a.url ?? a.description ?? ""
  let t = String(v)
  if (a.filePath || a.path) t = basename(t)
  t = t.replace(/\s+/g, " ").trim()
  return t ? tool + " " + t.slice(0, 40) : tool
}

function workText(w: { tools: number; last: string; wait?: string }) {
  if (w.wait) return "⏳ 권한 승인 대기 · " + w.wait + " — 아래 버튼이나 HelpyCode에서 허용해 주세요"
  return w.tools ? "🛠 작업 중 · " + w.tools + "단계 · " + w.last : "🛠 작업 시작"
}

function workBubble(sessionID: string) {
  const w = activeWork.get(rootOf(sessionID))
  if (!w) return undefined
  return w
}

function refreshWork(w: { bubble: number; tools: number; last: string; wait?: string }) {
  const row = S.room.find((m) => m.id === w.bubble)
  if (row && row.status === "doing") {
    row.text = workText(w)
    schedulePersist()
  }
}

function memberPrompt(p: Persona, task: string, brief: string, dir: string, done: string[], total: number) {
  const q = tp(p)
  return [
    `[역할] 너는 ${T().roomName}의 ${q.name}(${q.role})이다. 성격: ${T().character[p.id] ?? q.role}`,
    `[내 담당] ${task}`,
    "[팀 전체 업무] " + brief,
    done.length ? "[앞서 끝난 동료 보고]\n" + done.join("\n") : "",
    "[작업 폴더] " + dir,
    "",
    "규칙:",
    "- 내 담당 부분만 이 폴더에서 실제로 도구를 써서 끝낸다. 다른 사람 담당은 하지 않는다.",
    "- 파일을 고쳤으면 고친 파일 경로를, 확인만 했으면 확인한 내용을 근거로 쓴다. 하지 않은 일을 했다고 쓰지 않는다.",
    `- 끝나면 ${T().userTitle}께 올리는 메신저 보고를 ${q.name}의 말투로 2~5문장 존댓말로 쓴다. 마크다운 표·제목은 쓰지 않는다.`,
    total > 1 ? `- 이 팀 작업은 ${total}명이 순서대로 한다.` : "",
  ].filter(Boolean).join("\n")
}

async function leadWrap(th: string, brief: string, reports: string[]) {
  const sys = [
    `너는 '${T().roomName}'의 ${tp(LEAD).name}(${tp(LEAD).role})이다. ${T().userTitle}께 팀 작업 결과를 단톡방 메시지로 마무리 보고한다.`,
    "- 팀원 보고에 있는 사실만 1~3문장으로 정리한다. 없는 내용을 지어내지 않는다.",
    ...COMMON_RULES,
    `출력은 반드시 JSON 하나만: {"replies":[{"who":"${LEAD.id}","text":"<메시지>"}]} — 코드블록·설명 금지.`,
  ].join("\n")
  try {
    const r = parseOut(await talk(sys, ["[업무] " + brief, "", "[팀원 보고]", ...reports].join("\n"))).replies
    if (r[0]?.text) return r[0].text
  } catch (e) {
    console.error("[agent-status] lead wrap", e)
  }
  return "다들 수고하셨습니다. 위 보고대로 마무리됐습니다."
}

async function pumpWork() {
  if (workBusy || !chatClient) return
  workBusy = true
  try {
    while (workQueue.length) {
      const item = workQueue.shift()!
      const brief = item.brief
      let sid: string | null = null
      try {
        sid = await ensureWorkSession(item.dir)
      } catch (e) {
        console.error("[agent-status] work session", e)
      }
      if (!sid) {
        pushRoom({ kind: "member", agent: tp(LEAD).name, pid: LEAD.id, text: "팀 작업 세션을 열지 못했습니다. 잠시 뒤 다시 지시해 주시면 바로 진행하겠습니다.", status: "done", ch: "team" })
        broadcast()
        continue
      }
      if (!item.tasks.length) {
        // 담당이 정해지지 않은 일: 예전처럼 팀 작업 명령으로 한 번에
        const bubble = typingBubble(LEAD, "team", "🛠 팀 작업 진행 중 · 📂 " + basename(item.dir))
        activeWork.set(sid, { bubble, p: LEAD, tools: 0, last: "" })
        broadcast()
        let report = ""
        try {
          report = textOf(await sdkPrompt(sid, { parts: [{ type: "text", text: (await teamPrompt(brief)) + "\n\n작업 폴더: " + item.dir }] }, item.dir))
          report = report ? "📋 결과 보고드립니다.\n\n" + report : "작업은 끝났는데 보고 내용이 비어 있네요. 「헬피 팀룸 · 팀 작업」 세션에서 확인 부탁드립니다."
        } catch (e) {
          console.error("[agent-status] team work", e)
          report = "팀 작업을 진행하지 못했습니다. 잠시 뒤 다시 지시해 주시면 바로 진행하겠습니다.\n(오류: " + errText(e) + ")"
        }
        activeWork.delete(sid)
        fillBubble(bubble, LEAD, report.slice(0, 2500))
        broadcast()
        continue
      }
      // 팀원이 한 명씩 받아서 일한다
      const done: string[] = []
      const total = item.tasks.length
      for (let i = 0; i < total; i++) {
        const t = item.tasks[i]
        const p = memberById(t.who) ?? LEAD
        const q = tp(p)
        const bubble = typingBubble(p, "team", "🛠 작업 시작")
        const w = { bubble, p, tools: 0, last: "" }
        activeWork.set(sid, w)
        broadcast()
        let report = ""
        try {
          report = textOf(await sdkPrompt(sid, { parts: [{ type: "text", text: memberPrompt(p, t.task, brief, item.dir, done, total) }] }, item.dir))
          if (!report) report = "작업은 마쳤는데 보고가 비었습니다. 팀 작업 세션에서 확인 부탁드립니다."
        } catch (e) {
          console.error("[agent-status] member work", e)
          report = "맡은 일을 진행하지 못했습니다. 세션이 다른 일을 하고 있거나 연결이 끊겼을 수 있어요.\n(오류: " + errText(e) + ")"
        }
        activeWork.delete(sid)
        const head = w.tools ? "✅ " + t.task.slice(0, 60) + " (" + w.tools + "단계)\n" : "✅ " + t.task.slice(0, 60) + "\n"
        fillBubble(bubble, p, (head + report).slice(0, 2000))
        done.push(`- ${q.name}(${q.role}): ${report.replace(/\s+/g, " ").slice(0, 600)}`)
        broadcast()
        await sleep(400)
      }
      const wrap = typingBubble(LEAD, "team")
      broadcast()
      fillBubble(wrap, LEAD, await leadWrap(item.th, brief, done))
      broadcast()
    }
  } finally {
    workBusy = false
  }
}

async function pumpChat() {
  if (chatBusy || !chatClient) return
  chatBusy = true
  try {
    while (chatQueue.length) {
      const job = chatQueue.shift()!
      if (job.ch.startsWith("ses:")) {
        runSession(job, job.ch.slice(4)) // 오래 걸릴 수 있어 기다리지 않는다
      } else if (job.ch.startsWith("dm:")) {
        await runDm(job, memberById(job.ch.slice(3)) ?? LEAD)
      } else {
        await runTeam(job)
      }
    }
  } finally {
    chatBusy = false
  }
}

function validCh(ch: string) {
  if (ch === "team") return true
  if (ch.startsWith("dm:")) return !!memberById(ch.slice(3))
  return /^ses:ses_[A-Za-z0-9]+$/.test(ch)
}

async function listSessions(dir: string): Promise<{ id: string; title: string; updated: number; dir: string }[]> {
  if (!chatClient) return []
  const tries = isV2() ? [{ directory: dir, roots: true }, { query: { directory: dir } }] : [{ query: { directory: dir } }, { directory: dir, roots: true }]
  let arr: any[] = []
  for (const arg of tries) {
    try {
      const r = await chatClient.session.list(arg)
      const got = Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.items) ? r.data.items : []
      const matches = got.filter((x: any) => !x?.directory || resolvePath(String(x.directory)) === dir)
      if (got.length && !matches.length) continue // 다른 폴더 것이 왔으면 다른 호출 모양으로
      arr = matches
      break
    } catch (e) {
      console.error("[agent-status] session.list", e)
    }
  }
  const out = arr
    .filter((x) => x?.id && !x.parentID && !isRoomSession(x.id))
    .map((x) => ({ id: String(x.id), title: String(x.title || "제목 없음"), updated: Number(x.time?.updated ?? x.time?.created ?? 0), dir: x.directory ? resolvePath(String(x.directory)) : dir }))
    .sort((a, b) => b.updated - a.updated)
    .slice(0, 30)
  for (const x of out) sessionDir.set(x.id, x.dir)
  return out
}

const AVATAR_DIR = () => fileURLToPath(new URL("avatars/", import.meta.url))

function startServer() {
  if (S.server) return
  const B = (globalThis as any).Bun
  if (!B?.serve) return
  for (let i = 0; i < 10; i++) {
    const port = PORT_START + i
    try {
      S.server = B.serve({
        port,
        hostname: "127.0.0.1",
        idleTimeout: 0,
        async fetch(req: Request) {
          const url = new URL(req.url)
          // 보호: 다른 웹사이트가 이 로컬 서버로 지시를 보내지 못하게 (호스트·출처·전용 헤더 확인)
          {
            const host = (req.headers.get("host") || "").toLowerCase()
            const okHosts = [`127.0.0.1:${S.port}`, `localhost:${S.port}`]
            if (!okHosts.includes(host)) return new Response("forbidden", { status: 403 })
            if (req.method !== "GET" && req.method !== "HEAD") {
              const origin = req.headers.get("origin")
              if (origin && !okHosts.map((h) => "http://" + h).includes(origin)) return new Response("forbidden", { status: 403 })
              if (req.headers.get("x-helpy-room") !== "1") return new Response("forbidden", { status: 403 })
            }
          }
          if (url.pathname === "/events") {
            let ctrl: any
            const stream = new ReadableStream({
              start(c) {
                ctrl = c
                S.clients.add(c)
                c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(snapshot())}\n\n`))
              },
              cancel() {
                if (ctrl) S.clients.delete(ctrl)
              },
            })
            return new Response(stream, {
              headers: {
                "content-type": "text/event-stream",
                "cache-control": "no-cache",
                connection: "keep-alive",
              },
            })
          }
          if (url.pathname === "/room") {
            return new Response(ROOM_HTML, {
              headers: {
                "content-type": "text/html; charset=utf-8",
                "cache-control": "no-store",
                "x-content-type-options": "nosniff",
                "referrer-policy": "no-referrer",
              },
            })
          }
          if (url.pathname.startsWith("/avatar/")) {
            const id = (url.pathname.split("/").pop() || "").replace(/\.(svg|png)$/i, "").replace(/[^a-z]/g, "")
            if (id) {
              const th = url.searchParams.get("t") === "school" ? "school" : url.searchParams.get("t") === "company" ? "company" : theme
              const themed = Bun.file(AVATAR_DIR() + (th === "school" ? "school/" : "") + id + ".png")
              const png = (await themed.exists()) ? themed : Bun.file(AVATAR_DIR() + id + ".png")
              if (await png.exists()) {
                return new Response(png, { headers: { "content-type": "image/png", "cache-control": "no-cache" } })
              }
            }
            const svg = AVATARS[id]
            if (!svg) return new Response("not found", { status: 404 })
            return new Response(svg, {
              headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=3600" },
            })
          }
          if (url.pathname === "/room/clear" && req.method === "POST") {
            let clearCh = ""
            try {
              const body: any = await req.json()
              clearCh = String(body?.ch ?? "")
            } catch {}
            if (clearCh && validCh(clearCh)) {
              S.room = S.room.filter((m) => !((m.ch ?? "team") === clearCh && (clearCh.startsWith("ses:") || (m.th ?? "company") === theme)))
              await persistHistory()
              broadcast()
              return Response.json({ ok: true })
            }
            S.room = []
            roomSeq = 0
            S.taskByChild.clear()
            S.roomBySession.clear()
            await persistHistory()
            broadcast()
            return Response.json({ ok: true })
          }
          if (url.pathname === "/inbox") {
            const f = Bun.file(INBOX_PATH())
            const txt = (await f.exists()) ? await f.text() : ""
            return new Response(txt, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } })
          }
          if (url.pathname === "/say" && req.method === "POST") {
            let text = ""
            let ch = "team"
            let title = ""
            let fileIds: unknown = []
            try {
              const body: any = await req.json()
              text = String(body?.text ?? "").trim().slice(0, 2000)
              ch = String(body?.ch ?? "team")
              title = String(body?.title ?? "").slice(0, 80)
              fileIds = body?.files
            } catch {}
            if (!validCh(ch)) return Response.json({ ok: false, error: "bad channel" }, { status: 400 })
            const files: Upload[] = Array.isArray(fileIds)
              ? (fileIds.map((i) => uploads.get(String(i))).filter(Boolean).slice(0, 10) as Upload[])
              : []
            if (!text && !files.length) return Response.json({ ok: false, error: "empty" }, { status: 400 })
            try {
              const f = Bun.file(INBOX_PATH())
              const prev = (await f.exists()) ? await f.text() : ""
              await Bun.write(INBOX_PATH(), prev + JSON.stringify({ t: Date.now(), text }) + "\n")
            } catch (e) {
              console.error("[agent-status] inbox write", e)
            }
            const userMsgId = pushRoom({
              kind: "user", agent: "나", text, status: "queued", ch,
              files: files.length ? files.map((f) => ({ id: f.id, name: f.name, size: f.size, mime: f.mime })) : undefined,
            })
            broadcast()
            chatQueue.push({ text: text || "(첨부 파일을 보냈습니다)", userMsgId, ch, title, files })
            pumpChat()
            return Response.json({ ok: true })
          }
          if (url.pathname === "/perm" && req.method === "POST") {
            let id = ""
            let reply = ""
            try {
              const body: any = await req.json()
              id = String(body?.id ?? "")
              reply = String(body?.reply ?? "")
            } catch {}
            const it = perms.get(id)
            if (!it || !["once", "always", "reject"].includes(reply)) return Response.json({ ok: false, error: "없는 요청이거나 이미 답한 요청" }, { status: 400 })
            try {
              await replyPermission(id, it.sid, reply as any)
              permDone(id, reply)
              broadcast()
              return Response.json({ ok: true })
            } catch (e: any) {
              console.error("[agent-status] perm reply", e)
              return Response.json({ ok: false, error: String(e?.message ?? e).slice(0, 200) }, { status: 502 })
            }
          }
          if (url.pathname === "/title" && req.method === "POST") {
            let t = ""
            try {
              t = cleanTitle(((await req.json()) as any)?.title)
            } catch {}
            if (t && t !== THEMES[theme].userTitle) titles[theme] = t
            else delete titles[theme] // 비우면 기본 호칭으로
            try { await Bun.write(THEME_PATH(), JSON.stringify({ id: theme, titles })) } catch {}
            broadcast()
            return Response.json({ ok: true, theme: themeInfo() })
          }
          if (url.pathname === "/theme" && req.method === "POST") {
            let id = ""
            try {
              id = String(((await req.json()) as any)?.id ?? "")
            } catch {}
            if (!(id in THEMES)) return Response.json({ ok: false, error: "bad theme" }, { status: 400 })
            theme = id as ThemeId
            try { await Bun.write(THEME_PATH(), JSON.stringify({ id: theme, titles })) } catch {}
            broadcast()
            return Response.json({ ok: true, theme: themeInfo() })
          }
          if (url.pathname === "/sessions") {
            const d = safeDir(url.searchParams.get("dir")) ?? projectDir
            return Response.json({ dir: d, sessions: await listSessions(d) })
          }
          if (url.pathname === "/projects") {
            return Response.json({ projects: await listProjects(), settings: settingsInfo() })
          }
          if (url.pathname === "/folders") {
            const d = safeDir(url.searchParams.get("dir") || workDir) ?? (workDir || projectDir)
            const home = homedir()
            const up = resolvePath(d, "..")
            return Response.json({ dir: d, parent: safeDir(up) && up !== d ? up : null, home, folders: listFolders(d) })
          }
          if (url.pathname === "/settings" && req.method === "POST") {
            let body: any = {}
            try {
              body = await req.json()
            } catch {}
            if (body.projectDir !== undefined) {
              const d = safeDir(body.projectDir)
              if (!d) return Response.json({ ok: false, error: "폴더를 찾을 수 없어요" }, { status: 400 })
              projectDir = d
              if (!body.workDir) workDir = d
            }
            if (body.workDir !== undefined) {
              const d = safeDir(body.workDir)
              if (!d) return Response.json({ ok: false, error: "폴더를 찾을 수 없어요" }, { status: 400 })
              workDir = d
            }
            await saveSettings()
            broadcast()
            return Response.json({ ok: true, settings: settingsInfo() })
          }
          if (url.pathname === "/upload" && req.method === "POST") {
            try {
              const form = await req.formData()
              const ch = String(form.get("ch") ?? "team")
              if (!validCh(ch)) return Response.json({ ok: false, error: "bad channel" }, { status: 400 })
              const out: any[] = []
              for (const v of form.getAll("file")) {
                if (typeof v === "string") continue
                const u = await saveUpload(v as File, ch)
                out.push({ id: u.id, name: u.name, size: u.size, mime: u.mime, path: u.path })
              }
              return Response.json({ ok: true, files: out })
            } catch (e: any) {
              return Response.json({ ok: false, error: String(e?.message ?? e).slice(0, 200) }, { status: 400 })
            }
          }
          if (url.pathname.startsWith("/file/")) {
            const u = uploads.get(url.pathname.slice(6).replace(/[^a-z0-9]/g, ""))
            if (!u) return new Response("not found", { status: 404 })
            const f = Bun.file(u.path)
            if (!(await f.exists())) return new Response("gone", { status: 404 })
            const inline = /^image\/(png|jpe?g|gif|webp)$/.test(u.mime)
            return new Response(f, {
              headers: {
                "content-type": inline ? u.mime : "application/octet-stream",
                "content-disposition": (inline ? "inline" : "attachment") + "; filename*=UTF-8''" + encodeURIComponent(u.name),
                "x-content-type-options": "nosniff",
                "cache-control": "no-store",
              },
            })
          }
          if (url.pathname === "/state") {
            return Response.json(snapshot())
          }
          return new Response(HTML, {
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "no-store",
              "x-content-type-options": "nosniff",
              "referrer-policy": "no-referrer",
            },
          })
        },
      })
      S.port = port
      console.error(`[agent-status] http://127.0.0.1:${port}`)
      setInterval(broadcast, 2000)
      return
    } catch {
      S.server = null
    }
  }
}

function upsert(sessionID: string, agent?: string, providerID?: string, modelID?: string) {
  let s = S.sessions.get(sessionID)
  if (!s) {
    s = {
      id: sessionID,
      agent: agent || "agent",
      providerID: providerID || "?",
      modelID: modelID || "?",
      startedAt: now(),
      lastAt: now(),
      idle: false,
      tools: 0,
    }
    S.sessions.set(sessionID, s)
    pushEv(s, "start", "세션 시작")
  }
  if (agent) s.agent = agent
  if (providerID) s.providerID = providerID
  if (modelID) s.modelID = modelID
  s.lastAt = now()
  s.idle = false
  return s
}

export const AgentStatus = async (ctx: any) => {
  if (ctx?.client) chatClient = ctx.client
  try {
    const names = (o: any) => (o ? [...new Set([...Object.keys(o), ...Object.getOwnPropertyNames(Object.getPrototypeOf(o) ?? {})])].filter((k) => k !== "constructor") : [])
    await Bun.write(fileURLToPath(new URL("./.room-sdk.json", import.meta.url)), JSON.stringify({ at: new Date().toISOString(), client: names(chatClient), permission: names(chatClient?.permission), session: names(chatClient?.session) }, null, 1))
  } catch {}
  if (ctx?.directory) baseDir = resolvePath(String(ctx.directory))
  await loadHistory()
  await loadRoomSessions()
  await loadTheme()
  await loadSettings()
  await loadModel()
  startServer()
  return {
    "chat.message": async (input: any, output: any) => {
      try {
        if (isRoomSession(input?.sessionID)) return // 팀룸 전용 세션의 프롬프트는 방에 다시 올리지 않는다
        const sess = S.sessions.get(input?.sessionID)
        if (sess?.parentID) return // 서브에이전트 브리프는 방에 올리지 않는다
        const parts = output?.parts ?? input?.message?.parts ?? []
        const text = parts
          .filter((p: any) => p?.type === "text" && p?.text)
          .map((p: any) => String(p.text))
          .join(" ")
          .trim()
          .slice(0, 500)
        if (!text) return
        if (/^\[(역할|목표|맥락|범위|금지|산출물|완료 조건)\]/.test(text)) return
        const fwdAt = forwarded.get(text)
        if (fwdAt !== undefined) {
          forwarded.delete(text)
          if (now() - fwdAt < 10 * 60 * 1000) return // 팀룸에서 보낸 지시라 이미 방에 있음
        }
        pushRoom({ kind: "user", agent: "나", text, status: "done", ch: chOfSession(input?.sessionID) })
        broadcast()
      } catch (e) {
        console.error("[agent-status] chat.message", e)
      }
    },

    "chat.params": async (input: any) => {
      try {
        const providerID = input?.provider?.info?.id ?? input?.provider?.id ?? input?.model?.providerID ?? "?"
        const modelID = input?.model?.id ?? input?.model?.modelID ?? "?"
        const s = upsert(input?.sessionID, input?.agent, providerID, modelID)
        if (!isRoomSession(input?.sessionID) && !s.parentID && providerID !== "?" && modelID !== "?") lastModel = { providerID, modelID }
        S.reqs++
        pushEv(s, "req", "요청")
        broadcast()
      } catch (e) {
        console.error("[agent-status] chat.params", e)
      }
    },

    "tool.execute.before": async (input: any, output: any) => {
      try {
        const s = upsert(input?.sessionID)
        s.tools++
        s.lastTool = input?.tool
        if (s?.parentID) {
          const rid = S.taskByChild.get(input.sessionID)
          if (rid) updateBubble(rid, s.description || s.agent, `진행 ${s.tools} · ${input.tool}`, "doing")
        }
        const w = workBubble(input?.sessionID)
        if (w) {
          w.tools++
          w.last = shortArg(String(input?.tool ?? ""), output?.args)
          w.wait = undefined
          refreshWork(w)
        }
        if (input?.tool === "task") {
          const a = output?.args ?? {}
          const desc = a.description ?? a.subagent_type ?? a.agent ?? "subagent"
          const label = String(desc).slice(0, 20)
          S.pending.push({ parentID: input.sessionID, description: label, at: now() })
          S.lastTask.set(input.sessionID, label)
          s.description = label
          const roomId = pushRoom({ kind: "member", agent: label, text: "배정됨 · 시작 대기", status: "doing", ch: chOfSession(input.sessionID) })
          const hint = [...S.pending].reverse().find((h) => h.parentID === input.sessionID && h.roomId === undefined)
          if (hint) hint.roomId = roomId
        }
        pushEv(s, "tool", `→ ${input?.tool}`)
        broadcast()
      } catch (e) {
        console.error("[agent-status] tool.before", e)
      }
    },

    "tool.execute.after": async (input: any, output: any) => {
      try {
        const s = S.sessions.get(input?.sessionID)
        if (s) {
          s.lastAt = now()
          if (s.parentID) {
            const rid = S.taskByChild.get(input.sessionID)
            if (rid) updateBubble(rid, s.description || s.agent, `진행 ${s.tools}회 · 마지막 ${input?.tool}`, "doing")
          }
          if (input?.tool === "task") {
            const q = S.taskQueue.get(input.sessionID) ?? []
            const item = q.shift()
            S.taskQueue.set(input.sessionID, q)
            const meta = output?.metadata ?? {}
            const childSid: string | undefined = meta?.sessionId ?? meta?.sessionID ?? meta?.session_id
            const child = childSid ? S.sessions.get(childSid) : undefined
            const label = child?.description ?? item?.label ?? S.lastTask.get(input.sessionID) ?? "팀원"
            const brief = cleanBrief(output?.output ?? output?.result ?? output?.title) || "완료"
            let target = childSid ? S.taskByChild.get(childSid) : undefined
            if (!target && item?.roomId) target = item.roomId
            if (target) {
              updateBubble(target, label, brief, "done")
              if (childSid) S.taskByChild.delete(childSid)
              broadcast()
              return
            }
            const row = item ? S.room.find((m) => m.id === item.roomId) : undefined
            for (const [sid, rid] of S.roomBySession) {
              const child = S.sessions.get(sid)
              if (child?.parentID === input.sessionID) {
                const r2 = S.room.find((m) => m.id === rid)
                if (r2 && r2.status === "doing") {
                  r2.status = "done"
                  r2.text = r2.text.includes("진행") ? r2.text + " · 마감" : r2.text
                }
              }
            }
            if (row) {
              row.text = brief
              row.status = "done"
              schedulePersist()
            } else {
              pushRoom({ kind: "member", agent: label, text: brief, status: "done", model: model(s), ch: chOfSession(input.sessionID) })
            }
          }
          broadcast()
        }
      } catch (e) {
        console.error("[agent-status] tool.after", e)
      }
    },

    event: async ({ event }: any) => {
      try {
        const t = event?.type
        const info = event?.properties?.info ?? event?.properties
        if (t === "session.created" && info?.id) {
          const parentID = info.parentID
          if (parentID) {
            const hint = S.pending.find((h) => h.parentID === parentID)
            const s = upsert(info.id, info.agent ?? "subagent")
            s.parentID = parentID
            if (hint) {
              s.description = hint.description
              s.agent = s.agent === "agent" ? `task: ${hint.description.slice(0, 30)}` : s.agent
              if (hint.roomId) S.taskByChild.set(info.id, hint.roomId)
              updateBubble(hint.roomId, hint.description, "작업 중", "doing")
              S.pending = S.pending.filter((h) => h !== hint)
            }
            pushEv(s, "start", s.description || "서브에이전트 시작")
            broadcast()
          }
        } else if (t === "session.updated" && info?.id) {
          const s = S.sessions.get(info.id)
          if (s) {
            if (info.parentID) s.parentID = info.parentID
            if (info.agent) s.agent = info.agent
            if (info.model?.providerID) s.providerID = info.model.providerID
            if (info.model?.id) s.modelID = info.model.id
            broadcast()
          }
        } else if (t === "session.idle") {
          const id = event?.properties?.sessionID
          const s = id ? S.sessions.get(id) : undefined
          if (s) {
            s.idle = true
            s.lastAt = now()
            if (s.parentID) {
              const rid = S.taskByChild.get(s.id)
              const cur = rid ? S.room.find((m) => m.id === rid) : undefined
              if (rid && cur && cur.status !== "done") {
                updateBubble(rid, s.description || s.agent, `보고 마감 · 툴 ${s.tools}회`, "done")
              }
            }
            pushEv(s, "idle", "대기")
            broadcast()
          }
        } else if (typeof t === "string" && t.startsWith("permission.")) {
          const pr = event?.properties ?? {}
          const replied = t === "permission.replied"
          const w = pr.sessionID ? workBubble(pr.sessionID) : undefined
          if (w) {
            w.wait = replied ? undefined : permDesc(pr).slice(0, 60)
            refreshWork(w)
          }
          if (replied) permDone(String(pr.requestID ?? pr.permissionID ?? pr.id ?? ""), String(pr.reply ?? pr.response ?? ""))
          else permAsked(pr)
          broadcast()
        } else if (t === "session.deleted") {
          const id = event?.properties?.info?.id ?? event?.properties?.sessionID
          if (id) S.sessions.delete(id)
          broadcast()
        }
      } catch (e) {
        console.error("[agent-status] event", e)
      }
    },
  }
}
