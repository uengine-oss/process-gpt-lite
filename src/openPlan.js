// How a file card opens — decided here without a browser, carried out by artifacts.js openArtifact (and tested in
// server/test/openPlan.test.js). A document opens in the app's own office panel (IeumOffice, or an ArtCraft app);
// a picture, a sound or a video is looked at in the app's own viewer; what has no viewer here is a link the person
// opens themselves; nothing ever happens without a word.
//   google   — bound to a Google sheet (a Home panel's or a chip's source, server lib/sheetPanels): the sheet itself on Google,
//              `url` — never a copy in IeumOffice (2026-11-29)
//   drive    — a Google Drive / Docs link: the server fetches a copy with the company's connection, then the panel
//   fetch    — a file the agent left loose in its workspace (the server publishes a copy first), or a private card (a mail's
//              attachment: the server signs a short-lived address), or a file of a project's folder (what it holds now) — then decide again
//   view     — a picture, a sound or a video (src/mediaKind.js): the viewer (MediaViewer.vue) with `media`, `url`; `editWith`
//              names the ArtCraft app this install has for it — opened only when the person asks to edit (`edit`)
//   office   — the panel, with `editor`
//   workroom — a file in a conversation's work folder: that workroom with the file open
//   zip      — a ZIP: opened as a folder (ZipSheet.vue) — the server reads it with this person's access to the card (change zip-as-folder)
//   link     — no viewer here (or its ArtCraft app is not installed): the URL, with `reason`
//   none     — nothing to open (`reason`)
// Opening is not editing (2026-11-25 「포토크래프트등의 편집기는 편집의 의도가 있을따만 시도하는 것이고」): a picture never opens
// PhotoCraft by itself, a sound never SoundCraft, a video never FilmCraft. `edit: true` is the person's 「… 로 편집」.
import { officeEditorFor, CRAFT_APPS, CRAFT_NAMES } from './editorKinds.js'
import { mediaKindOf } from './mediaKind.js'
import { googleSheetUrl } from './sheetLink.js'
import { isZipFile } from './zipView.js'

export const isDrive = (url) => /^https:\/\/(docs|drive)\.google\.com\/.*(\/d\/|[?&]id=)[A-Za-z0-9_-]{20,}/.test(String(url || ''))
// a file the agent left in its conversation folder opens in that folder's workroom
export const roomOf = (p) => /^\/workspace\/\.bpmn\/([^/]+)\/(.+)$/.exec(p || '')
// a file elsewhere in the workspace (/workspace/메모.txt) has no workroom: the server publishes a copy
export const loose = (p) => /^\/workspace\//.test(p || '') && !roomOf(p)

// c: a file card's content {name, url, path, type}; craftMissing(editor): that ArtCraft app is not served by this install;
// edit: the person asked to edit it (the viewer's 「… 로 편집」)
export function openPlan(c, { craftMissing = () => false, edit = false, generatedCard = false } = {}) {
  const f = c || {}
  const sheet = googleSheetUrl(f.source)
  if (sheet) return { how: 'google', url: sheet }
  if (isDrive(f.url)) return { how: 'drive' }
  // (a ZIP — public, private or the agent's: its list and the files inside, read by the server as this person — never downloaded to open it)
  if (isZipFile(f.name || f.url, f.type)) return { how: 'zip' }
  // (a private card — a mail's attachment, its edit — is opened by a short-lived signed address the server makes: fetch it first)
  // (…and a card whose own copy was removed: the server opens the same content from the shared folder that holds it, or says why not —
  // lib/storageCopies.js)
  // (…and a long video kept in its parts: its address is signed for this opening — server lib/bigUpload.js)
  if (!f.url && (loose(f.path) || f.private?.key || f.copyGone || f.video?.upload)) return { how: 'fetch' }
  // (…and a file of a project's folder: what that path holds now there — server lib/fileCards.js; `opened` once the server answered)
  if (f.projectFile && !f.opened) return { how: 'fetch' }
  const editor = officeEditorFor(f.name || f.url)
  const media = f.url && !edit ? mediaKindOf(f) : ''
  if (media) {
    const craft = editor && CRAFT_APPS.has(editor) && !craftMissing(editor) ? editor : ''
    return { how: 'view', media, url: f.url, ...(craft ? { editWith: craft } : {}) }
  }
  if (f.url && editor && !craftMissing(editor)) return { how: 'office', editor }
  if (f.url) {
    return { how: 'link', url: f.url, reason: editor ? `이 설치에는 ${CRAFT_NAMES[editor] || editor} 앱이 없어 앱 안에서 열 수 없어요.` : '앱 안에서 열 수 없는 형식이에요.' }
  }
  const r = roomOf(f.path)
  // An agent's report may only exist in room storage on a different worker.
  // Ask once by card ID. If it is local, the server returns the unchanged card.
  if (r && generatedCard && /\.(?:md|markdown)$/i.test(r[2])) return { how: 'fetch', preferRoom: true }
  if (r) return { how: 'workroom', room: r[1], file: r[2] }
  return { how: 'none', reason: '열 파일을 찾지 못했어요.' }
}

// Whether opening a file from the messenger puts the messenger away: only the floating sheet does (it lies over the place the
// document opens). A docked messenger stays where it is, so the conversation goes on beside the document. The viewer of a
// picture · sound · video lies over everything and closes back to the conversation: the messenger stays.
export const closesMessenger = (plan, dock) => dock === 'float' && ['office', 'drive', 'workroom'].includes(plan?.how)
