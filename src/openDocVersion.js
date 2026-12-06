// A new version of the open document, posted by the agent as a file card of the same name — a turn that could not edit it in the open
// editor (a format the agent does not edit in place, src/editorKinds.js liveEditable; the editor not reachable) wrote the file in its
// workroom, and the file came back as a new card. The open editor still shows the version it opened, so the sheet says a new one came
// and offers to switch to it (OfficeSheet 「AI가 이 문서의 새 판을 만들었어요 · 이 판으로 바꾸기」; switching asks first when there are
// edits not saved — the sheet's own leave). 2026-12-05 recording: the agent's version came as a separate card and the open editor stayed
// on the first one, with nothing said on the editor. No browser state here (server/test/openDocLive.test.js).

const base = (s) => String(s || '').split(/[\\/]/).pop().normalize('NFC').trim().toLowerCase()
/** the same file name (a card's name vs. the open document's; folders and case aside) */
export const sameFile = (a, b) => !!base(a) && base(a) === base(b)

const fileCard = (m) => m && m.role === 'agent' && m.kind === 'file' && m.content?.url && m.content?.name

/** the ids of the file cards of this name in a list of messages — what was there when the document was opened */
export function versionIds(messages, name) {
  return new Set((messages || []).filter((m) => fileCard(m) && sameFile(m.content.name, name)).map((m) => m.id))
}

/** the newest agent file card of the open document's name that was not there when it was opened (and is not the card it opened
 *  from), or null */
export function newVersionOf(messages, doc, known) {
  if (!doc?.name || doc.readOnly || doc.folder) return null
  const list = messages || []
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]
    if (!fileCard(m) || !sameFile(m.content.name, doc.name)) continue
    if (m.id === doc.msgId || known?.has(m.id)) return null
    return m
  }
  return null
}
