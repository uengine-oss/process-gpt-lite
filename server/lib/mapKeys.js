// 지도 키 — a company's own keys for 바로 길 안내 (spec openspec/specs/context-app-links 「회사 지도 키…」, change android-nav-direct-route;
// 2026-12-19 사용자 결정: 「키는 회사마다 자기 키 — 회사 관리자 설정에 넣고, 키가 없는 회사는 1차 동작(검색 열기) 그대로」).
//   kakaoRest   — Kakao Developers REST API key: the place's words → candidate places with coordinates (Kakao Local keyword search). Used by
//                 this server alone (lib/agenda/route.js); it never leaves the server.
//   tmap        — SK open API app key (「TMAP 연동」): TMAP's official app link takes it in the link (…/tmap/app/routes?appKey=…), so the
//                 Android app is handed it when a person presses 「길 안내」 with TMAP (routes/agenda.js POST /agenda/:id/route).
//   kakaoNative — Kakao Developers native app key: the Kakao SDK on the phone (카카오내비 NaviClient) is initialised with it, so the Android
//                 app is handed it the same way. The company registers this app's package name and key hash with that Kakao app.
// Kept like the company's Google OAuth client (lib/googleClient.js): the vault (lib/vault.js), envelope-encrypted, under the company's vault
// subject (companySubject — a UUID derived from the tenant id), kind 'apikey' (one per site). Write-only: the admin screen shows only
// whether a key is saved and when; no value is ever in a response but the one app key a pressed 「길 안내」 needs, nor in a log line.
import { config } from '../config.js'
import { putItem, getSecret, candidates, deleteItem, VaultError } from './vault.js'
import { companySubject } from './googleClient.js'
import { L } from './lang.js'

export const MAP_KEYS = { kakaoRest: 'map-kakao-rest', tmap: 'map-tmap', kakaoNative: 'map-kakao-native' }
const KIND = 'apikey'
const T = () => config.tenantId

// read on every Home (GET /api/agenda says whether 바로 길 안내 is there): kept for a little while; a save or a removal forgets it at once
const TTL_MS = 30_000
const cache = new Map() // `${tenant}:${which}` -> {at, value}
const forget = (tenant) => { for (const k of [...cache.keys()]) if (k.startsWith(`${tenant}:`)) cache.delete(k) }

async function read(tenant, which) {
  const k = `${tenant}:${which}`
  const hit = cache.get(k)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value
  const sec = await getSecret(companySubject(tenant), KIND, MAP_KEYS[which]).catch((e) => { console.warn('[map keys] read', which, String(e?.message).slice(0, 80)); return null })
  const value = sec?.key ? { key: String(sec.key), savedAt: sec.saved_at || null } : null
  cache.set(k, { at: Date.now(), value })
  return value
}

/** The key itself — this server's own use only (the Kakao search; the one app key a pressed button needs). null when none is saved. */
export async function mapKey(which, tenant = T()) {
  if (!MAP_KEYS[which]) return null
  return (await read(tenant, which))?.key || null
}

/** What the admin screen (and Home) may know: which keys are saved and when — never a value. */
export async function mapKeysInfo(tenant = T()) {
  const out = {}
  for (const which of Object.keys(MAP_KEYS)) {
    const v = await read(tenant, which)
    out[which] = { saved: !!v, savedAt: v?.savedAt || null }
  }
  return out
}

// a pasted value with a space or a line break in it is a copy mistake; these keys are letters, digits and a few marks
const KEY_SHAPE = /^[A-Za-z0-9_\-.]{8,200}$/
const NAMES = { kakaoRest: () => L('카카오 REST API 키', 'the Kakao REST API key'), tmap: () => L('티맵 앱 키', 'the TMAP app key'), kakaoNative: () => L('카카오 네이티브 앱 키', 'the Kakao native app key') }

/** Saves the keys given (an empty or missing one is left as it is). by: the administrator, for the audit trail. → mapKeysInfo */
export async function saveMapKeys(body = {}, by = null, tenant = T()) {
  const given = Object.keys(MAP_KEYS).filter((w) => String(body?.[w] ?? '').trim())
  if (!given.length) throw new VaultError(L('저장할 키를 넣어 주세요.', 'Please enter a key to save.'))
  for (const w of given) if (!KEY_SHAPE.test(String(body[w]).trim())) throw new VaultError(L(`${NAMES[w]()}를 확인해 주세요.`, `Please check ${NAMES[w]()}.`))
  const subject = companySubject(tenant)
  for (const w of given) {
    await putItem(subject, KIND, MAP_KEYS[w], { key: String(body[w]).trim(), saved_at: new Date().toISOString() }, { actor: 'admin', detail: { tenant: String(tenant), by, map: w } })
  }
  forget(tenant)
  return mapKeysInfo(tenant)
}

/** Removes one key (which: kakaoRest · tmap · kakaoNative). → mapKeysInfo */
export async function removeMapKey(which, by = null, tenant = T()) {
  if (!MAP_KEYS[which]) throw new VaultError(L('지울 수 없는 키예요.', "That key can't be removed."))
  const subject = companySubject(tenant)
  for (const row of await candidates(subject, KIND, MAP_KEYS[which])) await deleteItem(subject, row.id, { actor: 'admin', detail: { tenant: String(tenant), by, map: which } })
  forget(tenant)
  return mapKeysInfo(tenant)
}

// (tests) as a server just started
export const _forgetMapKeys = () => cache.clear()
