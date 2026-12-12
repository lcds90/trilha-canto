# v5.1.0 — Ícones do dia (logo que acompanha o Foco) — Design

Origem: brainstorming + grilling de 2026-12-11 (Q1–Q13 e rodada de sobreposição). Depende da v5.0.0 (`docs/superpowers/specs/2026-12-11-v5-agenda-foco-diario-design.md`), em especial do Foco (Task 10) e do `useSessionTracker`.

## Por quê

O logo hoje é sempre o microfone. Com quatro instrumentos e a Agenda, o app pode dizer de relance **o que é agora**: abrir o app e ver o violão no cabeçalho já lembra que este é o horário do violão. Isso reforça o princípio "consistência acima de intensidade" do PRODUCT.md. A ideia veio da troca de ícone do Duolingo.

## Limite da plataforma (decidido)

O app é um PWA. O **ícone da tela inicial não muda** (o iOS nunca atualiza, e o Android/Chrome só atualiza de vez em quando e pedindo confirmação). Trocar esse ícone exigiria empacotar o app como nativo (Capacitor etc.), o que fica **fora do escopo**. O que muda é o logo dentro do app e o ícone da aba do navegador.

## Objetivos

- 6 ícones numa família só: **🎶 base** (duas notas ligadas), **Canto** (microfone, o desenho atual), **Violão**, **Teoria** (clave de sol), **Piano** (teclas) e **Agenda** (calendário).
- O logo do cabeçalho e o ícone da aba do navegador mostram o instrumento do momento.
- Quando dois horários se sobrepõem, os dois ícones aparecem juntos, em profundidade, e trocam de lugar conforme o próximo se aproxima.

## Não objetivos / anti-objetivos

- Não mudar o ícone instalado na tela inicial nem empacotar como app nativo.
- Não criar uma paleta por instrumento: a forma diz o instrumento, e a cor continua dizendo o estado.
- Não usar emoji como ícone (DESIGN.md: ícones sempre em SVG). O "🎶" é o **nome** do ícone base, não um caractere renderizado.
- Falha mesmo funcionando: o logo trocar sem explicação, piscar a cada tick ou competir com a etapa ativa pelo amarelo.

## Abordagens consideradas

1. **Fonte única dos desenhos em TS + favicon gerado em tempo de execução** (escolhida). Um módulo guarda os 6 desenhos (versão cheia 512 e versão de traço 24). O `AppLogo` recebe qual ícone mostrar, e o favicon vira um `data:image/svg+xml` montado a partir do mesmo desenho. Assim não há duplicação.
2. **Arquivos SVG estáticos em `public/` para o favicon** + componentes Vue para o logo. Descartada porque cada desenho existiria duas vezes e os dois se desencontrariam com o tempo.
3. **App nativo com ícone alternativo** (como o Duolingo). Descartada por estar fora do escopo, como explicado acima.

## Família de ícones

| Ícone | Versão cheia (logo, 512) | Traço (botões, 24) |
|---|---|---|
| 🎶 base | duas colcheias ligadas sobre a trilha | duas notas ligadas (o desenho que hoje é da Teoria) |
| Canto | microfone atual | microfone atual |
| Violão | corpo + braço + boca | traço atual de `instrumentIcons.ts` |
| Teoria | clave de sol | **novo**: clave de sol (substitui as duas notas) |
| Piano | teclas brancas e pretas | traço atual |
| Agenda | calendário com argolas | redesenho do traço da aba para ficar da mesma família |

- **Versão cheia:** mesma moldura de hoje (fundo noturno em gradiente radial, estrelas, trilha da base até a etapa). Só muda a figura central.
- **Traço:** `currentColor`, `stroke-width 2`, pontas redondas, como `instrumentIcons.ts` já faz.
- O desenho grande é a versão preenchida do traço, para o violão do cabeçalho ser reconhecível como o mesmo violão do seletor.
- Os ícones de traço continuam em `src/lib/instrumentIcons.ts` (o `teoria` muda para a clave). A Agenda e o 🎶 entram no mesmo módulo, ou num irmão.

## Cor (DESIGN.md: One Light Rule)

- A figura da frente usa **Trail Yellow, o token atual `#FACC15`**, porque no logo ela significa "agora". O `#ffe500` antigo do logo e do `public/icon.svg` sai.
- Etapa concluída: a figura da frente fica **verde** (`--ok`), como hoje.
- O ícone **de trás** (sobreposição) fica neutro e apagado (cor de texto secundário), nunca amarelo.
- O calendário grande da Agenda (cartão "Conectar Google Agenda" e estado vazio) usa a cor de texto, porque é ilustração e não "agora".
- O favicon fica sempre amarelo, sem o verde de concluído, para continuar legível em 16px.

## Qual ícone aparece (regra)

Função pura, testável: entra a sessão ativa, os eventos da agenda "Trilha Musical" (do cache), as trilhas e `now`. Sai `{ front, back | null, progress, label }`.

1. Há sessão em andamento (horário agendado ou treino extra) → **front** = instrumento da trilha da sessão.
2. Sem sessão → instrumento do **próximo horário de hoje**.
3. Nada disso, ou num "Treino sem trilha" antes de escolher a trilha, ou sem login / sem agenda e sem treino extra → **🎶**.

Splash, login e tela de atualização mostram sempre o 🎶, porque aparecem antes de a agenda e as trilhas carregarem.

## Ícone base = ícone instalado (representação universal)

O 🎶 é **a** marca do app. O desenho que aparece ao instalar (manifest, tela inicial, apple-touch) e o 🎶 dentro do app são **o mesmo desenho, idêntico**. Não pode haver uma variante "para instalar" e outra "para o app".

- **Uma fonte só:** a arte 512 do 🎶 no módulo de desenhos gera o `public/icon.svg`, e dele saem os PNGs (`pwa-64/192/512`, `maskable-icon-512x512`, `apple-touch-icon-180x180`, `favicon.ico`). Se a arte mudar, tudo é gerado de novo a partir dela. Nada é editado à mão.
- **Onde o mesmo desenho aparece:** no `AppLogo` em estado 🎶 (cabeçalho sem sessão, splash, login, tela de atualização) e no favicon padrão.
- **Animação:** o logo dentro do app pode animar (gesto das notas subindo, troca), mas em repouso precisa ser idêntico ao ícone instalado.
- **Maskable:** a figura do 🎶 fica dentro da zona segura (círculo central de 80%), para o Android poder recortar o ícone em círculo ou squircle sem cortar as notas. A mesma composição vale para o logo dentro do app, para continuar idêntica.
- **Ícones de instrumento:** usam a mesma moldura (fundo, estrelas, trilha) e trocam só a figura central. Assim o violão do cabeçalho parece "o ícone do app, versão violão".

## Sobreposição de horários

Exemplo: Violão 18:00–19:00 e Piano 18:45–19:45.

- **Só vale quando há sobreposição de verdade**, isto é, quando o horário atual ainda vai estar rodando quando o próximo começar. Sem sobreposição, a troca acontece no fim da sessão com a animação curta normal.
- **Janela:** de 10 min antes do início do próximo (18:35, junto com o lembrete do Google) até o início dele (18:45).
  - `progress = clamp((now − (next.start − 10 min)) / 10 min, 0, 1)`.
- **Antes da janela** (18:00–18:35): só o Violão.
- **Durante a janela:**
  - o Piano entra por trás com fade-in e vai avançando para a frente;
  - o Violão recua (escala menor, deslocado, opacidade caindo, cor indo para o neutro);
  - em `progress = 0.5` eles trocam a ordem de profundidade.
- **18:45–19:00:** Piano na frente, Violão atrás e apagado.
- **19:00:** o Violão acaba e sai com fade-out. Fica só o Piano.
- **No máximo dois ícones.** Se três horários se cruzarem, aparecem o atual e o que chega antes.
- **Composição em 32px** (escolha minha): o de trás em ~78% de escala, deslocado para cima/direita e meio escondido atrás do da frente. O da frente fica inteiro. **O favicon mostra só o da frente.**

### Animação (GSAP)

- Uma timeline **pausada**, cujo `progress` é guiado pelo relógio (não pelo tempo de animação). A cada tick do relógio do `useSessionTracker` (30 s), um `gsap.to(tl, { progress })` suaviza o salto, para a troca não andar em degraus.
- Ao abrir o app no meio da janela, o logo já nasce no `progress` certo, sem tocar a animação do zero.
- Troca simples (sem sobreposição: sessão começa ou termina): o antigo encolhe e some e o novo entra, em ~400 ms com a curva `cubic-bezier(0.16,1,0.3,1)` do logo atual.
- `prefers-reduced-motion`: sem escala nem deslocamento, só opacidade e cor.
- **Gesto de "tocar" por ícone** (hover no cabeçalho, splash), no lugar do balanço único de hoje:
  - microfone: balança e emite ondas (o de hoje);
  - violão: corda vibra;
  - piano: tecla afunda;
  - clave: desenha o traço;
  - 🎶: notas sobem;
  - calendário: folha vira.

## Texto e acessibilidade

O logo do cabeçalho deixa de ser só decorativo. Ele ganha tooltip (desktop) e `aria-label`:

- Sessão: "Agora: Violão".
- Próximo de hoje: "Hoje às 19h: Piano".
- Sobreposição: "Agora: Violão · 18:45: Piano".
- 🎶: sem rótulo de estado (mantém `aria-hidden` / nome do app).

O favicon muda o `<link rel="icon">` só quando o `front` muda, não a cada tick.

## Onde muda

| Lugar | Comportamento |
|---|---|
| Logo do `AppHeader` | segue a regra, com sobreposição e rótulo |
| Favicon (aba do navegador) | segue só o `front` |
| `AppSplash`, `LoginScreen`, `ForceUpdateScreen` | sempre 🎶 |
| Manifest / `icon.svg` / PNGs / apple-touch / `favicon.ico` | 🎶 fixo, gerado da mesma arte do logo base (idêntico) |
| Seletor de instrumento, header, importação de playlist | traço do instrumento (Teoria vira clave) |
| Aba Agenda (`AppTabs`) | calendário redesenhado na família |
| Agenda: cartão "Conectar" e estado vazio | calendário cheio em cor de texto |

## Restrições

- UI nativa (SVG/CSS), sem bibliotecas de ícones. GSAP já está no projeto.
- Mobile first (memória do projeto): o logo do cabeçalho mobile é o mesmo componente. A composição dupla tem que funcionar em 32px.
- Cada `AppLogo` precisa de ids únicos (já usa `useId`).
- O relógio vem do `useSessionTracker` (v5 Task 10). Não criar um segundo `setInterval`.
- Os PNGs do manifest são sempre gerados a partir do `icon.svg`, que por sua vez sai da arte do 🎶 no módulo de desenhos. Um script do projeto (por exemplo `npm run icons`, com `@vite-pwa/assets-generator` ou o processo já usado; o builder confere qual) faz as duas etapas. Um teste unitário garante que o `public/icon.svg` bate com a arte do 🎶 do módulo, para os dois não se desencontrarem.
- Quem já tem o app instalado vê o ícone novo quando o sistema atualizar o ícone (no Android, a qualquer momento; no iOS, só reinstalando). A nota de versão da 5.1.0 avisa isso.
- Versão **5.1.0** (`feat:`), com entrada em `src/data/releaseNotes.ts` e atualização de `GEMINI.md`, `context/19-recent-updates.md` e `DESIGN.md` (seção de ícones/logo).

## Deixado para quem constrói

- O traçado exato de cada figura, respeitando a família e a legibilidade em 16, 32, 64 e 512 px.
- O nome e o local do módulo dos desenhos e da função de decisão (sugestão: `src/lib/logoIcons.ts` e `src/lib/logoState.ts`).
- Os valores finos da composição dupla (escala, deslocamento, opacidade), conferidos com screenshot no tamanho real.
