<script setup>
// The top bar's search: a round magnifier, the same at every width (spec openspec/specs/top-tabs 「머리줄의 검색 단추는 어느 폭에서나 같은
// 돋보기 단추다」, change landscape-search-icon). 2026-12-11 검토자, a folding phone held sideways: 「검색은 세로모드로 볼때의 ㅡ 모바일에서 ㅡ
// 나오던 돋보기 버튼으로...」 — wider than a phone it was a 「검색」 word pill. TopBar puts this one button at the bar's left on a phone (with its
// class `home`, the left button's place) and between 「메시지」 and the profile wider. Its name for a screen reader, its hover note (`title`),
// what it opens (MainView's SearchOverlay) are here once; the English screen translates both (src/i18n/translate.js — title · aria-label).
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'

const app = useApp()
</script>

<template>
  <button class="search-btn press" aria-label="페이지와 메일 검색" title="검색" data-test="topbar-search" @click="app.searchOpen = true">
    <Icon name="search" :size="22" />
  </button>
</template>

<style scoped>
/* the bar's round button (Home's look — TopBar .home): 48px, the button glass, the primary ink */
.search-btn { width: 48px; height: 48px; flex: none; border-radius: 9999px; display: grid; place-items: center; color: var(--text-primary);
  background: var(--button-bg); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); transition: background-color .25s, color .25s, scale .12s ease-out; }
</style>
