// 회사 예제 넷 (change company-process-examples): 소프트웨어 공장 · 영업기회 관리 · CS 관리 · 고객사 등록
import factory from './factory.js'
import sales from './sales.js'
import cs from './cs.js'
import customer from './customer.js'
export const EXAMPLES = [factory, sales, cs, customer]
export const exampleOf = (id) => EXAMPLES.find((x) => x.id === String(id || '')) || null
// the example a case runs (Process GPT's engine keeps the definition's id, the map the process key) — a definition copied under another id is not one
export const byProcess = (key) => EXAMPLES.find((x) => x.pid === String(key || '').toLowerCase() || x.mapKey === String(key || '')) || null
export * from './spec.js'
