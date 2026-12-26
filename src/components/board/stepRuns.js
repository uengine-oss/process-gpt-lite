// The local runs (server lib/localAgents — kind local_run in the case's conversation) on a step's work screen: the run of the step shown is
// open, an ended one of another step of the case is history (one still going, or waiting for a person's words, stays open: a parallel step's).
// Pure (change process-board-case-flow D7).
// work: the work screen's step ({todoId}) or null (any other screen: nothing is history)
const LIVE = ['queued', 'offered', 'running']
export const stepRunPast = (m, work) => !!work && m?.kind === 'local_run' && !m.content?.chat && !!m.content?.todoId && !LIVE.includes(m.content.state)
  && String(m.content.todoId) !== String(work.todoId || '')
