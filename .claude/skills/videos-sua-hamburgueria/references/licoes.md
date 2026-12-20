# Lições: o que já deu errado e como evitar

## Voz e narração
- **"Tá com cara de propaganda"** (vídeo de perfil): voz de locutor ("Announcer", "Ads") e texto de anúncio. Resolveu trocar
  por voz de conversa e reescrever em primeira pessoa. O usuário escolheu o Davi ouvindo 4 amostras do mesmo trecho.
- **"Tá robótico"** com o Davi: as pausas entre as frases eram todas iguais (0,25–0,5 s). O `respirar.py` resolveu. Esticar a
  voz com `rubberband` piorou; `stability` menor quase não mudou.
- **Voz rápida demais:** vozes "viral hook" e "Shorts & Reels" passaram de 9 sílabas/s. Diego (locutor) e Davi (conversa)
  ficam entre 6 e 7,5.
- **Palavra que vira outra em todas as versões:** "no achismo" → "machismo", "pediu" → "pedir". Reescreva a frase.
- **A conta do ElevenLabs:** o conector do Claude ficou preso a um espaço de trabalho sem crédito; a API com a chave do espaço
  certo resolveu. Vozes da biblioteca precisam ser adicionadas ao espaço (`--adicionar`).
- **Diálogo:** `--dialogo` (text-to-dialogue) gera a conversa inteira com troca de turno natural.

## Imagem
- **Primeiro quadro de cada cena "piscando":** o GSAP voltava ao estado do CSS antes do início. Corrigido no motor (PARTIDA).
- **Tela que contradiz a fala:** a aba Sumidos da demonstração está vazia; destaque a aba em `d_clientes`.
- **Ilustração marcada como tela real:** a tela inicial do celular (appicone) é ilustração; use `rotulo`.
- **Legenda invisível:** o motor pintava as palavras de branco por cima do design; agora usa `--leg-tx`/`--leg-on`.
- **Botão ilegível:** texto branco sobre amarelo ou verde-menta. Texto escuro (`var(--on)`) no pôster e nos dados.
- **Cenas paradas:** um título de 5 s ou um cartão de 7 s cansam. Divida com mais uma âncora (cortes a cada 2–5 s).
- **Cena 3D curta demais** (< 1,5 s): não dá tempo de entrar e ser lida. Junte com a vizinha.
- **História 3D (H1):**
  - Faixa escura no topo: o `#gl` tem máscara para as cenas de tela; o design `historia` a desliga.
  - Giro de câmera de 180° que atravessa o chão: deixe o alvo fixo no fim e faça o giro só no começo.
  - Texto 3D cortado: o `textoTex` reduz o texto para caber na textura, e o tamanho no quadro (`larg`) precisa caber na
    largura vista a essa distância.
  - Objeto entre a câmera e o personagem (moto passando): posicione tudo o que se move em cada tomada, porque o render pode
    pular quadros e a posição anterior fica.

- **História v2 (H1b) — o que o usuário reprovou na v1 e como foi corrigido:**
  - "Não está no mesmo estilo de animação nem edição / os personagens são 2D": analisar 1 quadro por segundo não mostra
    o estilo. Analise todos os quadros nas transições e meça o movimento de câmera (v30/HISTORIA-ANALISE.md).
  - Bonecos 3D → personagens 2D recortados com contorno; câmera parada → pausas curtas com avanço e golpes rápidos com
    borrão; cortes secos → dissolves de 7 quadros; legenda amarela grossa → branca fina.
  - Brilho estourando papel e metal (o furo some no branco): baixe a cor do material ou o reflexo, não o limiar.
  - Plano de paisagem (tablet) em vídeo vertical: câmera de frente para a tela, a uma distância em que a largura cabe.
- **História v3 — "as cenas estão muito cortadas os cenários e estão muito dinâmicas":** o usuário prefere ver o
  cenário inteiro e uma câmera calma, mesmo que a referência corte mais.
  - **Planos abertos.** Personagem de corpo inteiro, com o cenário em volta. No vertical, a câmera fica a 7–10 m com
    fov 42–46.
  - **Movimento suave.** No máximo uma mudança de câmera por tomada, de ~1 s com curva suave (`calmo()` em
    `historia2.js`).
  - **Sem golpes rápidos, tremida, inclinação ou mergulho no objeto.**
  - **Imagem mais limpa.** Desfoque de fundo baixo (`abert` 3–5) e dissolve de 10 quadros.
  - **Sons só das ações.** Sem whoosh de câmera.
  - **Sem objeto passando colado na câmera.** Nada deve tapar o personagem (a moto da abertura, por exemplo).

- **Vídeo para mandar no WhatsApp (T2):**
  - **O que o usuário pediu:** o objetivo era o cliente entender o serviço, não postar no Instagram, e ele aceitou um formato
    maior. Fiz em 16:9, com cerca de 2 minutos, telas grandes, explicação ao lado e fechamento "é só responder essa
    mensagem".
  - **O que dizer:** os dois produtos, o caminho do pedido, o controle, como começar e o marketing como opção. Os preços
    ficam no PDF de planos.
  - **Voz pelo plugin do ElevenLabs:** o conector do claude.ai estava num workspace sem créditos. O plugin (`claude plugin
    install elevenlabs@elevenlabs` e depois `claude mcp login`) entrou no workspace certo. Nesta sessão na nuvem, o login
    pede para colar a URL de retorno "localhost": rode num terminal simulado (`script`) e escreva a URL na entrada dele.

## Processo
- Confira os quadros (`render.cjs quadros`) **antes** de renderizar tudo: cada render leva 6–10 min por vídeo.
- Rode o render em segundo plano e acompanhe o log; mixe e entregue cada vídeo assim que ele terminar.
- `rm` com variável: use `"${D:?}"` (o shell para se a variável estiver vazia).
- Depois de mudar o CSS de um design, re-renderize os vídeos já entregues que usam esse design e avise o usuário.
