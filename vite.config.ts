import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'
import { execSync } from 'node:child_process'
import pkg from './package.json' with { type: 'json' }

// Versão exibida: semver do package.json + identificador do build (hash do git,
// ou data/hora se não houver git). Cada deploy mostra uma versão diferente na
// tela de atualização, mesmo sem aumentar o "version" manualmente.
function buildId(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return new Date().toISOString().slice(0, 16).replace(/\D/g, '')
  }
}
const appVersion = `${pkg.version}+${buildId()}`

// Atualização obrigatória: a build publica /version.json com a versão mínima
// aceita (package.json "minAppVersion"). Um app instalado abaixo dela é
// bloqueado pela tela de atualização. Fora do precache do SW (json não entra
// no globPatterns), então sempre vem da rede.
function appVersionManifest(): Plugin {
  return {
    name: 'trilha-app-version',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: appVersion, minVersion: pkg.minAppVersion }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [
    vue(),
    appVersionManifest(),
    vueDevTools(),
    // PWA: torna o app instalável no celular e no desktop (manifest + service worker)
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // registro manual em src/composables/usePwa.ts
      includeAssets: ['favicon.ico', 'icon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: '/',
        name: 'Trilha de Prática de Canto',
        short_name: 'Trilha Canto',
        description: 'Rotina interativa de prática vocal com roadmap animado, metrônomo e dicas de IA.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'any',
        background_color: '#080816',
        theme_color: '#080816',
        categories: ['music', 'education', 'lifestyle'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        // Não intercepta rotas internas do Firebase Auth (popup/redirect)
        navigateFallbackDenylist: [/^\/__\//],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'i.ytimg.com' || url.hostname.endsWith('googleusercontent.com'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'remote-images',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
