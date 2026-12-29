// 정기 작업 나누기의 두 판정을 모델로 잰다(사례: shared-job-cases.json, 기준: skills/shared-job). 시험 묶음에는 들지 않는다 — 모델을 부른다.
//   node test/shared-job.eval.mjs            이 서버가 쓰는 판정 모델로
//   JUDGE_CMD='codex exec …' node test/…     표준 입력으로 지시를 받고 답을 표준 출력에 쓰는 명령으로
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { sameJobs, isPersonal } from '../lib/teamJobs/judge.js'

const cases = JSON.parse(fs.readFileSync(new URL('./shared-job-cases.json', import.meta.url)))
const read = (n) => fs.readFileSync(new URL(`../../skills/shared-job/${n}`, import.meta.url), 'utf8')
const skill = { prompts: { same: read('prompts/same.md'), personal: read('prompts/personal.md') }, rules: { ...JSON.parse(read('rules.json')), timeoutMs: 120000 } }
const cmd = process.env.JUDGE_CMD
const call = cmd ? (system, user) => new Promise((ok, no) => {
  const c = spawn('sh', ['-c', cmd], { stdio: ['pipe', 'pipe', 'ignore'] })
  let out = ''; c.stdout.on('data', (d) => { out += d }); c.on('error', no)
  c.on('close', () => { const m = out.match(/\{[^{}]*\}/g); try { ok(JSON.parse(m.at(-1))) } catch (e) { no(e) } })
  c.stdin.end(`${system}\n\n---\n${user}\n`)
}) : undefined
let good = 0, n = 0
const say = (id, pass, got, want) => { n++; good += pass ? 1 : 0; console.log(`${pass ? '맞음' : '틀림'} ${id} 답 ${JSON.stringify(got)} · 바란 답 ${JSON.stringify(want)}`) }
for (const c of cases.same) {
  const r = await sameJobs('eval', c.mine, c.others.map((text) => ({ text })), { skill, call })
  const got = r && [...r].map((i) => i + 1).sort(), free = new Set(c.either || [])
  say(c.id, !!got && JSON.stringify(got.filter((x) => !free.has(x))) === JSON.stringify(c.want), got, c.want)
}
for (const c of cases.personal) { const got = await isPersonal('eval', c, { skill, call }); say(c.id, got === c.want, got, c.want) }
console.log(`${good}/${n}`)
process.exit(good === n ? 0 : 1)
