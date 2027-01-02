// 회사 자료 — 열의 종류(사람의 말)와 DB 의 타입, 값을 그 종류로 읽기. DB 를 모르는 순수 함수만 있다(data-architecture.md 6절).
import { isEn } from '../lang.js'

// how a value came to be there when a person wrote it (the log's via), not a step
export const HAND = new Set(['hand', 'sheet', 'import', 'direct', 'merge'])
export const err = (status, message, code, more) => Object.assign(new Error(message), { status, code, ...more })
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// kind → the column's type. A money column says its currency (unit), or which column holds it (currency_by)
export const KINDS = {
  text: { sql: 'text', ko: '글', en: 'Text' }, longtext: { sql: 'text', ko: '긴 글', en: 'Long text' }, email: { sql: 'text', ko: '메일', en: 'Email' }, phone: { sql: 'text', ko: '전화', en: 'Phone' },
  number: { sql: 'numeric', ko: '숫자', en: 'Number' }, money: { sql: 'numeric', ko: '금액', en: 'Money' }, date: { sql: 'date', ko: '날짜', en: 'Date' }, datetime: { sql: 'timestamp with time zone', ko: '날짜와 시각', en: 'Date and time' },
  choice: { sql: 'text', ko: '고르기', en: 'Choice' }, checkbox: { sql: 'boolean', ko: '예/아니오', en: 'Yes/no' }, person: { sql: 'uuid', ko: '사람', en: 'Person' }, ref: { sql: 'uuid', ko: '참조', en: 'Reference' }, file: { sql: 'jsonb', ko: '파일', en: 'File' },
}
export const kindName = (k) => (KINDS[k] ? (isEn() ? KINDS[k].en : KINDS[k].ko) : k)
// a column somebody made in the database without saying its kind
const BY_SQL = { text: 'text', 'character varying': 'text', character: 'text', numeric: 'number', integer: 'number', bigint: 'number', smallint: 'number', real: 'number', 'double precision': 'number', date: 'date', 'timestamp with time zone': 'datetime', 'timestamp without time zone': 'datetime', boolean: 'checkbox' }
const base = (sqlType) => String(sqlType).replace(/\(.*\)/, '').trim()
export function kindOf(sqlType, said, isRef) {
  if (isRef) return 'ref'
  if (said && said !== 'ref' && KINDS[said]?.sql === base(sqlType)) return said
  if (['number', 'money'].includes(said) && BY_SQL[base(sqlType)] === 'number') return said
  return BY_SQL[base(sqlType)] || 'other'
}
export const isNumeric = (kind) => kind === 'number' || kind === 'money'
export const isText = (kind) => ['text', 'longtext', 'email', 'phone', 'choice'].includes(kind)

// ---------- identifiers and literals: the only two ways a word reaches SQL as text ----------
const NAME = /^[a-z_][a-z0-9_]{0,62}$/
export const ident = (s) => { if (!NAME.test(String(s))) throw err(400, `bad name: ${String(s).slice(0, 40)}`, 'name'); return `"${s}"` }
// a table or column that already is in the database may have any name (Korean, capitals): quoted, never refused
export const quoted = (s) => { const t = String(s); if (!t || t.includes('\0') || Buffer.byteLength(t) > 63) throw err(400, 'bad name', 'name'); return `"${t.replace(/"/g, '""')}"` }
export const literal = (v) => { const s = String(v); if (s.includes('\0')) throw err(400, 'bad value', 'value'); return s.includes('\\') ? ` E'${s.replace(/\\/g, '\\\\').replace(/'/g, "''")}'` : `'${s.replace(/'/g, "''")}'` }

// ---------- values ----------
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)
const day = (s) => { const m = /^(\d{4})[-./]\s?(\d{1,2})[-./]\s?(\d{1,2})\.?$/.exec(s); if (!m || m[1] === '0000') return null; const x = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; const d = new Date(`${x}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x ? x : null }
// digits people write with separators and a currency sign: 1,200,000원 · ₩1,200,000 · $300
export const numberOf = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = String(v).normalize('NFKC').replace(/[,\s]/g, '').replace(/^([+-]?)[₩$€¥]/, '$1').replace(/원$/, '')
  return /^[+-]?\d+(\.\d+)?$/.test(s) ? s.replace(/^\+/, '') : null
}
const YES = new Set(['true', '1', 'y', 'yes', '예', 'o', '참']), NO = new Set(['false', '0', 'n', 'no', '아니오', '아니요', 'x', '거짓'])
const secs = (d) => new Date(d).toISOString()

// a value as its column takes it → {ok, value} (null: left empty). options: a step's own [{value, label}] for a choice
export function valueOf(col, raw, options = null) {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: null }
  const one = Array.isArray(raw) && raw.length <= 1 ? raw[0] : raw
  if (one === undefined || one === null || one === '') return { ok: true, value: null }
  const no = { ok: false }
  switch (col.kind) {
    case 'number': case 'money': { if (isObj(one) || Array.isArray(one)) return no; const n = numberOf(one); return n === null ? no : { ok: true, value: n } }
    case 'date': {
      if (one instanceof Date) return { ok: true, value: one.toISOString().slice(0, 10) }
      const s = String(isObj(one) ? '' : one).trim(), d = day(s) || (/^\d{4}-\d{2}-\d{2}T/.test(s) ? day(s.slice(0, 10)) : null)
      return d ? { ok: true, value: d } : no
    }
    case 'datetime': {
      if (one instanceof Date) return { ok: true, value: secs(one) }
      const s = String(isObj(one) ? '' : one).trim()
      if (day(s)) return { ok: true, value: secs(`${day(s)}T00:00:00+09:00`) }
      const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(s)
      if (!m || !day(m[1]) || m[2] >= '24') return no // (as SQL 101 reads it)
      // (a time written with no zone is the Korean clock, as the engine's own times are)
      const at = new Date(`${m[1]}T${m[2]}${m[3] || ':00'}${m[4] || '+09:00'}`)
      return Number.isNaN(at.getTime()) ? no : { ok: true, value: secs(at) }
    }
    case 'checkbox': { if (typeof one === 'boolean') return { ok: true, value: one }; const s = String(one).trim().toLowerCase(); return YES.has(s) ? { ok: true, value: true } : NO.has(s) ? { ok: true, value: false } : no }
    case 'person': case 'ref': { const id = String(isObj(one) ? one.id ?? '' : one).trim(); return UUID.test(id) ? { ok: true, value: id.toLowerCase() } : no }
    case 'file': {
      if (typeof one === 'string') return { ok: true, value: { name: fileName(one), url: one } }
      return isObj(one) && (one.url || one.name) ? { ok: true, value: { name: String(one.name || fileName(one.url)).slice(0, 200), ...(one.url ? { url: String(one.url) } : {}) } } : no
    }
    case 'choice': {
      const x = isObj(one) ? one.value ?? one.label ?? '' : one
      if (Array.isArray(x)) return no
      const s = String(x).trim(), said = options?.find((o) => o.value === s)
      const hit = (col.choices || []).find((c) => c.value === s) || (col.choices || []).find((c) => c.label === s || (said && c.label === said.label))
      return hit ? { ok: true, value: hit.value } : (col.choices || []).length ? no : { ok: true, value: s.slice(0, 200) }
    }
    case 'other': return no
    default: {
      if (Array.isArray(one) && one.some(isObj)) return no
      if (isObj(one)) { const t = one.label ?? one.name; return t ? { ok: true, value: String(t).slice(0, 20000) } : no }
      const s = Array.isArray(one) ? one.join(', ') : one instanceof Date ? one.toISOString() : String(one)
      return s.includes('\0') ? no : { ok: true, value: s.slice(0, 20000) }
    }
  }
}
const fileName = (url) => { const t = String(url || '').split(/[?#]/)[0].split('/').pop() || String(url); try { return decodeURIComponent(t).slice(0, 200) } catch { return t.slice(0, 200) } }

// two values of a column, the same? (what the database gave back against what a person or a sheet sent)
export function same(a, b) {
  const x = a ?? null, y = b ?? null
  if (x === null || y === null) return x === y
  if (typeof x === 'object' || typeof y === 'object') return JSON.stringify(sorted(x)) === JSON.stringify(sorted(y))
  if (String(x) === String(y)) return true
  if (/^-?\d+(\.\d+)?$/.test(String(x)) && /^-?\d+(\.\d+)?$/.test(String(y))) return plainNumber(x) === plainNumber(y)
  if (/^\d{4}-\d{2}-\d{2}T/.test(String(x)) && /^\d{4}-\d{2}-\d{2}T/.test(String(y))) return new Date(x).getTime() === new Date(y).getTime()
  return false
}
const sorted = (v) => (isObj(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)
const plainNumber = (v) => { let s = String(v).replace(/^(-?)0+(?=\d)/, '$1'); if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, ''); return s === '-0' ? '0' : s }
