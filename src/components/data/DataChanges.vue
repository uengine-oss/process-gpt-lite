<script setup>
// 바뀐 기록: 테이블을 누가 왜 어떻게 바꿨는지, 되돌리기, 다른 사람이 제안한 것 정하기
import { ref, onMounted } from 'vue'
import DataKeeping from './DataKeeping.vue'
import { call, when } from './dataApi.js'
defineProps({ admin: Boolean })
const emit = defineEmits(['changed'])
const list = ref(null), err = ref(''), open = ref(null), back = ref(null), values = ref(false), sure = ref(false), busy = ref(false), said = ref(null)
async function load() { try { list.value = await call('/data/changes'); err.value = '' } catch (e) { err.value = e.message } }
onMounted(load)
async function see(c) { open.value = null; try { open.value = await call(`/data/changes/${c.id}`) } catch (e) { err.value = e.message } }
async function decide(yes) { busy.value = true; err.value = ''; try { await call(`/data/changes/${open.value.id}/decide`, { method: 'POST', body: { yes, token: open.value.source ? open.value.source.token : open.value.token } }); open.value = null; await load(); emit('changed') } catch (e) { err.value = e.message; if (['confirm', 'changed'].includes(e.code)) await see(open.value) } finally { busy.value = false } }
async function look(c) { back.value = c; sure.value = false; err.value = ''; try { back.value = { ...c, look: await call(`/data/changes/${c.id}/undo`, { method: 'POST', body: { values: values.value, dry: true } }) } } catch (e) { err.value = e.message; back.value = null } }
async function undo() { busy.value = true; err.value = ''; try { const r = await call(`/data/changes/${back.value.id}/undo`, { method: 'POST', body: { values: values.value, token: back.value.look.token } }); said.value = r; back.value = null; await load(); emit('changed') } catch (e) { err.value = e.message; if (e.code === 'confirm') await look(back.value) } finally { busy.value = false } }
const KIND = { links: '자료가 온 곳', row: '다시 넣음', change: '바꿈', undo: '되돌림', restore: '그때 값으로 되돌림' }, STATE = { asked: '제안', refused: '받지 않음', undone: '되돌렸음' }
</script>
<template>
  <div data-testid="data-changes"><DataKeeping v-if="admin" /><p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <div v-if="said" class="say" role="status"><b>되돌렸어요.</b><ul><li v-for="x in [...said.done, ...said.notes]" :key="x" data-no-i18n>{{ x }}</li></ul><span v-if="said.again">{{ `그동안 끝난 단계 ${said.again}개의 값을 다시 넣고 있어요.` }}</span></div>
    <div v-if="list && !list.length" class="empty"><b>아직 바꾼 것이 없어요</b>테이블을 바꾸거나 값이 오는 곳을 바꾸면 여기에 남고, 30일 안에는 되돌릴 수 있어요.</div>
    <article v-for="c in list || []" :key="c.id" class="card ch" data-testid="data-change" :data-state="c.state"><p class="h"><span class="tag">{{ STATE[c.state] || KIND[c.kind] }}</span> <b v-for="(d, i) in c.done.slice(0, 4)" :key="i" data-no-i18n>{{ d }}</b><span v-if="c.done.length > 4">{{ `외 ${c.done.length - 4}가지` }}</span></p>
      <p class="sub"><span v-if="c.said" data-no-i18n>{{ c.said }} · </span><span data-no-i18n>{{ c.by }}</span><template v-if="c.decided && c.decided !== c.by"> → <span data-no-i18n>{{ c.decided }}</span></template> · <time data-no-i18n>{{ when(c.at) }}</time></p>
      <ul v-if="c.losses.length || c.notes.length" class="nt"><li v-for="l in [...c.losses, ...c.notes]" :key="l" data-no-i18n>{{ l }}</li></ul>
      <div v-if="open?.id === c.id && c.state === 'asked'"><div v-if="open.blocks?.length" class="say bad"><span v-for="b in open.blocks" :key="b" data-no-i18n>{{ b }}</span></div><div v-if="open.losses?.length" class="say warn"><b>사라지는 것이 있어요</b><ul><li v-for="l in open.losses" :key="l.text" data-no-i18n>{{ l.text }}</li></ul></div><template v-if="open.source"><div v-if="open.source.blocks?.length" class="say bad"><span v-for="b in open.source.blocks" :key="b" data-no-i18n>{{ b }}</span></div><template v-else><p class="note" data-testid="data-change-n">{{ open.source.n ? `${open.source.n}건의 값이 달라져요.` : '지금 있는 값은 달라지지 않아요. 앞으로 끝나는 단계부터 새 입력란의 값이 들어와요.' }}</p><ul class="nt"><li v-for="x in open.source.examples || []" :key="x.row" data-no-i18n>{{ x.name }}: {{ x.from ?? '—' }} → {{ x.to ?? '—' }}</li></ul><p v-for="n in open.source.notes || []" :key="n" class="note" data-no-i18n>{{ n }}</p></template></template><div class="row"><button class="b sm main press" :disabled="busy || !!open.blocks?.length || !!open.source?.blocks?.length" data-testid="data-change-yes" @click="decide(true)">받아들여 바꾸기</button><button class="b sm press" :disabled="busy" data-testid="data-change-no" @click="decide(false)">받지 않기</button></div></div>
      <div v-else-if="c.state === 'asked' && c.may" class="row"><button class="b sm press" data-testid="data-change-see" @click="see(c)">살펴보고 정하기</button></div>
      <div v-if="c.undo && back?.id !== c.id" class="row"><button class="b sm press" data-testid="data-undo" @click="values = false; look(c)">되돌리기</button></div>
      <div v-if="back?.id === c.id && back.look" class="bk" data-testid="data-undo-look"><ul><li v-for="d in back.look.done" :key="d" data-no-i18n>{{ d }}</li><li v-for="d in back.look.notes" :key="d" data-no-i18n>{{ d }}</li></ul>
        <label class="ck"><input v-model="values" type="checkbox" @change="look(back)" /><span>그 뒤에 고친 값도 모두 그때 값으로(새로 들어온 행은 그대로 둬요)</span></label>
        <div v-if="back.look.losses.length" class="say warn"><b>사라지는 것이 있어요</b><ul><li v-for="l in back.look.losses" :key="l" data-no-i18n>{{ l }}</li></ul><label class="ck"><input v-model="sure" type="checkbox" /><span>알고 있어요</span></label></div>
        <div class="row"><button class="b sm main press" :disabled="busy || (back.look.losses.length > 0 && !sure)" data-testid="data-undo-go" @click="undo">{{ busy ? '되돌리는 중…' : '되돌리기' }}</button><button class="b sm press" @click="back = null">그만두기</button></div></div></article></div>
</template>
<style scoped>.ch { margin-bottom: 9px; } .h { margin: 0; line-height: 1.55; font-size: 14.5px; } .h b { font-weight: 500; display: block; } .nt, .bk ul { margin: 6px 0; padding-left: 18px; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; } .bk { border-top: 1px solid var(--hairline); margin-top: 10px; padding-top: 8px; }</style>
