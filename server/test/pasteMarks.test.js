// Claude Code's paste marks come off what a person said in the run card's 「대화」 in two places — the desktop app where it makes the items
// (desktop/src/runner/transcript.js unpaste) and the page for a run an older desktop relayed (src/pasteMarks.js). They must give the same
// answers (change local-agent-run-view — the 2026-12-14 recording: 「다시해봐 </pasted_content id="df70">」).
//   cd server && node --test test/pasteMarks.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { unpaste as web } from '../../src/pasteMarks.js'

const desktop = createRequire(import.meta.url)('../../desktop/src/runner/transcript.js').unpaste
const handOver = '[이 대화의 앞부분 — 최근 2개]\n…\n\n[윤가람 님의 메시지]\n다시해봐'
const CASES = [
  // 2.1.341: the closing tag with the id (the recording)
  [`<pasted_content id="df70">\n다시해봐\n</pasted_content id="df70">`, '다시해봐'],
  [`<pasted_content id="df70">\n${handOver}\n</pasted_content id="df70">`, handOver],
  // 2.1.332: the closing tag without it
  [`<pasted_content id="16b5">\n${handOver}\n</pasted_content>`, handOver],
  // a paste after typed words (2.1.341), and two pastes in one message
  ['이 표를 정리해 줘\n<pasted_content id="0a1b">\n이름 | 금액\n김 | 3,000\n</pasted_content id="0a1b">', '이 표를 정리해 줘\n이름 | 금액\n김 | 3,000'],
  ['앞 <pasted_content id="aaaa">하나</pasted_content id="aaaa"> 뒤 <pasted_content id="bbbb">둘</pasted_content id="bbbb">', '앞 하나 뒤 둘'],
  // what a person typed stays as they typed it
  ['설명: <pasted_content id="x"> 라는 표시가 보여요 </pasted_content> 이건 뭐죠?', '설명: <pasted_content id="x"> 라는 표시가 보여요 </pasted_content> 이건 뭐죠?'],
  ['a <pasted_content id="ab12">b', 'a <pasted_content id="ab12">b'],
  ['그냥 말', '그냥 말'],
  ['', ''],
]

test('LAV-PASTE-SAME 데스크톱과 페이지가 붙여 넣기 표시를 같은 규칙으로 뗀다', () => {
  for (const [given, want] of CASES) {
    assert.equal(desktop(given), want, `desktop: ${JSON.stringify(given).slice(0, 60)}`)
    assert.equal(web(given), want, `page: ${JSON.stringify(given).slice(0, 60)}`)
  }
  assert.equal(web(null), '')
  assert.equal(desktop(undefined), '')
})
