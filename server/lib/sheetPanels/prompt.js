// The model's part in a panel bound to a Google sheet (spec sheet-panels): which columns a person fills in a new row,
// which one is the state of the work, what each row shows. It reads the real header, the header notes, samples and the
// sheet's own facts (formulas, checkboxes, protected ranges, hidden columns) — no rule here reads words. The panel's
// code is made from the answer (code.js), so a revision (「패널 수정하기」) is the only place the model writes code, with
// the sheet runtime below.
import { chatJson } from '../llm.js'
import { isEn } from '../lang.js'
import { SHEET_LIMITS } from './gsheet.js'

const DESIGN = `너는 사람이 준 Google 시트에 붙는 Home 패널(폭 356px 의 작은 화면)을 설계한다. 패널은 그 시트를 바로 읽어 요약해 보여 주고, 새 행을 그 시트에 적는다. 데이터를 다른 곳에 옮기지 않는다.
열을 지어내지 않는다. 아래 columns 에 있는 열(col 글자)만 쓴다.
JSON 으로만 답한다:
{"title":"짧은 한국어 패널 이름","icon":"이모지 1개",
 "tab":"요청이 분명히 다른 탭을 말할 때만, tabs 중 하나의 이름(아니면 빼기)",
 "columns":[{"col":"A","role":"input|later|status|info|skip","type":"text|longtext|checkbox|number|date|url|choice","label":"화면에 쓸 짧은 이름(선택)","required":true|false}],
 "status":"건수를 셀 진행 상태 열의 col, 없으면 null",
 "titleCol":"목록에서 각 행의 제목이 될 열의 col",
 "show":["목록의 각 행 아래에 함께 보일 열의 col 1~4개"],
 "links":["행마다 링크로 열 수 있게 보일 열의 col 0~4개"],
 "recent":5}
열의 역할(role):
- input: 사람이 새 행을 적을 때 채우는 칸. 패널의 입력 폼에 나온다.
- later: 사람이 적지만 이미 있는 행에 나중에 적는 칸(피드백, 회신, 승인 메모 같은 것). 새 행 폼에는 나오지 않는다.
- status: 프로그램이나 다른 사람이 채우는, 그 행의 일이 지금 어떤 상태인지 나타내는 칸.
- info: 그 밖에 저절로 채워지는 칸(시각, ID, 결과, 링크, 진행 설명).
- skip: 숨긴 열, 내부용 열, 보여 줄 필요가 없는 열.
판단 근거는 머리글, 머리글의 메모(note), 표본 값(values · examples · recent), 그리고 시트의 사실이다:
 formula(수식이 있음) · protected(보호된 범위) · hidden(숨긴 열) · checkbox(체크박스) · choices(정해진 값 목록) · filled(값이 있는 행 수).
 formula · protected · hidden 인 열은 input 이 될 수 없다. checkbox 열의 type 은 checkbox 다.
 사람이 채우는 칸과 저절로 채워지는 칸이 머리글 메모나 보호 범위로 나뉘어 있으면 그 구분을 따른다.
status 는 표본 값이 몇 가지 상태로 되풀이되는 열 하나를 고른다(그런 열이 없으면 null).
요청한 사람이 원하는 것(무엇을 요약해 보여 줄지, 무엇을 입력할지)을 먼저 따른다.`

const EN_SWAP = [
  ['"짧은 한국어 패널 이름"', '"short English panel name"'],
  ['"화면에 쓸 짧은 이름(선택)"', '"short name to show (optional)"'],
]
const prompt = () => (isEn() ? EN_SWAP.reduce((s, [a, b]) => s.split(a).join(b), DESIGN) + '\nEnglish: title and labels are English unless a label repeats the sheet\'s own header.' : DESIGN)
export const designPrompt = prompt

const clip = (s, n) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// What the model is shown: the request, the tabs, every named column with its facts, its most frequent values and its
// latest values, and the latest rows — all clipped (a long sheet is summarised, not pasted)
export function designInput({ description, sheetTitle, tab, tabs, columns, values }) {
  // (an unticked checkbox does not make a row: a whole column of checkboxes reaches far below the last row)
  const boxes = new Set(columns.filter((c) => c.checkbox).map((c) => c.index))
  const filled = values.slice(1).filter((r) => r.some((v, i) => v && (!boxes.has(i) || /^true$/i.test(v))))
  const cols = columns.filter((c) => c.header).map((c) => {
    const vs = filled.map((r) => r[c.index]).filter((v) => v !== '' && v != null)
    const counts = new Map()
    for (const v of vs) counts.set(v, (counts.get(v) || 0) + 1)
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v, n]) => [clip(v, 60), n])
    return {
      col: c.col, header: c.header, ...(c.note ? { note: c.note } : {}),
      ...(c.formula ? { formula: true } : {}), ...(c.protected ? { protected: true } : {}), ...(c.hidden ? { hidden: true } : {}),
      ...(c.checkbox ? { checkbox: true } : {}), ...(c.choices ? { choices: c.choices } : {}),
      filled: vs.length, values: top, examples: vs.slice(-3).map((v) => clip(v, 120)),
    }
  })
  const recent = filled.slice(-4).map((r) => Object.fromEntries(columns.filter((c) => c.header && r[c.index]).map((c) => [c.col, clip(r[c.index], 120)])))
  return JSON.stringify({ request: clip(description, 2000), sheet: { title: sheetTitle, tab: tab.title, tabs: tabs.map((t) => t.title), rows: filled.length }, columns: cols, recent })
}

export const DESIGN_MS = () => Number(process.env.PRO_PANEL_DESIGN_MS || 120000)
export async function designSheetPanel(input) {
  return chatJson(prompt(), input, { effort: 'low', temperature: 0.1, timeoutMs: DESIGN_MS(), maxTokens: 8000 })
}

// For 「패널 수정하기」 on a sheet panel: the runtime its code keeps using (lib/panels.js revisePanel)
export const SHEET_RUNTIME = `
This panel is bound to a Google sheet. Its data stays in Google: never copy rows into panel.data, never use panel.fetch for the sheet.
Sheet runtime (keep using it):
- The current panel JSON gives the columns as {col, role, type}. Their names, the sheet's title and tab are not given: read them at run time from
  panel.sheet.info: {title, tab, columns:[{col, header, label, role:"input|later|status|info|skip", type, required, choices}], status, titleCol, show:[col], links:[col], recent}
- The panel's title and icon stay as they are (answer them as anything).
- Never write the sheet's words into html or script: show them at run time only.
- await panel.sheet.rows() -> {rows:[{row, cells:{A:"…"}, links:{M:"https://…"}}] newest first (at most ${SHEET_LIMITS.recent}), total, counts:[{value, n}] of the status column, truncated, changed}
- await panel.sheet.append({A:"…", D:true}) -> {row}: only role "input" columns, by col letter; anything else is refused with error.message
- panel.sheet.open(): opens the sheet itself on Google. panel.sheet.allowWrite(): asks the person to allow sheet writing (when an error has code "sheet_write_scope"). panel.sheet.connect(): connects Google with the signed-in account (when an error has code "google_not_connected", "google_expired", "sheet_read_scope" or "sheet_other_account").
- Show sheet values with textContent, not innerHTML.`
