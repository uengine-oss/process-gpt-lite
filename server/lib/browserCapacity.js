// How many browser tasks may run at once, and whether one more may start now (docs/browser-parallel-tabs.md, 2026-11-29 「지금 브라우저
// 파드가 1개밖에 없나? … 파드를 여러 개 띄우고 할 수가 없나?」).
//
// Today one Lite server runs every browser of its company: a person's tasks run side by side as tabs of that person's one browser (the
// same sign-ins), at most PARALLEL.person at once (PRO_BROWSER_PARALLEL, default 3 — 1 is one at a time, as before), and the server runs at
// most PARALLEL.all at once for everyone (PRO_BROWSER_PARALLEL_ALL, default 6 — 0: no server-wide cap; a task waiting on its person is not
// counted there, lib/browser.js placesTaken). Every task open on the server — waiting on its person or not — is bounded too, at
// PARALLEL.open (PRO_BROWSER_OPEN_ALL, default 12 — 0: none): a waiting task keeps its tab open with no time limit, and one answered goes on
// in the place it holds, without asking for a new one. A Lite server serves one company, so these caps are the company's too. A person's PC browser takes one task at a time. Past a cap a task waits in line, its card says why.
//
// lib/browser.js asks only capacity(), with the counts it keeps in this server's memory. When browsers move to a pool of worker pods
// (the design principle in openspec/config.yaml: work taken from a queue, ownership by lease, per-person · per-company · global caps), this
// is what a lease-backed answer replaces.

const count = (v, fallback) => {
  if (v == null || String(v).trim() === '') return fallback
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback
}
// (read when this module loads; tests set them directly)
export const PARALLEL = {
  person: Math.max(1, count(process.env.PRO_BROWSER_PARALLEL, 3)),
  // (6: an agent's task nobody watches is a whole browser of its own — about 0.3 GB; kept tabs and idle browsers are not counted)
  all: count(process.env.PRO_BROWSER_PARALLEL_ALL, 6),
  // (12: every task open on the server, waiting ones included — each one a tab, or a browser of its own)
  open: count(process.env.PRO_BROWSER_OPEN_ALL, 12),
}

// mine: this person's tasks holding a place now (running, waiting for them, or taking the browser) · all: everyone's on this server that
// do not wait on their person · open: everyone's open on this server, waiting ones too · pc: one of this person's runs in their PC's
// browser · toPc: this one would run there
// → { ok: true } or { ok: false, why: 'person' | 'pc' | 'all' | 'open' } — the first cap it is past
export function capacity({ mine = 0, all = 0, open = 0, pc = false, toPc = false } = {}) {
  if (mine >= Math.max(1, PARALLEL.person)) return { ok: false, why: 'person' }
  if (toPc && pc) return { ok: false, why: 'pc' }
  if (PARALLEL.all > 0 && all >= PARALLEL.all) return { ok: false, why: 'all' }
  if (PARALLEL.open > 0 && open >= PARALLEL.open) return { ok: false, why: 'open' }
  return { ok: true }
}
