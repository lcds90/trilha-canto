/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string
  readonly VITE_FIREBASE_AUTH_DOMAIN: string
  readonly VITE_FIREBASE_PROJECT_ID: string
  readonly VITE_FIREBASE_STORAGE_BUCKET: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string
  readonly VITE_FIREBASE_APP_ID: string
  readonly VITE_FIREBASE_MEASUREMENT_ID: string
  /** App Check: chave do site reCAPTCHA (Enterprise por padrão) */
  readonly VITE_RECAPTCHA_SITE_KEY?: string
  /** App Check: mesma chave, sem prefixo VITE_ (preferida na Vercel) */
  readonly RECAPTCHA_SITE_KEY?: string
  /** 'enterprise' (padrão) ou 'v3' */
  readonly RECAPTCHA_PROVIDER?: 'enterprise' | 'v3'
  /** Só em dev: debug token do App Check ('true' gera um novo no console) */
  readonly APPCHECK_DEBUG_TOKEN?: string
  readonly YOUTUBE_API_KEY?: string
  /** OAuth Client ID (Web) do Google Cloud para o Google Agenda */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Versão desta build (package.json "version"), injetada pelo Vite */
declare const __APP_VERSION__: string

// vue-cal exporta o CSS por "vue-cal/style" sem tipos
declare module 'vue-cal/style'
