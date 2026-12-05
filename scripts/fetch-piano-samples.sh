#!/usr/bin/env bash
# Baixa os samples do Salamander Grand Piano (Alexander Holm, CC-BY 3.0)
# usados pelo modo "Piano" do afinador em tela cheia. Uma nota a cada terça menor (C, D#, F#, A) de A1 a C7.
set -euo pipefail
DEST="$(dirname "$0")/../public/audio/piano"
BASE="https://tonejs.github.io/audio/salamander"
mkdir -p "$DEST"
files=(A1)
for o in 2 3 4 5 6; do files+=("C$o" "Ds$o" "Fs$o" "A$o"); done
files+=(C7)
for f in "${files[@]}"; do curl -fsSL "$BASE/$f.mp3" -o "$DEST/$f.mp3"; done
cat > "$DEST/LICENSE.txt" <<'LIC'
Salamander Grand Piano — Alexander Holm
Licença: Creative Commons Attribution 3.0 (CC-BY 3.0) — https://creativecommons.org/licenses/by/3.0/
Fonte: https://tonejs.github.io/audio/salamander/
LIC
