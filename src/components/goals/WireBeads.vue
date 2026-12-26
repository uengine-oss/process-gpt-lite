<script setup>
// One wire of the abacus: the levels reached are beads gathered at the left, the ones to come wait at the right; the ring is the level the
// next milestone wants. A picture only — the row's label says the same in words (src/goals.js rowLabel).
defineProps({ row: { type: Object, required: true } })
</script>

<template>
  <span class="bds" :class="{ stuck: row.status === 'stuck' }" aria-hidden="true"><template v-for="b in row.beads" :key="b.n"><i v-if="b.n === row.level + 1" class="gap" /><b :class="{ on: b.on, want: b.want }" /></template></span>
</template>

<style scoped>
.bds { flex: none; position: relative; display: flex; align-items: center; gap: 3px; width: 178px; }
.bds::before { content: ''; position: absolute; left: 0; right: 0; height: 1.5px; background: var(--g-line); }
.bds b { position: relative; box-sizing: border-box; width: 19px; height: 24px; border-radius: 9px; background: var(--g-bead); border: 1.5px solid var(--g-rim); transition: background .3s, border-color .3s; }
/* (a bead not reached hides the wire under it: the sheet's own colour below its glassy fill) */
.bds b:not(.on) { background-image: linear-gradient(var(--g-paper), var(--g-paper)); }
.bds b.on { background: var(--ink); border-color: var(--ink); }
.bds.stuck b.on { background: var(--g-stuck-bead); border-color: var(--g-stuck-bead); }
.bds b.want { margin: 0 3px; outline: 2.4px solid var(--g-ring); outline-offset: 2px; }
.gap { flex: 1; }
@media (max-width: 760px) { .bds { width: 142px; gap: 2px; } .bds b { width: 15px; height: 21px; border-radius: 7px; } }
</style>
