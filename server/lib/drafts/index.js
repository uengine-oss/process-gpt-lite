// 단계의 파일 초안을 쓰는 이들을 단다 — Word 는 전부터 있다(boards/deliverable.js). PowerPoint · 영상은 여기 (change company-process-examples D5 · D6, 계약 I4).
import { registerWriter } from '../boards/deliverable.js'

export function registerWriters() {
  registerWriter('pptx', async (x) => (await import('./deck.js')).writeDeck(x))
  // (recorded, so it takes a minute: written in the background — work.js writeDocument)
  for (const f of ['mp4', 'webm']) registerWriter(f, Object.assign(async (x) => (await import('./video.js')).writeVideo(x), { background: true }))
}
registerWriters()
