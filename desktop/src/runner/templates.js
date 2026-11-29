'use strict'
// The template folders of a step in a local run (0.2.12 — the server's lib/ontology/lanes.js: the folders an administrator gave the step's
// lane and its process, 녹화 rec-1815 「템플릿 폴더를 설정 … 해당 템플릿 폴더 기준으로 해서 핸드오버가 되면서 동작」). The server sends each over
// git with a token that may only read (and only while the person may read that folder). Before the CLI starts they are brought up to date
// (a cache clone per folder under <data>/local-agents/templates, fetched each job) and copied to <work folder>/.pgl-templates/<label>/ —
// read only (its files 0444), never committed (the work folder's .git/info/exclude), what an earlier run left there removed first. The
// server's prompt names that place (lib/localAgents/steps.js promptFor) only for a desktop that says caps.templates.
const fs = require('node:fs')
const path = require('node:path')
const G = require('./git')

const DIR = '.pgl-templates'
// the same name the server's prompt uses (server/lib/localAgents/agents.js templateDir · templateDirs): trimmed, its leading dots dropped (no
// hidden folder) and its trailing ones too (Windows drops them: 「양식.」 would be 「양식」), the path's characters made '-'. A name of dots and
// spaces only (「..」, 「. ..」, 「 .」) is never used: it would be the work folder itself, whose .claude/settings.json the CLI loads (its hooks
// run commands) — such a label is template-<the folder id's first 8>. A name Windows keeps for a device (CON · PRN · AUX · NUL · COM1–9 ·
// LPT1–9, with or without an extension, in any case) gets a leading 「_」.
const UNSAFE = /[\\/:*?"<>|\u0000-\u001f\u007f]+/g
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
const onlyDots = (s) => /^[.\s]*$/.test(String(s ?? ''))
function dirOf(label, folderId = '') {
  const s = String(label ?? '').normalize('NFC').replace(UNSAFE, '-').trim().replace(/^\.+/, '').trim().slice(0, 80).trim().replace(/[.\s]+$/, '')
  if (s && !onlyDots(s)) return RESERVED.test(s) ? `_${s}` : s
  const id = String(folderId || '').toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 8)
  return id ? `template-${id}` : 'template'
}
// The places of a run's template folders, in the order the server listed them — before any is fetched, so a folder that cannot be fetched
// does not move the others' (the server's prompt names the same: agents.js templateDirs). Names are told apart as macOS and Windows tell
// them apart — in any case, after NFC (「Forms」 and 「forms」 would be one folder there): a name taken gets 「 (2)」, 「 (3)」 …
const fold = (s) => String(s).normalize('NFC').toLowerCase()
function dirsOf(templates = []) {
  const taken = new Set()
  return (Array.isArray(templates) ? templates : []).map((t) => {
    const base = dirOf(t?.label, t?.folderId)
    let name = base
    for (let n = 2; taken.has(fold(name)); n++) name = `${base} (${n})`
    taken.add(fold(name))
    return name
  })
}
// a copy goes only to one folder right under .pgl-templates/ — never the root, the work folder or anywhere else
function inside(root, target) {
  const rel = path.relative(root, target)
  return !!rel && !path.isAbsolute(rel) && !rel.startsWith('..') && rel.split(/[\\/]/).length === 1
}
const walk = (root, rel = '') => {
  const out = []
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    if (e.name === '.git') continue
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...walk(root, r))
    else if (e.isFile()) out.push(r)
  }
  return out
}

function exclude(dir) {
  const f = path.join(dir, '.git', 'info', 'exclude')
  let have = ''
  try { have = fs.readFileSync(f, 'utf8') } catch { /* none yet */ }
  if (!have.split('\n').includes(`${DIR}/`)) {
    fs.mkdirSync(path.dirname(f), { recursive: true })
    fs.appendFileSync(f, `\n${DIR}/\n`)
  }
}

// the folder's main, current from the server (tests replace it)
async function fetchMain(cache, t, server) {
  const base = t.base || 'main'
  await G.sync(cache, { url: t.url || `${server}${t.path}`, token: t.token, base })
  await G.git(cache, ['checkout', '-q', '-f', '--detach', `refs/remotes/origin/${base}`])
}

// → {placed: [{label, folderId, dir (relative), files}], names, skipped: [{label, folderId, why: 'fetch' | 'name' | 'copy'}]} — one template
// that cannot be fetched or copied is left out (what it copied so far removed), the run goes on with the rest (runner.js says which)
async function place({ dir, templates = [], server = '', cacheRoot, log = () => {}, fetch = fetchMain }) {
  const root = path.join(dir, DIR)
  fs.rmSync(root, { recursive: true, force: true })
  const placed = []
  const skipped = []
  const all = Array.isArray(templates) ? templates : []
  const names = dirsOf(all)
  const list = all.map((t, i) => ({ t, name: names[i] })).filter(({ t }) => t?.token && /^[0-9a-f-]{36}$/i.test(String(t.folderId || '')))
  if (!list.length) return { placed, names: [], skipped }
  exclude(dir)
  for (const { t, name } of list) {
    const label = t.label || name
    const skip = (why, m) => { log(`[runner] template ${t.label || t.folderId}: ${m}`); skipped.push({ label, folderId: String(t.folderId), why }) }
    const cache = path.join(cacheRoot, String(t.folderId))
    try { await fetch(cache, t, server) } catch (e) { skip('fetch', e.message); continue }
    const target = path.join(root, name)
    if (!inside(root, target)) { skip('name', 'not a folder name — left out'); continue }
    let files = 0
    try {
      for (const rel of walk(cache)) {
        const to = path.join(target, rel)
        fs.mkdirSync(path.dirname(to), { recursive: true })
        fs.copyFileSync(path.join(cache, rel), to)
        fs.chmodSync(to, 0o444)
        files++
      }
      fs.mkdirSync(target, { recursive: true })
    } catch (e) {
      // (what it copied so far goes: half a template is not one — its read-only files made writable to be removed)
      try { for (const rel of walk(target)) fs.chmodSync(path.join(target, rel), 0o644) } catch { /* nothing there */ }
      fs.rmSync(target, { recursive: true, force: true })
      skip('copy', e.message)
      continue
    }
    placed.push({ label, folderId: String(t.folderId), dir: `${DIR}/${name}`, files })
  }
  return { placed, names: placed.map((p) => p.label), skipped }
}

module.exports = { place, dirOf, dirsOf, DIR }
