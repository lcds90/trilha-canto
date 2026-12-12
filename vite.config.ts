import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'
import pkg from './package.json' with { type: 'json' }
import { RELEASE_NOTES } from './src/data/releaseNotes'

// Versão exibida: semver do package.json. É incrementada a cada commit
// fix/feat na main (ver regra de versionamento no CLAUDE.md).
const appVersion = pkg.version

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
        // notes: novidades da versão publicada, mostradas na tela de atualização
        source: JSON.stringify({
          version: appVersion,
          minVersion: pkg.minAppVersion,
          notes: RELEASE_NOTES.find(n => n.version === appVersion)?.items ?? [],
          // history: quem está várias versões atrás vê tudo o que mudou, não só a última
          history: RELEASE_NOTES.slice(0, 40).map(n => ({ version: n.version, items: n.items })),
        }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // Também expostas ao app, além das VITE_*: YOUTUBE_API_KEY (Importar playlist), GOOGLE_CLIENT_ID (Google Agenda) e
  // RECAPTCHA_* e APPCHECK_DEBUG_TOKEN (App Check; a site key é pública e o debug token só vale em dev)
  envPrefix: ['VITE_', 'YOUTUBE_API_KEY', 'GOOGLE_CLIENT_ID', 'RECAPTCHA_', 'APPCHECK_DEBUG_TOKEN'],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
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
        name: 'Trilha de Aprendizado Musical',
        short_name: 'Trilha Musical',
        description: 'Trilha interativa de aprendizado musical (canto, violão e teoria) com roadmap animado, metrônomo, afinador e dicas de IA.',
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
            // Samples do piano (afinador em tela cheia): baixados no primeiro uso, fora do precache
            urlPattern: ({ url }) => url.pathname.startsWith('/audio/piano/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'piano-samples',
              expiration: { maxEntries: 40 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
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
