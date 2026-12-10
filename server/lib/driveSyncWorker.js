// The Drive sync worker (lib/driveSync.js — change artifacts-drive-sync). Every PRO_DRIVE_SYNC_TICK_SEC (60), for each company this server serves:
//   1. the daily look, once a day a row: is the project over (the notice seven days before, then the archive), has its trash paused the
//      grace days, is an archived project's Drive folder still there
//   2. the work: rows that are due (the hour came round, 「지금 동기화」, an archive or a restore asked for) — claimed in one transaction under the
//      company's claim lock (pg_advisory_xact_lock), so the company cap holds across servers, each with a lease (for update skip locked); at
//      most PRO_DRIVE_SYNC_PARALLEL on this server and PRO_DRIVE_SYNC_COMPANY_PARALLEL in a company at a time
//   3. the purge: archived projects past their grace days, one server at a time in a company (pg_try_advisory_lock)
// A button (lib/driveSync.js kick) runs a beat now on this server. Nothing here is kept in memory but this server's own count of work under way.
import { config } from '../config.js'
import { q, pool } from './supa.js'
import { L } from './lang.js'
import * as DS from './driveSync.js'

const T = () => config.tenantId
let running = 0
// the claim: this company's due rows, as many as both caps leave (the company's counted under its lock — two servers never both see a free slot)
export async function claim(limit) {
  const L0 = DS.LIMITS()
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`pgl-drive-claim:${T()}`])
    const [{ n }] = (await c.query(`select count(*)::int as n from pro_drive_syncs where tenant_id=$1 and lease_until > now()`, [T()])).rows
    const room = Math.min(limit, L0.companyParallel - n)
    if (room <= 0) { await c.query('commit'); return [] }
    // (each row its own work token — lib/driveSync.js leaseToken)
    const { rows } = await c.query(`update pro_drive_syncs s set lease_owner=$2 || ':' || substr(md5(random()::text || s.thread_id::text), 1, 8), lease_until=now() + ($3::int * interval '1 millisecond')
      where s.thread_id in (
        select d.thread_id from pro_drive_syncs d join pro_threads t on t.id = d.thread_id and t.kind = 'project'
         where d.tenant_id=$1 and (d.lease_until is null or d.lease_until < now())
           and (d.restore_requested_at is not null
                or (d.state = 'on' and (d.archive_requested_at is not null or d.requested_at is not null or ($5 and d.due_at <= now()))))
         order by coalesce(d.restore_requested_at, d.archive_requested_at, d.requested_at, d.due_at) limit $4
         for update of d skip locked)
      returning s.*`, [T(), DS.serverId(), L0.leaseMs, room, L0.everyMin > 0])
    await c.query('commit')
    return rows
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}

// one claimed row: what it was claimed for
export async function work(r) {
  const what = r.restore_requested_at ? 'restoring' : r.archive_requested_at ? 'archiving' : 'syncing'
  try {
    return await DS.underLease(r.thread_id, r.lease_owner, what, async ({ tick }) => {
      if (what === 'restoring') {
        const again = r.restore_again
        const by = again?.by ? { id: again.by } : null
        try {
          const out = await DS.restoreOne(r, { by })
          if (again) await DS.deps.post(again.by, r.thread_id, { icon: 'check', driveSync: { restored: true }, text: L('되살렸어요. 이어서 말해 주세요.', 'Restored. Please go on.') }).catch(() => {})
          return out
        } catch (e) {
          await q('update pro_drive_syncs set restore_requested_at=null, restore_again=null where thread_id=$1', [r.thread_id])
          if (again) await DS.deps.post(again.by, r.thread_id, { icon: 'refresh', go: 'drive-restore', driveSync: { restoreFailed: true }, failed: true,
            text: L(`드라이브에서 산출물을 되받지 못했어요 — ${e.why || e.message}`, `Could not bring the outputs back from Drive — ${e.why || e.message}`) }).catch(() => {})
          throw e
        }
      }
      if (what === 'archiving') return DS.archiveOne(r, { tick })
      return DS.syncOne(r, { tick })
    })
  } catch (e) {
    console.warn(`[drive-sync] ${what} thread=${String(r.thread_id).slice(0, 8)}: ${String(e.message).slice(0, 160)}`)
    return { error: e.message }
  }
}

// once a day a row (claimed by setting daily_at — one server does it)
export async function daily() {
  const L0 = DS.LIMITS()
  const rows = await q(`update pro_drive_syncs set daily_at=now() where thread_id in (
      select thread_id from pro_drive_syncs where tenant_id=$1 and (daily_at is null or daily_at < now() - ($2::bigint * interval '1 millisecond')) limit 200 for update skip locked)
    returning *`, [T(), L0.dailyMs])
  for (const r of rows) {
    try { await look(r, L0) } catch (e) { console.warn(`[drive-sync] daily thread=${String(r.thread_id).slice(0, 8)}: ${String(e.message).slice(0, 120)}`) }
  }
  return rows.length
}
async function look(r, L0) {
  const [t] = await q('select * from pro_threads where id=$1', [r.thread_id])
  if (!t) return
  // the project's trash pauses the grace days of an archived one; back from it, they go on from where they were
  if (r.state === 'archived') {
    // (the private copies openings made, past their day)
    await DS.dropOpened(r.thread_id).catch(() => 0)
    if (t.kind === 'project_trash' && !r.purge_paused_at) await q('update pro_drive_syncs set purge_paused_at=now() where thread_id=$1', [r.thread_id])
    else if (t.kind === 'project' && r.purge_paused_at) {
      await q(`update pro_drive_syncs set purge_at = purge_at + (now() - purge_paused_at), purge_paused_at=null where thread_id=$1`, [r.thread_id])
    }
    return
  }
  if (t.kind !== 'project' || r.state !== 'on' || !(L0.idleDays > 0)) return
  const facts = await DS.idleFacts(r, t)
  const v = DS.idleVerdict({ ...facts, now: Date.now(), idleDays: L0.idleDays, noticeDays: L0.noticeDays })
  if (v.noticeDue) {
    const on = new Date(v.archiveOn)
    const day = `${on.getMonth() + 1}월 ${on.getDate()}일`
    await DS.deps.notify(r.by_user, { type: 'drive_archive', title: L('프로젝트를 곧 아카이브해요', 'A project will be archived soon'),
      text: L(`「${String(t.title || '').slice(0, 40)}」는 ${v.idle}일 동안 바뀐 것이 없어 ${day}에 아카이브돼요. 산출물은 구글 드라이브 사본으로 열려요. 이력은 드라이브에 남지 않아요.`,
        `"${String(t.title || '').slice(0, 40)}" has not changed for ${v.idle} days and will be archived on ${on.toISOString().slice(0, 10)}. Its outputs will open from the Google Drive copy. The history is not kept on Drive.`),
      url: `/projects/${r.thread_id}?drive=1` }).catch((e) => console.warn('[drive-sync] notice', e.message))
    await q('update pro_drive_syncs set notice_at=now() where thread_id=$1', [r.thread_id])
    console.log(`[drive-sync] notice thread=${String(r.thread_id).slice(0, 8)} idle=${v.idle}`)
  } else if (v.archiveDue) {
    await q('update pro_drive_syncs set archive_requested_at=coalesce(archive_requested_at, now()) where thread_id=$1', [r.thread_id])
  }
}

// archived projects past their grace days, one server at a time in a company
export async function purgeDue() {
  const c = await pool.connect()
  try {
    if (!(await c.query('select pg_try_advisory_lock(hashtext($1)) as ok', [`pgl-drive-purge:${T()}`])).rows[0]?.ok) return { busy: true }
    try {
      const rows = await q(`select d.* from pro_drive_syncs d join pro_threads t on t.id=d.thread_id and t.kind='project'
                            where d.tenant_id=$1 and d.state='archived' and d.purged_at is null and d.purge_paused_at is null and d.purge_at <= now()
                              and (d.purge_try is null or (d.purge_try->>'at')::timestamptz < now() - interval '20 hours')
                            order by d.purge_at limit 20`, [T()])
      let n = 0
      for (const r of rows) {
        // (the row's lease, as a restore or a turn takes it: neither runs while the server's copy is being removed — they wait, then restore
        // into a new folder)
        const held = await DS.takeLease(r.thread_id)
        if (!held) continue
        await DS.beat(r.thread_id, held.lease_owner, { phase: 'purging' })
        try { if ((await DS.purgeOne(held)).purged) n++ } catch (e) { console.warn(`[drive-sync] purge thread=${String(r.thread_id).slice(0, 8)}: ${String(e.message).slice(0, 120)}`) } finally { await DS.release(r.thread_id, held.lease_owner) }
      }
      return { purged: n }
    } finally { await c.query('select pg_advisory_unlock(hashtext($1))', [`pgl-drive-purge:${T()}`]).catch(() => {}) }
  } finally { c.release() }
}

// one beat for the company this runs in
export async function beatOnce() {
  if (!DS.LIMITS().on && !(await q(`select 1 from pro_drive_syncs where tenant_id=$1 and restore_requested_at is not null limit 1`, [T()]).catch(() => [])).length) return { off: true }
  if (await DS.tableMissing()) return { missing: true }
  if (DS.LIMITS().on) await daily()
  const free = DS.LIMITS().parallel - running
  const rows = free > 0 ? await claim(free) : []
  const done = await Promise.all(rows.map(async (r) => {
    running++
    try { return await work(r) } finally { running-- }
  }))
  if (DS.LIMITS().on) await purgeDue()
  // (more waits in the company — a pass left files for the next, a queue behind the cap: again soon)
  if (rows.length) setTimeout(() => DS.kick(), 1000).unref?.()
  return { claimed: rows.length, done }
}

export function startDriveSync(forEachTenant) {
  const L0 = DS.LIMITS()
  if (!(L0.tickMs > 0)) return () => {}
  let timer = null, stopped = false, busy = false, again = false
  const run = async () => {
    if (busy) { again = true; return }
    busy = true
    try { await forEachTenant(() => beatOnce(), 'drive sync') } catch (e) { console.warn('[drive-sync]', e.message) } finally { busy = false }
    if (again) { again = false; setImmediate(run) }
  }
  const loop = () => { if (stopped) return; timer = setTimeout(async () => { await run(); loop() }, L0.tickMs); timer.unref?.() }
  DS.onKick(() => { setImmediate(run) })
  setTimeout(run, 45_000).unref?.()
  loop()
  return () => { stopped = true; clearTimeout(timer) }
}
