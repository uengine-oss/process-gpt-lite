// A company's own API keys for outside services — kept the way the company's Google OAuth client is (lib/googleClient.js): the vault
// (lib/vault.js), envelope-encrypted, under the company's vault subject (companySubject — a UUID derived from the tenant id), kind 'apikey',
// one item per site. Write-only for people: what a screen may know is whether a key is saved and when (savedAt), never the key.
// Used by the photo sites of Home's background (lib/background/service.js — Unsplash · Pexels) and the map keys of 바로 길 안내
// (lib/mapKeys.js — Kakao REST · TMAP · Kakao native). (spec-check 2026-12-19 B1-1: one implementation, not two)
import { config } from '../config.js'

const KIND = 'apikey'
const cache = new Map() // `${tenant}\n${site}` -> {at, value: {key, savedAt} | null}
const at = (tenant, site) => `${tenant}\n${site}`
const vault = () => import('./vault.js')
const subjectOf = async (tenant) => (await import('./googleClient.js')).companySubject(tenant)

/** The key saved for this site → {key, savedAt} or null. Read at most every ttlMs per server (a save or a removal here forgets it at once). */
export async function companyKey(site, { tenant = config.tenantId, ttlMs = 30_000 } = {}) {
  const k = at(tenant, site)
  const hit = cache.get(k)
  if (hit && Date.now() - hit.at < ttlMs) return hit.value
  const { getSecret } = await vault()
  const sec = await getSecret(await subjectOf(tenant), KIND, site).catch((e) => { console.warn('[company keys] read', site, String(e?.message).slice(0, 80)); return null })
  const value = sec?.key ? { key: String(sec.key), savedAt: sec.saved_at || null } : null
  cache.set(k, { at: Date.now(), value })
  return value
}

/** Saves (replaces) the key of this site. by · detail: for the audit trail (never the key). */
export async function saveCompanyKey(site, key, { tenant = config.tenantId, by = null, detail = {} } = {}) {
  const { putItem } = await vault()
  await putItem(await subjectOf(tenant), KIND, site, { key: String(key), saved_at: new Date().toISOString() }, { actor: 'admin', detail: { tenant: String(tenant), by, ...detail } })
  cache.delete(at(tenant, site))
}

/** Removes the key of this site (any rows of it). */
export async function removeCompanyKey(site, { tenant = config.tenantId, by = null, detail = {} } = {}) {
  const { candidates, deleteItem } = await vault()
  const subject = await subjectOf(tenant)
  for (const row of await candidates(subject, KIND, site)) await deleteItem(subject, row.id, { actor: 'admin', detail: { tenant: String(tenant), by, ...detail } })
  cache.delete(at(tenant, site))
}

// (tests) as a server just started
export const _forgetCompanyKeys = () => cache.clear()
