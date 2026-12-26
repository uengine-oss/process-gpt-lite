<script setup>
// Who has to be satisfied: a role, the one that decides marked 「핵심」, and what they want (server lib/projectGoals.js stakeholder). A name is only what
// the owner writes here — the AI's drafts bring roles alone. The owner adds, changes and takes out; everyone of the project reads.
import { computed, ref } from 'vue'
import Icon from '../Icon.vue'
import { useGoals } from './ctx.js'

const { app, id, s, canEdit, busy, err, run } = useGoals()
const list = computed(() => s.value?.stakeholders || [])
const max = computed(() => s.value?.rules?.maxStakeholders || 8)
const editing = ref(null)        // a stakeholder's id, 'new', or null
const f = ref({})
const open = (h = null) => { err.value = ''; f.value = { role: h?.role || '', name: h?.name || '', wants: h?.wants || '', key: !!h?.key }; editing.value = h?.id || 'new' }
async function send(body) { if (await run('stakeholder', () => app.goalStakeholder(id, editing.value === 'new' ? null : editing.value, body), '저장하지 못했어요')) editing.value = null }
</script>

<template>
  <section v-if="list.length || canEdit" class="sh" data-test="goal-stakeholders">
    <h4><span>만족시켜야 할 사람</span> <small>{{ list.length }}</small></h4>
    <template v-for="h in [...list, ...(editing === 'new' ? [{ id: 'new' }] : [])]" :key="h.id">
      <form v-if="editing === h.id" class="sf" data-test="stakeholder-form" @submit.prevent="send(f)" @keydown.esc.stop.prevent="editing = null">
        <span class="r2"><label class="fl"><span>역할</span><input v-model="f.role" maxlength="60" required data-test="stakeholder-role" /></label><label class="fl"><span>이름 · 선택</span><input v-model="f.name" maxlength="60" autocomplete="off" data-test="stakeholder-name" /></label></span>
        <label class="fl"><span>바라는 것 · 선택</span><input v-model="f.wants" maxlength="200" data-test="stakeholder-wants" /></label>
        <label class="ck"><input v-model="f.key" type="checkbox" data-test="stakeholder-key" /><span>이 분이 결정해요</span></label>
        <div class="acts"><button v-if="h.id !== 'new'" type="button" class="b del press" :disabled="!!busy" data-test="stakeholder-remove" @click="send(null)">지우기</button><span class="sp" />
          <button type="button" class="b press" :disabled="!!busy" @click="editing = null">취소</button><button type="submit" class="b go press" :disabled="!!busy || !f.role.trim()" data-test="stakeholder-save">저장</button></div>
      </form>
      <div v-else class="sr1" data-test="stakeholder"><p><b data-no-i18n>{{ h.role }}</b><span v-if="h.name" class="nm" data-no-i18n>{{ h.name }}</span><em v-if="h.key" data-test="stakeholder-is-key">핵심</em><small v-if="h.wants" data-no-i18n>{{ h.wants }}</small></p>
        <button v-if="canEdit" class="ln" data-test="stakeholder-edit" @click="open(h)"><span>고치기</span><span class="sr" data-no-i18n>{{ h.role }}</span></button></div>
    </template>
    <button v-if="canEdit && editing !== 'new' && list.length < max" class="b press add" data-test="stakeholder-add" @click="open()"><Icon name="plus" :size="13" />사람 더하기</button>
  </section>
</template>

<style scoped>
h4 { margin: 20px 8px 4px; font-size: 14.5px; font-weight: 600; }
h4 small { font-weight: 400; color: var(--g-soft); }
.sr1 { display: flex; align-items: flex-start; gap: 10px; padding: 8px; border-top: 1px solid var(--hairline); font-size: 14px; }
.sr1 p { flex: 1; min-width: 0; margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
.sr1 b { font-weight: 600; }
.sr1 .nm { margin-left: 6px; }
.sr1 em { margin-left: 7px; padding: 1px 8px; border-radius: 9px; font-style: normal; font-size: 12px; font-weight: 600; background: rgba(127, 127, 127, .18); }
.sr1 small { display: block; font-size: 12.5px; color: var(--g-soft); }
.sr1 .ln { flex: none; font-size: 13px; }
.sf { display: flex; flex-direction: column; gap: 9px; margin: 6px 0; padding: 12px; border-radius: 16px; background: var(--field-bg); }
.r2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.ck { display: flex; align-items: center; gap: 8px; min-height: 32px; font-size: 13.5px; }
.add { margin: 6px 8px 0; }
</style>
