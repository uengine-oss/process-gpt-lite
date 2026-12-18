import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import TaskCard from '../../src/components/TaskCard.vue'
import { useApp } from '../../src/stores/app.js'
import '../../src/styles/base.css'

createApp({ setup() {
  const app = useApp()
  app.activeId = 'chat'
  app.messages.chat = []
  window.messageEvent = m => app.onEvent('message', m)
  return () => app.messages.chat[0] ? h(TaskCard, { msg: app.messages.chat[0] }) : null
} }).use(createPinia()).mount('#app')
