// Calls in flight on this server, a person's and all of them: a heavy tool call (a recording transcribed, a picture PDF read page by page)
// takes a slot and gives it back when it ends. Past a limit the caller answers 「busy」 at once — no queue (an agent's MCP call is cut at
// 300 s; waiting in line would spend it). Per process: several Lite pods each keep their own count (ADR openspec/changes/agent-ocr-transcribe
// design.md — a shared count in Redis is the way to grow). Used by lib/speechFile.js (transcribe_audio) and lib/pdfPages.js (chat_file_read ·
// folder_read on a picture PDF).
export function slots() {
  let all = 0
  const by = new Map()
  return {
    stats: () => ({ all, people: by.size }),
    // → { release } — or { refused: 'person' | 'server', mine } when this person (perUser) or this server (atOnce) is at its limit
    take(who, { perUser, atOnce }) {
      const mine = by.get(who) || 0
      if (mine >= perUser) return { refused: 'person', mine }
      if (all >= atOnce) return { refused: 'server', mine }
      all++
      by.set(who, mine + 1)
      let done = false
      return {
        release() {
          if (done) return
          done = true
          all--
          const n = (by.get(who) || 1) - 1
          if (n > 0) by.set(who, n); else by.delete(who)
        },
      }
    },
  }
}
