import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { markdown } from '../lib/modelRetry.js'
import { show } from '../lib/folders/git.js'

test('비공개 저장 • 임시 Git main과 실행 사본은 승인한 절차만 포함한다', async t => {
  const root = await mkdtemp(join(tmpdir(), 'private-retry-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = JSON.stringify(root)
  const mocks = {
    'config.js': "export const config = {tenantId:'demo'}",
    'lib/paths.js': 'export const PGPT_ROOT = ' + path,
    'lib/folders/service.js': 'export const workspaceDir=()=>'+path+', foldersRoot=workspaceDir, slugTaken=async()=>false',
    'lib/folders/indexer.js': 'export const reindex=async(_,opts)=>{globalThis.retryCards=opts.cards}',
    'lib/folders/runner.js': 'export const runAgent=null',
    'lib/llm.js': 'export const chat=null',
    'lib/bus.js': 'export const emit=null',
    'lib/store.js': 'export const addMessage=null',
    'lib/supa.js': `
      let v
      export async function q(sql,a) {
        if(sql.startsWith('select * from pro_skill_visibility')) return v?[v]:[]
        if(sql.startsWith('insert into pro_skill_visibility')) v={visibility:'private',author_id:a[2]}
        if(sql.startsWith('insert into pro_folders')) return [{id:1,repo_path:a[4],settings:a[5],default_branch:'main'}]
        return []
      }`,
  }
  const urls = new Map(Object.entries(mocks).map(([file, source]) => [new URL('../' + file, import.meta.url).href, source]))
  const hook = registerHooks({ load(url, ctx, next) {
    return urls.has(url) ? { source: urls.get(url), format: 'module', shortCircuit: true } : next(url, ctx)
  } })
  const skills = await import('../lib/folders/skills.js').finally(() => hook.deregister())
  const source = await mkdtemp(join(root, 'draft-'))
  const name = 'extract-key-demo', md = markdown('key', 1, name)
  await writeFile(join(source, 'SKILL.md'), md)
  const folder = await skills.saveDraftPrivate({ id: 'a', name: 'demo', email: 'test@example.invalid' }, source, name, { cards: false })
  assert.equal(globalThis.retryCards, false)
  assert.equal(String(await show(folder.repo_path, 'main', 'SKILL.md')), md)
  assert.equal(await readFile(join(skills.privateDir('a', name), 'SKILL.md'), 'utf8'), md)
})
