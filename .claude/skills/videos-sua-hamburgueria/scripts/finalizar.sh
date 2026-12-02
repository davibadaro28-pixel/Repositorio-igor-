#!/bin/bash
# Finaliza um vídeo já renderizado: mixa a narração com trilha e efeitos, mede o volume, confere se a fala se entende com a
# música, monta a folha de quadros, tira a capa e copia 9:16 e 4:5 para a pasta de entrega.
#
#   finalizar.sh <ID> <pasta de trabalho> "<pasta de entrega>" <nome-do-arquivo>
#
# Pasta de trabalho: tem mudos/<ID>.mudo.mp4 e mudos/<ID>.cues.json (do render.cjs) e escolhidas/<ID>.wav (a narração).
# Gera em <trabalho>/final (os mp4), <trabalho>/qa (aval_<ID>/relatorio.md e <ID>_folha.png) e na entrega:
#   Reels e Stories 9x16 (1080x1920)/<nome>.mp4, Feed 4x5 (1080x1350)/<nome>.mp4, Capas/<nome>.jpg
set -euo pipefail
ID=$1; W=$2; D=$3; NOME=$4
REPO=$(cd "$(dirname "$0")/../../../.." && pwd)
V=$REPO/marketing/videos-hamburgueria
AVALIAR=$REPO/.claude/skills/narracao/scripts/avaliar.py
mkdir -p "$W/final" "$W/qa" "$D/Reels e Stories 9x16 (1080x1920)" "$D/Feed 4x5 (1080x1350)" "$D/Capas"

(cd "$V" && python3 som.py "$W/mudos" "$W/final" "$ID" --narracao "$W/escolhidas" 2>&1 | tail -1)

printf "%s volume: " "$ID"
ffmpeg -hide_banner -i "$W/final/$ID-9x16.mp4" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I:|Peak:)" | tr -s ' ' | tr '\n' ' '; echo
ffmpeg -hide_banner -loglevel error -y -i "$W/final/$ID-9x16.mp4" -vn -ac 1 -ar 16000 "$W/qa/$ID.wav"
python3 "$AVALIAR" --mix --audio "$W/qa/$ID.wav" --roteiro "$V/v30/falas/$ID.txt" --modelo medium --saida "$W/qa/aval_$ID" 2>&1 | tail -1

python3 - "$ID" "$W" "$V" <<'PY'
import json, subprocess, sys
vid, W, V = sys.argv[1:4]
cortes = json.load(open(f'{V}/v30/tempos/{vid}.json'))['cortes']
ts = [a + (b - a) * 0.65 for a, b in zip(cortes, cortes[1:])][:9]
for i, t in enumerate(ts):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.2f}', '-i', f'{W}/final/{vid}-9x16.mp4', '-frames:v', '1',
                    '-vf', 'scale=270:480', f'{W}/qa/{vid}_{i}.png'], check=True)
a = [x for i in range(len(ts)) for x in ('-i', f'{W}/qa/{vid}_{i}.png')]
subprocess.run(['ffmpeg', '-v', 'error', '-y', *a, '-filter_complex', ''.join(f'[{i}:v]' for i in range(len(ts))) +
                f'hstack=inputs={len(ts)}', f'{W}/qa/{vid}_folha.png'], check=True)
print(f'{vid} folha de quadros: {W}/qa/{vid}_folha.png (quadros em {[round(t, 1) for t in ts]} s)')
PY

cp "$W/final/$ID-9x16.mp4" "$D/Reels e Stories 9x16 (1080x1920)/$NOME.mp4"
cp "$W/final/$ID-4x5.mp4" "$D/Feed 4x5 (1080x1350)/$NOME.mp4"
t=$(python3 -c "import json;c=json.load(open('$V/v30/tempos/$ID.json'))['cortes'];print(round(c[1]-0.25,2))")
ffmpeg -v error -y -ss "$t" -i "$W/final/$ID-9x16.mp4" -frames:v 1 -q:v 2 "$D/Capas/$NOME.jpg"
echo "$ID capa no segundo $t; entregue como $NOME"
