// The composer's 「+」 (components/ComposerPlus.vue): what its menu offers here, and what the + itself says about who answers.
// 2026-12-09 사용자, a phone's project room: 「에이전트 선택 칩이 화면의 높이를 다 잡아먹고 있구나. 지금 입력창 부분의 첨부 클립 아이콘을 그냥 +
// 버튼으로 바꾸고 에이전트 변경, 파일첨부, 패널등록이 나오게 바꾸자」 — the who-answers chip stood on a row of its own over a phone's box, and the
// box had 📎 and (in 채팅) a ＋ for a new panel besides. One + at the box's left now holds all three; each shows where its button showed.
// Pure: no Vue, no store (server/test/composerPlus.test.js).
import { keyOf, isLocal } from './chatAgentKey.js'

// who answers can be chosen (the chat's key — src/chatAgent.js): the main chat or one of its conversations, a project of mine — not
// 새 프로젝트 (no room yet), an instance's page, a panel being made, or the second composer over an open app
// at: { overlay, panelMode, mode, activeId, mainId, conv, projectIds }
export function agentKeyOf(at) {
  if (at.overlay || at.panelMode || !at.activeId) return null
  if (at.mode === 'chat' && at.activeId === at.mainId) return keyOf(at.activeId, at.conv || null)
  if (at.mode === 'project' && (at.projectIds || []).includes(at.activeId)) return keyOf(at.activeId)
  return null
}

// a folder can be attached too (what the 📎's menu offered): 채팅, a project without a folder of its own, 새 프로젝트 (the folder it will work
// in) — not an instance's page or the overlay
// at: { overlay, instance, newProject, kind, folderMode }
export function folderOffer(at) {
  if (at.overlay || at.instance) return null
  if (at.newProject) return 'pick'
  if (at.kind === 'chat' || (at.kind === 'project' && at.folderMode !== 'project')) return 'attach'
  return null
}

// The menu, in its order: 에이전트 변경 · 파일 첨부 (· 폴더 붙이기 | 폴더 고르기 under it) · 패널 등록 — each where its button was:
//   agent   where who answers can be chosen (agentKeyOf)
//   files   wherever the 📎 was — not while a panel is being made (its box asks for the panel's description)
//   folder  as the 📎's own menu offered it (folderOffer)
//   panel   채팅 only, as its ＋ was — not over an open app, not while a panel is being made, not while an answer is being written here
//           (■ has the box then)
// at: { agentKey, overlay, panelMode, mode, folder: 'attach' | 'pick' | null, busy }
// → [{ id, label }] — empty: no + at all
export function plusItems(at) {
  if (at.panelMode) return []
  const out = []
  if (at.agentKey) out.push({ id: 'agent', label: '에이전트 변경' })
  if (at.retry && at.agentKey && at.mode === 'chat' && !at.overlay) out.push({ id: 'retry', label: '이번 답변 방식' })
  out.push({ id: 'files', label: '파일 첨부' })
  if (at.folder) out.push({ id: 'folder', label: at.folder === 'pick' ? '지식 고르기' : '지식 붙이기' })
  if (!at.overlay && at.mode === 'chat' && !at.busy) out.push({ id: 'panel', label: '패널 등록' })
  return out
}

// The + keeps who answers in sight once it is not 기본 (the chip that said so is gone): a dot — 'on' a CLI of my PC that is there, 'off'
// one that is not (the PC app is off: the message waits for it) — and its name in the +'s own name. agent: src/chatAgent.js agentFor;
// info: that agent's entry ({ label, where, available }) or null
export function plusMark(agentKey, agent, info) {
  if (!agentKey || !isLocal(agent)) return null
  return info && !info.available ? 'off' : 'on'
}
export const agentTitle = (agent, info) => (!isLocal(agent) ? (info?.label || '기본') : info ? `${info.label} · ${info.where}` : agent)
// the +'s name for a screen reader: 「추가 메뉴」, and who answers when it is not 기본 — and why it waits when its PC app is off (the chip's
// name said so before)
export const plusName = (mark, title, why = '') => (!mark ? '추가 메뉴' : mark === 'off' && why ? `추가 메뉴 · 에이전트 ${title} — ${why}` : `추가 메뉴 · 에이전트 ${title}`)

