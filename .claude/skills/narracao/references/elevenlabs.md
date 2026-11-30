# Gerar com o ElevenLabs (conector do Claude)

Cada geração gasta créditos da conta do usuário (cerca de 1 crédito por caractere nos modelos v2/v3/v4). Nunca
repita uma chamada para "tentar de novo" sem decidir que é uma nova versão, porque cada chamada é cobrada.

## Antes de gerar

1. **Créditos:** `mcp__ElevenLabs__account_get_usage` → `character_limit - character_count`. Some os caracteres do
   roteiro (o texto que vai para a voz) e multiplique pelo número de versões. Se não der, avise o usuário e ofereça o
   Piper para rascunho, com a data de renovação (`next_character_count_reset_unix`).
2. **Custo exato:** `creative_generate_speech` com `estimate_only: true` devolve o custo sem gerar.
3. **Voz:** `creative_list_voices` com `languages: ["pt"]` e, se ajudar, `use_cases: ["advertisement"]`, `gender`,
   `descriptives` (ex.: `["confident"]`, `["casual"]`). Leia a descrição: procure "conversacional", "natural", "sem jeito
   de locutor" para vídeo curto e "corporativa" ou "institucional" para vídeo de empresa. O `voice_id` vem sempre da
   lista ou do usuário, nunca da memória. As vozes têm `preview_url` público: dá para baixar e avaliar o exemplo com
   `avaliar.py` (sem roteiro) antes de gastar crédito.

## Modelo

| Modelo | Quando | Texto |
| --- | --- | --- |
| `eleven_v4` (padrão) | melhor naturalidade e expressão; aceita tags de emoção | números e preços como estão escritos: use `texto_falado.py --motor elevenlabs` (não troca nada) |
| `eleven_v3` | igual ao v4 | idem |
| `eleven_multilingual_v2` | voz mais estável e previsível; sem tags | números por extenso: `--motor elevenlabs-v2` |

Tags no v4/v3, entre colchetes, antes das palavras que colorem: `[excited]`, `[warmly]`, `[curious]`, `[softly]`,
`[short pause]`. Valem até a próxima tag. Use pouco: uma por frase no máximo, e só quando a frase pede.
Em anúncio, `[warmly]` ou `[confident]` no começo costuma bastar.

## Gerar frase a frase

Para cada frase do roteiro (texto do `texto_falado.py`):

```
creative_generate_speech(prompt=<frase>, voice_id=<id>, model_id="eleven_v4", generations_count=2)
  → flow_id, session_ids
creative_get_flow_run_status(flow_id, session_ids)   # repita, esperando poll_after_seconds, até all_completed
  → as gerações trazem o link do áudio: baixe com curl para takes/01a.mp3, takes/01b.mp3, …
```

- Passe o mesmo `flow_id` em todas as frases da narração (fica tudo no mesmo quadro do ElevenLabs).
- Duas versões por frase (`generations_count: 2`) custam o dobro, mas quase sempre uma delas sai melhor. Avalie as duas
  com `avaliar.py --audio 01a.mp3 01b.mp3 --roteiro "texto da frase"` e fique com a primeira da `comparacao.md`.
- Copie as escolhidas para `trechos/01.mp3`, `trechos/02.mp3`… e rode `montar.py`.

## Ajustes quando a avaliação reclamar

- **v4/v3:** o ritmo e o tom mudam com tags e pontuação (`[slowly]`, `[pause]`, reticências), não com `speed`.
- **v2:** `stability` mais baixa (0,3 a 0,45) deixa mais expressivo e mais alta (0,6 a 0,8) mais estável; `style`
  de 0,1 a 0,3 dá mais emoção; `speed` de 0,9 a 1,1 controla a velocidade.
- **Pronúncia errada:** no v4/v3, troque a palavra pela pronúncia em IPA entre barras (`/ʁe.ˈaw/`); nos outros, reescreva
  como se fala. Gere de novo só aquela frase.

### O que funcionou na prática (5 anúncios de 30 s, eleven_v4)

- **Fala corrida (> 8 sílabas/s em várias frases):** `[slowly]` no começo ajudou pouco (de 64 para 77). Reticências
  nas frases que correram (`Escolhe o bairro… e a taxa…`) resolveram (91) e deram 2 s a mais de narração.
- **Fechamento atropelado** ("Fala com a nossa equipe" a 10 sílabas/s): `[pause]` antes não resolve; `[slowly]` só
  antes da última frase resolve, mas a versão pode errar outro trecho.
- **Emendar versões:** quando uma versão acerta o começo e outra o fim, corte as duas no meio de um silêncio entre
  frases (`silencedetect=noise=-38dB:d=0.12`), deixe ~0,2 s de cada lado e junte com fades de 30 ms. Mesma voz e mesmo
  modelo não deixam emenda audível. Avalie de novo o arquivo emendado.
- **A voz escolhida pesa mais que o texto no ritmo.** Vozes descritas como "viral hook", "fast-paced" ou "Shorts & Reels"
  passaram de 9 sílabas/s mesmo com reticências; trocar por uma voz de comercial mais pausada (no exemplo, "Diego - Confident
  Announcer") resolveu na primeira geração (97). Gere 2 versões de 2 vozes quando a primeira voz correr.
- **Palavra que soa como outra:** "não no achismo" saiu como "machismo" em todas as versões (a transcrição ouviu igual). Junções
  de palavras assim não se corrigem gerando de novo: reescreva a frase ("e não no chute").
- **Frases curtíssimas criadas por reticências** ("O horário de pico… pra escalar a equipe") viram duas frases de 6 a 8 sílabas e a
  medida de ritmo delas fica imprecisa (aparecem como "corrida"). Prefira alongar a frase com uma vírgula.
- **"Tá com cara de propaganda"** (vídeo de perfil, não anúncio): troque voz de locutor ("Announcer", "Ads") por voz
  descrita como "casual", "conversational" ou "everyday", e reescreva o texto em primeira pessoa, com frases de tamanhos
  diferentes e emendas de conversa ("Primeiro…", "Aí vem…", "No fim das contas…"), sem bordão. Gere o mesmo trecho com 3 ou
  4 vozes e deixe o usuário escolher: timbre é gosto.
- **"Tá robótico"** com uma voz que o usuário gostou: meça as pausas entre as frases (`pausas_entre_frases` no
  relatorio.json). Se ficam todas entre 0,25 e 0,5 s (variação < 25%), rode `respirar.py`. Esticar a voz com `rubberband`
  piorou a impressão; `stability` menor (0,0 a 0,3) quase não mudou o ritmo.
- **Diálogo com duas vozes:** `gerar_elevenlabs.py --dialogo dialogo.json` usa `/text-to-dialogue` e gera a conversa inteira numa
  chamada, com a troca de turno natural; avalie com o roteiro completo (as falas juntas, uma por linha) como numa narração comum.
- **Narração inteira numa chamada** dá a fala mais contínua; o tempo de cada cena sai das palavras da transcrição
  (âncoras), não de janelas fixas.

## Pela API (sem o conector)

O conector fica preso ao espaço de trabalho escolhido ao conectar; nenhuma ferramenta troca de espaço. Se os créditos
estão em outro espaço, gere com a chave de API criada nesse espaço (Developers → API Keys, com Text to Speech, Voices e
Models). Peça a chave pelo formulário seguro do ambiente, se houver; nunca grave a chave no repositório nem em logs.

```bash
ELEVENLABS_API_KEY=... python3 scripts/gerar_elevenlabs.py --voz <voice_id> --texto fala.txt --saida takes/C1 \
    --versoes 2 --modelo eleven_v4 --adicionar
```

- Saldo: `GET /v1/user/subscription` (`character_limit - character_count`). Modelos: `GET /v1/models`.
- Vozes da biblioteca pública dão `voice_not_found` até entrarem em "My Voices": `--adicionar` procura em
  `/v1/shared-voices` e adiciona (ocupa uma vaga de voz).
- Usa `/text-to-speech/{voz}/with-timestamps`: além do áudio, grava o alinhamento por caractere (`*.alinhamento.json`).
- Mesmo texto com sementes diferentes (`--semente`) dá versões diferentes; o v4 não tem `speed`.
