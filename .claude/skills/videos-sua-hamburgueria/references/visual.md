# Visual: designs, paletas, trilhas e legendas

O tema é sempre `pro` (Schibsted Grotesk, cartões e telas 3D). Por cima dele, cada vídeo escolhe uma **paleta** (cores)
e, se quiser, um **design** (fontes e estilo da legenda). Em uma leva, varie para o feed e os anúncios não ficarem iguais.

## Paletas (`'paleta'`, em motor.css)

| Paleta | Cara | Destaque |
| --- | --- | --- |
| `None` | grafite com brasa (a marca) | laranja |
| `creme` | papel claro | laranja |
| `noite` | azul-escuro | laranja |
| `vinho` | vinho escuro | vermelho |
| `mostarda` | amarelo forte | vermelho |
| `azul` | azul-claro | laranja + azul |
| `floresta` | verde-escuro | laranja |
| `tomate` | vermelho de cartaz | amarelo |
| `painel` | azul-marinho com grade | verde-menta |

## Designs (`'design'`, mudam as fontes e a legenda)

| Design | Fontes | Legenda | Combina com |
| --- | --- | --- | --- |
| (nenhum) | Schibsted Grotesk | pílula escura, palavra da vez em laranja | qualquer paleta escura |
| `editorial` | Playfair Display (serifa), destaque em itálico | fita creme, texto escuro, destaque laranja | `creme`, `azul` |
| `poster` | Anton (condensada, caixa alta) | faixa amarela com sombra, destaque vermelho | `tomate`, `mostarda` |
| `dados` | Space Grotesk + JetBrains Mono nos números | borda verde, destaque verde | `painel` |

Já usados: Instagram 1–4 grafite; 5 editorial/creme; 6 pôster/tomate; 7 dados/painel; anúncios A1 pôster/tomate, A2
floresta, A3 editorial/azul, A4 dados/painel, A5 noite.

As cores da legenda vêm de `--leg-tx` e `--leg-on` no design (o motor lê do CSS). Em destaque de fundo claro (amarelo, verde
menta) o texto do botão e da linha de total é escuro (`var(--on)`); confira o botão final na folha de quadros.

Para um design novo: acrescente `.d-<nome>` no fim de motor.css (fontes de `.hk`, `.lg`, `.marca-fim .nome`, `.leg`,
`.tag`, `.badge`, e `--leg-tx`/`--leg-on`). Fontes novas: baixe o woff2 do Google Fonts (licença OFL) para `fontes/` e
acrescente o `@font-face` em `fontes/fontes.css`.

## Trilhas (`'musica'`, sintetizadas em som.py)
`funk` 104 bpm, `trap` 140, `house` 124, `pop` 116, `lofi` 84, `boombap` 92. Com narração, a trilha baixa 9 dB e os efeitos
6 dB enquanto a voz fala. Para o Davi, `lofi` e `boombap` deixam a conversa mais leve; `trap` e `house` dão energia ao pôster
e aos dados.

## Legendas e área segura

| Formato | O que fica coberto | O que fazer |
| --- | --- | --- |
| Reels/Stories do **anúncio** (9:16) | topo ~14% ("Patrocinado") e a faixa de baixo (texto do anúncio e botão) | painel com `'centroY': 1000` e `'leg_y': 1330`; nada de badge no topo |
| Reels do **perfil** (9:16) | nome e legenda do post embaixo | legenda padrão (1236; 1440 no painel; 1290 na marca) |
| Feed 4:5 | nada | o `som.py` recorta o 9:16 em y=220 |

A capa do Reels é o fim da primeira cena (título inteiro). Na grade do perfil o Instagram mostra o centro, e o título fica
dentro.
