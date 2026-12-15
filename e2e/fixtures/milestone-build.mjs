import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
await build({configFile:false,envDir:false,publicDir:false,plugins:[vue()],build:{
  outDir:process.env.HOME+'/screen',emptyOutDir:false,rollupOptions:{input:'e2e/fixtures/milestone-trip.html'}
}})
