# Contexto 04 — Firebase (Inicialização)

> Crie o arquivo `src/lib/firebase.ts` que inicializa o Firebase App.

## Arquivo: `src/lib/firebase.ts`

## Pré-requisitos
- Pacote `firebase` instalado (^12.19)
- Variáveis de ambiente definidas em `.env` com prefixo `VITE_` (ver contexto 02)
- Tipos de env declarados em `env.d.ts` (ver contexto 02)

## Código Completo

```typescript
import { getFirestore } from 'firebase/firestore'
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'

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

export default firebaseApp

export const db = getFirestore(firebaseApp)
export const auth = getAuth(firebaseApp)
```

## Como é usado
- Importado por `src/lib/ai.ts` para inicializar o serviço de IA
- Importado pelas stores `routine.ts`, `streak.ts` e `auth.ts` para realizar operações no Firestore e autenticação.

## Notas
- `import.meta.env` é a forma do Vite de acessar variáveis de ambiente
- Variáveis com prefixo `VITE_` são expostas ao client-side
- As chaves do Firebase são de configuração pública (não são secrets de API privada)

## Regras do Firestore (`firestore.rules`)
Versionadas no repo (`firebase.json` aponta para elas); publicar pelo console ou `firebase deploy --only firestore:rules`.
- `users/{uid}`: só o dono. `daily_advice/*`: autenticados.
- `ytChannels`: leitura autenticados, escrita só admin (`tiR6YgJ1KfSbbO0aLztcdoLWo3B2`).
- `ytConfig/settings`: leitura autenticados; escrita só admin, `perStage` inteiro 1–10.
- `ytChannelSuggestions`: create pelo próprio usuário com `status: 'pending'`; leitura/moderação só admin.
- `ytVideos`, `ytDaily`, `ytQuota`: caches compartilhados, autenticados.

## App Check (`src/lib/firebase.ts`)
Com o enforcement do App Check ligado para o Firebase AI Logic, chamadas sem token falham com `401 Firebase App Check token is invalid`. O app inicializa o App Check antes de `getAI` quando `RECAPTCHA_SITE_KEY` (ou `VITE_RECAPTCHA_SITE_KEY`) existe (reCAPTCHA Enterprise por padrão; `RECAPTCHA_PROVIDER=v3` para v3). Em dev, `APPCHECK_DEBUG_TOKEN` define o debug token (`true` gera um e imprime no console para cadastrar em App Check › Apps › Gerenciar tokens de depuração).
