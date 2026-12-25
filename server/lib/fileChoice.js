// A cancellation is a distinct reply, never a filename or an approval.
export const FILE_CANCELLED = 'File selection cancelled by the person. Do not select another file or retry.'
export function fileReply(content, body) {
  if (content?.files !== true || content.approval || content.vault || !content.taskId) return null
  if (body?.cancel === true) return body.value == null ? { state: 'dismissed', cancelled: true } : null
  if (typeof body?.value !== 'string' || !body.value || !Array.isArray(content.options)) return null
  if (content.options.filter(x => x === body.value).length !== 1) return null
  return { state: 'answered', value: body.value }
}

// Capture the resolver before the conditional DB update. A late response must
// never resume a different question that started while the update was in flight.
export function fileWait(task, cardId) {
  const a = task?.asking
  if (!task?.waiting || task.cancelled || task.over || !cardId || a?.card !== cardId ||
      a.kind !== 'choice' || !a.files || a.approval || a.vault) return null
  return task.waiting
}
