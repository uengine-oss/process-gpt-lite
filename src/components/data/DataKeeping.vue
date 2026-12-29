<script setup>
// 지난날의 자료(관리자만): 변경 기록으로 만든 표를 하루 사본과 날마다 견준 결과 · 기준 사본 · 하루 사본(change restore-from-change-log). 서버 lib/sor/check.js state
import { ref, computed, onMounted } from 'vue'
import { call, when } from './dataApi.js'
const s = ref(null), open = ref(false)
onMounted(async () => { try { s.value = await call('/data/keeping') } catch { s.value = null } })
const WHY = { gap: '행을 한꺼번에 비운 적이 있어요', off: '변경 기록이 꺼져 있던 적이 있어요', structure: '열이나 테이블을 데이터베이스에서 바로 바꿨어요', pruned: '구조를 바꾸기 앞의 사본이 보관 기한을 넘겼어요' }
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(n >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const state = computed(() => { const x = s.value; return !x ? '' : x.different.length ? 'different' : x.copies.stopped ? 'stopped' : x.ok ? 'ready' : x.last ? 'going' : 'new' })
const LINE = { different: '하루 사본과 다른 테이블이 있어요', stopped: '하루 사본을 멈추고 변경 기록으로 지난날을 지켜요', ready: '하루 사본을 멈춰도 돼요', going: '지난날의 표가 맞는지 날마다 견주고 있어요', new: '하루 사본이 생기면 견주기 시작해요' }
</script>
<template>
  <section v-if="s" class="card kp" data-testid="data-keeping" :data-state="state">
    <button class="kh press" :aria-expanded="open" data-testid="data-keeping-open" @click="open = !open"><i class="dot" :class="state" aria-hidden="true" /><b>{{ LINE[state] }}</b><span v-if="s.last" class="sub">{{ s.days >= s.need ? `${s.days}일 맞음` : `${s.need}일 가운데 ${s.days}일 맞음` }}</span><span class="ar" aria-hidden="true">{{ open ? '▴' : '▾' }}</span></button>
    <div v-if="s.different.length" class="say warn" role="status"><ul><li v-for="x in s.different" :key="x.table_id"><b data-no-i18n>{{ x.label }}</b> <span>{{ `${x.wrong}개 행이 달라요` }}</span></li></ul><span>지금 자료와 되돌리기는 그대로예요. 하루 사본도 계속 떠요.</span></div>
    <div v-if="open" class="kb">
      <p class="note">변경 기록만으로 지난날의 테이블을 다시 만들어, 그날 뜬 사본과 값을 하나씩 견줘요. 되돌리기는 지금까지처럼 사본으로 해요.</p>
      <dl><div><dt>마지막 견줌</dt><dd data-no-i18n>{{ when(s.last) || '–' }}</dd></div>
        <div><dt>기준 사본</dt><dd><template v-if="s.base"><span data-no-i18n>{{ when(s.base.at) }} · {{ size(s.base.bytes) }}</span></template><span v-else>아직 없어요</span></dd></div>
        <div><dt>하루 사본</dt><dd>{{ `${s.copies.sets}벌 · ${size(s.copies.bytes)}` }}</dd></div></dl>
      <template v-if="s.unreachable.length"><p class="note">변경 기록만으로는 지난날을 만들 수 없는 테이블</p><ul class="un"><li v-for="x in s.unreachable" :key="x.table_id"><b data-no-i18n>{{ x.label }}</b> <span>{{ WHY[x.why] || '까닭을 알 수 없어요' }}</span></li></ul></template>
    </div>
  </section>
</template>
<style scoped>
.kp { margin-bottom: 14px; padding: 6px 16px; } .kh { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 40px; text-align: left; flex-wrap: wrap; } .kh b { font-weight: 500; font-size: 14.5px; flex: 1 1 200px; min-width: 0; color: var(--text-primary); } .kh .sub { margin: 0; } .ar { color: var(--text-secondary); }
.dot { width: 9px; height: 9px; border-radius: 5px; background: #8a8f98; flex: none; } .dot.going, .dot.ready, .dot.stopped { background: #0F9D58; } .dot.different { background: #d23c3c; }
.kb { padding: 4px 0 10px; } dl { margin: 0; display: flex; flex-wrap: wrap; gap: 8px 28px; font-size: 13.5px; } dt { color: var(--text-secondary); font-size: 12.5px; } dd { margin: 2px 0 0; color: var(--text-primary); } .un { margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.6; color: var(--text-primary); } .un b, .say b { font-weight: 600; }
.say { margin: 4px 0 10px; }
</style>
