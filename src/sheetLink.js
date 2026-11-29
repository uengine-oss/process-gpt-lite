// Something bound to a Google sheet (a Home panel's spec.source, a chat chip's source — server lib/sheetPanels): it opens
// on Google itself, never as a copy in IeumOffice (2026-11-29 「구글로 연결된 건에 대해서는 구글하고 연결을 해야 되는 거예요」).
// The address is built from the binding's spreadsheet id and tab only, never taken from a panel's own code.
const ID = /^[A-Za-z0-9_-]{20,128}$/
export const isGoogleSheet = (s) => s?.kind === 'gsheet' && ID.test(String(s.spreadsheetId || ''))
export function googleSheetUrl(s) {
  if (!isGoogleSheet(s)) return null
  const gid = Number.isInteger(s.gid) && s.gid >= 0 ? `#gid=${s.gid}` : ''
  return `https://docs.google.com/spreadsheets/d/${s.spreadsheetId}/edit${gid}`
}
// a new tab of the browser; the desktop app's system browser (a link never moves the app's own window)
export function openOnGoogle(s, win = typeof window === 'undefined' ? null : window) {
  const url = googleSheetUrl(s)
  if (!url || !win) return false
  if (win.pglDesktop?.openOutside) win.pglDesktop.openOutside(url)
  else win.open(url, '_blank', 'noopener')
  return true
}
