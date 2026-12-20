import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ChatColumn from '../../src/components/ChatColumn.vue'
import { useApp } from '../../src/stores/app.js'
import '../../src/styles/base.css'

const UI = { setup() {
  const app = useApp()
  app.mainThread = { id: 'chat', kind: 'chat' }
  app.activeId = 'chat'
  app.me = { user: { id: 'owner', name: '김하늘' } }
  app.messages.chat = JSON.parse(sessionStorage.getItem('rows') || '[]')
  window.messageEvent = m => {
    app.onEvent('message', m)
    sessionStorage.setItem('rows', JSON.stringify(app.messages.chat))
  }
  return () => h(ChatColumn, { placeholder: '내 PC에 이어서 말하기' })
} }
createApp(UI).use(createPinia()).use(createRouter({
  history: createMemoryHistory(), routes: [{ path: '/', component: UI }],
})).mount('#app')
