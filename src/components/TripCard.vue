<script setup>
// 출장 준비 on Home (server lib/agenda/trip.js · routes/agenda.js, spec openspec/specs/agenda-reminders 「출장 준비」): a plan of mine that looks
// like it takes me away overnight or far — 「출장 준비 — 12월 18일 (금) 대전 가람연수원 특강」 · 「숙소 · 교통 예약이 필요해 보여요」 — with
// 「숙소 알아봐 줘」 (a look that only reads public pages — one browser task of the server's own, with nothing of mine; its result opens in
// its own conversation), 「이미 했어요」 and 「필요 없어요」 (the card goes and its reminders stop). When the model did not know where I usually
// am, the card says it is a guess. A look that never ended (the server started again meanwhile) comes as failed (run.stale), so it can be
// asked again.
// 2026-12-04 사용자 요청(요지): 강의 출장처럼 다른 지역에 가는 약속이면 숙소 같은 예약을 미리 하라고 알려 달라.
// 2026-12-17 「이게 이 출장에만 특화되면 안되고 일반화 되어서 적용되어야함」: a project milestone's card is its preparation, whatever the
// milestone is — 「납품 준비 — 출하 서류 · 운송 예약」, 「발표 준비」, 「출장 준비 — 숙소 · 교통편」 (server lib/agenda/prep.js — the model reads what it
// is). Its name (t.topic), its things (t.line) and the look's button (t.askLabel — none when nothing of it is looked up on the web) come
// from the server; a trip read from a mail or a room keeps 「출장 준비」 · 「숙소 알아봐 줘」.
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import PlaceButton from './PlaceButton.vue'
import { useApp } from '../stores/app.js'
import { useTeam } from '../stores/team.js'
import { openRun } from '../mailFollow.js'
import { narrow } from '../viewport.js'

const props = defineProps({ t: { type: Object, required: true } })
const app = useApp()
const team = useTeam()
const router = useRouter()
const busy = ref('')
const err = ref('')
const el = ref(null)
const flash = ref(false)

const badge = computed(() => props.t.badge || { d: '', w: '' })
const run = computed(() => props.t.run || null)
// the look's button as the server words it (「숙소 알아봐 줘」 · 「운송 예약 알아봐 줘」); '' — nothing to look up: no button
const askLabel = computed(() => props.t.askLabel ?? (props.t.lodging ? '숙소 알아봐 줘' : '교통편 알아봐 줘'))

async function press(kind) {
  busy.value = kind
  err.value = ''
  try { await app.answerTrip(props.t, kind) } catch (e) { err.value = e.message || '처리하지 못했어요' } finally { busy.value = '' }
}
function openResult() { if (run.value?.conv) openRun(app, router, run.value, { phone: narrow.value }) }
async function openSource() {
  const s = props.t.source || {}
  if (s.kind === 'project') return router.push(s.url)
  if (s.kind === 'room' && s.roomId) return team.openMessenger(s.roomId, s.messageId || undefined)
  if (s.kind === 'mail') { try { await app.openMailCard({ actionId: s.actionId, mailId: s.mailId }, 'home') } catch (e) { err.value = e.message || '메일을 열지 못했어요' } }
}
// a 출장 준비 notice opened (NotificationCard · MainView): this card comes into view for a moment
watch(() => app.tripFocus, async (id) => {
  if (id !== props.t.id) return
  await nextTick()
  el.value?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  flash.value = true
  setTimeout(() => { flash.value = false; if (app.tripFocus === props.t.id) app.tripFocus = null }, 1600)
}, { immediate: true })
</script>

<template>
  <section ref="el" class="trip glass" :class="{ flash }" data-test="trip-card" :data-id="t.id" :data-state="t.state">
    <header class="head">
      <span class="ic" aria-hidden="true"><Icon :name="t.items ? 'check' : 'trip'" :size="15" /></span>
      <b data-no-i18n data-test="trip-topic">{{ t.topic || '출장 준비' }}</b>
      <i v-if="t.changed" class="tag" data-test="trip-changed">바뀜</i>
    </header>
    <div class="body">
      <div class="day" aria-hidden="true" data-no-i18n><b>{{ badge.d }}</b><small>{{ badge.w }}</small></div>
      <div class="main">
        <p class="what" data-no-i18n data-test="trip-head">{{ t.head }}</p>
        <p class="need" data-no-i18n data-test="trip-line">{{ t.line }}</p>
        <p v-if="t.changed" class="sub">{{ t.items ? '일정이 바뀌었어요 — 준비한 것도 확인해 보세요.' : '약속이 바뀌었어요 — 예약도 확인해 보세요.' }}</p>
        <p v-if="t.guess" class="sub guess" data-no-i18n data-test="trip-guess">{{ t.guess }}</p>
        <p class="sub" data-no-i18n>{{ t.when }}</p>
        <button class="src press" :title="t.source?.kind === 'project' ? '프로젝트 열기' : t.source?.kind === 'room' ? '약속을 정한 메시지를 열어요' : '약속 메일을 열어요'" data-test="trip-source" @click="openSource">
          <Icon :name="t.source?.kind === 'project' ? 'calendar' : t.source?.kind === 'room' ? 'team' : 'mail'" :size="13" />
          <span class="lbl">{{ t.source?.kind === 'project' ? '프로젝트 마일스톤' : t.source?.kind === 'room' ? '약속을 정한 대화' : '약속 메일' }}</span>
          <Icon name="chevron" :size="12" />
        </button>
        <!-- 길 안내 to the trip's place (PlaceButton — server lib/agenda/place.js) -->
        <PlaceButton :plan="t" />
        <!-- the look: 「알아보는 중…」, then where the result is -->
        <p v-if="run" class="run" :class="run.status" role="status" data-test="trip-run" :data-status="run.status">
          <template v-if="run.status === 'running'"><span class="shimmer-text">알아보는 중…</span></template>
          <button v-else-if="run.status === 'done'" class="link press" data-test="trip-result" @click="openResult">알아본 결과 · 열기</button>
          <!-- (its budget of actions ran out before it had a result: said as such, and 「다시 알아봐 줘」 starts it again) -->
          <template v-else-if="run.limit">알아보다가 멈췄어요</template>
          <template v-else>알아보지 못했어요</template>
        </p>
        <div class="btns">
          <button v-if="askLabel && (!run || run.status === 'failed')" class="b main press" :disabled="!!busy" data-test="trip-ask" @click="press('ask')">
            <template v-if="busy === 'ask'">맡기는 중…</template><template v-else-if="run?.status === 'failed'">다시 알아봐 줘</template><span v-else data-no-i18n>{{ askLabel }}</span>
          </button>
          <button class="b press" :disabled="!!busy" data-test="trip-done" @click="press('done')">이미 했어요</button>
          <button class="b ghost press" :disabled="!!busy" title="이 일정의 준비는 더 알리지 않아요" data-test="trip-skip" @click="press('skip')">필요 없어요</button>
        </div>
        <small v-if="err" class="err" role="status">{{ err }}</small>
      </div>
    </div>
  </section>
</template>

<style scoped>
.trip { border-radius: 24px; padding: 14px 16px 12px 18px; color: var(--text-primary); min-width: 0; max-width: 100%; overflow: hidden; transition: box-shadow .3s; }
.trip.flash { box-shadow: 0 0 0 3px rgba(194, 87, 12, .5); }
.head { display: flex; align-items: center; gap: 8px; }
.head b { font-weight: 500; font-size: 15.5px; }
.ic { flex: none; width: 24px; height: 24px; border-radius: 9999px; display: grid; place-items: center; background: #c2570c; color: #fff; }
.tag { font-style: normal; font-size: 11.5px; font-weight: 500; padding: 1px 7px; border-radius: 8px; background: var(--color-attention); color: #fff; }
.body { display: flex; gap: 12px; margin-top: 10px; min-width: 0; }
.day { flex: none; width: 46px; height: 50px; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: rgba(194, 87, 12, .1); color: #9a4409; }
.day b { font-size: 15px; font-weight: 600; line-height: 1.2; }
.day small { font-size: 12px; line-height: 1.3; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.what { margin: 0; font-size: 15.5px; font-weight: 500; line-height: 1.4; word-break: keep-all; overflow-wrap: anywhere; }
.need { margin: 0; font-size: 14px; line-height: 1.5; color: var(--text-primary); word-break: keep-all; overflow-wrap: anywhere; }
.sub { margin: 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); overflow-wrap: anywhere; }
.src { align-self: flex-start; max-width: 100%; display: inline-flex; align-items: center; gap: 5px; margin-top: 2px; padding: 3px 10px 3px 8px; border-radius: 12px;
  background: rgba(0, 0, 0, .05); color: var(--text-secondary); font-size: 12.5px; min-width: 0; }
.src .lbl { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.run { margin: 4px 0 0; font-size: 13px; color: var(--text-secondary); }
.run.failed { color: var(--color-error); }
.link { padding: 0; background: none; color: #1a56c4; font-size: 13px; text-decoration: underline; text-underline-offset: 2px; }
.btns { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
/* (one line per pill: at 390px 「숙소 알아봐 줘」 wrapped inside its 32px and the second line fell out of the card) */
.b { flex: none; white-space: nowrap; height: 32px; line-height: 32px; padding: 0 14px; border-radius: 16px; font-size: 13.5px; background: rgba(0, 0, 0, .06); color: var(--text-primary); }
.b.main { background: #c2570c; color: #fff; }
.b.ghost { background: transparent; color: var(--text-secondary); padding: 0 8px; }
.b:disabled { opacity: .55; }
.err { color: var(--color-error); font-size: 12.5px; overflow-wrap: anywhere; }
/* (Lite always says its theme on <html data-theme> — stores/sky.js) */
:root[data-theme="dark"] .day { background: rgba(251, 146, 60, .16); color: #fdba74; }
:root[data-theme="dark"] .src, :root[data-theme="dark"] .b:not(.ghost):not(.main) { background: rgba(255, 255, 255, .1); }
:root[data-theme="dark"] .link { color: #a1d0ff; }
</style>
