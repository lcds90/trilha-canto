# Contexto 21 — Regras de Workflow e Arquitetura Multi-Agente

Este documento define a governança de contexto e as responsabilidades estritas para os agentes de inteligência artificial (**Claude Code**, **Gemini CLI / Antigravity** e demais assistentes) que atuam no repositório `trilha-canto`.

## Arquitetura de Informações de Contexto (Progressive Disclosure)

Para evitar desperdício de janela de contexto e manter alta precisão semântica, a documentação do projeto segue um modelo em **4 camadas sob demanda**:

1. **Camada 1 — Roteador e Invariantes (`CLAUDE.md`):**
   - Carregado automaticamente pelo Claude Code no início da sessão.
   - Contém apenas visão compacta, comandos de build/test/lint, invariantes técnicos e **gatilhos de quando ler `GEMINI.md` e `/context/*.md`**.
   - **Regra:** Nunca usar `@GEMINI.md` ou `@context/...` dentro de `CLAUDE.md`, pois a expansão inline no startup anularia o Progressive Disclosure.
2. **Camada 2 — Visão Consolidada do Produto (`GEMINI.md`):**
   - Carregado automaticamente pelo Gemini/Antigravity e consultado **sob demanda pelo Claude** para tarefas cross-domain, novas features, validação de regras globais de produto/UX e revisão pré-commit.
3. **Camada 3 — Especificações Modulares (`context/01..27-*.md` e `Objetivo.md`):**
   - Lidos seletivamente conforme os arquivos ou domínios afetados pela tarefa.
4. **Camada 4 — Código-Fonte (`src/` e `e2e/`):**
   - Fonte final da verdade em caso de divergência com documentos históricos (`10-composable-threejs.md`, `17-gemini-md.md` ou rascunhos em `Objetivo.md`).

## Regra de Atualização Pré-Commit

Para garantir que todos os agentes e participantes do projeto mantenham o contexto perfeitamente sincronizado com a base de código real:

1. **Revisão e Atualização Constantes:** Sempre, antes de executar comandos como `git commit`, `git push`, ou criar um Pull Request, o agente deve, obrigatoriamente, revisar os arquivos na pasta `/context`, o arquivo `GEMINI.md` e o arquivo `CLAUDE.md` na raiz.
2. **Refletir Mudanças Recentes:**
   - Mudanças em arquitetura, Pinia stores, componentes, composables, Firebase ou lógica de IA devem ser documentadas nos respectivos arquivos em `/context/` e refletidas em `GEMINI.md`.
   - Novos arquivos em `/context/`, novos módulos de domínio, mudanças de comandos de CLI/scripts ou novos invariantes técnicos devem também atualizar a tabela de roteamento em `CLAUDE.md`.
3. **Commit da Documentação:** As atualizações na pasta `/context`, no `GEMINI.md` e no `CLAUDE.md` devem ser incluídas no commit das funcionalidades que modificaram o comportamento do app.

**Nota para o Agente:** Você deve sempre aderir a essa regra. Ao finalizar uma tarefa que envolva escrita de código, seu último passo antes do commit DEVE ser revisar e atualizar a arquitetura de contexto.

## Regra Pós-Merge

**Apagar a branch mergeada:** após todo merge de uma branch na `main` (inclusive fast-forward ou PR), conferir que ela entrou por completo (`git branch --merged main`) e então apagá-la: local com `git branch -d <branch>` e, se existir, remota com `git push origin --delete <branch>` (remover antes o worktree, se houver). Nunca usar `-D` para forçar; se o Git recusar, há commits fora da `main` — avisar o usuário. A `main` nunca é apagada.
