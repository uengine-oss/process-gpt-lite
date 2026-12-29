// Shared-folder tools for agents at /mcp/folders (registered like the ArtCraft apps: a tenant MCP
// entry, an mcp-hub server bound for everyone). The caller's JWT decides which folders it sees —
// only folders that user is a member of. The agent picks a folder and its files from the index
// (file list + document cards); changing files happens on a variation the chat prepares.
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { q } from '../lib/supa.js'
import { mcpUser } from '../lib/agentTokens.js'
import { catalog, extract } from '../lib/folders/indexer.js'
import * as S from '../lib/folders/service.js'
import { L, asUser } from '../lib/lang.js'
import { jobOf } from '../lib/usage.js'
import { editable } from '../lib/office.js'
// reference slots: read through the one resolver, with the caller's role in the source (lib/folders/refs.js)
import * as REFS from '../lib/folders/refs.js'
import * as CF from '../lib/chatFolders.js'
import * as CR from '../lib/chatFileRead.js'
import { picturePdf } from '../lib/pdfPages.js'
import { readPdfPagesQueued, unreadNote } from '../lib/pdfPageJobs.js'
import { conversationOf } from './mail.js'
import * as GA from '../lib/projectGoalAgent.js'

const TOOLS = [
  {
    name: 'folder_catalog',
    description: '[지식] 사용자가 구성원인 지식(예전 이름: 공유 폴더) 목록과 각 지식의 파일·문서 카드 요약을 돌려줍니다. 사내 문서·자료(이력서·계약서·보고서 등)를 찾을 때는 사용자가 지식을 붙이지 않았어도 먼저 이 도구로 찾으세요. query 에는 찾을 낱말을 띄어 써서 주세요(예: "장진영 이력서") — 낱말마다 지식 이름·파일 이름·문서 요약·키워드(전문 색인이 켜진 지식은 본문까지)에서 따로 찾고, 많이 맞은 파일부터 돌려줍니다(matched = 맞은 낱말 수). 맞는 것이 없으면 쓸 수 있는 지식 전체 목록을 돌려주니, 이름과 요약을 보고 직접 고르세요(이력서가 "프로필"이라는 이름일 수도 있어요).',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: '찾을 낱말들, 띄어 쓰기로 구분(선택)' } } },
  },
  {
    name: 'folder_files',
    description: '[지식] 한 지식의 기준본(main) 파일 목록(경로·크기·수정자·문서 카드 요약). 다른 지식을 가리키는 참조 자리(refs)가 있으면 그 자리 아래 파일도 \'자리/파일\' 경로로 함께 나와요(읽기 전용, 볼 수 없는 참조는 이름만). path 를 주면 그 아래만. 파일 내용을 바꾸려면 사용자에게 "<지식 이름> 지식의 … 고쳐줘" 처럼 요청하게 하세요 — 변형이 만들어지고 사람이 검토해 반영합니다.',
    inputSchema: { type: 'object', properties: { folder: { type: 'string', description: '지식 이름 또는 slug' }, path: { type: 'string', description: '하위 경로(선택)' } }, required: ['folder'] },
  },
  {
    name: 'folder_read',
    description: '[지식] 한 지식의 기준본(main)에 있는 파일 하나의 내용을 읽습니다(읽기 전용). 텍스트 파일은 본문을, 워드·한글·파워포인트·엑셀·PDF(옛 .doc · .xls · .ppt 도) 는 추출한 본문을, 글이 그림으로 든 PDF(스캔 · 슬라이드)는 쪽을 그림으로 읽어 쪽마다 글로 옮긴 것을(한 번에 20쪽, 나머지는 pages 로 — 샌드박스 OCR 을 쓰지 마세요), 이미지 같은 파일은 문서 카드 요약을 돌려줍니다. 내용을 참고해 답할 때 쓰세요. 사용자가 파일을 "열어 줘/보여 줘" 하면 folder_open 을 쓰세요. line 에 "my-fork" 를 주면 기준본 대신 이 사용자가 고쳐 쓰는 스킬의 「내 fork」에서 읽습니다(folder 는 그 스킬의 slug — 턴 안내의 [내 fork] 에 나온 그대로).',
    inputSchema: { type: 'object', properties: { folder: { type: 'string', description: '지식 이름 또는 slug' }, path: { type: 'string', description: '파일 경로(folder_files 의 path)' }, line: { type: 'string', enum: ['my-fork'], description: '선택 — "my-fork": 이 사용자의 스킬 내 fork 에서 읽기' }, pages: { type: 'string', description: '그림으로 된 PDF 에서 읽을 쪽(선택) — "3", "1-5", "21-40". 비우면 첫 쪽부터 20쪽' } }, required: ['folder', 'path'] },
  },
  {
    name: 'folder_open',
    description: '[지식] 사용자가 지식의 파일을 열어 달라거나 보여 달라고 할 때 씁니다. 채팅에 그 파일 카드를 붙이고 사용자의 화면에 바로 엽니다 — 워드·한글·엑셀·파워포인트·PDF 는 이음오피스 편집기로, 그림·소리·영상은 그 자리에서. 내용을 읽기만 할 때는 folder_read 를 쓰세요. 연 뒤에는 무엇을 열었는지(지식·파일 이름)만 짧게 말하면 됩니다.',
    inputSchema: { type: 'object', properties: { folder: { type: 'string', description: '지식 이름 또는 slug' }, path: { type: 'string', description: '파일 경로(folder_catalog·folder_files 의 path)' } }, required: ['folder', 'path'] },
  },
  {
    name: 'folder_create',
    description: '[지식] 새 지식(예전 이름: 공유 폴더)을 만듭니다. 만든 사람이 그 지식의 주인이 되고, 지식 화면의 「새 지식」과 같습니다. 사용자가 「○○ 지식을 만들어」(예전 말로 「○○ 폴더를 만들어」)라고 하면 묻지 말고 이 도구로 만드세요. '
      + '이미 같은 이름의 지식을 편집할 수 있으면 그 지식을 돌려줍니다(made: false). 파일까지 넣을 때는 folder_put 의 new_folder 로 한 번에 만들어도 됩니다. '
      + '사용자가 GitHub 저장소 주소를 주며 지식으로 만들어(가져와) 달라고 하면 github 에 그 주소를 넣으세요 — 그 저장소의 파일로 지식을 만들고(이름 · 설명은 비우면 저장소의 것), 파일은 뒤에서 받아 옵니다(importing: true). 결과의 url 을 알려 주세요.',
    inputSchema: { type: 'object', properties: { name: { type: 'string', description: '지식 이름(40자까지, github 를 주면 선택)' }, description: { type: 'string', description: '지식 설명(선택)' },
      github: { type: 'string', description: 'GitHub 저장소 주소(선택) — https://github.com/<소유자>/<저장소>, 브랜치 주소(…/tree/<브랜치>)도 됨' } } },
  },
  {
    name: 'folder_put',
    description: '[지식] 이 대화의 파일을 지식에 넣습니다(사용자 이름으로 한 번에 커밋). 사용자가 파일을 「○○ 지식에 넣어 / 저장해 / 옮겨 / 정리해」(예전 말로 「○○ 폴더에 …」)라고 하면 묻지 말고 이 도구를 쓰세요. '
      + '넣을 수 있는 것: files — 이 대화의 파일 이름(사용자가 올린 파일, 에이전트가 만든 파일, 내 PC 의 CLI 에이전트(Claude Code · Codex)가 이 방에 올린 파일, 브라우저 작업(browser_task)이 받아 온 파일, 동료가 공유한 파일, 이번 답에서 작업 폴더에 쓴 파일은 그 경로 — 사용자가 이름 없이 가리키는 파일(「이 영상」 등)은 메시지 아래 「[이 방의 최근 결과물]」에서 찾고, 맞는 것이 하나면 묻지 말고 그 이름(또는 그 줄의 card)을, 여럿이면 어느 것인지 물으세요); '
      + 'room_paths — 이 대화 폴더(/workspace/.bpmn/<방>, 산출물이 있는 곳)의 파일이나 하위 폴더 경로(폴더를 주면 그 아래 파일이 하위 폴더 구조 그대로 들어감); '
      + 'mail_attachments — 사용자가 가리킨 메일의 첨부({mail_id, name}, mail_id 는 메일 맥락의 「메일 id」). '
      + '메일 본문에 링크로만 있는 첨부(대용량 첨부 · 클라우드 공유 링크)는 먼저 그 링크에서 파일을 받아야 합니다: 직접 받을 수 없으면 묻지 말고 browser_task 로 그 링크를 열어 받고, 받아 온 파일 이름을 files 로 넣으세요. '
      + 'folder(있는 지식의 정확한 이름 · slug — 비슷한 이름은 고르지 않고 후보만 돌려주니, 그때는 사람에게 확인하세요) 와 new_folder(새로 만들 지식 이름) 가운데 하나만 줍니다. into 는 지식 안의 하위 경로(선택). 비밀 정보 파일(.env · 키 · 토큰)은 넣지 않습니다. '
      + '원래 파일은 이 대화에 그대로 남습니다(복사). 같은 내용이 이미 있으면 다시 넣지 않고 그 자리를 알려 줍니다. 결과의 placed(넣은 것) · skipped(못 넣은 것과 까닭)를 그대로 사용자에게 알리세요.',
    inputSchema: {
      type: 'object',
      properties: {
        folder: { type: 'string', description: '넣을 지식 이름 또는 slug(편집 권한이 있는 지식)' },
        new_folder: { type: 'string', description: '새로 만들어 넣을 지식 이름' },
        files: { type: 'array', items: { type: 'string' }, description: '이 대화의 파일 이름(또는 작업 폴더 경로), 50개까지' },
        room_paths: { type: 'array', items: { type: 'string' }, description: '이 대화 폴더 안의 파일 · 하위 폴더 경로(예: "산출물", "산출물/2025/견적.xlsx")' },
        mail_attachments: { type: 'array', items: { type: 'object', properties: { mail_id: { type: 'string' }, name: { type: 'string' } }, required: ['mail_id', 'name'] }, description: '메일 첨부, 20개까지' },
        into: { type: 'string', description: '지식 안의 하위 경로(선택)' },
      },
    },
  },
  {
    name: 'chat_file_read',
    description: '[이 대화방의 파일] 이 대화방에 파일 카드로 올라온 파일 하나의 내용을 읽습니다(읽기 전용). 사용자가 올린 첨부(이번 메시지의 것, 앞선 메시지의 것, 다른 주제로 나뉜 대화의 것 모두), 에이전트가 만든 파일, 브라우저 작업이 받아 온 파일, 동료가 공유한 파일을 읽을 수 있어요. '
      + '사용자가 올린 파일이나 메시지 아래 「[이 방의 최근 결과물]」에 보이는 파일은 사람에게 다시 올려 달라고 하기 전에 먼저 이 도구로 읽으세요. 파일 주소를 브라우저 작업(browser_task)이나 직접 내려받기로 열지 마세요 — 이 도구가 서버에 보관된 사본을 읽습니다. '
      + '문서(PDF · 워드 · 한글 · 엑셀 · 파워포인트)는 추출한 본문을, 그림은 그림에 보이는 글 · 숫자 · 표를 글로 옮긴 것을 돌려줍니다. 글이 그림으로 든 PDF(스캔 · 슬라이드)는 쪽을 그림으로 읽어 쪽마다 글로 옮겨 돌려줍니다(한 번에 20쪽, 나머지는 pages 로) — 샌드박스 OCR 을 쓰지 마세요. 녹음 · 영상은 transcribe_audio 에 줄 file 값을 돌려줍니다. '
      + '찾지 못했다고 하면(found: false) 그때 사람에게 그 파일을 다시 올려 달라고 하세요.',
    inputSchema: { type: 'object', properties: {
      name: { type: 'string', description: '파일 이름이나 card(「[이 방의 최근 결과물]」에 나온 그대로, 또는 첨부의 이름)' },
      why: { type: 'string', description: '무엇을 찾으려고 읽는지 한 줄(선택 — 그림을 읽을 때 참고)' },
      pages: { type: 'string', description: '그림으로 된 PDF 에서 읽을 쪽(선택) — "3", "1-5", "21-40". 비우면 첫 쪽부터 20쪽' },
    }, required: ['name'] },
  },
]
// a picture PDF's pages as text (a work pod's job — lib/pdfPageJobs.js), as chat_file_read answers: the pages written out, or pending (in line or
// under way — the agent asks again), or no text with where to look itself (the job failed, no jobs table, no page reader); a page range that is
// not there and a full line go back to the agent as they are
export async function pdfPagesOf(buf, o, read = readPdfPagesQueued) {
  const pages = o.total || 1
  try {
    const r = await read(buf, o)
    if (r.read_pages?.length || r.pending) return { ...r, pages, text: String(r.text || '').slice(0, 40000) }
    return { pages, text: '', no_text: true, ...(r.failed ? { unreadable: r.failed } : {}), note: r.note || unreadNote(r.failed || 'unread') }
  } catch (e) {
    if (e.expose) return { error: e.message, code: e.code, ...(e.retry_after_s ? { retry_after_s: e.retry_after_s } : {}) }
    console.warn('[mcp] folder_read pdf pages', String(e.message || '').slice(0, 120))
    return { pages, text: '', no_text: true, note: unreadNote('unavailable') }
  }
}
const BINARY = /\.(docx?|xlsx?|pptx?|hwpx?|pdf|png|jpe?g|gif|webp|psd|mp4|mov|webm|wav|mp3|zip|dxf)$/i
const DOC = /\.(docx?|xlsx?|pptx?|hwpx|pdf)$/i

const text = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 1) }] })

// a folder by its slug or name, else the one folder whose name holds the given one or is held in it
// ("이력서" for "이력서 모음") — several such folders: none, the agent is shown them to choose. Only
// folders this user is a member of. (The catalog here carries no reference slots: finding a folder does not look at its sources.)
async function findFolder(user, key) {
  const all = await catalog(user.id, '')
  const k = String(key || '').trim()
  const exact = all.find((x) => x.slug === k || x.name === k)
  if (exact || !k) return { folder: exact || null, all }
  // (a project's own folder is in no list — folders/projectFolder.js: named by its slug, it is found for the project's people only)
  const own = await S.folderBySlug(k).catch(() => null)
  if (own && S.projectOf(own) && await S.roleOf(own, user).catch(() => null)) {
    // (its files as the catalog lists a folder's — folder_files reads them)
    const files = await q('select path, size, card from pro_folder_files where folder_id=$1 order by path limit 200', [own.id]).catch(() => [])
    return { folder: { id: own.id, slug: own.slug, name: own.name, description: own.description, kind: own.kind,
      files: files.map((x) => ({ path: x.path, size: x.size, summary: x.card?.abstract || null, keywords: x.card?.keywords || [] })) }, all }
  }
  const near = all.filter((x) => x.name.includes(k) || k.includes(x.name))
  return { folder: near.length === 1 ? near[0] : null, near, all }
}
const noFolder = (key, near = []) => near.length > 1
  ? text({ error: L(`'${key}' 와(과) 맞는 지식이 여럿이에요. 이름이나 slug 로 하나를 골라 다시 부르세요.`, `Several knowledge items match '${key}'. Call again with one name or slug.`), folders: near.map((x) => ({ name: x.name, slug: x.slug })) })
  : text(L(`'${key}' 지식을 찾지 못했어요(구성원인 지식만 보여요).`, `I couldn't find the knowledge '${key}' (only knowledge items you are a member of are shown).`))
// the fallback list (nothing matched) stays small: names and short summaries, a few hundred files at most
const FALLBACK = { perFolder: 40, total: 300, summary: 160 }

// One file of a folder's main — or, under a reference slot, its source's, read with this user's role there — as this user (folder_read here;
// the models' transcribe_audio, mcp/models.js) → {own, folder, p, asked, buf, from}, or {answer} (an MCP result) when there is nothing to
// read (no such folder, a locked or dangling reference, its original in the trash, no file). maxBytes: its size is looked at first, and a
// larger file is not read → {tooBig: true, size, p}
export async function readFolderFile(user, key, rawPath, { maxBytes = 0 } = {}) {
  // only folders this user is a member of (S.access), only main
  const { folder: f, near } = await findFolder(user, key)
  if (!f) return { answer: noFolder(key, near) }
  const { folder: own } = await S.access(f.slug, user)
  const asked = S.safeRel(rawPath)
  // under a reference slot: the source's file, read with this user's role in the source (locked: nothing of it)
  const via = await REFS.resolve(own, asked, user)
  if (via?.state === 'locked') return { answer: text({ folder: own.name, path: asked, locked: true, note: L('이 사용자가 볼 수 없는 참조예요. 원본 지식의 구성원만 내용을 봐요(사용자는 지식 화면의 「접근 요청」으로 요청할 수 있어요).', "This user can't read this reference. Only members of its original folder see its content (they can ask with 「접근 요청」 on the folder screen).") }) }
  if (via?.state === 'dangling') return { answer: text({ folder: own.name, path: asked, note: L('원본에서 찾을 수 없는 참조예요.', "This reference's original can't be found.") }) }
  // (its original folder is in the trash — lib/folders/trash.js: nothing of it until it is restored)
  if (via?.state === 'trashed') return { answer: text({ folder: own.name, path: asked, note: REFS.refusal(via).message }) }
  const ok = via?.state === 'ok' ? via : null
  if (ok && !ok.path) return { answer: text(L('파일이 없어요.', "That file isn't there.")) }
  const folder = ok ? ok.source : own
  const p = ok ? ok.path : asked
  if (maxBytes) {
    const size = await S.blobSize(folder, ok ? ok.rev : 'main', p)
    if (size != null && size > maxBytes) return { tooBig: true, size, p }
  }
  const buf = ok ? await S.readBlob(folder, ok.rev, p) : await S.readBlob(folder, 'main', p)
  const from = ok ? { referenced: { slot: ok.ref.slot, from: folder.name, path: p, readOnly: true } } : {}
  return { own, folder, p, asked, buf, from }
}

// folder_read with line 'my-fork': the same shape as readFolderFile's (the fork's folder and branch)
async function forkFile(user, key, rawPath) {
  const SF = await import('../lib/folders/skillForks.js')
  const r = await SF.readForkFile(user, key, rawPath).catch((e) => ({ error: e.message }))
  if (r.error) return { answer: text({ folder: String(key || ''), path: String(rawPath || ''), line: SF.LINE, error: r.error, ...(r.noFork ? { noFork: true } : {}) }) }
  return { own: r.folder, folder: r.folder, p: r.p, asked: r.p, buf: r.buf, from: { line: SF.LINE, fork: r.v.branch } }
}

export async function callTool(user, name, args = {}, ctx = {}) {
  // creating a folder and putting this conversation's files in (lib/chatFolders.js)
  if (name === 'folder_create') return text(await CF.createFolder(user, args, ctx))
  if (name === 'folder_put') return text(await CF.putFiles(user, args, ctx))
  // a file of this conversation's room, read on the server (lib/chatFileRead.js)
  if (name === 'chat_file_read') return text(await CR.readChatFile(user, args, ctx))
  if (name === 'folder_catalog') {
    const query = args.query ? String(args.query) : ''
    // (this catalog says each folder's reference slots — names and states, the original's name only to its readers)
    const out = await catalog(user.id, query, { refs: true })
    if (out.length) return text(out)
    const all = query ? await catalog(user.id, '') : []
    if (!all.length) return text(L('쓸 수 있는 지식이 없어요.', 'There are no knowledge items you can use.'))
    // nothing named it: every folder the user may use, for the agent to judge by names and summaries
    let room = FALLBACK.total
    const folders = all.map((f) => {
      const files = f.files.slice(0, Math.max(0, Math.min(FALLBACK.perFolder, room)))
      room -= files.length
      return { name: f.name, slug: f.slug, description: f.description || undefined,
        files: files.map((x) => ({ path: x.path, ...(x.summary ? { summary: String(x.summary).slice(0, FALLBACK.summary) } : {}) })),
        ...(f.files.length > files.length ? { more: f.files.length - files.length } : {}) }
    })
    return text({ note: L(`'${query}' 의 낱말이 이름·요약에 없어서 쓸 수 있는 지식 전체를 보여 줘요. 이름과 요약을 보고 맞는 파일을 고르세요(more 가 있는 지식은 folder_files 로 나머지를 볼 수 있어요).`, `No name or summary holds the words of '${query}', so here is every knowledge item you can use. Pick the file by its name and summary (a knowledge item with "more" lists the rest with folder_files).`),
      folders })
  }
  if (name === 'folder_files') {
    const { folder: f, near } = await findFolder(user, args.folder)
    if (!f) return noFolder(args.folder, near)
    const prefix = String(args.path || '').replace(/^\/+/, '')
    // (the files of the slots this user may read, at the slots' paths; a locked slot by its name only)
    const { folder } = await S.access(f.slug, user)
    // (at most a few hundred of the slots' files at once — more: how many are left, read with folder_read by path or a narrower path)
    const { refs, files: slotFiles, more } = await REFS.agentView(folder, user)
    const files = [...f.files, ...slotFiles].filter((x) => !prefix || x.path.startsWith(prefix))
    return text({ folder: f.name, slug: f.slug, files, ...(refs.length ? { refs } : {}), ...(more ? { more } : {}) })
  }
  if (name === 'folder_read') {
    // (the caller's own fork of a skill — lib/folders/skillForks.js: the skill folder by its slug, the run role, the caller's fork, its branch)
    const r = args.line === 'my-fork' ? await forkFile(user, args.folder, args.path) : await readFolderFile(user, args.folder, args.path)
    if (r.answer) return r.answer
    const { own, folder, p, asked, buf, from } = r
    if (BINARY.test(p) || buf.subarray(0, 8000).includes(0)) {
      const [row] = await q('select card, body from pro_folder_files where folder_id=$1 and path=$2', [folder.id, p]).catch(() => [])
      // the text of a document is read now when the index kept none (full text is kept only for big folders)
      const got = row?.body ? { text: row.body } : DOC.test(p) ? await extract(p, buf).catch(() => ({ text: '' })) : { text: '' }
      const body = got.text || ''
      // a PDF with (almost) no text — a scan, slides: its pages read as pictures by the company's model (lib/pdfPages.js — 2026-12-12)
      if (p.toLowerCase().endsWith('.pdf') && !got.encrypted && picturePdf(body, got.pages)) {
        const pdf = await pdfPagesOf(buf, { total: got.pages || 1, pages: args.pages, who: String(user.id) })
        if (pdf) return text({ folder: own.name, path: asked, ...from, binary: false, kind: 'document', summary: row?.card?.abstract || null, ...pdf })
      }
      return text({ folder: own.name, path: asked, ...from, binary: !body, summary: row?.card?.abstract || null, keywords: row?.card?.keywords || [],
        text: body ? String(body).slice(0, 30000) : null, ...(body && body.length > 30000 ? { truncated: true } : {}) })
    }
    const s = buf.toString('utf8')
    return text({ folder: own.name, path: asked, ...from, text: s.slice(0, 30000), truncated: s.length > 30000 })
  }
  if (name === 'folder_open') {
    const { folder: f, near } = await findFolder(user, args.folder)
    if (!f) return noFolder(args.folder, near)
    const { folder: own, role: ownRole } = await S.access(f.slug, user)
    const asked = S.safeRel(args.path)
    // under a reference slot: the source's file card, read only from here (the original is edited in its own folder — 「원본 열기」)
    const via = await REFS.resolve(own, asked, user)
    const no = REFS.refusal(via)
    if (no) return text({ folder: own.name, path: asked, ...(via.state === 'locked' ? { locked: true } : {}), note: no.message })
    const ok = via?.state === 'ok' ? via : null
    if (ok && !ok.path) return text(L('파일이 없어요.', "That file isn't there."))
    const folder = ok ? ok.source : own
    const role = ok ? ok.role : ownRole
    const p = ok ? ok.path : asked
    const pub = ok ? await S.publishFile(folder, p, ok.rev) : await S.publishFile(folder, p)
    // a format no editor or player in the app takes: the link only, for the answer to give
    if (!editable(pub.name)) return text({ folder: folder.name, path: p, url: pub.url, note: L('이 형식은 앱 안에서 열 수 없어요. 링크를 알려 주세요.', "This format doesn't open inside the app. Give the link instead.") })
    // {file_url, file_name}: the shape lib/agent.js makes a file card of (documentFrom); open: the
    // person asked to see it, so their screen opens it as the card arrives
    // folder_ref: the folder and the version opened — the chat's editor saves back into the folder
    // (POST /api/messages/:id/file), beside it when someone changed it in the meantime
    // editable: an editor of the folder, a format IeumOffice saves (others open it read-only)
    const canEdit = !ok && folder.kind !== 'linked' && S.RANK[role] >= S.RANK.editor && S.OFFICE_EDIT.has(p.split('.').pop().toLowerCase())
    // (one line of JSON: the agent's stream passes it on as text, which the card is read back from — lib/office.js parseToolOutput)
    return { content: [{ type: 'text', text: JSON.stringify({ file_url: pub.url, file_name: pub.name, open: true, folder: folder.name, path: p, folder_ref: { slug: folder.slug, name: folder.name, path: p, sha: pub.sha, editable: canEdit },
      ...(ok ? { note: L(`참조된 자료라 여기서는 읽기만 해요. 고치려면 원본 지식 「${folder.name}」에서 열어 고쳐요.`, `Referenced material — read only here. To change it, open it in its original knowledge "${folder.name}".`) } : {}) }) }] }
  }
  return { isError: true, ...text(`unknown tool ${name}`) }
}

function buildServer(user, ctx = {}) {
  const server = new Server({ name: 'pgpt-folders', version: '1.0.0' }, { capabilities: { tools: {} } })
  // (and, in the conversation of a goals work under way, that work's own tools — lib/projectGoalAgent.js: no other conversation is shown them)
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [...TOOLS, ...await GA.toolsFor(user, ctx.conv).catch(() => [])] }))
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    if (!user) return { isError: true, ...text('unauthorized: call with the user JWT (Authorization: Bearer {{user_jwt}})') }
    try {
      if (GA.isGoalsTool(params.name)) return await asUser(user.id, () => GA.callGoals(user, params.name, params.arguments || {}, ctx), jobOf('goals_draft'))
      console.log(`[mcp] folders.${params.name} user=${user.id.slice(0, 8)}`)
      // an agent's call carries no language header: the caller's saved language (lib/lang.js)
      return await asUser(user.id, () => callTool(user, params.name, params.arguments || {}, ctx), jobOf('agent_tool', { feature: 'knowledge' }))
    } catch (e) { return { isError: true, ...text(e.code ? { error: e.message, code: e.code, ...(e.folders ? { folders: e.folders } : {}) } : e.message) } }
  })
  return server
}

// mounted before the generic /mcp/:connector route
export function mountFolders(app) {
  app.post('/mcp/folders', async (req, res) => {
    let jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    if (/^\{\{\s*user_jwt\s*\}\}$/.test(jwt)) jwt = ''
    const user = jwt ? await mcpUser(jwt, { conv: req.headers['x-conversation-id'] || null, path: req.path }) : null
    if (jwt && !user) return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'unauthorized: invalid or expired user JWT' }, id: null })
    // (the agent's conversation, as pgpt-mail and pgpt-browser read it: which chat's files folder_put and chat_file_read mean)
    const server = buildServer(user, { conv: conversationOf(req.headers['x-conversation-id']) })
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    res.on('close', () => { transport.close(); server.close() })
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  })
}
