<script setup>
// A link in a row of links that each open another screen of the app (views/BoardView.vue · components/RoutineList.vue — change
// board-link-arrows): the name, then an arrow going out at 45°. A 「→」 between links in a row read as the steps of a sequence.
// The arrow is not read aloud and never wraps away from the name's last word; an underline is the name's only.
import Icon from './Icon.vue'
defineProps({ to: { type: [String, Object], required: true } })
</script>

<template>
  <router-link class="out-link" :to="to"><span class="t"><slot /></span><Icon name="out" :size="16" class="a" /></router-link>
</template>

<style scoped>
.out-link { display: inline-flex; align-items: center; gap: 1px; white-space: nowrap; text-decoration: none; }
.t { text-decoration: underline; }
.out-link:hover .t { text-decoration-thickness: 2px; }
.a { flex: none; }
</style>
