import { defineConfig } from 'vite'

const worker = 'http://127.0.0.1:8787'
export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: worker,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (outgoing, incoming) => {
            if (incoming.headers.origin === 'http://' + incoming.headers.host) {
              outgoing.setHeader('Origin', worker)
            }
          })
        },
      },
    },
  },
})
