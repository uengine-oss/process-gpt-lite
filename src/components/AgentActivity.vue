<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'
import AgentActivityList from './AgentActivityList.vue'

// What an agent did on one step, in a window of its own (the instance page): the list is AgentActivityList.vue
defineProps({ step: Object })
defineEmits(['close'])
const counts = ref({ all: 0, shell: 0 })
</script>

<template>
  <Teleport to="body">
    <div class="veil" @click.self="$emit('close')">
      <div class="sheet blur-in" role="dialog" :aria-label="`${step.name} 동작`">
        <header>
          <div>
            <span class="badge">에이전트 동작 · {{ step.orchestration || step.role }}</span>
            <h2>{{ step.name }}</h2>
            <small>도구 호출 {{ counts.all }}회 · 셸 명령 {{ counts.shell }}회<span v-if="step.state === 'active'" class="live"> · 실행 중</span></small>
          </div>
          <button class="wroom press" @click="$router.push(`/workroom/todo/${step.todoId}`)">작업실 열기</button>
          <button class="x press" aria-label="닫기" @click="$emit('close')"><Icon name="close" :size="18" /></button>
        </header>
        <AgentActivityList :todo-id="step.todoId" :running="step.state === 'active'" @counts="counts = $event" />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .3); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(900px, 100%); max-height: min(88vh, 900px); border-radius: 24px; background: #0d1117; color: #e6edf3; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0, 0, 0, .45); overflow: hidden; }
header { display: flex; justify-content: space-between; gap: 12px; padding: 18px 20px 12px; border-bottom: 1px solid #21262d; }
.badge { font-size: 12px; color: #8b949e; }
h2 { margin: 2px 0 2px; font-size: 20px; font-weight: 500; }
header small { color: #8b949e; font-size: 12.5px; }
.live { color: #3fb950; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: #21262d; color: #e6edf3; flex: none; }
@media (max-width: 760px) { .veil { place-items: end stretch; padding: 0; } .sheet { border-radius: 24px 24px 0 0; } }
.wroom { margin-left: auto; margin-right: 8px; height: 32px; padding: 0 14px; border-radius: 16px; background: #f5a524; color: #1d1d1b; font-size: 13px; font-weight: 600; }
</style>
