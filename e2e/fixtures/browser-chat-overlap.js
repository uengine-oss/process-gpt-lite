import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { useApp } from '/src/stores/app.js'
import ChatColumn from '/src/components/ChatColumn.vue'
import ConversationBar from '/src/components/ConversationBar.vue'
import HandoffView from '/src/components/HandoffView.vue'
import '/src/styles/base.css'
document.body.style.background = '#23283b'
const app = createApp({ render: () => [h(ChatColumn, null, { header: () => h(ConversationBar, { project: store.projectOpen ? store.active : null }) }), h(HandoffView)] })
app.use(createPinia()).use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: ChatColumn }] }))
const store = window.store = useApp()
const image = document.createElement('canvas')
image.width = 640
image.height = 400
const ctx = image.getContext('2d')
ctx.fillStyle = '#fff'
ctx.fillRect(0, 0, 640, 400)
ctx.fillStyle = '#243656'
ctx.font = '22px sans-serif'
for (let i = 1; i <= 3; i++) ctx.fillText('연수 자료 ' + i + '.pdf', 48, 84 * i)
const shot = image.toDataURL('image/jpeg').split(',')[1]
const task = { title: '연수 자료 정리', state: 'running', shot, steps: [], byAgent: true, sites: ['files.example.org', 'school.example.org'],
  steered: { by: 'agent', text: '연수 자료 세 건을 파일 이름 그대로 강의 자료 폴더에 올려 주세요. '.repeat(4) } }
const line = (id, kind, content) => ({ id, kind, content, thread_id: 'project', role: 'agent', created_at: new Date().toISOString() })
const rows = (from) => Array.from({ length: 12 }, (_, i) => line(from + i, 'text', { text: '자료를 확인했습니다. 세 개의 문서를 순서대로 정리하고 있습니다.' }))
store.$patch({ mode: 'project', projects: [{ id: 'project', kind: 'project' }], activeId: 'project',
  messages: { project: [...rows('before'), line('old', 'task', { ...task }), line('live', 'task', task), ...rows('after')] } })
app.mount('#app')
