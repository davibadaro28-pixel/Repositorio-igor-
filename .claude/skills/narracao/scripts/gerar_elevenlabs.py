#!/usr/bin/env python3
"""Gera narração pela API do ElevenLabs (sem o conector), com várias versões por texto.

A chave vem de ELEVENLABS_API_KEY ou de um arquivo (--chave-arquivo). Nunca grave a chave no repositório.

  ELEVENLABS_API_KEY=... python3 gerar_elevenlabs.py --voz VOICE_ID --texto falas/C1.elevenlabs.txt \
      --saida takes/C1 --versoes 2 [--modelo eleven_v4] [--formato mp3_44100_192]

Saída: takes/C1a.mp3, takes/C1b.mp3 … e, para cada uma, o alinhamento por caractere (C1a.alinhamento.json).

Diálogo (duas ou mais vozes numa geração só, com a troca de turno natural do modelo):
  ELEVENLABS_API_KEY=... python3 gerar_elevenlabs.py --dialogo dialogo.json --saida takes/C7 --versoes 2 --adicionar
  dialogo.json: [{"voz": "<voice_id>", "texto": "[curious] Oi! ..."}, {"voz": "<voice_id>", "texto": "..."}]
Vozes da biblioteca pública precisam estar em "My Voices": use --adicionar para incluir a voz no espaço antes.
"""
import argparse, base64, json, os, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path

API = 'https://api.elevenlabs.io/v1'


def chamar(chave, metodo, caminho, corpo=None, consulta=None):
    url = API + caminho + ('?' + urllib.parse.urlencode(consulta) if consulta else '')
    dados = json.dumps(corpo).encode() if corpo is not None else None
    req = urllib.request.Request(url, data=dados, method=metodo,
                                 headers={'xi-api-key': chave, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f'ElevenLabs {e.code} em {caminho}: {e.read()[:400].decode(errors="replace")}')


def adicionar_voz(chave, voz):
    """Inclui no espaço uma voz da biblioteca pública (ocupa uma vaga de voz)."""
    try:
        chamar(chave, 'GET', f'/voices/{voz}')
        return
    except SystemExit:
        pass
    r = chamar(chave, 'GET', '/shared-voices', consulta={'search': voz, 'page_size': 100})
    achada = next((v for v in r.get('voices', []) if v['voice_id'] == voz), None)
    if not achada:
        raise SystemExit(f'voz {voz} não está no espaço nem foi achada na biblioteca: procure pelo nome e passe o id certo')
    chamar(chave, 'POST', f'/voices/add/{achada["public_owner_id"]}/{voz}', {'new_name': achada['name'][:40]})
    print(f'voz adicionada ao espaço: {achada["name"]}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voz')
    ap.add_argument('--texto', help='arquivo com o texto (pode ter tags do v4 entre colchetes)')
    ap.add_argument('--dialogo', help='arquivo .json com [{"voz", "texto"}, …] para um diálogo')
    ap.add_argument('--saida', required=True, help='prefixo: takes/C1 → takes/C1a.mp3, takes/C1b.mp3…')
    ap.add_argument('--versoes', type=int, default=2)
    ap.add_argument('--modelo', default='eleven_v4')
    ap.add_argument('--formato', default='mp3_44100_192')
    ap.add_argument('--semente', type=int, default=11)
    ap.add_argument('--estabilidade', type=float, help='voice_settings.stability: menor = entonação mais variada (0 a 1)')
    ap.add_argument('--chave-arquivo')
    ap.add_argument('--adicionar', action='store_true', help='adiciona a voz da biblioteca ao espaço, se faltar')
    a = ap.parse_args()
    chave = os.environ.get('ELEVENLABS_API_KEY') or (Path(a.chave_arquivo).read_text().strip() if a.chave_arquivo else '')
    if not chave:
        raise SystemExit('defina ELEVENLABS_API_KEY ou --chave-arquivo')
    if a.dialogo:
        falas = json.loads(Path(a.dialogo).read_text(encoding='utf-8'))
        texto = ' '.join(f['texto'] for f in falas)
        vozes = list(dict.fromkeys(f['voz'] for f in falas))
    elif a.voz and a.texto:
        texto = Path(a.texto).read_text(encoding='utf-8').strip()
        vozes = [a.voz]
    else:
        raise SystemExit('passe --voz e --texto, ou --dialogo')
    if a.adicionar:
        for v in vozes:
            adicionar_voz(chave, v)
    Path(a.saida).parent.mkdir(parents=True, exist_ok=True)
    for k in range(a.versoes):
        letra = 'abcdefgh'[k]
        if a.dialogo:
            r = chamar(chave, 'POST', '/text-to-dialogue/with-timestamps',
                       {'inputs': [{'text': f['texto'], 'voice_id': f['voz']} for f in falas], 'model_id': a.modelo,
                        'seed': a.semente + 101 * k}, {'output_format': a.formato})
        else:
            r = chamar(chave, 'POST', f'/text-to-speech/{a.voz}/with-timestamps',
                       {'text': texto, 'model_id': a.modelo, 'seed': a.semente + 101 * k,
                        **({'voice_settings': {'stability': a.estabilidade}} if a.estabilidade is not None else {})},
                       {'output_format': a.formato})
        ext = a.formato.split('_')[0]
        arq = Path(f'{a.saida}{letra}.{ext}')
        arq.write_bytes(base64.b64decode(r['audio_base64']))
        Path(f'{a.saida}{letra}.alinhamento.json').write_text(
            json.dumps(r.get('alignment') or {}, ensure_ascii=False), encoding='utf-8')
        print(f'{arq} ({len(texto)} caracteres)')


if __name__ == '__main__':
    sys.exit(main())
