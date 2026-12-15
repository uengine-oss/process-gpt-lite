// Claude Code's own marks around what was pasted into its prompt, taken off what a person said in the run card's 「대화」
// (src/components/LocalConversation.vue). The desktop app takes them off where it makes the items (desktop/src/runner/transcript.js unpaste
// — the same rule; server/test/pasteMarks.test.js holds the two to the same answers); this serves a run an older desktop relayed and a kept
// transcript.
//   · 2.1.332: the whole message wrapped — <pasted_content id="16b5">…</pasted_content>
//   · 2.1.341 (the 2026-12-14 recording — the bubble read 「다시해봐 </pasted_content id="df70">」): the closing tag carries the id too, and a
//     paste may follow typed words in the same message
// Only the CLI's own marks go — its pairs (a 4-hex id, the same on both tags) wherever they stand, then a wrapper that starts the item with
// its closing tag at the end: a tag of another shape in the middle of what a person wrote stays as they wrote it.
const PASTE_PAIR = /<pasted_content id="([0-9a-f]{4})"[^>\n]*>\n?([\s\S]*?)\n?<\/pasted_content id="\1">/g
export function unpaste(v) {
  let s = String(v ?? '')
  if (!s.includes('pasted_content')) return s
  s = s.replace(PASTE_PAIR, '$2')
  const open = /^\s*<pasted_content\b[^>]*>\n?/.exec(s)
  return open ? s.slice(open[0].length).replace(/\n?<\/pasted_content\b[^>]*>\s*$/, '') : s
}
