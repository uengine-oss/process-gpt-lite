<script setup>
// 병목 보기의 범례 — 지도(왼쪽 아래)와 BPMN 탭이 함께 쓴다. 테두리는 MapGraph.vue 의 mk-bott · heat · agent · out, BpmnView.vue 의 cs-fl-* 와 같고,
// 할 일이 쌓인 열은 개선 화면의 열지도처럼 등고선 같은 색 띠(lib/heatGlow.js HEAT_RAMP — 초록 → 연두 → 노랑 → 주황 → 빨강).
// 바깥 틀은 .legend(놓는 자리는 쓰는 쪽이 정한다 — 지도는 .dock 안, BPMN 탭은 그림의 왼쪽 아래 · 휴대폰은 그림 아래).
import { HEAT_RAMP, heatGradient } from '../../lib/heatGlow.js'
defineProps({ time: Boolean }) // BPMN: 단계 위 「보통 n시간」 칩도 설명
const ramp = `linear-gradient(90deg, ${HEAT_RAMP.join(', ')})`
const core = heatGradient(1)
const grey = heatGradient(0, 'out')
</script>

<template>
  <div class="legend" data-testid="onto-flow-legend">
    <span><i class="lg bott" :style="{ backgroundImage: core }" />병목(할 일이 가장 많이 쌓인 사람 단계)</span>
    <span><i class="lg heat" :style="{ backgroundImage: ramp }" data-testid="onto-flow-legend-heat" />할 일이 쌓인 일 — 초록에서 빨강으로, 붉을수록 많아요</span>
    <span><i class="lg agent" />에이전트 구간</span>
    <span><i class="lg out" :style="{ backgroundImage: grey }" />바깥 대기(고객)</span>
    <span><svg width="26" height="10"><path d="M1 5h24" stroke="#d6336c" stroke-width="3.5" /></svg>흔한 길(크리티컬 패스)</span>
    <span v-if="time"><b class="chip">보통 n시간</b>넘긴 것의 보통 시간(근무 시간)</span>
  </div>
</template>

<style scoped>
.legend { position: absolute; left: 16px; bottom: 14px; right: 170px; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11.5px; color: var(--text-secondary); pointer-events: none; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend svg { color: var(--text-secondary); flex: none; }
.lg { width: 18px; height: 12px; border-radius: 4px; box-sizing: border-box; flex: none; }
.lg.bott { border: 2.5px solid #d6336c; }
.lg.heat { width: 34px; border-radius: 6px; }
.lg.agent { background: color-mix(in srgb, #2f9e6e 14%, transparent); border: 1.5px dashed #2f9e6e; }
.lg.out { border: 1.5px dotted var(--text-tertiary); }
.chip { display: inline-flex; align-items: center; height: 16px; padding: 0 7px; border-radius: 8px; font-size: 10px; font-weight: 500; color: var(--text-secondary);
  background: var(--regular-solid-bg); box-shadow: inset 0 0 0 1px var(--hairline); }
</style>
