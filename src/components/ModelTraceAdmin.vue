<script setup>
// 설정 › 시스템 설정 › 모델 호출 기록 (company administrators — server routes/modelTrace.js, lib/modelTrace.js; change model-call-trace):
// the company's switch for keeping values, this administrator's own switch for keeping the words of their own runs, and the way to the record.
import { onMounted, ref } from 'vue'
import { api } from '../api.js'
import ModelTraceView from './ModelTraceView.vue'

const s = ref(null)
const days = ref(7)
const busy = ref(false)
const err = ref('')
const open = ref(false)
const fill = (v) => { s.value = v; days.value = v.body.days }
onMounted(async () => {
  try { fill(await api('/admin/model-trace/settings')) } catch (e) { err.value = e?.message || '설정을 불러오지 못했어요.' }
})
async function save(body) {
  if (busy.value) return
  busy.value = true; err.value = ''
  try { fill(await api('/admin/model-trace/settings', { method: 'PUT', body })) } catch (e) { err.value = e?.message || '설정을 저장하지 못했어요.'; days.value = s.value.body.days } finally { busy.value = false }
}
const saveDays = () => { const n = Math.round(Number(days.value)); if (n >= 1 && n <= s.value.body.max) save({ body: { on: true, days: n } }); else { days.value = s.value.body.days; err.value = `보관 기한은 1일부터 ${s.value.body.max}일까지 입력해 주세요.` } }
</script>

<template>
  <p class="cap">모델 사용 기록</p>
  <div class="list glass" data-test="mt-admin">
    <p v-if="!s && !err" class="wait">불러오는 중…</p>
    <template v-if="s">
      <div class="li">
        <div class="main"><b>모델 사용 기록 남기기</b>
          <small v-if="s.server">회사 전체에서 AI가 일 하나를 하며 모델을 몇 번, 어떤 차례로 썼는지 남겨요. 사용한 모델, 답 길이 한도, 글의 양을 세는 단위인 토큰 수, 걸린 시간, 실패한 까닭만 남겨요. 이 설정으로는 주고받은 글을 남기지 않아요. {{ s.days }}일 뒤 자동으로 지워요.</small>
          <small v-else data-test="mt-admin-server-off">서버 설정에서 모델 사용 기록을 꺼 두어 여기서는 켤 수 없어요. 운영 담당자에게 켜 달라고 요청해 주세요.</small>
        </div>
        <button v-if="s.server" class="switch" :class="{ on: s.enabled }" role="switch" :aria-checked="s.enabled" aria-label="모델 사용 기록 남기기" data-test="mt-admin-enabled" :disabled="busy" @click="save({ enabled: !s.enabled })"><i /></button>
      </div>
      <div v-if="s.server && (s.enabled || s.body.on)" class="li">
        <div class="main"><b>내 실행에서 주고받은 글 남기기</b>
          <small>내가 시킨 일에서 모델이 받은 글과 답을 함께 남겨요. 이 글은 나만 볼 수 있고, 다른 사람의 글은 관리자도 볼 수 없어요. 메일 · 브라우저 · 회의 · 첨부 파일 · 회사 데이터를 다룰 때는 켜도 주고받은 글을 남기지 않아요. 끄면 남겨 둔 글을 바로 지워요.</small>
          <label v-if="s.body.on" class="day">보관 <input v-model.number="days" class="in num" type="number" min="1" :max="s.body.max" aria-label="주고받은 글 보관 기한(일)" data-test="mt-admin-days" :disabled="busy" @change="saveDays" /> 일</label>
        </div>
        <button class="switch" :class="{ on: s.body.on }" role="switch" :aria-checked="s.body.on" aria-label="내 실행에서 주고받은 글 남기기" data-test="mt-admin-body" :disabled="busy" @click="save({ body: { on: !s.body.on, days: s.body.days } })"><i /></button>
      </div>
      <div class="li end">
        <p v-if="s.droppedToday" class="hint" data-test="mt-admin-dropped">오늘 기록할 수 있는 수를 넘어, 이후에는 실패한 기록만 남겼어요. 성공한 기록 {{ s.droppedToday.toLocaleString() }}개는 남기지 않았어요.</p>
        <p v-if="err" class="ferr" role="alert">{{ err }}</p>
        <button class="pill-btn" data-test="mt-admin-open" @click="open = true">기록 보기</button>
      </div>
    </template>
    <p v-else-if="err" class="ferr wait" role="alert">{{ err }}</p>
  </div>
  <ModelTraceView v-if="open" @close="open = false" />
</template>

<style scoped>
.cap { color: var(--text-secondary); font-size: 14px; margin: 0 0 18px; }
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--hairline); }
.li:last-child { border-bottom: 0; }
.li .main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; word-break: keep-all; overflow-wrap: anywhere; }
.li b { font-weight: 450; font-size: 16px; }
.li small { color: var(--text-secondary); font-size: 14px; line-height: 1.45; }
.day { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 14px; color: var(--text-secondary); }
.in.num { height: 42px; width: 84px; border-radius: 9999px; border: 0; outline: 0; padding: 0 12px; background: var(--cell-bg); font-size: 15px; color: inherit; text-align: right; }
.switch { width: 52px; height: 30px; border-radius: 9999px; background: var(--field-bg); position: relative; transition: background-color .25s; flex: none; border: 0; }
.switch i { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0 0 0 / .25); transition: left .25s var(--spring); }
.switch.on { background: var(--ink); } .switch.on i { left: 25px; }
.end { justify-content: flex-end; flex-wrap: wrap; }
.end p { margin: 0 auto 0 0; }
.hint { color: var(--text-secondary); font-size: 13px; }
.ferr { color: var(--color-error); font-size: 14px; }
.wait { padding: 16px 0; margin: 0; color: var(--text-secondary); }
.pill-btn { height: 44px; padding: 0 20px; border-radius: 9999px; border: 0; background: var(--ink); color: var(--ink-inverse); font-size: 15px; cursor: pointer; }
@media (max-width: 480px) { .list { padding: 4px 16px; } }
</style>
