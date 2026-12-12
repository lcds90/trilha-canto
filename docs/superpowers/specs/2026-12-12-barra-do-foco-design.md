# Barra do Foco: desenho

## Intenção

Afinador, Metrônomo e Instrumento pertencem à aba Foco, não ao cabeçalho. As ações do
próximo horário e a Google Agenda se juntam a eles em uma linha, lida da esquerda para a
direita: **com o quê** treinar, **qual tela**, **o que fazer agora**. Desenhado primeiro
para o celular.

## Desenho

Desktop:

```
[Canto ▾] [Foco|Afinador|Metrônomo] │ Sem horário por vir [Continuar Canto Essencial] [Outra trilha] · Conectar agenda
```

Celular:

```
[Canto ▾] [Foco|Afinador|Metrônomo]
Sem horário por vir
[Continuar Canto Essencial] [Outra trilha]
Conectar agenda
```

- **Cabeçalho:** ficam marca, abas, ofensiva, atalhos (H) e avatar.
- **Ferramentas:** instrumento e o seletor de três telas, com a tela atual marcada. O link
  "Foco" passa a aparecer sempre.
- **Sessão**, alinhada à esquerda, logo depois das ferramentas:

| Estado | Conteúdo |
|---|---|
| Próximo horário | "Próximo horário em X (HH:mm) · título", Começar antes (amarelo), Continuar, Outra trilha |
| Sem horário por vir | frase, Continuar, Outra trilha |
| Horário em andamento ou sessão ativa | "Agora HH:mm · título", Encerrar treino (só com sessão ativa), Outra trilha (só com horário) |
| Depois de "Continuar" | a frase e os botões somem, como hoje |

- **Agenda**, no fim da linha: "Conectar Google Agenda" (leva a `/perfil#agenda`) ou, conectada
  ou com horários em cache, "Hoje (n) ▾". A lista abre por cima do palco, começa fechada e
  fecha com Esc ou clique fora.
- **Sugestão de horário** (`SlotSuggestion`) continua como cartão próprio abaixo da linha.
  Erros de ação também aparecem abaixo.
- **Janela estreita:** o bloco da sessão desce inteiro para a segunda linha.

**Ajuste na entrega:** a ordem passou a ser ferramentas │ `Hoje (n)`/Conectar + frase │ botões.
"Nenhum horário de treino por vir" só aparece com a agenda conectada.

## Objetivos, fora do escopo e anti-objetivos

- **Objetivo:** cabeçalho mais leve e uma única faixa no Foco no desktop, devolvendo altura ao palco.
- **Fora do escopo:** mudar o que "Continuar" faz, o launcher de trilhas, as abas, a ofensiva
  e as telas fora do Foco.
- **Não pode acontecer:** perder o caminho de volta nas telas cheias, perder os atalhos
  `1`/`2`/`3`/`I`, ou o celular ganhar altura no topo sem necessidade.

## Restrições

- CSS nativo com os tokens atuais; amarelo só na ação principal e no "agora".
- Alvos de toque de 40px ou mais; respeitar `prefers-reduced-motion`.

## Caminhos considerados

- **A. Barra do Foco + sessão (escolhido):** atende as telas cheias sem duplicar nada.
  Na variação escolhida (A1), tudo fica em uma linha no desktop. A alternativa de duas linhas
  era mais folgada, mas gastava altura.
- **B. Um painel só:** compacto, mas as telas cheias precisariam de uma segunda versão.
- **C. Dock flutuante no celular:** perto do polegar, mas disputa espaço com as abas e o player.

## Como construir

- Um componente `FocusBar`, renderizado pelo `App.vue` nas rotas `foco`, `afinador` e
  `metronomo`. A sessão e a agenda aparecem só em `foco`, com o launcher fechado.
- O seletor de instrumento e os atalhos `1`/`2`/`3`/`I` vão junto; `A`/`F`/`P`/`D` e `H`
  ficam no cabeçalho.
- No celular, o seletor passa a medir a borda inferior da barra, não a do cabeçalho, e
  continua acima da barra do player.
- A barra não é fixa: rola com a página (decisão minha; só o cabeçalho segue fixo).
- Manter as classes `.mode-nav` e `.instrument-btn`, usadas nos testes e2e.
- Conferir a altura das telas cheias de Afinador e Metrônomo com a faixa nova.
- Verificar em 390px, 900px, 1100px e 1600px.
- Na entrega: versão 5.3.0 (`feat`), release note e atualização de `GEMINI.md` e dos
  documentos de `context/` afetados.

## A critério de quem constrói

Espaçamentos, o separador entre ferramentas e sessão, o ponto exato de quebra de linha e a
divisão interna dos componentes.
