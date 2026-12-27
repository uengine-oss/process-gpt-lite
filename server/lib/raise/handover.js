// What the run that takes the work over is told after the person's request (change raise-model-and-learn, design 결정 1). It goes to the
// same conversation, which already holds what was said and done; this says what changed and what must not be done again.
import { L } from '../lang.js'

const list = (xs) => xs.map((x) => `- ${x}`).join('\n')
export function handoverNote({ up = true, finished = false, note = '', out = [], locked = [], files = [], browser = false, unchecked = false } = {}) {
  const did = out.map((o) => `${o.tool} — ${o.state === 'unknown' ? L('불렀지만 결과를 몰라요', 'called, result unknown') : L('끝났어요', 'done')}`)
  const parts = [
    finished ? L('[이어받기] 위 요청에 이 대화에서 이미 한 번 답했어요. 사람이 더 높은 모델인 당신에게 다시 맡겼어요.', '[Taking over] This request was already answered once in this conversation. The person has now given it to you, a more capable model.')
      : up ? L('[이어받기] 이 일은 다른 모델이 하던 중이었어요. 사람이 더 높은 모델인 당신에게 맡겼어요. 처음부터 다시 하지 말고 이 대화에 남은 데서 이어서 하세요.', '[Taking over] Another model was in the middle of this. The person has now given it to you, a more capable model. Go on from where this conversation stands; do not start over.')
        : L('[이어 하기] 하던 일이 잠깐 멈췄어요. 이 대화에 남은 데서 이어서 하세요.', '[Going on] The work paused for a moment. Go on from where this conversation stands.'),
    up ? L('앞의 방식이 맞는지 먼저 살피세요. 틀렸으면 다른 방법으로 해도 돼요.', 'First check whether the approach so far is right. If it is not, take another way.') : '',
    unchecked ? L('앞 답의 결과는 확인되지 않았어요. 실패했다는 뜻은 아니에요.', 'The earlier result was not verified. That does not mean it failed.') : '',
    note ? L(`사람이 아쉬웠다고 한 점: ${note}`, `What the person was not happy with: ${note}`) : '',
    did.length ? `${L('이미 바깥에 한 일', 'Already done outside this conversation')}:\n${list(did)}` : '',
    locked.length ? L(`위에서 한 일을 두 번 하지 마세요. 이번에는 다음 도구를 쓸 수 없어요: ${locked.join(', ')}. 꼭 더 필요하면 request_human_input 으로 사람에게 물으세요.`,
      `Do not do any of that twice. These tools are not available now: ${locked.join(', ')}. If one is truly needed again, ask the person with request_human_input.`)
      : did.length ? L('사람이 이 도구를 다시 써도 된다고 했어요. 그래도 같은 일을 두 번 하지는 마세요.', 'The person allowed these tools again. Still, do not do the same thing twice.') : '',
    browser ? L('돌고 있는 브라우저 작업이 있어요. 새로 시작하지 말고 browser_task_wait 로 이어서 기다리세요.', 'A browser task is still running. Do not start a new one; go on waiting for it with browser_task_wait.') : '',
    files.length ? `${L('이미 만든 파일', 'Files already made')}:\n${list(files.slice(0, 20))}` : '',
  ]
  return `\n\n${parts.filter(Boolean).join('\n')}`
}
