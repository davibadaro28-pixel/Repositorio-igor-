# Cenas: tipos, parâmetros e âncoras

Cada vídeo é uma entrada do dicionário `V` em `v30/videos_30s.py`:

```python
'X1': {
    'titulo': '...', 'paleta': 'creme', 'design': 'editorial', 'musica': 'boombap',
    'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
    'fala': '[relaxed] Texto que a voz fala...',            # ou 'dialogo': [('dono', '...'), ('atendente', '...')] + 'vozes'
    'cenas': [ {...}, {...} ],
    'extras': [{'tipo': 'badge', 'texto': '1', 'cena': 2}],  # opcional
},
```

## Chaves que o `montar` lê (e tira antes de mandar ao motor)

| Chave | Onde | O que faz |
| --- | --- | --- |
| `ancora` | toda cena | primeiras palavras da frase em que a cena começa (sem pontuação; maiúsculas não importam) |
| `sem_legenda` | cena | não mostra a legenda dinâmica (use quando o texto já está na tela) |
| `leg_y` | cena | altura da legenda em px (padrão 1236; painel 1440; marca 1290; anúncio: 1330 no painel) |
| `ancoras_itens` | lista, avisos, chat | cada item/mensagem entra quando a fala chega nele (`tempos`) |
| `ancora` em `linhas` | conta | cada linha entra e conta quando a fala chega |
| `ancora_carimbo` | botao | carimbo cai nessa palavra |
| `ancora_menu` | appicone | a tela inicial vira o cardápio nessa palavra |
| `ancora_depois` | split | a coluna "depois" entra nessa palavra |
| `ancora_resposta` | pergunta | a resposta começa a ser digitada nessa palavra |
| `ancora` em `T(...)` | telas de celular/painel | a tela troca nessa palavra |

`T('âncora', 'imagem', foco=[x, y, l, a], destaque={'caixa': [x, y, l, a], 'rotulo': '...'}, toque=True, zoom={'x','y','s'},
rolar=[de, até], som='ding')`: coordenadas em fração da imagem (0 a 1). `toque=True` usa o ponto gravado na captura.

## Cenas 2D (`CENA.*` em motor.js)

| tipo | Para que | Parâmetros principais |
| --- | --- | --- |
| `texto` | título grande, com ou sem foto | `texto` (trechos entre `*` ficam na cor de destaque), `foto` (nome em `img/produtos/`), `etiqueta`, `sub`, `modo: 'bate'` (entra de uma vez) |
| `conta` | conta que se monta linha a linha | `titulo`, `linhas: [{rotulo, valor, prefixo, sufixo, casas, tipo: ''/'tot'/'ano', ancora}]`, `rodape` |
| `preco` | cartão de plano com valor contando | `plano`, `valor: '199,90'`, `texto`, `itens`, `nota` |
| `lista` | itens com ✓ ou ✕ | `texto`, `itens`, `icone: 'ok'/'x'`, `ancoras_itens` |
| `split` | comparação em duas colunas | `texto`, `rotulos`, `antes`, `depois`, `ancora_depois` |
| `numero` | número grande contando | `antes`, `de`, `para`, `sufixo`, `texto`, `conta` (duração) |
| `relogio` | relógio virando a hora | `dia`, `de: '22:59'`, `para: '23:00'`, `texto` |
| `nota` | bilhete (post-it) | `nota` (com `\n`), `texto`, `atraso`. Sempre "Ilustração" |
| `chat` | conversa de WhatsApp/Direct | `nome`, `msgs: [['l'/'r', texto]]` (l = enviada), `ancoras_itens`, `texto`. "Ilustração" |
| `avisos` | notificações chegando | `texto`, `tela: False`, `itens: [[remetente, msg, hora, 'vd']]`, `ancoras_itens`, `rotulo` |
| `pergunta` | caixinha "Pergunta rápida" | `pergunta`, `resposta` (digitada), `ancora_resposta`, `texto` |
| `perfil` | perfil do Instagram com toque no link da bio | `texto`. "Ilustração" |
| `botao` | post com "Impulsionar publicação" e carimbo | `texto`, `foto`, `carimbo`, `ancora_carimbo` |
| `marca` | cartão final | `linha`, `botao`, `rodape` (aceita `<b>`), `leg_y: 1290` |
| `planos` | os 3 planos de uma vez | `texto` (tem selo "Mais escolhido": evite, é uma afirmação) |

## Cenas 3D (`CENA3D`)

| tipo | Para que | Parâmetros |
| --- | --- | --- |
| `celular` | telas do cardápio, do entregador e do painel no celular | `telas: [T(...)]` com `zoom` e `toque`; telas longas com `rolar` |
| `painel` | telas do sistema no computador | `telas: [T(...)]` com `foco` e `destaque`; `centroY` (padrão 1150; anúncio 1000) |
| `carrossel` | várias imagens passando | `telas: [{img, legenda}]`, `rot` (rótulo) |
| `burger` | hambúrguer 3D com o custo de cada camada | `camadas`, `total`, `explode`, `texto`, `rotulo` |
| `appicone` | tela inicial com o ícone da loja → abre o cardápio | `ancora_menu`, `legenda1`, `legenda2`, `rotulo` (use "Ilustração · o cardápio que abre é a tela real") |
| `historia` | história animada em 3D com bonecos 3D (primeira versão, superada pela `historia2`) | `tomadas: [{'nome', 'ancora', 'marcas': {chave: palavra}}]`; o vídeo inteiro numa cena só |
| `historia2` | história no estilo dos story clips: personagens 2D recortados dentro dos cenários 3D | as mesmas `tomadas`; o `montar` também passa as `palavras` da cena (a câmera golpeia nas palavras) |

### A cena `historia` (motor/historia.js)
- Cada tomada começa na palavra `ancora` e dura até a próxima; `marcas` viram segundos desde o início da tomada (`m.chave`)
  e disparam ações dentro dela (o furo aparece em "furos", a moeda some em "menos").
- As tomadas já existentes (H1): `abertura`, `vermelho`, `rua`, `vizinho`, `duvida`, `chapa`, `contas`, `furo_app`,
  `furo_lanche`, `furo_entrega`, `balde`, `toninho`, `tapar`, `final`. Uma história nova precisa de tomadas novas no
  `switch` de `historia.js`: reaproveite os cenários (rua, escritório, cozinha, mapa, palco, balcão), os bonecos
  (`boneco({...})` com 9 expressões) e os objetos (moeda, nota, lanche, fatia, moto, balde, celular, tablet, calculadora).
- Use com `'design': 'historia'` (legenda de 1–2 palavras com contorno: `'leg_palavras': 2, 'leg_letras': 13`) e
  `'leg_y': 1300`. Termine com uma cena `marca` com rodapé "História ilustrativa · personagens fictícios".
- Confira as câmeras com `render.cjs quadros` em 10–15 pontos: plano perto demais corta o objeto que a fala cita.

### A cena `historia2` (motor/historia2.js + motor/personagem2d.js) — use esta para histórias
Feita depois da análise quadro a quadro das referências (v30/HISTORIA-ANALISE.md). O que a faz parecer com elas:
- **Personagens 2D** (`personagem2d.js`): desenhados a cada quadro num canvas (contorno grosso `#1d1611`, cor chapada
  com sombra suave e grão de papel), num plano em pé no cenário, sempre virado para a câmera, com a sombra do próprio
  desenho no chão. A expressão troca o desenho (`EXPR`: neutro, feliz, orgulhoso, chocado, desespero, pensativo,
  determinado, poder, cansado, triste, piscando, calmo, bobo, nervoso, zonzo). A pose é um objeto:
  `p.pose({t, expr, bE: [ângulo, dobra], bD, seguraD: 'lanche'|'espatula'|'jarra'|'fita'|'nota'|'calculadora', joinha,
  pulo, passo, sentado, bonePulo, suor, aura, interroga, olhar: [x, y], incl, cabInc})`. Boné com letra (`letraBone`),
  nunca com o logo da Sua Hamburgueria em quem não usa o sistema.
- **Câmera que segura e golpeia** (`trilho`): chaves `{t, p, a, f, r, g, push, dv}`; entre chaves a câmera avança
  devagar (`push`), e chega na próxima com um golpe de `g` segundos (0,2–0,45 s) que termina na palavra. Use
  `w(s, 'palavra')` para o tempo da palavra na tomada. Giro de 180° funciona (a direção é interpolada em ângulo).
  `fn: (u) => pose` segue um objeto (moto). `treme(P, tt, amp)` para impacto.
- **Padrão atual: câmera calma** (`calmo(chaves, u)`).
  - **Por quê:** o usuário reprovou a v2 por ter planos muito fechados e muito movimento.
  - **Como:** planos abertos com o cenário inteiro, avanço lento (`push` 0,012) e no máximo uma mudança suave de ~1 s por
    tomada, com a chave em `palavra + 0,5`.
  - **Golpe, tremida e inclinação** só se o usuário pedir algo mais agitado.
- **Pós-processamento próprio** (o motor chama `render` da cena): 3D a 720x1280 → borrão de movimento por subquadros
  quando a câmera anda rápido (ou `borrao(u)` para objetos rápidos) → desfoque pela profundidade (foco no alvo da câmera,
  `abert` por tomada) → dissolve de 10 quadros entre tomadas (`DISS`) → brilho (UnrealBloom, limiar 1,0) → gradação por tomada
  (`grade`: exposição, saturação, tinta, vinheta, grão) e `tinta` dos personagens (noite azulada, alarme vermelho).
- Objetos dentro de um cenário usam coordenadas **locais** do grupo do cenário; a câmera usa coordenadas do mundo
  (`em(BASE, x, y, z)`). Um personagem com posição do mundo dentro de um grupo deslocado some (vai parar em outro cenário).
- `depois(u, tt, s)` roda depois que os planos viraram para a câmera: use `maoMundo(p, lado, ângulo)` e
  `bolsoMundo(p)` para tirar moedas da mão ou do bolso do desenho.
- Design `historia2`: legenda branca de 1–2 palavras (78 px, contorno fino, sem cor de destaque) em `leg_y` 1312.
- Render: ~1,5 s por quadro por processo; `node render.cjs faixa <saída> H1b 0 54.97 3` divide em 3 partes paralelas
  e emenda. `node render.cjs cues <saída> H1b` grava só as marcas de som (para mixar um trecho).

## Extras por cima das cenas
- `badge` (número no canto): `{'tipo': 'badge', 'texto': '1', 'cena': índice}`. Em anúncio, evite: o topo fica sob o "Patrocinado".
- `crono` (cronômetro): `{'tipo': 'crono', 'de_cena': i, 'ate_cena': j}`.

## Duração das cenas
O `montar` começa cada cena 0,12 s antes da âncora (mínimo 0,8 s depois da anterior) e termina o vídeo 1,6 s depois da
última palavra. Cenas 3D gastam 0,6 s entrando e 0,35 s saindo: uma tela 3D precisa de pelo menos ~2 s para ser lida.

## Vídeo horizontal 16:9 para o WhatsApp (`'formato': '16x9'`, motor/tour169.*)
- **Para que serve:** vídeo de vendas que o dono recebe no WhatsApp para entender o serviço (T2). As telas do painel ficam
  grandes e legíveis.
- **Como ativar:** com `'formato': '16x9'` no `V`, o `montar` grava o formato no roteiro.
  - O `render.cjs` abre `motor/tour169.html` em 1920x1080.
  - O `som.py` entrega só `<id>-16x9.mp4`, sem o corte 4:5.
- **Mesmo formato de cena do vertical** (âncoras, `T(...)`, `foco`, `destaque`, `rolar`, `toque`), com chaves a mais:
  - `secao`: o selo no canto de cima;
  - `titulo` e `itens` (com `ancoras_itens`): a coluna de explicação ao lado da tela, com os tópicos entrando quando a fala
    chega neles.
- **Tipos que existem no horizontal:**
  - `texto`, com foto;
  - `duas`: dois cartões, com `forma: 'cel'` ou `'pc'` e uma tela em miniatura;
  - `celular`: aparelho à esquerda e explicação à direita. O zoom fica desligado, porque o aparelho já é grande e o zoom
    cortava as bordas;
  - `painel`: tela à esquerda, com zoom no `foco`, e explicação à direita;
  - `passos`: três cartões numerados;
  - `carrossel`: anúncios lado a lado;
  - `marca`: logo e botão verde "Responda esta mensagem".
- **Legenda** de até 7 palavras embaixo (`leg_palavras: 7, leg_letras: 46`), com a palavra da vez em laranja.
- **Primeiro quadro:** a primeira cena aparece completa no quadro 0, porque é a capa que o WhatsApp mostra.
