// 근거(design-v0.3 §23): 지도의 일 하나가 어디서 왔는지 — 그 일로 읽힌 메일 · 대화 메시지 · 채팅 인계 하나하나.
// 언제 · 어디서(메일 · 대화방 · 채팅 인계) · 누가 누구에게 · 부탁/결과 · 모델이 읽은 원래 말 · 건과 덩어리(AI 가 이은 줄기와 그 근거).
// 메일 제목과 원문(메일 보관함)은 그 메일함 주인에게만 보인다. 다른 사람에게는 날짜 · 출처 · 역할만.
// 프로젝트에서 한 일(lib/projectMining.js — 출처 「프로젝트」)도 같다: 프로젝트 대화는 주인만 보므로, 단계 · 누가 · 그 단계가 답한 요청 문장은 그
// 프로젝트 주인에게만, 다른 사람에게는 날짜와 출처만. 요청 문장은 handover_events 에 없다 — 주인에게 보일 때 그 프로젝트의 메시지에서 읽는다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { isProjectRow, PROJECT_ROW_SQL, originOf, requestOf } from '../projectMining.js'

const T = () => config.tenantId
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t }
// the original keeps its lines (a chat message's list, a mail's paragraphs), without the blank runs
const para = (s, n) => { const t = String(s || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim(); return t.length > n ? `${t.slice(0, n)}…` : t }
const nameOf = (s) => String(s || '').match(/^\s*"?([^"<]+?)"?\s*</)?.[1]?.trim() || ''
const domainOf = (a) => String(a || '').toLowerCase().match(/@([^>\s]+)>?\s*$/)?.[1] || ''

// who a row names, as the screen says it: an outside person by their company's domain, a colleague by their name (the owner's
// archive knows it) or their role, a chat speaker by their chat name
function who(addr, role, names) {
  const a = String(addr || '')
  if (a.startsWith('chat:')) return { name: a.slice(5), role: role || '' }
  if (role === '고객') return { name: `고객(${domainOf(a) || '바깥'})`, role: '고객' }
  return { name: names.get(a.toLowerCase()) || '', role: role || '' }
}

// a handover_events row → its evidence item (pure). r: the row with `mine` (the row is from a project of this person's — the query's) and,
// for the owner, `request` (what the step's turn was asked — read from the project's messages, projectRequests). A row from a project is
// 「프로젝트」, not 「채팅 인계」: its step, its people and its request are the project owner's to see
export function handoverItem(r) {
  const base = { at: r.occurred_at, id: r.id, act: null, case: r.case_id, stream: null, why: null, files: [], text: null }
  if (isProjectRow(r)) {
    if (!r.mine) return { ...base, source: 'project', raw: null, from: null, to: null, subject: null, hidden: true }
    return { ...base, source: 'project', raw: r.raw, from: { name: r.from_user_name || '', role: r.from_role || '' },
      to: r.to_user_name ? { name: r.to_user_name, role: r.to_role || '' } : null, subject: clip(r.request, 120) || null }
  }
  return { ...base, source: 'handover', raw: r.raw, from: { name: r.from_user_name || '', role: r.from_role || '' },
    to: r.to_user_name ? { name: r.to_user_name, role: r.to_role || '' } : null, subject: clip(r.instruction, 120) || null }
}
// (SQL) a project's row, and whether it is this person's project ($me: their id) — the case is `project:<thread id>`
const PROJECT_ROW = PROJECT_ROW_SQL('h')
const MINE = (me) => `exists(select 1 from pro_threads t where 'project:' || t.id::text = h.case_id and t.user_id::text = ${me})`
// The requests the owner's project rows answered (rows: those with `mine`), read from the project's own messages by the row's mark (the
// answer · the person's message) — only messages of a project thread of this person's, and of the row's own case. → each row with `request`.
// deps (tests): read
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function projectRequests(me, rows, read = q) {
  const own = rows.filter((r) => r.mine && isProjectRow(r))
  const ids = [...new Set(own.flatMap((r) => { const m = originOf(r); return [m?.msg, m?.said] }).filter((x) => UUID.test(String(x || ''))))]
  if (!ids.length) return rows
  const msgs = await read(`select m.id::text as id, m.thread_id::text as thread, m.created_at, m.content from pro_messages m join pro_threads t on t.id = m.thread_id
                            where m.id = any($1::uuid[]) and t.user_id::text = $2 and t.kind = 'project'`, [ids, String(me.id)]).catch(() => [])
  const byId = new Map(msgs.map((m) => [m.id, m]))
  const of = (r, id) => { const m = byId.get(String(id || '')); return m && `project:${m.thread}` === r.case_id ? m : null }
  for (const r of own) { const m = originOf(r); r.request = requestOf({ said: of(r, m?.said), answer: of(r, m?.msg) }) || null }
  return rows
}

export async function taskEvidence(me, key, { limit = 40, before = null } = {}) {
  const raws = (await q(`select raw from pro_onto_labels where tenant_id=$1 and task=$2`, [T(), key])).map((r) => r.raw)
  const labels = [...new Set([key, ...raws])]
  const mh = await q(`select h.mail_id, h.case_id, h.occurred_at, h.from_addr, h.to_addrs, h.from_role, h.to_role, h.activity_label, h.act, h.attrs, h.artifacts,
                             h.owner_id::text = $3 as mine, l.stream, l.why, a.subject, a.provider, a.from_addr as from_raw, left(coalesce(nullif(a.new_part,''), a.body, ''), 600) as text
                        from pro_mail_history h
                        left join pro_case_links l on l.tenant_id=h.tenant_id and l.case_id=h.case_id
                        left join pro_mail_archive a on a.tenant_id=h.tenant_id and a.owner_id=h.owner_id and a.mail_id=h.mail_id and h.owner_id::text = $3
                       where h.tenant_id=$1 and h.activity_label = any($2) ${before ? 'and h.occurred_at < $5' : ''}
                       order by h.occurred_at desc limit $4`, [T(), labels, String(me.id), limit, ...(before ? [before] : [])])
  const ho = await q(`select h.id::text as id, h.case_id, h.occurred_at, h.from_user_name, h.to_user_name, h.from_role, h.to_role,
                             coalesce(nullif(h.activity_label,''), h.next_activity_label, h.instruction) as raw, h.instruction, h.source, h.artifact_refs,
                             ${PROJECT_ROW} and ${MINE('$4')} as mine
                        from handover_events h where h.tenant_id=$1 and (h.activity_label = any($2) or h.next_activity_label = any($2) or h.instruction = any($2)) ${before ? 'and h.occurred_at < $5' : ''}
                       order by h.occurred_at desc limit $3`, [T(), labels, limit, String(me.id), ...(before ? [before] : [])]).catch(() => [])
  // the owner's colleagues by name: the sender names their archive keeps
  const names = new Map()
  for (const r of mh) { if (r.mine && r.from_raw) { const n = nameOf(r.from_raw); const m = String(r.from_raw).match(/<([^>]+)>/)?.[1]; if (n && m) names.set(m.toLowerCase(), n) } }
  const items = [
    ...mh.map((r) => {
      const chat = r.attrs?.source === 'chat'
      const to = (r.to_addrs || [])[0]
      return {
        at: r.occurred_at, source: chat ? 'chat' : 'mail', id: r.mail_id, act: r.act, raw: r.activity_label,
        // a chat message's archived sender is the speaker's chat name (chatlog.js) — the owner sees it
        from: chat && r.mine && r.from_raw && !String(r.from_raw).includes('<') ? { name: r.from_raw, role: r.from_role || '' } : who(r.from_addr, r.from_role, names),
        to: to ? who(to, r.to_role, names) : null,
        case: r.case_id, stream: r.stream || null, why: r.stream ? r.why || null : null,
        files: (r.artifacts || []).map((f) => f?.name).filter(Boolean).slice(0, 3),
        // what it was about and the original: the owner's own
        subject: r.mine ? clip(chat ? r.attrs?.subject || r.subject : r.subject, 120) : null,
        text: r.mine ? para(r.text, 500) || null : null,
        export: chat ? r.attrs?.export || null : null,
        // the mail itself in Gmail (the owner's own mailbox)
        link: r.mine && !chat && r.provider === 'gmail' && /^[0-9a-f]{10,}$/i.test(String(r.mail_id)) ? `https://mail.google.com/mail/#all/${r.mail_id}` : null,
      }
    }),
    ...(await projectRequests(me, ho)).map(handoverItem),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, limit)
  const counts = await q(`select coalesce(attrs->>'source','mail') as s, count(*)::int n from pro_mail_history where tenant_id=$1 and activity_label = any($2) group by 1`, [T(), labels])
  const c = Object.fromEntries(counts.map((r) => [r.s, r.n]))
  // (채팅 인계: rows; 프로젝트: projects — one case a project, as the map's 「프로젝트 N건」)
  const [hc] = await q(`select count(*) filter (where not ${PROJECT_ROW})::int as handover, count(distinct h.case_id) filter (where ${PROJECT_ROW})::int as project
                          from handover_events h where h.tenant_id=$1 and (h.activity_label = any($2) or h.next_activity_label = any($2) or h.instruction = any($2))`, [T(), labels]).catch(() => [{}])
  return { task: key, labels: labels.length, counts: { mail: c.mail || 0, chat: c.chat || 0, handover: hc?.handover || 0, project: hc?.project || 0 }, items }
}
