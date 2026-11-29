// Which running browser task card stays in view at the top of the chat while it scrolls (ChatColumn.vue → Message.vue `pin`): the
// newest running one only. With several tasks running side by side (2026-11-29, #154) every running card was sticky at the same spot and
// they covered one another; the others now stay where they are in the conversation.
// list: the chat's messages, oldest first → the id of the card to pin, or null
export function pinnedTaskId(list) {
  for (let i = (list || []).length - 1; i >= 0; i--) {
    const m = list[i]
    if (m?.kind === 'task' && m.content?.state === 'running') return m.id
  }
  return null
}

// The task the browser dock (BrowserDock.vue) shows: the newest one waiting for the person if any — with tasks side by side, a newer running
// one must not hide an older one that needs them (the orange ring) — else the newest running one. → the message, or undefined
export function dockTask(list) {
  const tasks = (list || []).filter((m) => m?.kind === 'task')
  for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].content?.state === 'needs_input') return tasks[i]
  for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].content?.state === 'running') return tasks[i]
  return undefined
}
