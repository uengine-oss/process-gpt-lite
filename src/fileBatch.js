// What a file's menu 「프로젝트로 시작」 and the selection bar's 「새 프로젝트로」 do (change file-multi-select, spec chat-to-project 「고른 파일로
// 시작하는 카드는 파일을 사본으로 담는다」): the confirm card of 「프로젝트로 시작」 for these files (server lib/fileSend.js offerFiles) — the
// one still open for the same files, or a new one — in the room on screen when it is the person's own, else in their chat (the page goes
// there), brought into view. Nothing is made before the card's 「만들기」. (as an answer's — src/answerActions.js startProjectFrom)
import { nextTick } from 'vue'
import { pick } from './fileSelect.js'

export async function startFilesProject(app, router, msgs) {
  const { offer, skipped } = await app.filesProjectOffer(msgs.map((m) => m.id), app.activeId)
  if (!offer) return { offer: null, skipped: skipped || [] }
  const list = (app.messages[offer.thread_id] ||= [])
  if (!list.some((m) => m.id === offer.id)) list.push(offer)
  // (the files' box puts itself away: the card is in the chat under it)
  pick.left++
  if (String(offer.thread_id) !== String(app.activeId)) {
    const conv = offer.content?.context?.conversationId
    await router.push(conv ? `/chat/c/${encodeURIComponent(conv)}` : '/chat')
  }
  let row = null
  for (let i = 0; i < 40 && !row; i++) {
    await nextTick()
    row = document.querySelector(`.row[data-id="${offer.id}"]`)
    if (!row) await new Promise((ok) => setTimeout(ok, 50))
  }
  row?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  return { offer, skipped: skipped || [] }
}
