#!/usr/bin/env python3
"""Refaz as pausas entre as frases de uma narração pronta, sem mexer na voz.

Voz sintética costuma pôr pausas quase iguais entre todas as frases (0,3 a 0,5 s), e isso soa robótico mesmo com uma
boa voz. Gente de verdade respira pouco dentro de uma lista, respira mais antes de mudar de assunto ou de fechar, e
nenhuma pausa sai do mesmo tamanho. Este script mede onde cada frase começa e termina (a mesma análise do avaliar.py),
corta no silêncio entre elas e monta de novo com pausas variadas. A voz não é esticada (esticar deixa som de processado).

  python3 respirar.py --audio narracao.mp3 --roteiro fala.txt --saida narracao_respirada.wav [--modelo medium]
         [--base 0.48] [--pausas "3:0.65,8:0.75"]     (frase N → pausa depois dela, em segundos; N começa em 1)

Regras (padrão):
  pergunta                                   0,60 s
  depois de anunciar ("deixa eu te contar", "vou te mostrar", "vou ser direto"…)  0,62 s
  antes de fechar ("no fim", "resumindo", "então", "ficou", "me chama", "o link", "quer ver isso"…)  0,72 s
  antes de continuar uma lista ("aí", "depois", "tem também", "e o"…)                   0,36 s
  frase curtinha ("Oi!", "Pronto.")          0,30 s
  o resto                                    --base (0,48 s)
  e uma variação de ±0,06 s por frase (fixa para o mesmo texto), para nenhuma sair igual à outra.
"""
import argparse
import hashlib
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import avaliar as av  # noqa: E402
import texto_falado as tf  # noqa: E402

SR = 44100
FECHA = ('no fim', 'resumindo', 'entao', 'ficou', 'me chama', 'o link', 'quer ver isso', 'fala com', 'chama a gente', 'conheca')
ANUNCIA = ('deixa eu', 'vou te mostrar', 'vou te contar', 'vou ser direto', 'olha so', 'presta atencao')
SEGUE = ('ai ', 'ai,', 'depois', 'tem tambem', 'e o ', 'e a ', 'e tem', 'tambem', 'na hora', 'segundo', 'terceiro')


def simples(s):
    s = unicodedata.normalize('NFD', s.lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').strip(' "\'“”')


def alvo(k, frases, base):
    cur, prox = frases[k]['texto'].strip(), simples(frases[k + 1]['texto'])
    if cur.endswith('?'):
        t = 0.60
    elif simples(cur).startswith(ANUNCIA):
        t = 0.62
    elif prox.startswith(FECHA):
        t = 0.72
    elif prox.startswith(SEGUE):
        t = 0.36
    elif len(cur.split()) <= 2:
        t = 0.30
    else:
        t = base
    h = int(hashlib.md5(cur.encode()).hexdigest(), 16) % 13
    return round(t + (h - 6) / 6 * 0.06, 3)


def carregar(caminho):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(caminho), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                       capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).copy()


def silencio(trecho, n):
    """n amostras com o mesmo ruído de fundo do trecho (repete o trecho se precisar), com bordas suaves."""
    if n <= 0:
        return np.zeros(0, np.float32)
    base = trecho if len(trecho) > 200 else np.zeros(400, np.float32)
    out = np.tile(base, int(np.ceil(n / len(base))))[:n].copy()
    f = min(len(out) // 2, int(0.01 * SR))
    if f:
        out[:f] *= np.linspace(0, 1, f)
        out[-f:] *= np.linspace(1, 0, f)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--audio', required=True)
    ap.add_argument('--roteiro', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--modelo', default='medium')
    ap.add_argument('--base', type=float, default=0.48)
    ap.add_argument('--pausas', default='', help='"N:seg,N:seg" para fixar a pausa depois da frase N')
    ap.add_argument('--margem', type=float, default=0.05, help='som preservado depois do fim e antes do início de cada frase')
    a = ap.parse_args()

    frases_rot = tf.ler_roteiro(a.roteiro)
    r = av.avaliar(a.audio, frases_rot, estilo='conversa', modelo=a.modelo)
    fr = [f for f in r['frases'] if f.get('ini') is not None and f.get('fim') is not None]
    fixas = {int(k) - 1: float(v) for k, v in (x.split(':') for x in a.pausas.split(',') if x.strip())}
    x = carregar(a.audio)
    m = a.margem
    partes, cursor = [], max(0.0, fr[0]['ini'] - 0.15)
    print(f"{'#':>2}  {'antes':>6} → {'depois':>6}  frase")
    for k in range(len(fr) - 1):
        fim, ini = fr[k]['fim'], fr[k + 1]['ini']
        gap = ini - fim
        t = fixas.get(k, alvo(k, fr, a.base))
        if gap < 2 * m + 0.02:                       # frases emendadas: não dá para cortar com segurança
            print(f"{k + 1:>2}  {gap:6.2f} → {'(igual)':>6}  {fr[k]['texto'][:60]}")
            continue
        c1, c2 = int((fim + m) * SR), int((ini - m) * SR)
        partes.append(x[int(cursor * SR):c1])
        partes.append(silencio(x[c1:c2], int(max(0.06, t - 2 * m) * SR)))
        cursor = ini - m
        print(f"{k + 1:>2}  {gap:6.2f} → {t:6.2f}  {fr[k]['texto'][:60]}")
    fim_total = min(len(x) / SR, fr[-1]['fim'] + 0.45)
    partes.append(x[int(cursor * SR):int(fim_total * SR)])
    y = np.concatenate(partes).astype(np.float32)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', str(a.saida)],
                   input=y.tobytes(), check=True)
    print(f'{a.saida}: {len(x) / SR:.1f} s → {len(y) / SR:.1f} s')


if __name__ == '__main__':
    main()
