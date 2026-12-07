// Which files a finished agent turn may hand to the person as file cards.
//
// The deepagents sandbox is shared by the whole tenant: /workspace is one folder for every user,
// each conversation has its own folder under /workspace/.bpmn/<conversation>, uploads are under
// /workspace/uploads/<user>. An agent that opens someone else's document for reference (a .hwpx
// at the top of /workspace) gets it published to storage by office-mcp, and deepagents itself
// republishes every /workspace/*.hwpx path it sees in a tool result at the end of a chat turn —
// that used to put other people's documents into this person's chat as their own.
//
// A file is this turn's output when the agent wrote it in this turn (file_artifact), it is in this
// conversation's own folder, or it was created/changed on disk since the turn started. Everything
// else the agent only looked at.
import fs from 'node:fs/promises'
import { workspaceHostPath } from './missions.js'
import { isEn } from './lang.js'

// deepagents core/skills/tools.py _conv_slug / bpmn_container_base
export const slug = (conv) => String(conv || '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '')
export const roomOf = (conv) => (slug(conv) ? `/workspace/.bpmn/${slug(conv)}` : null)

const DOC = '(?:docx|pptx|xlsx|xls|csv|pdf|hwpx|hwp|dxf|dwg|svg|vectorcraft|psd|psb|pcraft|png|jpe?g|webp|wav|mp3|flac|soundcraft|scraftz|mp4|mov|webm|fcproj)'
// a quoted path may hold spaces ("/workspace/11월 고객 세미나 예산표.xlsx", JSON tool arguments); a bare one may not
const QUOTED = new RegExp(`[\`*"'](\\/workspace\\/[^\`*"'\\n]+?\\.${DOC})[\`*"'\\\\]`, 'gi')
const BARE = new RegExp(`\\/workspace\\/[^\\s"'\`)\\]\\\\]+?\\.${DOC}\\b`, 'gi')
export function workspacePaths(text) {
  const t = typeof text === 'string' ? text : JSON.stringify(text ?? '')
  return [...new Set([...[...t.matchAll(QUOTED)].map((m) => m[1]), ...(t.match(BARE) || [])])]
}

// office-mcp's store_and_render_hwpx names its copy edited-<ascii name>_<YYYYMMDD_HHMMSS>.hwpx
// (_safe_storage_name: every run of non [0-9A-Za-z._-] becomes "_")
// (an all-Korean name leaves nothing: "edited-_<stamp>.hwpx" — then several paths can fit one copy)
const ascii = (name) => String(name).replace(/[^0-9A-Za-z._-]+/g, '_').replace(/^_+|_+$/g, '') || 'output.hwpx'
export function sourcesOf(fileName, paths) {
  const raw = String(fileName || '').split('?')[0]
  const base = (p) => p.split('/').pop()
  const exact = [...paths].filter((p) => base(p) === raw)
  if (exact.length) return exact
  const m = /^edited-(.*)_\d{8}_\d{6}\.hwpx$/i.exec(raw)
  if (!m) return []
  return [...paths].filter((p) => /\.hwpx$/i.test(p) && ascii(base(p)).replace(/\.hwpx$/i, '') === m[1])
}
export const sourceOf = (fileName, paths) => sourcesOf(fileName, paths)[0] || null

const inside = (p, dir) => !!dir && (p === dir || p.startsWith(dir.replace(/\/$/, '') + '/'))
const mtimeOf = async (p) => { try { return (await fs.stat(await workspaceHostPath(p))).mtimeMs } catch { return null } }

// ctx: { rooms: [this conversation's folder, folders the turn wrote in], written: Set of paths
// written this turn, since: turn start (ms), mtime?: (path) => ms|null for tests }
// strict: being in this conversation's folder is not enough when the disk can say — the file must
// have changed in this turn (a Markdown note the agent only read sits in the same folder)
export async function isOutput(p, { rooms = [], written = new Set(), since = 0, mtime = mtimeOf, strict = false } = {}) {
  if (!p) return false
  if (written.has(p)) return true
  const t = (strict || !rooms.some((r) => inside(p, r))) ? await mtime(p) : null
  if (rooms.some((r) => inside(p, r)) && (!strict || t == null)) return true
  return t != null && t >= since
}

// Text documents (Markdown, plain text, HTML, CSV): documents like the others, but also what an
// agent's own work is written in — a process definition's folder (process-*/), a skill (skills/<name>/,
// a shared skill's skill/<name>/, any SKILL.md) and a shared folder's checkout (folders/<slug>/: every
// file there is new on disk when the run starts; only the ones the agent wrote are its output) are not cards
export const textDoc = (p) => /\.(md|markdown|txt|html?|csv)$/i.test(String(p || ''))
export const workFile = (p) => /\/\.bpmn\/[^/]+\/(?:process-[^/]+|skills?)\//.test(String(p || '')) || /(^|\/)SKILL\.md$/i.test(String(p || ''))
export const checkoutFile = (p) => /\/\.bpmn\/[^/]+\/folders\//.test(String(p || ''))

// Scripts the agent wrote (.py · .js · .mjs · .cjs · .ts · .sh): files the person asked for, or what built a document? (PR #135 demo: a
// course's starter/app.js never became a card — every script was dropped as soon as the turn left any document, its Markdown included.)
// A file of the turn that the agent did not write itself means a program built it — found in the folder (office.js documentsOfRun), stored
// by deepagents (a file_artifact with a url), made by a tool (office-mcp): the scripts are what built it, and the document is the result.
// When every file is the agent's own writing (a web page's index.html · app.js · style.css, a course's starter code beside its Markdown),
// the scripts are part of the work and stay cards — run or not: a script the person asked for is usually test-run by the agent, and an
// extra helper row (analyze.py that printed the numbers for report.md) is better than a requested file lost (PR #137 review, decided).
// Never a card either way: a script of a stopped turn (half-run), one that is not this turn's own writing, one inside what an install or
// a run leaves (node_modules, __pycache__, .venv · venv, .cache, .git, .pytest_cache, .next, and a scratch folder .tmp · .scratch — at any depth)
// or a build's output (dist/ · build/ right under the work folder's version, or the conversation folder's top — tools/build/release.sh and
// .github/scripts/deploy.sh stay). Only paths and names are read.
// files: the turn's cards ({name, path, url, open …}); written: the paths the agent wrote this turn (file_artifact without a url)
export const SCRIPT = /\.(?:py|js|mjs|cjs|ts|sh)$/i
const LEFT_BEHIND = new Set(['node_modules', '__pycache__', '.venv', 'venv', '.cache', '.git', '.pytest_cache', '.next', '.tmp', '.scratch'])
const BUILD_OUT = new Set(['dist', 'build'])
const VERSION = /^v\d{1,4}$/i
// a path's folders inside its conversation's folder (or a project's working copy there, or the workspace): '.bpmn/<room>/' is where it is,
// not a dot folder it is in
const innerDirs = (p) => String(p || '').replace(/\\/g, '/').replace(/^\/workspace\/(?:\.bpmn\/[^/]+\/(?:folders\/[^/]+\/)?)?/, '').split('/').filter((s) => s && s !== '.').slice(0, -1)
export function leftBehind(p) {
  const dirs = innerDirs(p)
  if (dirs.some((d) => LEFT_BEHIND.has(d.toLowerCase()))) return true
  // the work folder's root: its version folder (<folder>/v1/), else the conversation folder's top
  const v = dirs.findIndex((d, i) => i > 0 && VERSION.test(d))
  const root = v > 0 ? v + 1 : 0
  return root < dirs.length && BUILD_OUT.has(dirs[root].toLowerCase())
}
export function dropScaffolding(files, { written = new Set(), ended = false } = {}) {
  const list = files || []
  const script = (f) => SCRIPT.test(String(f?.name || ''))
  const own = (f) => !!f?.path && written.has(f.path)
  // (a shared folder's file the person asked to see — folder_open — is not something this turn built)
  const built = list.some((f) => !script(f) && !own(f) && !f?.open)
  return list.filter((f) => !script(f) || (!ended && !built && own(f) && !leftBehind(f.path)))
}

// A document a tool result carried (storage URL): the turn's output, or a file it only opened?
// tool '' = deepagents' own end-of-turn republish of a hwpx path; input = that tool call's arguments.
export async function keepToolDoc({ name, tool, input }, paths, ctx) {
  const srcs = sourcesOf(name, paths)
  // several files fit the copy's name: shown only when every one of them is this turn's (the
  // turn's own document still comes as a card from its folder — documentsOfRun)
  if (srcs.length) {
    for (const p of srcs) if (!(await isOutput(p, ctx))) return { keep: false, src: p }
    return { keep: true, src: srcs.length === 1 ? srcs[0] : null }
  }
  // republished from a path we cannot place: not shown (it may be anyone's)
  if (!tool) return { keep: false, src: null }
  // a generator (generate_hwpx from a template, a live editor save): new document — unless the
  // call worked on a workspace file that is not this turn's (opening a reference to look at it)
  for (const p of workspacePaths(input)) if (!(await isOutput(p, ctx))) return { keep: false, src: p }
  return { keep: true, src: null }
}

// What the agent is told about where files go and what it may read.
// uploadsHere: the person's attachments are put in the agent's workspace (/workspace/uploads/<person>/ — lib/attachments.js saveAttachment
// does that only when the workspace is on this server's disk: local · Docker). On the agent's own pods (production) they never are, so the
// hint does not send the agent there (2026-12-07: a retried request in another conversation was told to look under /workspace/uploads,
// found nothing and answered 「지정된 업로드 경로에서 파일 내용이 열리지 않습니다」). Either way the room's files — this message's
// attachments, earlier ones, those of a conversation split off as another topic — are read with chat_file_read (lib/chatFileRead.js).
// readTool: that tool reaches this company's agent (the folders tool server — lib/agentTools.js toolState): not named when it does not.
export function workspaceHint(user, conv, { uploadsHere = true, readTool = true } = {}) {
  const room = roomOf(conv)
  if (isEn()) {
    const out = `save every new file under this conversation's own output folder${room ? ` (${room}/)` : ' (the base folder in the 📁 section)'}`
    const rest = "in this conversation's folder, and in folders shared with the user (folder_ tools). Files at the top of /workspace, in other conversations' folders or in other people's uploads belong to other people in the same company: don't open them, use them as evidence, or even list them."
    if (uploadsHere) return `\n\n(File location rules: ${out}. Look for reference material only in files the user attached or was shared (under /workspace/uploads/${user.id}/${readTool ? '; files posted in this room, earlier ones too, can also be read with chat_file_read' : ''}), ${rest})`
    const read = readTool ? ": read the files posted in this room — this message's attachments, earlier ones, those of a conversation split off as another topic — with chat_file_read" : ''
    return `\n\n(File location rules: ${out}. The files the user attached are not put in this workspace (nothing is under /workspace/uploads)${read}. Look for reference material only in the files the user attached or was shared, ${rest})`
  }
  const out = `새로 만드는 파일은 이 대화 전용 산출물 폴더${room ? `(${room}/)` : '(📁 섹션의 base 폴더)'} 아래에 저장하세요`
  const rest = '이 대화 폴더, 사용자에게 공유된 폴더(folder_ 도구)에서만 찾으세요. /workspace 최상위·다른 대화 폴더·다른 사람의 uploads 에 있는 파일은 같은 회사 다른 사람의 것이니 열거나 근거로 쓰지 말고, 목록을 훑지도 마세요.'
  if (uploadsHere) return `\n\n(파일 위치 규칙: ${out}. 참고 자료는 사용자가 첨부했거나 공유받은 파일(/workspace/uploads/${user.id}/ 아래${readTool ? ' — 이 대화방에 올라온 파일은 앞선 것까지 chat_file_read 로도 읽을 수 있어요' : ''}), ${rest})`
  const read = readTool ? ' 이 대화방에 올라온 파일 — 이번 메시지의 첨부, 앞선 메시지의 첨부, 다른 주제로 나뉜 대화의 첨부 — 은 chat_file_read 도구로 읽으세요.' : ''
  return `\n\n(파일 위치 규칙: ${out}. 사용자가 첨부한 파일은 이 작업 공간에 파일로 놓이지 않아요(/workspace/uploads 아래에 없어요).${read} 참고 자료는 사용자가 첨부했거나 공유받은 파일, ${rest})`
}
