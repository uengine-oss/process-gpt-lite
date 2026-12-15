// Keep the originating turn's ID only. Re-read its actual outputs on every pick and before use.
import { agentTurnsOf } from './turns.js'
import { fileCandidates, turnFiles, asTaskFile, MAX_CANDIDATES, sameName, fromText } from './browserFiles.js'
import { L } from './lang.js'

export function liveFiles(task, turns = agentTurnsOf) {
  if (!task.sourceTurnId || !task.userId || !task.threadId) return []
  const turn = turns(task.userId).find(t => t.id === task.sourceTurnId && t.threadId === task.threadId &&
    t.userId === task.userId && !t.stopped && !t.finished)
  return turnFiles(turn).reverse()
}

export async function candidates(task, read = fileCandidates, turns = agentTurnsOf) {
  const cards = await read({ id: task.userId }, task.threadId)
  const active = liveFiles(task, turns)
  const paths = new Set(active.map(c => c.src.path))
  // A card for the same output may arrive before this turn finishes.
  const rest = cards.filter(c => !paths.has(c.src.path))
  return [...active, ...rest.filter(c => c.download), ...rest.filter(c => !c.download)].slice(0, MAX_CANDIDATES)
}

export function currentOutput(task, file, turns = agentTurnsOf) {
  return liveFiles(task, turns).some(c => c.id === file.cid && c.name === file.name &&
    c.src.path === file.path && c.src.stream === file.stream)
}

export function optionsFor(list, result) {
  // Keep room for a fresh output even if the judge ranked six older documents.
  const recent = list.find(c => c.download || c.id.startsWith('turn:'))
  const ranked = [recent, result.pick, ...result.maybe, ...list].filter(Boolean)
  const offer = [...new Set(ranked)].slice(0, 6)
  return offer.map((c, i) => {
    const source = c.download ? L('브라우저에서 받음', 'Browser download') : c.id.startsWith('turn:') ? L('이번 작업', 'Current turn') : ''
    const duplicate = offer.some(x => x !== c && sameName(x.name, c.name))
    const label = duplicate ? `${i + 1}. ${c.name} · ${source || fromText(c.from)}` : source ? `${c.name} · ${source}` : c.name
    return { label, candidate: c }
  })
}

// Re-evaluate the complete list on correction. A judge result or card answer from an older
// instruction never selects a file, even if its name is the same.
export async function selectFile(task, want, { load, judge, ask }) {
  const stopped = () => task.cancelled || task.over || task.notOurs || task.signal?.aborted
  while (!stopped()) {
    const revision = task.heard?.length || 0
    const correction = task.heard?.at(-1) || ''
    const stale = () => revision !== (task.heard?.length || 0)
    const have = new Set((task.files || []).map(f => f.cid))
    const list = (await load()).filter(c => !have.has(c.id))
    if (stopped() || stale()) continue
    if (!list.length) return { error: 'none: no available file found in this chat, live outputs, linked folder or shares. Tell the person the source may have expired; do not upload a substitute.' }
    const result = await judge(list, correction || task.goal, correction || want)
    if (stopped() || stale()) continue
    let chosen = result.pick
    let confirmed = false
    if (!chosen || correction) {
      const options = optionsFor(list, result)
      const answer = await ask(options.map(o => o.label), correction || want)
      if (stopped() || stale()) continue
      const matches = options.filter(o => o.label === answer)
      if (matches.length !== 1) return { error: 'none: the person did not pick a file' }
      chosen = matches[0].candidate
      confirmed = true
    }
    if (chosen.download || chosen.id.startsWith('turn:')) {
      const next = await load()
      if (stopped() || stale()) continue
      if (!next.some(c => c.id === chosen.id && JSON.stringify(asTaskFile(c)) === JSON.stringify(asTaskFile(chosen)))) {
        return { error: 'none: the selected output expired. Tell the person and ask for a new download. Do not upload a substitute.' }
      }
    }
    return { chosen, confirmed }
  }
  return { error: 'stopped: look at the page again' }
}

export function currentCard(task, id) {
  return !task.cancelled && !task.over && task.asking?.files && task.asking.card === id &&
    task.asking.fileRevision === (task.heard?.length || 0)
}
