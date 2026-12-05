# Arpejos variados + sequência personalizada — design curto

**Intenção:** praticar vocalizes além do 1-3-5-3-1 maior, com padrões prontos e uma sequência livre.

**Abordagens:** A) só padrões prontos; B) só sequência livre; C) ambos — **escolhida pelo usuário**.

**Design:**
1. Com "Arpejo" selecionado, aparece o seletor **Padrão**: Maior (1-3-5-3-1), Menor (1-♭3-5-♭3-1), Oitava (1-3-5-8-5-3-1), Escala (1-2-3-4-5-4-3-2-1), Quinta (1-5-1), Personalizado.
2. Padrões: intervalos em semitons a partir da tônica escolhida em "Notas"; a tônica desce o necessário para a nota mais aguda caber em E4.
3. Personalizado: com ele ativo, tocar nas notas de "Notas" **adiciona** a nota à sequência (máx. 8); botões "Desfazer" e "Limpar". Notas absolutas (não transpõem).
4. A sequência mostrada, tocada e contada ("Notas corretas: x de y") é a do padrão atual.
5. Correção: a sequência fica fixa durante o toque (hoje recalcula a cada nota e zera a contagem).
6. Padrão e sequência personalizada persistem no localStorage.

**Não-metas:** sustenidos no montador; velocidade do arpejo configurável.
**Ao construtor:** estilos e textos curtos.
