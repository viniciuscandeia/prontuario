import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'

// O index.html leva a CSP estrita por <meta>. No `vite dev` o React Refresh injeta um <script> inline
// e o CSS chega por <style> injetado, que essa CSP bloqueia. Por isso a meta sai só no servidor de
// desenvolvimento. `vite build` e `vite preview` servem a CSP intacta.
const semCspNoDev: Plugin = {
  name: 'sem-csp-no-dev',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, ''),
}

export default defineConfig({
  // GitHub Pages serve em /<repo>/; o deploy passa BASE_PATH. Local: raiz.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), semCspNoDev],
  build: { target: 'es2022' },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    css: false,
  },
})
