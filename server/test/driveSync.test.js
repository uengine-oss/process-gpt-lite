// 프로젝트 산출물 구글 드라이브 동기화의 순수 계산 (server/lib/driveSync.js — spec openspec/changes/artifacts-drive-sync specs/project-drive-sync).
// DB · git · Google 없이:
//   DS-U-01  맞출 일 계산 — 새로 · 바꾸기 · 건너뛰기 · 휴지통 · 폴더 먼저 · 한 차례 상한
//   DS-U-02  드라이브에서 고친 파일은 덮지 않음(서버 판으로 덮기를 고르면 덮음), 지운 파일도 드라이브에서 고쳤으면 휴지통에 넣지 않음
//   DS-U-03  끝난 프로젝트 판정 — 열린 포크 · 예약 · 허락 없음 · 개인 계정 · 29일 · 알림 먼저
//   DS-U-04  대조 — 폴더 없음 · 빠짐 · 휴지통 · 크기 · MD5 · 맞추지 못함, 까닭 한 줄 · 같은 까닭 열쇠
//   DS-U-05  되살린 「드라이브에서 온 파일」 — 같으면 건너뛰고, 바뀌거나 변환된 것은 Lite 사본을 새로, 지워져도 원래 파일은 둠
//   DS-U-06  멈춘 까닭 문구 — 켠 사람에게는 할 일, 다른 사람에게는 이름만(계정 주소 없음), 구글 하루 한도
//   DS-U-07  SQL 의 상태 어휘가 서버 상수와 같다(헌법 제7조)
//   DS-U-08  한 차례가 한 일(last) — 올린 수 · 휴지통 수, 차례 상한에 걸린 차례는 다음 차례가 이어 더함, 바뀐 것 없음(change drive-sync-done-feedback)
//   cd server && node --test test/driveSync.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as DS from '../lib/driveSync.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const DAY = 86_400_000

test('DS-U-01 맞출 일을 계산한다', () => {
  const rows = [
    { path: 'a.md', kind: 'file', drive_id: 'A', blob: 'a1', md5: 'm-a1', origin: 'lite', state: 'ok' },
    { path: 'b.csv', kind: 'file', drive_id: 'B', blob: 'b1', md5: 'm-b1', origin: 'lite', state: 'ok' },
    { path: 'c.txt', kind: 'file', drive_id: 'C', blob: 'c1', md5: 'm-c1', origin: 'lite', state: 'ok' },
  ]
  const tree = [{ path: 'a.md', sha: 'a2', size: 10 }, { path: 'b.csv', sha: 'b1', size: 5 }, { path: '그림/d.png', sha: 'd1', size: 7 }]
  const meta = { A: { md5: 'm-a1' }, C: { md5: 'm-c1' } }
  assert.deepEqual(DS.metaWanted({ rows, tree }).sort(), ['A', 'C'])
  const p = DS.plan({ rows, tree, meta })
  assert.deepEqual(p.update.map((x) => x.path), ['a.md'])
  assert.equal(p.skip, 1)
  assert.deepEqual(p.create.map((x) => x.path), ['그림/d.png'])
  assert.deepEqual(p.trash.map((x) => x.path), ['c.txt'])
  assert.deepEqual(p.dirs, ['그림'])
  assert.equal(p.more, false)
  // (a pass does at most `limit` writes; the rest waits for the next — more)
  const many = Array.from({ length: 5 }, (_, i) => ({ path: `x/${i}.md`, sha: `s${i}`, size: 1 }))
  const q = DS.plan({ rows: [], tree: many, limit: 2 })
  assert.equal(q.create.length, 2)
  assert.equal(q.more, true)
  // (nested folders: shallow ones first; a folder Lite already made is not made again)
  const r = DS.plan({ rows: [{ path: 'p', kind: 'dir', drive_id: 'P' }], tree: [{ path: 'p/q/r/s.md', sha: 's', size: 1 }] })
  assert.deepEqual(r.dirs, ['p/q', 'p/q/r'])
  // (over 50 MB: not uploaded, said)
  const big = DS.plan({ rows: [], tree: [{ path: 'v.mp4', sha: 'v', size: 60 * 1024 * 1024 }] })
  assert.deepEqual(big.tooBig, ['v.mp4'])
  assert.equal(big.create.length, 0)
  // (Lite's own copy put in Drive's trash by a person: made again)
  const again = DS.plan({ rows: [rows[0]], tree: [{ path: 'a.md', sha: 'a2', size: 1 }], meta: { A: { md5: 'm-a1', trashed: true } } })
  assert.equal(again.create[0].again, true)
})

test('DS-U-02 드라이브에서 고친 파일은 덮지 않는다', () => {
  const rows = [{ path: 'a.md', kind: 'file', drive_id: 'A', blob: 'a1', md5: 'mine', origin: 'lite', state: 'ok' }]
  const tree = [{ path: 'a.md', sha: 'a2', size: 3 }]
  const p = DS.plan({ rows, tree, meta: { A: { md5: 'theirs' } } })
  assert.deepEqual(p.changed, ['a.md'])
  assert.equal(p.update.length, 0)
  // 「서버 판으로 덮기」
  const o = DS.plan({ rows: [{ ...rows[0], reason: 'overwrite' }], tree, meta: { A: { md5: 'theirs' } } })
  assert.deepEqual(o.update.map((x) => x.path), ['a.md'])
  // (「서버 판으로 덮기」 on a file the server did not change since: it is still written over — Drive gets the server's content)
  const same = [{ ...rows[0], reason: 'overwrite' }]
  assert.deepEqual(DS.metaWanted({ rows: same, tree: [{ path: 'a.md', sha: 'a1', size: 3 }] }), ['A'])
  assert.deepEqual(DS.plan({ rows: same, tree: [{ path: 'a.md', sha: 'a1', size: 3 }], meta: { A: { md5: 'theirs' } } }).update.map((x) => x.path), ['a.md'])
  // (a file changed on Drive and deleted on the server: left on Drive — only the row goes)
  const gone = DS.plan({ rows, tree: [], meta: { A: { md5: 'theirs' } } })
  assert.deepEqual(gone.trash, [])
  assert.deepEqual(gone.forget, ['a.md'])
  // (still changed on Drive, server unchanged: stays 「바뀐 파일」, nothing written)
  const still = DS.plan({ rows: [{ ...rows[0], state: 'drive_changed' }], tree: [{ path: 'a.md', sha: 'a1', size: 3 }], meta: { A: { md5: 'theirs' } } })
  assert.deepEqual(still.changed, ['a.md'])
})

test('DS-U-03 끝난 프로젝트인지 가린다', () => {
  const now = Date.UTC(2026, 11, 10)
  const base = { now, lastChange: now - 31 * DAY, archiveOk: true, company: true, idleDays: 30, noticeDays: 7, noticeAt: now - 8 * DAY }
  assert.equal(DS.idleVerdict(base).archiveDue, true)
  assert.equal(DS.idleVerdict({ ...base, forks: 1 }).why, 'forks_open')
  assert.equal(DS.idleVerdict({ ...base, schedules: ['월말 보고 정리'] }).why, 'scheduled')
  assert.equal(DS.idleVerdict({ ...base, archiveOk: false }).why, 'not_allowed')
  assert.equal(DS.idleVerdict({ ...base, company: false }).why, 'personal_account')
  assert.equal(DS.idleVerdict({ ...base, busy: true }).why, 'busy')
  assert.equal(DS.idleVerdict({ ...base, task: true }).why, 'busy_task')
  const young = DS.idleVerdict({ ...base, lastChange: now - 29 * DAY, noticeAt: null })
  assert.equal(young.archiveDue, false)
  assert.equal(young.noticeDue, true)
  // (23 days: not yet the notice; 24: the notice, once — a notice after the last change is not sent again)
  assert.equal(DS.idleVerdict({ ...base, lastChange: now - 23 * DAY, noticeAt: null }).noticeDue, false)
  assert.equal(DS.idleVerdict({ ...base, lastChange: now - 24 * DAY, noticeAt: null }).noticeDue, true)
  assert.equal(DS.idleVerdict({ ...base, lastChange: now - 25 * DAY, noticeAt: now - DAY }).noticeDue, false)
  // (the days came while no notice went — the server was off: the notice first, never the archive straight away)
  const late = DS.idleVerdict({ ...base, noticeAt: null })
  assert.equal(late.archiveDue, false)
  assert.equal(late.noticeDue, true)
  const lateNoticed = DS.idleVerdict({ ...base, noticeAt: now - DAY })
  assert.equal(lateNoticed.archiveDue, false)
  assert.equal(DS.idleVerdict({ ...base, noticeAt: now - 7 * DAY }).archiveDue, true)
  // (「미루기」: lastChange is that moment — the count starts again)
  assert.equal(DS.idleVerdict({ ...base, lastChange: now }).archiveDue, false)
  // (0 days: never)
  assert.equal(DS.idleVerdict({ ...base, idleDays: 0 }).why, 'off')
})

test('DS-U-04 드라이브 사본을 대조한다', () => {
  const tree = [{ path: 'a.md', sha: 'a1', size: 3 }, { path: 'b.csv', sha: 'b1', size: 4 }]
  const rows = [{ path: 'a.md', kind: 'file', drive_id: 'A', blob: 'a1', md5: 'ma' }, { path: 'b.csv', kind: 'file', drive_id: 'B', blob: 'b1', md5: 'mb' }]
  const listing = { A: { md5: 'ma', size: 3 }, B: { md5: 'mb', size: 4 } }
  assert.equal(DS.verifyCopy({ tree, rows, listing, root: { id: 'R' } }).ok, true)
  assert.equal(DS.verifyCopy({ tree, rows, listing, root: null }).problems[0].why, 'folder_gone')
  assert.equal(DS.verifyCopy({ tree, rows, listing, root: { trashed: true } }).problems[0].why, 'folder_gone')
  assert.equal(DS.verifyCopy({ tree, rows, listing: { A: listing.A }, root: {} }).problems[0].why, 'missing')
  assert.equal(DS.verifyCopy({ tree, rows, listing: { ...listing, B: { ...listing.B, trashed: true } }, root: {} }).problems[0].why, 'trashed')
  assert.equal(DS.verifyCopy({ tree, rows, listing: { ...listing, B: { md5: 'mb', size: 9 } }, root: {} }).problems[0].why, 'size')
  assert.equal(DS.verifyCopy({ tree, rows, listing: { ...listing, B: { md5: 'zz', size: 4 } }, root: {} }).problems[0].why, 'md5')
  assert.equal(DS.verifyCopy({ tree: [...tree, { path: 'c.txt', sha: 'c', size: 1 }], rows, listing, root: {} }).problems[0].why, 'not_synced')
  const v = DS.verifyCopy({ tree, rows, listing: {}, root: {} })
  assert.match(DS.problemsLine(v.problems), /「a\.md」 — 드라이브에 없어요 외 1개/)
  // (the same reason gives the same key — said once; another reason, another key)
  assert.equal(DS.reasonKey(v.problems, 'verify'), DS.reasonKey([...v.problems].reverse(), 'verify'))
  assert.notEqual(DS.reasonKey(v.problems, 'verify'), DS.reasonKey(v.problems.slice(1), 'verify'))
})

test('DS-U-05 되살린 「드라이브에서 온 파일」을 맞춘다', () => {
  const rows = [
    { path: '참고.pdf', kind: 'file', drive_id: 'P', blob: 'p1', md5: 'mp', origin: 'drive', state: 'ok' },
    { path: '메모.docx', kind: 'file', drive_id: 'G', blob: null, md5: null, origin: 'drive', state: 'ok' },
  ]
  const tree = [{ path: '참고.pdf', sha: 'p1', size: 5 }, { path: '메모.docx', sha: 'g1', size: 6 }]
  const p = DS.plan({ rows, tree, meta: {} })
  assert.equal(p.skip, 1)
  assert.deepEqual(p.replace.map((x) => x.path), ['메모.docx'])
  // (the person's own file is never something Lite changes: not asked about either)
  assert.deepEqual(DS.metaWanted({ rows, tree }), [])
  const changed = DS.plan({ rows, tree: [{ path: '참고.pdf', sha: 'p2', size: 5 }], meta: {} })
  assert.deepEqual(changed.replace.map((x) => x.path), ['참고.pdf'])
  assert.deepEqual(changed.forget, ['메모.docx'])
  assert.equal(changed.trash.length, 0)
})

test('DS-U-06 멈춘 까닭을 사람에 맞게 말한다', () => {
  const mine = DS.stopOf({ code: 'drive_upload_scope' }, { mine: true })
  assert.match(mine.message, /Drive 에 올리기 허용/)
  const other = DS.stopOf({ code: 'google_expired' }, { mine: false, name: '한서윤' })
  assert.equal(other.message, '한서윤의 Google 연결 문제로 동기화가 멈췄어요.')
  assert.doesNotMatch(other.message, /@/)
  assert.equal(DS.stopOf({ code: 'google_not_connected', message: 'google not connected' }).code, 'google_not_connected')
  assert.equal(DS.stopOf({ googleStatus: 403, googleReasons: ['userRateLimitExceeded'] }).code, 'google_quota')
  assert.match(DS.stopOf({ code: 'google_quota' }, { mine: false }).message, /하루 한도/)
  assert.ok(DS.NEEDS_OWNER.has('drive_folder_gone') && DS.NEEDS_OWNER.has('other_account') && !DS.NEEDS_OWNER.has('google_expired'))
  assert.equal(DS.folderNameOf('가람 제안'), 'Process GPT Lite · 가람 제안')
})

test('DS-U-07 SQL 의 상태 어휘가 서버 상수와 같다', () => {
  const sql = fs.readFileSync(path.join(here, '../sql/083_drive_sync.sql'), 'utf8')
  const inList = (name) => {
    const m = new RegExp(`${name} check \\(\\w+ in \\(([^)]*)\\)\\)`).exec(sql)
    return m[1].split(',').map((x) => x.trim().replace(/'/g, ''))
  }
  assert.deepEqual(inList('pro_drive_syncs_state_check'), DS.STATES)
  assert.deepEqual(inList('pro_drive_sync_files_kind_check'), DS.FILE_KINDS)
  assert.deepEqual(inList('pro_drive_sync_files_origin_check'), DS.ORIGINS)
  assert.deepEqual(inList('pro_drive_sync_files_state_check'), DS.FILE_STATES)
  const forks = fs.readFileSync(path.join(here, '../sql/078_project_forks.sql'), 'utf8')
  for (const s of DS.OPEN_FORKS) assert.match(forks, new RegExp(`'${s}'`))
})

test('DS-U-08 한 차례가 한 일을 적는다 — 상한에 걸린 차례는 이어 더한다', () => {
  const at = DS.deps.now
  DS.deps.now = () => Date.parse('2026-12-14T10:00:00Z')
  try {
    assert.deepEqual(DS.lastOf({ progress: {} }, { sent: 3, trashed: 1 }), { at: '2026-12-14T10:00:00.000Z', sent: 3, trashed: 1, more: false })
    // (the per-pass cap: the next pass adds to it — the run a person started is told as one)
    const first = DS.lastOf({ progress: {} }, { sent: 200, more: true })
    assert.equal(first.more, true)
    assert.deepEqual(DS.lastOf({ progress: { last: first } }, { sent: 42 }), { at: '2026-12-14T10:00:00.000Z', sent: 242, trashed: 0, more: false })
    // a finished run is not added to
    assert.equal(DS.lastOf({ progress: { last: { sent: 5, more: false } } }, { sent: 1 }).sent, 1)
    // nothing changed since the last pass
    assert.deepEqual(DS.lastOf({ progress: { last: { sent: 5 } } }, { same: true }), { at: '2026-12-14T10:00:00.000Z', sent: 0, trashed: 0, more: false, same: true })
    assert.equal(DS.lastOf(null, { sent: 2 }).sent, 2)
  } finally { DS.deps.now = at }
})
