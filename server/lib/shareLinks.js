// 파일 하나를 보는 바깥 링크 — 파일 메뉴의 「다른 앱으로 보내기」(2026-12-11 휴대폰 녹화: 「팀원에게 공유도 있지만 이거를 그냥 카톡이나
// 이런 걸로 공유할 수도 있잖아 그러면 우리 플랫폼으로 끌어오는 효과가 있지」 · 「로그인을 해야만 이 컨텐츠를 볼 수 있지」 — change
// openspec/changes/file-share-external-link, 스펙 file-share-link).
//   · a link is one file (a file card of the sender's own) seen by whoever signs in — no list of who may; the sender sees who opened it
//     (name · address · how many times) and turns it off; it ends 30 days after it was made. One live link per sender × card.
//   · the link's value is the row's id and a MAC under a key only the server holds (lib/team/mediaLink.js linkKey, its own label) — nothing
//     secret in the database, and the sender's menu shows the same link again by working it out once more
//   · whoever opens it is not put anywhere: no team, no company, no AI — the link page alone (routes/shareLinks.js signs them in by their token
//     only). Every look checks again: the link live, its sender still on the team, the card still one the sender may open (lib/fileCards.js)
//   · the bytes: read as the sender's download reads them (lib/artifactsZip.js — the card's source, now), through a signed address (6 hours)
//     of that link for that person (no sign-in token in an address), parts on request (Range)
//   · everything is in Postgres (sql/085): any server answers the same; nothing here is kept in memory but the derived keys
import crypto from 'node:crypto'
import { config } from '../config.js'
import { L } from './lang.js'
import { q } from './supa.js'
import { linkKey, signLink, verifyLink } from './team/mediaLink.js'

export const TTL_DAYS = 30
// a person's links: made in any minute, live at once (counted in the table — every server the same)
export const PER_MINUTE = 20
export const LIVE_MAX = 500
// an ended (turned off · past its days) link and who opened it are kept this long for nothing, then go (a guest's name and address with them)
export const KEEP_DAYS = 90
// the bytes' signed address lives this long (a long video plays on through its parts; every request still checks the link — turned off is
// 404 at once); the page takes fresh ones when it comes back after a while (open again: not counted)
export const RAW_TTL_S = 6 * 3600
const STEP_S = 5 * 60
const MAC_BYTES = 24
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const T = () => config.tenantId

export class LinkError extends Error {
  constructor(status, message, code) { super(message); this.status = status; if (code) this.code = code }
}
// one answer for a link that is not there, turned off, ended or altered — they cannot be told apart from outside
export const gone = () => new LinkError(404, L('이 링크는 꺼졌거나 기간이 끝났어요.', 'This link was turned off or has ended.'), 'gone')
const noTable = (e) => e?.code === '42P01'
const unavailable = () => new LinkError(503, L('지금은 링크를 만들 수 없어요. 잠시 후 다시 시도해 주세요.', "Links can't be made right now. Please try again later."), 'unavailable')
async function db(sql, params) {
  try { return await q(sql, params) } catch (e) { throw noTable(e) ? unavailable() : e }
}

// ---------- the link's value (pure: server/test/shareLinks.test.js) ----------
const macOf = (key, tenant, id) => crypto.createHmac('sha256', key).update(`v1|${String(tenant || '')}|${String(id).toLowerCase()}`).digest().subarray(0, MAC_BYTES)
/** the value in the address for link `id` of `tenant`: 22 characters of the id and 32 of the MAC (base64url, 54 in all) */
export function tokenFor(key, tenant, id) {
  if (!UUID.test(String(id))) throw new Error('a link id is needed')
  const raw = Buffer.from(String(id).replace(/-/g, ''), 'hex')
  return raw.toString('base64url') + macOf(key, tenant, id).toString('base64url')
}
/** the link id a value names, or null (another shape, another company's, altered) — compared in constant time */
export function idFromToken(key, tenant, token) {
  const t = String(token || '')
  if (!/^[A-Za-z0-9_-]{54}$/.test(t)) return null
  const raw = Buffer.from(t.slice(0, 22), 'base64url')
  // (one spelling only: a value whose id part decodes the same but is written otherwise is not ours)
  if (raw.length !== 16 || raw.toString('base64url') !== t.slice(0, 22)) return null
  const h = raw.toString('hex')
  const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
  const got = Buffer.from(t.slice(22), 'base64url')
  const want = macOf(key, tenant, id)
  if (got.length !== want.length || got.toString('base64url') !== t.slice(22) || !crypto.timingSafeEqual(got, want)) return null
  return id
}

// ---------- what a file is shown as (by its name: a structure, not a meaning) ----------
const ext = (n) => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(n || '')); return m ? m[1].toLowerCase() : '' }
const IMAGE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp' }
const AUDIO = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', weba: 'audio/webm' }
const VIDEO = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', ogv: 'video/ogg' }
// shown as its letters, never run (markup too — HTML · XML; SVG is not here: it is only downloaded)
const TEXT = new Set(['txt', 'md', 'markdown', 'log', 'json', 'csv', 'tsv', 'yaml', 'yml', 'xml', 'html', 'htm', 'js', 'ts', 'py', 'sh', 'sql', 'css', 'srt', 'vtt'])
/** → {mode: image | audio | video | pdf | text | file, type: what the bytes are sent as} */
export function viewOf(name) {
  const e = ext(name)
  if (IMAGE[e]) return { mode: 'image', type: IMAGE[e] }
  if (AUDIO[e]) return { mode: 'audio', type: AUDIO[e] }
  if (VIDEO[e]) return { mode: 'video', type: VIDEO[e] }
  if (e === 'pdf') return { mode: 'pdf', type: 'application/pdf' }
  if (TEXT.has(e)) return { mode: 'text', type: 'text/plain; charset=utf-8' }
  return { mode: 'file', type: 'application/octet-stream' }
}
// the text the sender's app gets with the link (the file's name goes only where the sender sends it)
export const shareText = (from, name) => L(`${from}님이 「${name}」을 보냈어요. 로그인하면 볼 수 있어요.`, `${from} sent you “${name}”. Sign in to view it.`)

// ---------- keys ----------
let keys = null
const keyring = () => (keys ||= { token: linkKey(config.serviceKey, 'pgpt-lite/share-link/v1'), raw: linkKey(config.serviceKey, 'pgpt-lite/share-link-raw/v1') })
export const tokenOf = (id, tenant = T()) => tokenFor(keyring().token, tenant, id)

// ---------- the sender ----------
async function personName(userId) {
  const { person } = await import('./people.js')
  return (await person(userId).catch(() => null))?.name || L('보낸 사람', 'The sender')
}
const liveSql = `l.revoked_at is null and l.expires_at > now()`
const linkOut = (row, base, extra = {}) => {
  const token = tokenOf(row.id, row.tenant_id)
  const path = `/s/${token}`
  return { id: row.id, url: `${String(base || '').replace(/\/+$/, '')}${path}`, path, expiresAt: row.expires_at, ...extra }
}

/** the sender's link to one of their file cards: the live one, else a new one (created) — the same card the team share takes (lib/team/shares.js
 *  myFiles: a card of their own rooms with a file behind it; a private card — a mail's attachment and its edit — is not) */
export async function create(me, messageId, { base } = {}) {
  const S = await import('./team/shares.js')
  const id = String(messageId || '')
  if (!UUID.test(id)) throw new LinkError(404, L('공유할 파일을 찾지 못했어요.', "I couldn't find the file to share."))
  let files
  try { files = await S.myFiles(me, [id]) } catch (e) { throw new LinkError(e.status || 400, e.message) }
  const f = files[0]
  if (!f) throw new LinkError(404, L('공유할 파일을 찾지 못했어요.', "I couldn't find the file to share."))
  if (f.card?.content?.private) throw new LinkError(400, L('나만 볼 수 있는 파일은 바깥으로 보낼 수 없어요.', "A file only you can see can't be sent outside."))
  const args = [T(), me.id, id]
  // a link past its days counts as turned off (so the next one is new), and long-ended links of this company go with who opened them
  await db(`update pro_share_links set revoked_at = expires_at where tenant_id=$1 and owner_id=$2 and message_id=$3 and revoked_at is null and expires_at <= now()`, args)
  await db(`delete from pro_share_links where tenant_id=$1 and coalesce(revoked_at, expires_at) < now() - make_interval(days => $2)`, [T(), KEEP_DAYS])
  const live = async () => (await db(`select * from pro_share_links l where l.tenant_id=$1 and l.owner_id=$2 and l.message_id=$3 and l.revoked_at is null`, args))[0]
  let row = await live()
  let created = false
  if (!row) {
    // (two requests at the same moment can both pass the count — a few over the minute's 20 is let through; the live link stays one)
    const [n] = await db(`select count(*) filter (where created_at > now() - interval '1 minute')::int as recent,
                                 count(*) filter (where revoked_at is null and expires_at > now())::int as live
                          from pro_share_links where tenant_id=$1 and owner_id=$2`, [T(), me.id])
    if (n.recent >= PER_MINUTE) throw new LinkError(429, L('잠시 뒤에 다시 만들어 주세요. 1분에 만들 수 있는 링크 수를 넘었어요.', 'Please try again in a moment. You went over the links that can be made in a minute.'), 'rate')
    if (n.live >= LIVE_MAX) throw new LinkError(429, L('살아 있는 링크가 너무 많아요. 쓰지 않는 링크를 꺼 주세요.', 'You have too many live links. Please turn off the ones you no longer use.'), 'live')
    ;[row] = await db(`insert into pro_share_links (tenant_id, owner_id, message_id, name, expires_at) values ($1,$2,$3,$4, now() + make_interval(days => $5))
                       on conflict (tenant_id, owner_id, message_id) where revoked_at is null do nothing returning *`, [...args, f.name, TTL_DAYS])
    if (row) created = true
    else row = await live()
  }
  if (!row) throw unavailable()
  return linkOut(row, base, { created, name: f.name, text: shareText(me.name || await personName(me.id), f.name), viewers: await viewersOf(row.id) })
}

/** who opened a link of mine (404 for anyone else) */
export async function viewers(me, linkId) {
  if (!UUID.test(String(linkId || ''))) throw gone()
  const [row] = await db(`select id from pro_share_links where id=$1 and tenant_id=$2 and owner_id=$3`, [linkId, T(), me.id])
  if (!row) throw new LinkError(404, L('링크를 찾지 못했어요.', "I couldn't find the link."))
  return { viewers: await viewersOf(linkId) }
}
async function viewersOf(linkId) {
  const rows = await db(`select viewer_id::text as id, viewer_name as name, viewer_email as email, first_opened_at as "firstOpenedAt",
                                last_opened_at as "lastOpenedAt", opens from pro_share_link_views where link_id=$1 order by first_opened_at`, [linkId])
  return rows
}

/** turn a link of mine off (again: no error) — 404 for anyone else's */
export async function revoke(me, linkId) {
  if (!UUID.test(String(linkId || ''))) throw new LinkError(404, L('링크를 찾지 못했어요.', "I couldn't find the link."))
  const [row] = await db(`update pro_share_links set revoked_at = coalesce(revoked_at, now()) where id=$1 and tenant_id=$2 and owner_id=$3 returning id, revoked_at`, [linkId, T(), me.id])
  if (!row) throw new LinkError(404, L('링크를 찾지 못했어요.', "I couldn't find the link."))
  return { id: row.id, revoked: true }
}

// ---------- whoever has the link ----------
// the link a value names, when it may be looked at now: live, its sender still on this company's team, the card still theirs to open
async function liveById(linkId) {
  if (!linkId) return null
  const [row] = await db(`select l.* from pro_share_links l where l.id=$1 and l.tenant_id=$2 and ${liveSql}`, [linkId, T()])
  if (!row) return null
  const A = await import('./team/access.js')
  if (!(await A.isMember(row.owner_id))) return null
  const FC = await import('./fileCards.js')
  const card = await FC.cardFor({ id: row.owner_id }, row.message_id)
  if (!card || card.content?.private) return null
  return { ...row, card }
}
const liveByToken = (token) => liveById(idFromToken(keyring().token, T(), token))
const nameOf = (row) => String(row.card?.content?.name || row.name || 'file').slice(0, 200)

/** before sign-in: the name, its kind, who sent it and when it ends — never the content, nor where it is */
export async function peek(token) {
  const row = await liveByToken(token)
  if (!row) throw gone()
  const name = nameOf(row)
  return { name, kind: ext(name), mode: viewOf(name).mode, from: await personName(row.owner_id), expiresAt: row.expires_at }
}

// ---------- the age check before a first look (2026-12-11 사용자 결정 (나): 링크로 처음 보는 사람은 그 파일을 보기 전에 태어난 해만 — 만 14세 이상 —
// 확인한다. 「열어 본 사람」 기록은 확인한 뒤에만 남는다. 이름과 나머지 처음 안내는 앱 화면을 열 때 그대로) ----------
// The rule is the first-run onboarding's (src/ageRule.js — 올해 − 14 년 이전에 태어남); server/test/shareLinks.test.js holds the two to one answer.
export const MIN_AGE = 14
export const oldEnough = (year, now = new Date()) => Number.isInteger(Number(year)) && Number(year) <= now.getFullYear() - MIN_AGE
// a year that is a year at all (not 1200, not next year)
const sensibleYear = (year, now = new Date()) => Number.isInteger(Number(year)) && Number(year) >= now.getFullYear() - 130 && Number(year) <= now.getFullYear()
// confirmed: the onboarding's birth date or its end, or a year given on a link's page before
async function ageConfirmed(userId) {
  const [p] = await db('select birth, onboarded_at, birth_year from pro_profile where user_id=$1', [userId])
  return !!(p && (p.birth || p.onboarded_at || p.birth_year))
}
const ageNeeded = () => new LinkError(428, L('처음 보기 전에 태어난 해를 확인해 주세요.', 'Before your first look, please confirm the year you were born.'), 'age')

/** the year of birth a signed-in person gives on a link's page: kept (pro_profile.birth_year) when old enough, else refused (403 under-age) with
 *  nothing kept — the link must be live (this is the link page's own step, not a way to write anyone's profile elsewhere) */
export async function confirmAge(viewer, token, year, { now = new Date() } = {}) {
  const row = await liveByToken(token)
  if (!row) throw gone()
  if (!sensibleYear(year, now)) throw new LinkError(400, L('태어난 해를 골라 주세요.', 'Please choose the year you were born.'), 'year')
  if (!oldEnough(year, now)) throw new LinkError(403, L(`만 ${MIN_AGE}세 이상만 볼 수 있어요.`, `Only people aged ${MIN_AGE} or over can view this.`), 'under-age')
  await db(`insert into pro_profile (user_id, name, email, birth_year) values ($1, $2, $3, $4)
            on conflict (user_id) do update set birth_year = coalesce(pro_profile.birth_year, excluded.birth_year)`,
  [viewer.id, String(viewer.name || '').slice(0, 120) || null, String(viewer.email || '').slice(0, 320) || null, Number(year)])
  return { confirmed: true }
}

/** a signed-in person opens it (the sender's own look is not counted): what to show and a 6-hour address of the bytes; again: the page
 *  only renewing its addresses (not counted). Someone whose age is not confirmed yet gets 428 'age' — nothing recorded */
export async function open(viewer, token, { now, again = false } = {}) {
  const row = await liveByToken(token)
  if (!row) throw gone()
  const mine = String(viewer.id).toLowerCase() === String(row.owner_id).toLowerCase()
  if (!mine && !(await ageConfirmed(viewer.id))) throw ageNeeded()
  const src = await sourceOf(row)
  if (!src) throw new LinkError(410, L('이 파일은 더 이상 볼 수 없어요(지워졌거나 옮겨졌어요).', 'This file can no longer be seen (it was deleted or moved).'), 'file-gone')
  if (!mine && !again) {
    await db(`insert into pro_share_link_views (link_id, viewer_id, viewer_name, viewer_email) values ($1,$2,$3,$4)
              on conflict (link_id, viewer_id) do update set last_opened_at = now(), opens = pro_share_link_views.opens + 1,
                viewer_name = excluded.viewer_name, viewer_email = excluded.viewer_email`,
    [row.id, viewer.id, String(viewer.name || '').slice(0, 120), String(viewer.email || '').slice(0, 320) || null])
  }
  const name = nameOf(row)
  const v = viewOf(name)
  return {
    name, kind: ext(name), mode: v.mode, size: src.size, from: await personName(row.owner_id), expiresAt: row.expires_at, mine,
    raw: rawPath(row.id, viewer.id, { inline: true, now }), download: rawPath(row.id, viewer.id, { inline: false, now }),
  }
}
async function sourceOf(row) {
  const FC = await import('./fileCards.js')
  const AZ = await import('./artifactsZip.js')
  const src = await FC.cardSource({ id: row.owner_id }, row.card).catch(() => null)
  const size = src ? await AZ.sizeOf(src).catch(() => null) : null
  return size == null ? null : { ...src, size }
}

// the bytes' address: the link and the person, signed for RAW_TTL_S (lib/team/mediaLink.js, this use's own key; the expiry on a 5-minute mark)
export function rawPath(linkId, userId, { inline = true, now = Date.now() } = {}) {
  const exp = Math.ceil((Math.floor(now / 1000) + RAW_TTL_S) / STEP_S) * STEP_S
  const s = signLink({ key: keyring().raw, tenant: T(), id: linkId, userId, inline, now, exp })
  return `/share-links/${encodeURIComponent(linkId)}/raw?u=${encodeURIComponent(s.u)}&exp=${s.exp}${inline ? '&inline=1' : ''}&sig=${encodeURIComponent(s.sig)}`
}
/** 'ok' | 'expired' | 'bad' for a raw address's query */
export function checkRaw(linkId, query = {}, { now } = {}) {
  return verifyLink({ key: keyring().raw, tenant: T(), id: linkId, u: query.u, exp: query.exp, sig: query.sig, inline: query.inline === '1', now, maxAheadS: RAW_TTL_S + STEP_S + 60 })
}
/** the bytes for a raw address already checked: the link looked at again (turned off since → 404), then the card's file as it is now */
export async function bytes(linkId, range) {
  const row = await liveById(linkId)
  if (!row) throw gone()
  const src = await sourceOf(row)
  if (!src) throw new LinkError(410, L('이 파일은 더 이상 볼 수 없어요(지워졌거나 옮겨졌어요).', 'This file can no longer be seen (it was deleted or moved).'), 'file-gone')
  const name = nameOf(row)
  return { name, size: src.size, src, view: viewOf(name), range }
}
