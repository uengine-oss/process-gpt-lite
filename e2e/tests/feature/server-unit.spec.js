// 서버 단위 시험 재사용 — pgpt-pro/server/test 의 모델·외부 계정 없이 도는 시험(보관함 봉투 암호화·KEK/DEK 교체,
// 패널 규칙 컴파일·이벤트 재계산, 브라우저↔보관함: 모델 요청에 비밀 0건)을 이 스위트에서 함께 돌린다.
import { test, expect } from '../../lib/fixtures.js'
import { spawnSync } from 'node:child_process'
import { SERVER_DIR, hasServerSource } from '../../lib/env.js'

test.describe.configure({ retries: 2 })
const SUITES = [
  ['F-UT-01 보관함: 봉투 암호화·검증·KEK/DEK 교체 (server/test/vault.test.js)', ['test/vault.test.js']],
  ['F-UT-02 패널 앱: 정의·규칙 컴파일·이벤트 재계산 (panelApps/panelRules/panelEvents)', ['test/panelApps.test.js', 'test/panelRules.test.js', 'test/panelEvents.test.js']],
  ['F-UT-03 브라우저 에이전트↔보관함: 로그인·OTP·결제에서 모델 요청에 비밀 0건 (browser-vault.test.js)', ['test/browser-vault.test.js']],
  ['F-UT-04 Google 로그인 토큰 검증 (google.test.js)', ['test/google.test.js']],
  ['F-UT-05 검수: 도면 선 비율·밝기 매핑이 지운 선·개수 손실 판정 (review.test.js)', ['test/review.test.js']],
  ['F-UT-06 프로세스 개선: 리드타임 분해(process-gpt 원본 시험 이식 + 확장)·CPM(병렬·배타·루프)·가치 흐름·제약·what-if (improve-*.test.js)', ['test/improve-leadtime.test.js', 'test/improve-cpm.test.js']],
  ['F-UT-07 튜토리얼 결함 수정 2: 한국어 금액·미션 결과 줄 없는 성공·에이전트 단계 재시도 분류·패널 설계 작은 단계·도면 ㎡→m² (fixes2.test.js)', ['test/fixes2.test.js']],
  ['F-UT-08 채팅 턴: 같은 대화는 대기 후 이어서·멈추기(/chat/stop)·남의 문서는 카드 안 됨·내 스킬+첨부·빈 답 안내, 보고문 글머리≠빠른 답, 브라우저: 두 번째 작업은 대기·"아무것도 안 함"=확인 필요 (agentTurn·turns·provenance·replies·browserHonest·browser-tasks)', ['test/agentTurn.integration.test.js', 'test/turns.test.js', 'test/provenance.test.js', 'test/replies.test.js', 'test/browserHonest.test.js', 'test/browser-tasks.test.js']],
  // 2026-12-02 녹화: 「내 PC」 실행의 영상 카드 바로 아래 「이 영상을 내 유튭 계정에 올려줘」 — 실제 턴(runTurn), 라우터 · deepagents · 모델은 가짜
  ['F-UT-09 「이 영상」: 주제를 나누는 판단 모델이 방에 올라온 결과물을 보고, 새 주제에서도 에이전트가 「[이 방의 최근 결과물]」을 받으며, 「내 PC」 실행의 파일은 이 대화의 파일 (roomOutputs · thisVideo.integration)', ['test/roomOutputs.test.js', 'test/thisVideo.integration.test.js']],
]
for (const [name, files] of SUITES) {
  // the browser one drives a real Chromium against a local shop: on a busy machine give it a second go
  test(name, { annotation: files[0].includes('browser') ? [{ type: 'flaky', description: '부하가 크면 느려짐' }] : [] }, async () => {
    test.skip(!hasServerSource(), 'server 소스 없음')
    test.setTimeout(180_000)
    // a clean environment: not Playwright's loader (NODE_OPTIONS) nor settings an in-process server
    // module already read into this worker's process.env (server/.env)
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(NODE_OPTIONS|PW_|PLAYWRIGHT_|TEST_|PRO_|RT_)/.test(k)))
    const r = spawnSync(process.execPath, ['--test', ...files], { cwd: SERVER_DIR, encoding: 'utf8', timeout: 170_000, env })
    await test.info().attach('node-test-output.txt', { body: `${r.stdout}\n${r.stderr}`, contentType: 'text/plain' })
    expect(r.status, (r.stdout + r.stderr).split('\n').filter((l) => /^not ok|✖|fail \d/.test(l)).join('\n')).toBe(0)
    expect(r.stdout).toMatch(/ℹ fail 0/)
  })
}
