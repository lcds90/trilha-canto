import { initializeFirestore } from 'firebase/firestore'
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'firebase/app-check'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

const firebaseApp = initializeApp(firebaseConfig)

/**
 * App Check: o Firebase AI Logic (Gemini) com enforcement ligado recusa chamadas sem token
 * ("Firebase App Check token is invalid", 401). Precisa subir ANTES de `getAI`.
 * - Produção: `RECAPTCHA_SITE_KEY` (ou `VITE_RECAPTCHA_SITE_KEY`), chave do reCAPTCHA Enterprise (padrão) ou v3 (`RECAPTCHA_PROVIDER=v3`).
 * - Dev/localhost: debug token (`APPCHECK_DEBUG_TOKEN`, cadastrado no console);
 *   com `true`, o SDK gera um e imprime no console para você cadastrar.
 */
const env = import.meta.env
const siteKey = env.RECAPTCHA_SITE_KEY || env.VITE_RECAPTCHA_SITE_KEY
const providerName = env.RECAPTCHA_PROVIDER || env.VITE_RECAPTCHA_PROVIDER
const debugRaw: string | undefined = env.APPCHECK_DEBUG_TOKEN || env.VITE_APPCHECK_DEBUG_TOKEN

/** Debug token estável por navegador (dev): 'true' gera um UUID e o guarda no localStorage. */
function devDebugToken(raw: string): string {
  if (raw !== 'true') return raw
  const KEY = 'appcheck-debug-token'
  let t = localStorage.getItem(KEY)
  if (!t) {
    t = crypto.randomUUID()
    localStorage.setItem(KEY, t)
  }
  return t
}

if (typeof window !== 'undefined') {
  if (!siteKey) {
    if (import.meta.env.DEV) console.warn('[App Check] desativado: defina RECAPTCHA_SITE_KEY no .env e reinicie o npm run dev.')
  } else {
    const debug = debugRaw
    if (import.meta.env.DEV && debug) {
      const token = devDebugToken(debug)
      ;(self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = token
      console.warn(
        `[App Check] modo debug. Cadastre este token no Firebase Console › App Check › Apps › ⋮ › Gerenciar tokens de depuração:\n\n${token}\n\nDepois, troque APPCHECK_DEBUG_TOKEN=true por esse valor no .env.`,
      )
    }
    const provider = providerName === 'v3' ? new ReCaptchaV3Provider(siteKey) : new ReCaptchaEnterpriseProvider(siteKey)
    const appCheck = initializeAppCheck(firebaseApp, { provider, isTokenAutoRefreshEnabled: true })
    // Diagnóstico em dev: troca o token agora e mostra o erro exato (ex.: debug token não cadastrado)
    if (import.meta.env.DEV) {
      getToken(appCheck, true)
        .then(r => console.info(`[App Check] token OK (${r.token.length} chars). appId=${firebaseConfig.appId}`))
        .catch(e => console.error('[App Check] falha ao obter token:', e?.code, e?.message, `appId=${firebaseConfig.appId}`))
    }
    if (import.meta.env.DEV) console.info(`[App Check] ativo (${providerName === 'v3' ? 'reCAPTCHA v3' : 'reCAPTCHA Enterprise'}).`)
  }
}

export default firebaseApp

export const db = initializeFirestore(firebaseApp, { ignoreUndefinedProperties: true })
export const auth = getAuth(firebaseApp)
