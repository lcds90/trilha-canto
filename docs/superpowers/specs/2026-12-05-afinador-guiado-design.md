# Afinador guiado — design curto

**Intenção:** o painel "Afinador e vocalizes" deve ensinar a quem canta como usá-lo, não expor termos técnicos.

**Metas:** fluxo guiado; linguagem de cantor; ajustes raros recolhidos. **Não-metas:** mudar lógica de áudio/microfone/YIN. **Anti-meta:** esconder controles que já existem.

**Abordagens:** (a) só trocar textos — barato, não guia; (b) guia em passos + textos + ajustes recolhidos — escolhida; (c) assistente modal passo a passo — trava a prática.

**Design (aprovado):**
1. Microfone é pré-requisito: enquanto desligado, um bloco "Comece ativando o microfone" com o botão; tom/nota ficam visíveis mas o guia aponta para o mic primeiro.
2. Guia de 2 passos: ① Ative o microfone → ② Ouça a nota, cante e segure no verde até encher a barra. Passo atual destacado por estado (mic off / ouvindo / meta 100%).
3. Textos: "Nota que você vai cantar", "½ tom ↓/↑", "Referência"/"Sua voz", desvio explicado ("0 = afinado; verde = ±15"), sem nomes de bibliotecas.
4. Filtro de ruído em `<details>` "Ajustes do microfone" com explicação.
5. `<details>` "Como funciona?" com explicação curta de cada parte.

**Ao construtor:** estilos, ícones, exato wording.
