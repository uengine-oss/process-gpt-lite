<script setup>
// The chat's card of 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」 (server lib/folders/skillOffer.js — kind 'skill_offer'): put in the
// chat of whoever put a new SKILL.md in a plain shared folder. While it asks, the same choices as the folder screen's band
// (folders/SkillOfferPanel.vue); once answered — there or on the folder screen — what came of it.
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import SkillOfferPanel from './folders/SkillOfferPanel.vue'

const props = defineProps({ msg: { type: Object, required: true } })
const router = useRouter()
const c = computed(() => props.msg.content || {})
</script>

<template>
  <div class="soc" data-test="skill-offer-card" :data-state="c.state" :data-folder="c.folder">
    <small class="from">공유 폴더 <b data-no-i18n>{{ c.name }}</b></small>
    <SkillOfferPanel v-if="c.state === 'ask'" :slug="c.folder" place="card" />
    <template v-else>
      <b class="q">스킬이 포함된 폴더였어요</b>
      <p v-if="c.state === 'done'">{{ c.registered?.length ? `스킬로 등록했어요 — ${c.registered.join(', ')}` : '스킬로 등록했어요' }}</p>
      <p v-else-if="c.state === 'handed'" data-test="skill-offer-card-handed">다른 사람에게 넘겼어요 — 이 폴더에 새로 올린 <b data-no-i18n>{{ c.to || '다른 사람' }}</b> 님에게 물었어요</p>
      <p v-else-if="c.state === 'gone'">물어보던 SKILL.md 가 폴더에서 빠졌어요</p>
      <p v-else-if="c.state === 'never'">이 폴더는 등록할지 다시 묻지 않아요 — 폴더의 ⋯ › 「스킬로 등록」으로 언제든 등록할 수 있어요</p>
      <p v-else>나중에 — 폴더의 ⋯ › 「스킬로 등록」으로 언제든 등록할 수 있어요</p>
    </template>
    <button class="link" data-test="skill-offer-card-open" @click="router.push(`/folders/${c.folder}`)">폴더 열기 →</button>
  </div>
</template>

<style scoped>
.soc { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; border-radius: 18px; background: var(--cell-bg); border: 1px solid rgba(42 120 214 / .35); }
.from { font-size: 12px; color: var(--text-tertiary); }
.from b { font-weight: 600; color: var(--text-secondary); }
.q { font-size: 15px; font-weight: 600; }
p { margin: 0; font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); }
.link { align-self: flex-start; font-size: 13px; color: var(--color-info); }
</style>
