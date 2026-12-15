// 시험용 Lite 서버 한 대(test/offerOnce.integration.test.js OD-I-02~04 — change arch-offer-dedupe-db). 이 프로세스의 모듈로 실제 라우트
// 셋을 띄운다: 파일 「프로젝트로 시작」(routes/fileSend.js) · 메일 「프로젝트로 시작」(routes/mailReply.js) · 대화 「새 프로젝트로」
// (routes/conversationMove.js). 로그인만 헤더 대역(x-test-user — 그 사람의 users 행). 회사 · DB · 가짜 모델 주소는 부모가 환경 변수로 준다.
// 두 개를 띄우면 서버 두 대다 — 모듈 상태(메모리)는 프로세스마다 따로, 공유하는 것은 DB 뿐. 띄우면 표준 출력에 「READY <port>」.
import express from 'express'

const { q } = await import('../../lib/supa.js')
const { fileSendRoutes } = await import('../../routes/fileSend.js')
const { mailReplyRoutes } = await import('../../routes/mailReply.js')
const { conversationMoveRoutes } = await import('../../routes/conversationMove.js')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const auth = async (req, res, next) => {
  const id = String(req.headers['x-test-user'] || '')
  const [u] = UUID.test(id) ? await q('select u.id, u.email, p.name from users u left join pro_profile p on p.user_id = u.id where u.id = $1', [id]).catch(() => []) : []
  if (!u) return res.status(401).json({ error: 'unauthorized' })
  req.user = { id: u.id, email: u.email, name: u.name || '' }
  req.session = { access_token: 'test' }
  next()
}
const app = express()
app.use(express.json())
app.use('/api', fileSendRoutes(auth))
app.use('/api', mailReplyRoutes(auth))
app.use('/api', conversationMoveRoutes(auth))
const s = app.listen(0, '127.0.0.1', () => console.log(`READY ${s.address().port}`))
const stop = () => { s.close(); process.exit(0) }
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
