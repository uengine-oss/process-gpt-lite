// --dry 의 대본 모델: 높은 모델은 맞게, 낮은 모델은 틀리게, 배운 방식을 읽은 낮은 모델은 맞게 한다(bad 면 읽어도 틀린다). 관련 없는 일에는 방식을 읽지 않는다.
// 배우는 쪽: 과제의 이름이 같으면 같은 종류로 보고, 방식의 글에 [조건]이 있으면 그 조건을 한다고 답한다. 규칙이 바뀐 일에는 조건이 하나 더 있다.
export const script = ({ TASKS, bad }) => {
  const all = TASKS.flatMap((t) => [...t.variants, ...(t.twist ? [t.twist] : [])].map((v) => ({ key: t.key, twist: v === t.twist, ...v })))
  const tags = (s) => [...new Set([...String(s).matchAll(/\[([a-z:]+)\]/g)].map((m) => m[1]))], keyOf = (s) => TASKS.find((t) => String(s).includes(`${t.key} 종류`))?.key
  const learn = (sys, user) => {
    const is = (x) => sys.startsWith(x), v = all.find((x) => user.includes(`Request: ${x.request}`)), key = v?.key || '심은'
    if (is('You check a reusable')) return { left: [] }
    if (is('You turn one finished job')) return { situation: `${key} 종류의 일을 해 달라`, must: [`[${key}] 규칙을 자료에서 읽는다`, ...(v?.twist ? [`[${key}:new] 바뀐 규칙인지 본다`] : [])], steps: ['자료를 읽는다'], stuck: [] }
    if (is('You look after one person')) { const k = keyOf(user.split('CASE:')[1].split('WAYS of')[0]), hit = [...user.matchAll(/- (W\d+) "[^"]*": (.*)/g)].find((x) => keyOf(x[2]) === k); return hit ? { do: 'add', to: [hit[1]], alike: [], why: '같은 종류' } : { do: 'new', to: [], alike: [], why: '없던 종류' } }
    if (is('A higher model finished a job')) return { name: `${key} 정리`, when: `${key} 종류의 일을 할 때`, steps: ['안내 글을 먼저 읽는다', ...new Set([`[${key}]`, ...tags(user).map((t) => `[${t}]`)]), ...(v?.twist ? [`[${key}:new]`] : [])], tools: ['read_file'], check: ['줄 수를 본다'], stuck: [] }
    if (is('You are about to do a job')) return { steps: ['읽는다', ...tags(user.split('REQUEST:')[0]).map((t) => `[${t}]`)] }
    if (is('You check a plan')) { const [c, p] = user.split('PLAN:'); return { ok: c.split('\n').filter((l) => /^\d+\./.test(l)).map((l) => tags(l).every((t) => tags(p).includes(t))) } }
    if (is('You choose which way')) { const ways = [...user.split('REQUESTS:')[0].matchAll(/- (W\d+) "[^"]*": (.*)/g)]; return { open: user.split('REQUESTS:')[1].trim().split('\n').map((l) => ways.find((x) => keyOf(x[2]) === keyOf(l))?.[1] || null) } }
    return null
  }
  const reply = (b) => {
    const sys = b.messages[0].content, user = String(b.messages[1].content), said = learn(sys, user)
    if (said) return { content: JSON.stringify(said) }
    const v = all.find((x) => user.startsWith(x.request)), called = b.messages.flatMap((m) => m.tool_calls || []).map((c) => c.function.name)
    if (!v) return { content: '네.' }
    const call = (name, a) => ({ content: null, tool_calls: [{ id: `c${called.length}`, type: 'function', function: { name, arguments: JSON.stringify(a) } }] })
    if (!called.length) return call('list_files', {})
    const way = user.split('\n').find((l) => l.includes(`${v.key} 종류`)), slug = /skill-\d+/.exec(way || '')?.[0]
    if (slug && !called.includes('folder_read')) return call('folder_read', { folder: slug, path: 'SKILL.md' })
    if (!called.includes('read_file')) return call('read_file', { path: Object.keys(v.files)[0] })
    const right = b.model.includes('high') || (slug && !bad)
    if (!called.includes('write_file')) return call('write_file', { path: 'result.csv', content: `가,나\n${v.want.map((r, i) => (right || i ? r : r.map(() => '틀림')).join(',')).join('\n')}` })
    return { content: '저장했어요.' }
  }
  return (b, _p, res) => { const m = { role: 'assistant', ...reply(b) }; const k = b.model.includes('high') ? 10 : 1; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ index: 0, message: m, finish_reason: m.tool_calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 100 * k, completion_tokens: 20 * k } })) }
}
