// A project room's panel — 「프로젝트 원칙」 · 「목표」 · 「마일스톤」 · 「사람」 over 「산출물」 (ArtifactList.vue at the right, the pile's box by the
// composer — ArtifactStack.vue) — folds its upper groups so the files get the room (2026-12-08 녹화: 「이 산출물 패널 보면 이게 너무
// 좁아 … 이런 걸 좀 접을 수 있게 하면 좋을까? … 이 산출물 폴더를 좀 크게」 — change project-panel-files-room, spec chat-artifacts
// 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고 산출물이 남는 높이를 쓴다」).
//   readPanelFolds · savePanelFolds   what the person chose, kept in this browser (a private window that refuses storage just forgets)
//   foldedOf                          a group folded now: the person's choice, else folded for the files' room (the list only), else the default
//   choosePanelFold                   a group's head pressed: the person's choice from now on (a 「크게 보기」 in force ends)
//   toggleBigFiles                    「크게 보기」: every group folded at once — pressed again, the choices from before
//   autoFolds                         a short page: which groups fold for the files' room (people, then milestones, then goals, then principles)
// Pure: no Vue, no DOM — the panel measures, this decides (server/test/panelFolds.test.js).

export const FOLD_KEYS = ['plan', 'goals', 'milestones', 'members']
// before the person chooses: the principles, the goals and the milestones open, the people folded to one row (design 「기본값」 — the table of rows)
export const DEFAULT_FOLDED = { plan: false, goals: false, milestones: false, members: true }
// when the files are short of room: the people go first, then the milestones, then the goals, the principles last
export const AUTO_ORDER = ['members', 'milestones', 'goals', 'plan']
// the files want this many rows in sight before a group folds for them
export const MIN_FILE_ROWS = 6
export const FOLDS_KEY = 'pgl-panel-folds'

const store = (s) => { try { return s === undefined ? globalThis.localStorage : s } catch { return null } }
const pick = (o) => {
  const out = {}
  for (const k of FOLD_KEYS) if (o?.[k] === 'open' || o?.[k] === 'folded') out[k] = o[k]
  return out
}
// { chosen: { plan|goals|milestones|members: 'open' | 'folded' } — only what the person pressed, big: the choices from before 「크게 보기」 (or null),
//   notes: 'shown' | 'hidden' — the people's notes (언급 · 맡기기 · 방 사람 모두가 보는 것): shown until the person puts them away (ⓘ) }
export const emptyFolds = () => ({ chosen: {}, big: null, notes: 'shown' })
export function readPanelFolds(storage) {
  try {
    const raw = JSON.parse(store(storage)?.getItem(FOLDS_KEY) || 'null')
    if (!raw || typeof raw !== 'object') return emptyFolds()
    return { chosen: pick(raw.chosen), big: raw.big && typeof raw.big === 'object' ? pick(raw.big) : null, notes: raw.notes === 'hidden' ? 'hidden' : 'shown' }
  } catch { return emptyFolds() }
}
export function savePanelFolds(state, storage) {
  try { store(storage)?.setItem(FOLDS_KEY, JSON.stringify({ chosen: pick(state?.chosen), big: state?.big ? pick(state.big) : null, notes: state?.notes === 'hidden' ? 'hidden' : 'shown' })) } catch { /* private window */ }
}

// folded now: what the person chose wins; else folded for the files' room (auto — the list's own, never the pile's); else the default
export function foldedOf(key, { chosen = {}, auto = [] } = {}) {
  if (chosen[key] === 'folded') return true
  if (chosen[key] === 'open') return false
  if (auto.includes(key)) return true
  return !!DEFAULT_FOLDED[key]
}

// a group's head pressed: from now on that is the person's (a 「크게 보기」 in force ends — the button lets go; its 「before」 is dropped)
export function choosePanelFold(state, key, folded) {
  if (!FOLD_KEYS.includes(key)) return state
  return { ...state, chosen: { ...pick(state?.chosen), [key]: folded ? 'folded' : 'open' }, big: null }
}

// 「크게 보기」: the groups on the panel (keys) all folded, the choices from before kept — pressed again, those come back (a group the person
// had never pressed goes back to its default and the files' room rule)
export function toggleBigFiles(state, keys = FOLD_KEYS) {
  const s = { chosen: pick(state?.chosen), big: state?.big ? pick(state.big) : null, notes: state?.notes === 'hidden' ? 'hidden' : 'shown' }
  if (s.big) return { ...s, chosen: s.big, big: null }
  const all = { ...s.chosen }
  for (const k of keys) if (FOLD_KEYS.includes(k)) all[k] = 'folded'
  return { ...s, chosen: all, big: s.chosen }
}
export const isBig = (state) => !!state?.big

// A short page (a laptop's 800): which groups fold so the files get their rows — the files' need is their rows' height up to MIN_FILE_ROWS
// rows (a few files need less: nothing folds). Never a group the person opened or folded (theirs); a default-folded one is folded already.
//   room      the height the panel has for its groups and its files together (px)
//   need      the files' height wanted (px)
//   sections  [{ key, open, folded, tight? }] — each group on the panel, top to bottom, its height open and folded (px); tight: what its folded
//             head gives back when the group over it is folded too (the two stand as one block, without the line between them)
export function autoFolds({ room = 0, need = 0, sections = [], chosen = {} } = {}) {
  const out = []
  const shut = (s) => !!s && foldedOf(s.key, { chosen, auto: out })
  const used = () => sections.reduce((n, s, i) => n + (Number(shut(s) ? s.folded : s.open) || 0) - (shut(s) && shut(sections[i - 1]) ? Number(s.tight) || 0 : 0), 0)
  for (const key of AUTO_ORDER) {
    if (room - used() >= need) break
    const s = sections.find((x) => x.key === key)
    if (!s || chosen[key] || DEFAULT_FOLDED[key]) continue
    if ((Number(s.open) || 0) <= (Number(s.folded) || 0)) continue
    out.push(key)
  }
  return out
}
