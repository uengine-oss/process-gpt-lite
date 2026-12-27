// --dry 의 대본 모델: 높은 모델은 맞게, 낮은 모델은 틀리게, 배운 방식을 읽은 낮은 모델은 맞게 한다(bad 면 읽어도 틀린다). 관련 없는 일에는 방식을 읽지 않는다.
export const script = ({ TASKS, bad }) => {
  const all = TASKS.flatMap((t) => t.variants.map((v) => ({ key: t.key, ...v })))
  const reply = (b) => {
    const sys = b.messages[0].content, user = String(b.messages[1].content)
    if (sys.startsWith('A higher model finished a job')) return { content: JSON.stringify({ name: '자료 정리', when: '같은 종류의 자료를 정리할 때', steps: ['안내 글을 먼저 읽는다', '규칙대로 셈한다'], tools: ['read_file'], check: ['줄 수를 본다'], stuck: [] }) }
    if (sys.startsWith('You check a reusable')) return { content: '{"left":[]}' }
    const v = all.find((x) => user.startsWith(x.request)), called = b.messages.flatMap((m) => m.tool_calls || []).map((c) => c.function.name)
    if (!v) return { content: '네.' }
    const call = (name, a) => ({ content: null, tool_calls: [{ id: `c${called.length}`, type: 'function', function: { name, arguments: JSON.stringify(a) } }] })
    if (!called.length) return call('list_files', {})
    const way = user.includes(`skill-${v.key}`)
    if (way && !called.includes('folder_read')) return call('folder_read', { folder: `skill-${v.key}`, path: 'SKILL.md' })
    if (!called.includes('read_file')) return call('read_file', { path: Object.keys(v.files)[0] })
    const right = b.model.includes('high') || (way && !bad)
    if (!called.includes('write_file')) return call('write_file', { path: 'result.csv', content: `가,나\n${v.want.map((r, i) => (right || i ? r : r.map(() => '틀림')).join(',')).join('\n')}` })
    return { content: '저장했어요.' }
  }
  return (b, _p, res) => { const m = { role: 'assistant', ...reply(b) }; const k = b.model.includes('high') ? 10 : 1; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ index: 0, message: m, finish_reason: m.tool_calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 100 * k, completion_tokens: 20 * k } })) }
}
