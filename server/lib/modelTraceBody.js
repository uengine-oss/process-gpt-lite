// Whose words a model call's record may keep — the one place this is decided (change model-call-trace; PO 2026-12-28, approval A-1228-01: 「본문을 남기지
// 않기로 한 기능은 계속 제외」). A call keeps only values unless every one of these holds:
//   1. the call itself says it may (words: true, beside its prompt's name) — a new feature that says nothing keeps nothing
//   2. it is not of a feature below, which promised to keep no words. No setting and no words: true opens these
//   3. nothing it is shown came out of a tool (toolWords): a tool's mail or document stays out by whichever later call repeats it — the call goes
//      out whole, since the tool's words cannot be told apart from the rest once a model was shown both
//   4. it is about a room, so that a message deleted there takes the words with it (sql/104, the triggers on pro_messages)
//   5. the person whose work it is turned it on for their own work, and is an administrator of the company still
// Before writing words: true at a call, read what it sends: words of a mail, a web page, a recording or company data mean leaving it out.
export const NO_BODY = {
  features: new Set([
    'browser',      // a page's words and what was typed (openspec run-journal)
    'mail',         // a mail's words (run-journal)
    'meeting', 'speech', // what other people said
    'local_agent',  // the screen of a person's PC
  ]),
  jobs: new Set([
    'browser_step', 'pc_screen_read', 'mail_poll', 'mail_draft', 'map_mail_history',
    'agent_tool',   // a Lite tool the company's agent called: mail, documents (run-journal)
    'company_data', // tables not everyone may read (process-system-of-record)
    'pdf_pages', 'video_read', // the words of an attached file
  ]),
}
// words another promise deletes sooner than the person's days (a goals draft goes within a day — change goals-draft-from-history)
const HOURS = { goals_draft: 24 }

const toolWords = (sent) => sent.some((m) => m.role === 'tool' || m.role === 'function' || m.parts.some((p) => p.type === 'tool_call' || p.type === 'tool_call_response'))
const mayKeep = (s) => s.mayKeep === true && !!s.prompt && !!s.thread && !NO_BODY.features.has(s.feature) && !NO_BODY.jobs.has(s.job) && !!s.body && !toolWords(s.body.sent)

// s: a call as lib/modelTrace.js holds it; person: its person's own choice {days, since}, or none → {until: ms} or {why: excluded · off}
export function bodyFor(s, person) {
  if (!mayKeep(s)) return { why: 'excluded' }
  if (!person || s.at < person.since) return { why: 'off' }
  return { until: s.at + Math.min(person.days * 24, HOURS[s.job] ?? Infinity) * 3600_000 }
}
