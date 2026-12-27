// 비슷한 일 찾기와 제안: 내 정기 작업의 결과가 나온 뒤, 내가 볼 수 있는 팀원의 정기 작업 가운데 같은 일이 있으면 카드로 권한다.
//   · 견주는 것은 보는 사람이 볼 수 있는 글뿐이다 — 나누는 작업의 이름 · 설명, 또는 그 예약의 대화가 보이는 깊이만큼(비공개는 후보에도 없다).
//   · 임베딩은 좁히기만 하고 같은지는 모델이 정한다. 같은 쌍은 한 번만 묻고, 새 쌍이 있을 때만, 하루 상한 안에서만 부른다.
//   · 카드에는 제안의 id 만 있다. 상대의 이름 · 제목은 볼 때마다 지금 권한으로 다시 읽는다.
import { q } from '../supa.js'
import { asUser, L } from '../lang.js'
import { addMessage, mainThread } from '../store.js'
import { scheduleConversation, scheduleConversationId, aside } from '../ownConversations.js'
import { contextsFor, viewerOf as contextViewer } from '../context/items.js'
import { overlapText } from '../context/activity.js'
import { personName } from '../context/org.js'
import { workOf } from '../scheduleLogins.js'
import * as S from './store.js'
import * as SV from './service.js'
import * as J from './judge.js'
import { whyNot, textFp } from './rules.js'

const textOfShare = (h) => [h.title, h.about].filter(Boolean).join('\n')

// 내가 볼 수 있는 팀원의 정기 작업: 나누는 것(먼저)과, 대화가 보이는 것
async function others(me, s) {
  const v = await SV.viewerOf(me)
  const live = (await S.shares()).filter((h) => h.state === 'on' && h.s && h.user_id !== v.id && SV.canSee(v, h))
  const mine = await S.subsOf(live.map((h) => h.id)).then((r) => new Set(r.filter((x) => x.user_id === v.id).map((x) => x.share_id)))
  const out = live.filter((h) => !mine.has(h.id)).map((h) => ({ kind: 'subscribe', key: `share:${h.id}`, share: h.id, owner: h.user_id, title: h.title, text: textOfShare(h) }))
  const shared = new Set(live.map((h) => String(h.schedule_id)))
  const rows = await q(`select id, user_id::text as owner, thread_id, state, params, process_id, name from pro_schedules where coalesce(tenant_id, $1) = $1 and user_id::text <> $2 and not coalesce(paused, false) and process_id is null`, [S.T(), v.id])
  const byConv = new Map(rows.filter((r) => !shared.has(String(r.id)) && !whyNot(r) && v.org.people.has(r.owner)).map((r) => [scheduleConversationId(r.id), r]))
  if (byConv.size) for (const c of await contextsFor(await contextViewer(me), { owners: [...new Set([...byConv.values()].map((r) => r.owner))] })) {
    const r = byConv.get(c.id)
    if (r && r.owner === c.owner) out.push({ kind: 'share', key: `schedule:${r.id}`, owner: r.owner, title: c.title, text: overlapText(c) })
  }
  return out.filter((o) => o.text)
}

export async function look(scheduleId, { call, embed } = {}) {
  const [s] = await q('select * from pro_schedules where id = $1', [scheduleId])
  if (!s || s.paused || whyNot(s, { room: await S.roomOf(s) })) return null
  const me = { id: String(s.user_id) }
  if (await S.shareOf(s.id)) return null
  const list = await others(me, s)
  if (!list.length) return null
  const told = await q(`select other_key, state from pro_job_offers where tenant_id = $1 and user_id = $2 and schedule_id = $3`, [S.T(), me.id, s.id])
  if (told.some((o) => o.state === 'shown')) return null
  const fresh = list.filter((o) => !told.some((t) => t.other_key === o.key))
  if (!fresh.length) return null
  const mine = [s.name, workOf(s)].filter(Boolean).join('\n')
  const fp = textFp(mine)
  for (const o of fresh) o.fp = textFp(o.text)
  const known = new Map((await q('select other_fp, same from pro_job_matches where tenant_id = $1 and mine_fp = $2 and other_fp = any($3::text[])', [S.T(), fp, fresh.map((o) => o.fp)])).map((r) => [r.other_fp, r.same]))
  const ask = fresh.filter((o) => !known.has(o.fp))
  if (ask.length) {
    const skill = await J.pack()
    const cands = await J.narrow(mine, ask, skill.rules, embed === undefined ? {} : { embed })
    if (cands.length && await J.takeTurn(me.id, skill.rules)) {
      const same = await J.sameJobs(me.id, mine, cands, { skill, call })
      if (same) for (const [i, o] of cands.entries()) {
        known.set(o.fp, same.has(i))
        await q('insert into pro_job_matches (tenant_id, mine_fp, other_fp, same) values ($1, $2, $3, $4) on conflict do nothing', [S.T(), fp, o.fp, same.has(i)])
      }
    }
  }
  const hit = fresh.find((o) => known.get(o.fp))
  return hit ? offer(s, hit) : null
}

async function offer(s, hit) {
  const userId = String(s.user_id)
  // (나눌 수 없는 작업에는 「내 것을 공유할까요?」를 묻지 않는다)
  if (hit.kind === 'share' && await SV.eligible(s)) return null
  const [o] = await q(`insert into pro_job_offers (tenant_id, user_id, schedule_id, kind, other_key) values ($1, $2, $3, $4, $5) on conflict do nothing returning *`, [S.T(), userId, s.id, hit.kind, hit.key])
  if (!o) return null
  return asUser(userId, async () => {
    const conv = scheduleConversation(s)
    const m = await addMessage(userId, (await mainThread(userId)).id, 'agent', 'job_offer', { offer: o.id, text: L('이 작업과 비슷한 작업을 하는 팀원이 있어요.', 'A teammate has a task like this one.'), ...aside(conv) })
    if (m) await q('update pro_job_offers set message_id = $2 where id = $1', [o.id, m.id])
    return o
  })
}

// 제안 하나를 지금 권한으로 읽는다: 상대가 더는 보이지 않으면 'gone'
async function out(me, o, ctx) {
  const s = await S.ownSchedule(me.id, o.schedule_id)
  const base = { id: o.id, kind: o.kind, state: o.state, schedule: s ? { id: s.id, name: s.name } : null }
  if (!s) return { ...base, state: 'gone' }
  if (o.kind === 'subscribe') {
    const h = await S.shareById(o.other_key.slice('share:'.length))
    if (!h || h.state !== 'on' || !h.s || !SV.canSee(ctx.v, h)) return { ...base, state: 'gone' }
    return { ...base, share: h.id, other: { name: personName(ctx.v.org, h.user_id), title: h.title, cron: h.s.cron } }
  }
  const id = o.other_key.slice('schedule:'.length)
  // 그사이 상대가 먼저 나누기 시작했으면 구독을 권한다
  const taken = await S.shareOf(id)
  if (taken && taken.state === 'on' && taken.s && SV.canSee(ctx.v, taken)) {
    return { ...base, kind: 'subscribe', share: taken.id, other: { name: personName(ctx.v.org, taken.user_id), title: taken.title, cron: taken.s.cron } }
  }
  const [r] = await q('select user_id::text as owner from pro_schedules where id::text = $1 and coalesce(tenant_id, $2) = $2', [id, S.T()])
  const c = r && (await contextsFor(await ctx.vc(), { owners: [r.owner] })).find((x) => x.id === scheduleConversationId(id))
  return c ? { ...base, other: { name: c.owner_name, title: c.title } } : { ...base, state: 'gone' }
}
async function ctxOf(me) { let vc = null; return { v: await SV.viewerOf(me), vc: () => (vc ||= contextViewer(me)) } }
export async function openOffers(me) {
  const rows = await q(`select * from pro_job_offers where tenant_id = $1 and user_id = $2 and state = 'shown' order by created_at desc limit 5`, [S.T(), String(me.id)])
  if (!rows.length) return []
  const ctx = await ctxOf(me)
  return (await Promise.all(rows.map((o) => out(me, o, ctx)))).filter((o) => o.state === 'shown')
}
const own = async (me, id) => { const [o] = S.isId(id) ? await q('select * from pro_job_offers where tenant_id = $1 and user_id = $2 and id = $3', [S.T(), String(me.id), id]) : []; if (!o) throw new S.JobError(404, 'gone', L('찾지 못했어요.', 'Not found.')); return o }
export async function oneOffer(me, id) { return out(me, await own(me, id), await ctxOf(me)) }
export async function dismiss(me, id) {
  await own(me, id)
  await q(`update pro_job_offers set state = 'dismissed' where id = $1 and state = 'shown'`, [id])
  return oneOffer(me, id)
}

// 채팅에서 되풀이한 요청의 후보(lib/context/repeat.js): 내가 볼 수 있고 아직 구독하지 않은, 나누는 작업
export async function jobUnits(me) {
  return (await others(me, null).catch((e) => { console.warn('[team-jobs] units', e.message); return [] })).filter((o) => o.kind === 'subscribe')
}
