import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: true,   // listen on all addresses so browser can connect
    port: 5173,
    strictPort: false,
  },
})
