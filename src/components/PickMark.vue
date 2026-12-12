<script setup>
// The round mark of a file while files are picked (src/fileSelect.js — change file-multi-select): filled with a check when the file is
// picked, empty when it is not. Outside of picking it shows only under a mouse pointer (a computer), and pressing it starts picking with
// this file — the way a computer starts it at once (Google Photos · Gmail). It takes no focus and says nothing to a screen reader: the file's
// own button carries aria-pressed while picking, and the keyboard starts picking from the file's menu (「여러 개 고르기」).
// A message in words (an AI answer, a person's words — change multi-select-messages) has it too, on its bubble's corner (data-pick-at
// 「badge」 · 「badge-end」 — Message.vue); its bubble carries aria-pressed while picking.
import { computed } from 'vue'
import { pick, startPick, isPicked } from '../fileSelect.js'
import { isPickable } from '../fileSelectRules.js'

const props = defineProps({ msg: Object })
const can = computed(() => isPickable(props.msg) && pick.hosts > 0)
const picked = computed(() => isPicked(props.msg?.id))
function press(e) {
  // (while picking, the press goes on to the file's button — it picks or unpicks there)
  if (pick.on) return
  e.stopPropagation()
  e.preventDefault()
  startPick(props.msg)
}
</script>

<template>
  <span v-if="can" class="pgl-pmk" :class="{ on: pick.on, picked }" aria-hidden="true" data-test="pick-mark" :data-picked="picked ? '1' : null" @click="press">
    <svg v-if="picked" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  </span>
</template>

<style>
/* (not scoped: a file's host — [data-pick-host] — shows it under the pointer) */
.pgl-pmk { position: absolute; z-index: 3; left: 4px; top: 50%; translate: 0 -50%; width: 22px; height: 22px; box-sizing: border-box; border-radius: 50%; display: none; place-items: center;
  border: 2px solid var(--text-secondary, #6e6e73); background: var(--regular-solid-bg, #fff); color: #fff; cursor: pointer; box-shadow: 0 1px 3px rgba(0, 0, 0, .18); }
.pgl-pmk.on { display: grid; }
.pgl-pmk.picked { background: var(--color-info, #2a78d6); border-color: var(--color-info, #2a78d6); }
@media (hover: hover) and (pointer: fine) { [data-pick-host]:hover .pgl-pmk { display: grid; } }
[data-pick-host] { position: relative; }
/* picked: the file's outline (both themes — the info blue on the page's ground) */
[data-pick-host][data-picked] { outline: 2px solid var(--color-info, #2a78d6); outline-offset: 1px; }
/* a tile (the pile, the folder view's grid): the mark at its top-left corner, over the tile */
[data-pick-at="corner"] .pgl-pmk { top: 2px; left: 2px; translate: none; }
/* a message's bubble (an answer, a document answer — its left; a person's words — its right): on its corner, half over it */
[data-pick-at="badge"] > .pgl-pmk { top: -7px; left: -7px; translate: none; }
[data-pick-at="badge-end"] > .pgl-pmk { top: -7px; left: auto; right: -7px; translate: none; }
</style>
