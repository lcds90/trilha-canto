# Contexto 20 — Store (Auth)

> Gerencia o estado de autenticação do usuário (Google Auth) e orquestra a sincronização de dados das outras stores ao efetuar login.

## Arquivo: `src/stores/auth.ts`

## Responsabilidades
- Iniciar fluxo de login e logout com `GoogleAuthProvider`.
- Escutar mudanças de estado de autenticação via `onAuthStateChanged`.
- Disparar `syncFromCloud` das stores de `routine` e `streak` assim que o login for confirmado.
- Disponibilizar objeto `user` globalmente (para ser consumido no `PlayerControls.vue` no cabeçalho).

## Dependências
- Pinia (`defineStore`)
- Vue (`ref`)
- Firebase Auth (`signInWithPopup`, `GoogleAuthProvider`, `signOut`, `onAuthStateChanged`, `User`)
- Firebase config (`auth` de `@/lib/firebase`)
- `useRoutineStore`, `useStreakStore`

## Integração no App
O cabeçalho do `PlayerControls` utiliza `authStore.user` para exibir foto, email e saudação, e exibe as opções de Sair ou Logar com Google dependendo do estado.

## Portão de login (`App.vue` + `LoginScreen.vue`)
- `App.vue` só monta o app com `authStore.user`. Enquanto `loading` está ligado, aparece um splash vazio, para não piscar o login; sem usuário, aparece `src/components/LoginScreen.vue`.
- `LoginScreen` mostra o `AppLogo` animado (toca ao abrir e no hover), as 5 seções como trilha e o botão "Entrar com Google".
- Estado extra no store: `signingIn` (botão em "Abrindo o Google…") e `error` (mensagem em PT-BR; fechar o popup não é erro).

## Mock em E2E
- `e2e/fixtures.ts` injeta `window.__E2E_USER__` via `addInitScript`; o store usa esse usuário sem Firebase nem sync.
- Só é lido no dev ou em build com `VITE_E2E=true` (o CI usa `npm run preview`, então o build do CI precisa dessa variável).

## Estados de carregamento (`loading` / `hydrating` / `ready`)
- `loading`: o Firebase ainda não resolveu a sessão.
- `hydrating`: há sessão; aguardando `routine.syncFromCloud()` e `streak.syncFromCloud()` (teto de 4s para não travar offline).
- `ready` (computed): `App.vue` mostra `AppSplash.vue` (logo animado + "Abrindo sua trilha…") até ficar `true`, evitando o flash de login/dados locais no F5.
- `AppHeader.vue`: o avatar mostra a inicial pulsando até a foto do Google carregar, depois faz fade-in; se a foto falhar, fica a inicial.
