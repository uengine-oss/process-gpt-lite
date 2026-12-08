<script>
// (one map for every menu of the page — a module-level cache of the verdicts, message id → {sug, filed})
const known = new Map()
// a verdict kept on the card: any suggestion (also 「no folder fits」) or a filing — the server would answer with the same one
const keptOf = (f) => (f && (f.filed || f.suggestion) ? { sug: f.suggestion || null, filed: f.filed || null } : null)
</script>

<script setup>
// A file's menu where the file is a tile or a row, not its chat card — the files' pile and the right column's list (ArtifactStack.vue ·
// ArtifactList.vue): the same menu as the card's (FileCardMenu.vue — 열기 · 언급하기 · 팀원에게 공유 · 폴더에 정리), held on a phone, right-clicked (or
// Shift+F10 · the menu key) on a computer. No share button sits on a tile or a row any more (2026-12-02 사용자: 「공유하는 저 아이콘들, 뭐
// 대화방에도 있고 산출물 여기에도 있고, 저기 그 사람 아이콘 저거는 다 없애줘. 다 없애고 우클릭, 그러니까 모바일에서는 길게 클릭했을 때
// 나오는 컨텍스트 메뉴로 다 바꾸자」). The filing is this file's (useFiling.js): asked once when its menu first opens — a card that already
// has a verdict (content.filing — the server keeps it there and sends the card again: its chat card follows) asks nothing, and a verdict
// this page got is not asked for again when the menu opens again (the judge is not run on every open — review).
import { computed, watch } from 'vue'
import FileCardMenu from './FileCardMenu.vue'
import { useFiling } from './folders/useFiling.js'
import { officeEditorFor, craftMissing } from '../officeEditor.js'
import { openHint, viewHint, mediaKindOf } from '../artifacts.js'

// from: where the focus goes back to when the menu closes (the tile, the row — none after a long press)
const props = defineProps({ msg: Object, from: { type: Object, default: null } })
// mention: its 「언급하기」 (FileCardMenu.vue) — the pile puts its box away
const emit = defineEmits(['close', 'open', 'mention'])
const c = computed(() => props.msg?.content || {})
const canFile = computed(() => props.msg?.kind === 'file' && !!(c.value.url || c.value.path) && !c.value.folder)
const filing = useFiling(() => (canFile.value ? { messageId: props.msg.id } : null), () => c.value.filing, () => null)
// (set before the menu mounts — useFiling asks on mount only while its state is idle; a filing the card says now wins over an older verdict)
const kept = keptOf(c.value.filing)
const had = kept?.filed ? kept : known.get(props.msg?.id) || kept
if (had && canFile.value) { filing.sug = had.sug; filing.filed = had.filed; filing.state = 'ready' }
watch(() => [filing.state, filing.sug, filing.filed], ([state, sug, filed]) => { if (state === 'ready' && props.msg?.id) known.set(props.msg.id, { sug, filed }) })
// what pressing the tile does (the card's words — Message.vue)
const hint = computed(() => {
  const media = mediaKindOf(c.value)
  if (media && c.value.url) return viewHint(media, c.value)
  const ed = officeEditorFor(c.value.name)
  return ed && c.value.url && !craftMissing(ed) ? (c.value.edited ? '편집본 · 눌러서 이어 편집' : '눌러서 바로 편집') : openHint(c.value)
})
</script>

<template>
  <FileCardMenu :msg="msg" :filing="canFile ? filing : null" :hint="hint" :from="from" @close="emit('close')" @open="emit('open')" @mention="emit('mention')" />
</template>
