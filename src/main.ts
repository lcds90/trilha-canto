import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { vTooltip } from './directives/tooltip'
import { initPwa } from './composables/usePwa'
import { initForceUpdate } from './composables/useForceUpdate'

// Inicializa o PWA o quanto antes para capturar o evento `beforeinstallprompt`
initPwa()
initForceUpdate()

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.directive('tooltip', vTooltip)

app.mount('#app')
