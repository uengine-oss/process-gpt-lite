<script setup>
// 일러스트 (change theme-ai-illustration-backgrounds, 2026-12-19 사용자: 「… 이 ai로 그려넣은 이미지도 테마에서 선택할 수 있게해줘」):
// Lite's own illustrations (sky/illustrations.js — a day and a night picture each) as tiles, each showing the picture the theme shows now.
// Tapping one makes it this person's background at once and saves it (stores/background.js pickArt — like a colour: it stays until changed,
// and the company's switch for internet photos does not touch it). Shown in Home's 「오늘의 배경」 (BackgroundPicker.vue) and under
// 설정 › 시스템 설정 › 테마 (SettingsSheet.vue — there with 「하늘로」, the way back that Home's strip has as its first tile).
import { computed } from 'vue'
import { useBackground } from '../stores/background.js'
import { useSky } from '../stores/sky.js'
import { ILLUSTRATIONS, artSrc, artTop } from '../sky/illustrations.js'

defineProps({ backToSky: { type: Boolean, default: false } })
const bg = useBackground()
const sky = useSky()
const theme = computed(() => (sky.isDay ? 'light' : 'dark'))
</script>

<template>
  <div class="arts" role="group" aria-label="일러스트" data-test="bg-arts">
    <button v-for="a in ILLUSTRATIONS" :key="a.id" class="tile press" data-test="bg-art-tile" :data-id="a.id" :data-theme="theme"
      :aria-pressed="bg.art === a.id" :class="{ on: bg.art === a.id }" @click="bg.pickArt(a.id)">
      <span class="pic" :style="{ backgroundColor: artTop(a.id, theme) }"><img :src="artSrc(a.id, theme, 'tile')" alt="" decoding="async" /></span>
      <span class="lbl">{{ a.label }}</span>
    </button>
  </div>
  <div v-if="bg.art" class="art-foot">
    <p class="note" data-test="bg-art-note">Lite 에 들어 있는 그림이에요. 테마에 따라 낮 그림과 밤 그림이 바뀌어요.</p>
    <button v-if="backToSky" class="sky press" data-test="bg-art-sky" @click="bg.toSky()">하늘로</button>
  </div>
</template>

<style scoped>
/* the tiles scroll sideways inside their panel (to its edges), never the page — like the photo strip */
.arts { display: flex; gap: 8px; overflow-x: auto; overflow-y: hidden; margin: 0 -16px; padding: 2px 16px 4px; scroll-snap-type: x proximity;
  scroll-padding: 0 16px; overscroll-behavior-x: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.arts::-webkit-scrollbar { display: none; }
.tile { flex: none; width: 92px; display: flex; flex-direction: column; gap: 6px; text-align: left; scroll-snap-align: start; color: var(--text-primary); }
.pic { position: relative; display: block; width: 92px; height: 62px; border-radius: 12px; overflow: hidden; box-shadow: inset 0 0 0 1px var(--hairline); transition: box-shadow .2s; }
.pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tile.on .pic { box-shadow: 0 0 0 2px var(--ink), inset 0 0 0 1px var(--hairline); }
.lbl { font-size: 12px; line-height: 1.3; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tile.on .lbl { color: var(--text-primary); }
.art-foot { display: flex; align-items: center; gap: 8px; margin: 8px 6px 0; min-width: 0; }
.note { flex: 1; min-width: 0; margin: 0; font-size: 12.5px; color: var(--text-tertiary); }
.sky { flex: none; height: 26px; padding: 0 10px; border-radius: 13px; background: var(--cell-bg); color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; }
</style>
