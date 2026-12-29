// A process's company tables set up without the talk box: the proposal (its pack, or what the test's model says) and its confirmation, as 「말로 하기」 sends them.
// by: the token of who asks · name: the start of the process's name
export async function keepData(S, by, name) {
  const list = await S.api(by, '/data/processes/candidates'), c = list.find((x) => x.name.startsWith(name))
  if (!c) throw new Error(`no process "${name}" among ${list.map((x) => x.name).join(', ')}`)
  const p = await S.api(by, '/data/processes/propose', { method: 'POST', body: { kind: c.kind, key: c.key } })
  return S.api(by, '/data/processes', { method: 'POST', body: { ...p, backfill: true } })
}
