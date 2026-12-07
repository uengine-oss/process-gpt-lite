// 폴더 메뉴의 「팀원에게 공유」 — 프로젝트 산출물 폴더 하나의 링크(2026-12-07 08:36 녹화: 폴더 메뉴도 파일 메뉴와 같은 모양으로 — 열기 · 이 폴더 맡기기 ·
// 팀원에게 공유 · 맡은 사람; spec openspec/changes/project-folder-view-handover specs/chat-artifacts 「폴더 메뉴에서 팀원에게 폴더 링크를 보낸다」).
// A link, never a copy: the message keeps {type:'pfolder', threadId, path, name} (chats.messages.pgpt.refs — the messenger's file mentions,
// lib/fileRefs.js forSend · decorate) — not the project's name: the row is read as it is by more than this page, and someone not of the
// project must not get it (PR #234 review); the name is read again for each viewer of the project. Sending it needs the project (its owner or someone in it — lib/projectMembers.js projectFor);
// each viewer of the message sees it by their own access, asked again every time: the project's people get the way in (/projects/<id>?folder=
// <path> — the folder view opens at that folder), anyone else its name and path only — not the project's id or name.
import { L } from './lang.js'

export const TYPE = 'pfolder'
const UUID = /^[0-9a-f-]{36}$/i
const fail = (status, message) => Object.assign(new Error(message), { status })
// (the same rules as a handed folder's path — lib/projectHandovers.js normPath: / between names, no . · .. · .git, nothing that hides text)
const HIDDEN = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/
export function folderPath(p) {
  if (typeof p !== 'string') return null
  const s = p.normalize('NFC').replace(/\\/g, '/')
  if (HIDDEN.test(s)) return null
  const parts = s.split('/').filter((x) => x !== '' && x !== '.')
  if (!parts.length || parts.length > 20 || parts.some((x) => x === '..' || x.toLowerCase() === '.git' || x.trim() !== x)) return null
  const out = parts.join('/')
  return out.length > 300 ? null : out
}
// (read when used: lib/projectMembers.js reaches the store, and this file is read by lib/fileRefs.js, which the folders' service reads)
const project = async (userId, threadId) => {
  const PM = await import('./projectMembers.js')
  const t = await PM.projectFor(String(userId), String(threadId)).catch(() => null)
  return t && t.kind === 'project' ? t : null
}

// what the page asked to send ({type:'pfolder', threadId, path}) → what the message keeps, or why not (400 · 404)
export async function forSend(user, x) {
  const path = folderPath(x?.path)
  if (!UUID.test(String(x?.threadId || '')) || !path) throw fail(400, L('공유할 폴더가 올바르지 않아요.', 'The folder to share is not valid.'))
  const t = await project(user.id, x.threadId)
  if (!t) throw fail(404, L('그 프로젝트를 찾지 못했어요.', "I couldn't find that project."))
  return { type: TYPE, threadId: String(t.id), path, name: path.split('/').pop() }
}

// one viewer's card: the project's people the way in · anyone else (they left, they never were in it) its name and path only
export async function decorate(viewer, r) {
  const t = UUID.test(String(r?.threadId || '')) ? await project(viewer.id, r.threadId) : null
  if (t) return { type: TYPE, threadId: String(t.id), path: r.path, name: r.name, title: String(t.title || '').slice(0, 120), state: { card: 'open' } }
  return { type: TYPE, path: r?.path || '', name: r?.name || '', state: { card: 'noaccess' } }
}
// the address the card opens (the page's own route — src/main.js /projects/:id, MainView.vue reads ?folder=)
export const urlOf = (r) => `/projects/${encodeURIComponent(r.threadId)}?folder=${encodeURIComponent(r.path)}`
