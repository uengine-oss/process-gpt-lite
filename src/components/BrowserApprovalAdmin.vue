<script setup>
// Settings › 시스템 설정 › 브라우저 작업 승인 (administrators): what a browser task the agent started asks first used to be switched here, three
// classes, 묻기 or 자동. Since 2026-12-02 those are the browser agent's guardrails — eight items, each with allow · record · ask · block and a site
// scope, and a change history kept as evidence — in Settings › 정책·가드레일 › 브라우저 에이전트 (GuardrailGroup.vue): this row leads there.
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <p class="cap">브라우저 작업 승인</p>
  <div class="list glass" data-test="browser-approvals">
    <button class="li go" data-testid="browser-approvals-to-guardrails" @click="router.push('/settings/policies')">
      <div class="main"><b>브라우저 에이전트 가드레일</b><small>에이전트가 시작한 브라우저 작업이 무엇을 묻지 않고 하고 무엇을 먼저 묻는지는 정책·가드레일에서 항목마다 정해요. 물어야 할지 에이전트가 스스로 판정하게 할지도 거기서 켜고 꺼요.</small></div>
      <span class="chev">›</span>
    </button>
  </div>
</template>

<style scoped>
.cap { color: var(--text-secondary); font-size: 14px; margin: 0 0 18px; }
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 14px; padding: 18px 0; text-align: left; width: 100%; background: none; border: 0; color: inherit; cursor: pointer; }
.li .main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.li b { font-weight: 450; font-size: 16px; }
.li small { color: var(--text-secondary); font-size: 14px; line-height: 1.45; }
.chev { color: var(--text-tertiary); font-size: 20px; }
</style>
