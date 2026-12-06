// The messenger's 「프로젝트 대화방」 tab (2026-12-05 — 장진영: 「메신저를 프로젝트가 선택된 상태에서 누르면 프로젝트 대화방탭이 있어서 단톡이
// 가능한」; spec openspec/specs/project-room 「프로젝트 대화방」, server lib/projectRoom.js): while a project's room is on screen, the messenger
// has a chip of its own first — the project's group room, whose people are the project's (its owner and the members who accepted). No project
// on screen, no chip. Rules without a page (server/test/projectRoomTab.test.js); components/team/Messenger.vue · stores/team.js use them.
export const PROJECT_CHIP = { id: 'project', label: '프로젝트 대화방' }

// the project on screen whose room the tab is (its sub-topics are the same project) → its id, or null
export function projectOnScreen({ mode, projectOpen, active } = {}) {
  return mode === 'project' && projectOpen && active?.kind === 'project' && active.id ? String(active.id) : null
}
// the chips: 「프로젝트 대화방」 first while a project is on screen
export const chipsFor = (chips, projectId) => (projectId ? [PROJECT_CHIP, ...(chips || [])] : chips || [])
// the chip to keep: 「프로젝트 대화방」 only while a project is on screen (it goes back to 전체 when the project is left)
export const filterFor = (filter, projectId) => (filter === PROJECT_CHIP.id && !projectId ? 'all' : filter)
// the messenger opened with nothing asked for (its top-bar button): the project's room when the project on screen has one — someone besides
// its owner is in it — else the messenger as it was (a project of one's own alone does not open on an empty tab)
export const opensProject = ({ threadId = null, projectId = null, room = null } = {}) => !threadId && !!projectId && !!room?.id
// a room of the list that is a project's (server lib/team/messenger.js listThreads — kind 'project')
export const isProjectRoom = (t) => t?.kind === 'project'
