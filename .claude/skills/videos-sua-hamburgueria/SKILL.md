---
name: videos-sua-hamburgueria
description: Produz vídeos narrados de 25 a 45 s para a Sua Hamburgueria (anúncios do Meta com botão de WhatsApp, Reels do Instagram, vídeos institucionais e de conteúdo) com o motor de vídeo do repositório, as telas reais do sistema e narração do ElevenLabs avaliada pela skill de narração. Cobre conceito e roteiro, voz, avaliação, pausas, montagem no tempo da voz, visual, renderização, mistura do som, conferência e entrega. Use sempre que o usuário pedir vídeos, Reels, anúncios em vídeo, criativos em vídeo, vídeo para o Instagram ou para o Meta Ads da Sua Hamburgueria (ou "nesse estilo", "mais uns vídeos", "faz para anúncio"), mesmo que não fale em "skill".
---

# Vídeos narrados da Sua Hamburgueria

O vídeo nasce da voz: primeiro o roteiro e a narração, depois as cenas encaixadas nas palavras que a voz fala. Cada cena
começa quando a fala chega nela, as telas reais do sistema aparecem no momento em que são citadas e a legenda acompanha
palavra por palavra. É isso que deixa o vídeo com ritmo e com cara de feito à mão.

Tudo roda no repositório, em `marketing/videos-hamburgueria/`:

| Peça | Arquivo | O que faz |
| --- | --- | --- |
| Roteiros e montagem | `v30/videos_30s.py` | dicionário `V` com cada vídeo (fala, cenas, visual); `textos` e `montar` |
| Motor | `motor/motor.js`, `motor/motor.css` | cenas animadas (GSAP + three.js), temas, designs, legendas |
| Render | `render.cjs` | renderiza quadro a quadro no Chromium e gera o vídeo mudo + as marcas de som |
| Som | `som.py` | trilha, efeitos, narração com "ducking", master em −14 LUFS, 9:16 e 4:5 |
| Telas | `telas/*.jpg`, `telas/caixas.json`, `roteiros.py` | capturas reais do sistema e coordenadas para foco e destaque |
| Voz | `.claude/skills/narracao/scripts/` | `gerar_elevenlabs.py`, `avaliar.py`, `respirar.py` |

Referências desta skill (leia a que a etapa pedir):
- `references/roteiro.md`: tipos de vídeo, estrutura de anúncio e de conteúdo, regras de texto falado, o que não afirmar
- `references/cenas.md`: todos os tipos de cena, os parâmetros e as âncoras
- `references/telas.md`: o que cada tela do sistema mostra e as coordenadas já medidas
- `references/visual.md`: designs, paletas, trilhas, legendas e a área que o Meta cobre no Reels
- `references/licoes.md`: problemas que já aconteceram e como evitar

## O processo

### 1. Conceito e roteiro
- Defina o tipo: **anúncio** (Meta, botão "Enviar mensagem" no WhatsApp), **institucional** ou **conteúdo** (Instagram, link
  da bio). A estrutura e o fechamento mudam (`references/roteiro.md`).
- Escolha conceitos que ainda não foram feitos. A lista dos já feitos está no topo de `v30/videos_30s.py` e nos `.md` de `v30/`.
- Escreva para o ouvido: 70 a 90 palavras para ~30 s, 100 a 120 para ~40 s, frases de tamanhos diferentes, primeira pessoa
  ("a gente", "me chama"), uma tag de tom no começo (`[relaxed]` para o Davi).
- Cada afirmação precisa existir no sistema e aparecer numa tela real. Números de exemplo vêm das telas de demonstração e
  são ditos como exemplo.

### 2. Cenas no `V` de `v30/videos_30s.py`
- Cada cena tem uma `ancora`: as primeiras palavras da frase em que ela começa. Telas dentro de uma cena também têm âncora.
- Visual: `paleta`, `design` (opcional) e `musica`. Varie entre vídeos da mesma leva.
- Rode `python3 videos_30s.py textos` (gera `falas/<id>.txt` e `falas/<id>.elevenlabs.txt`) e confira que nenhuma âncora
  falta no texto (o `montar` para com erro se faltar).

### 3. Voz (ElevenLabs pela API)
- A voz da casa é **Davi Andrei** (`2CECaLAGTS5NRGxgbcxr`), escolhida pelo usuário. A chave fica fora do repositório (arquivo
  com `umask 077` no scratchpad, apagado no fim).
```bash
python3 gerar_elevenlabs.py --voz 2CECaLAGTS5NRGxgbcxr --texto falas/X.elevenlabs.txt --saida takes/X_ \
    --versoes 3 --estabilidade 0.3 --chave-arquivo <arquivo> [--adicionar]
# diálogo com duas vozes: --dialogo falas/X.dialogo.json
```

### 4. Avaliar e escolher
```bash
python3 avaliar.py --audio takes/X_a.mp3 takes/X_b.mp3 takes/X_c.mp3 --roteiro falas/X.txt --estilo conversa --modelo medium --saida aval_X
```
- Descarte versões com problema de **texto** (palavra trocada ou faltando). Entre as outras, fique com a de maior nota.
- Se a mesma palavra sai errada em todas as versões, o problema é a frase: reescreva (ex.: "no achismo" soava "machismo").
- Ritmo "corrido" só em frases curtinhas costuma ser erro de medida. Corrido no texto inteiro: troque de voz.

### 5. Pausas naturais
```bash
python3 respirar.py --audio takes/X_b.mp3 --roteiro falas/X.txt --saida escolhidas/X.wav
```
Refaz as pausas entre as frases (curtas numa lista, maiores depois de anunciar, antes de fechar e depois de pergunta). Sem
isso o Davi soa robótico. Nunca estique a voz com `atempo`/`rubberband`.

### 6. Montar no tempo da voz
```bash
python3 videos_30s.py montar X escolhidas/X.wav      # → roteiros/X.json e v30/tempos/X.json
```
Confira a tabela que ele imprime: cenas de 2 a 6 s. Cena longa: divida com mais uma âncora. Cena de menos de 1,5 s: junte.

### 7. Conferir quadros antes de renderizar
```bash
node render.cjs quadros <pasta> X 3.5,9.0,16.0,24.0
```
Olhe as imagens: legenda legível nas cores do visual, destaque no lugar certo, nada cortado, texto de botão legível.

### 8. Renderizar, mixar e conferir
```bash
node render.cjs video <mudos> X Y Z --paralelo 3          # 6 a 10 min por vídeo; rode em segundo plano
scripts/finalizar.sh X <trabalho> "<pasta de entrega>" <nome-do-arquivo>
```
`finalizar.sh` mixa (`som.py --narracao`), mede o volume (alvo −14 LUFS), avalia a fala com a música (`avaliar.py --mix`,
nota ≥ 94), monta a folha de quadros, tira a capa e copia 9:16 e 4:5 para a entrega. **Abra a folha de quadros** antes de
entregar.

### 9. Entregar
- Pasta com `Reels e Stories 9x16 (1080x1920)`, `Feed 4x5 (1080x1350)`, `Capas`, o `.md` com roteiros e textos (anúncio:
  texto principal, título, descrição, ganchos alternativos, como subir; Instagram: legenda do post com hashtags e calendário)
  e `Avaliação da narração`. Zip da pasta.
- Mande cada vídeo assim que passar na conferência (o usuário prefere receber conforme fica pronto).
- Commit e push do que mudou no repositório. Apague o arquivo da chave.

## O que nunca fazer
- Afirmar o que o sistema não faz, inventar depoimento, número de clientes ou resultado. Tela de ilustração leva o rótulo
  "Ilustração"; tela real, "Tela real do sistema · dados de demonstração".
- Citar iFood, 99Food ou outra marca (diga "aplicativo").
- Gravar a chave do ElevenLabs no repositório ou em arquivo de entrega.
- Repetir uma geração "para tentar de novo" sem decidir que é uma versão nova (cada chamada gasta crédito).
