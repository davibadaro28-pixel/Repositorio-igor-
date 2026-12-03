# Roteiro: o que dizer e como dizer

## Tipos de vídeo

| Tipo | Onde | Duração | Abertura | Fechamento |
| --- | --- | --- | --- | --- |
| Anúncio | Meta Ads, botão "Enviar mensagem" (WhatsApp) | 25–32 s | gancho na 1ª frase: pergunta, número ou dor | "Toca no botão aqui embaixo e me chama no WhatsApp." |
| Institucional | Instagram, fixado no perfil | 30–42 s | "Oi! A gente é a Sua Hamburgueria…" | "Me chama pelo link da bio." |
| Conteúdo | Instagram, feed e Reels | 35–40 s | curiosidade ("Sabe qual é o segredo…", "Sabia que…") | "Quer ver? Me chama pelo link da bio." |

## Estruturas que funcionaram

**Anúncio (problema → custo → solução na tela → pedido único)**
1. Gancho de 1 frase com a dor ("Quanto custa um pedido errado?").
2. O custo ou o incômodo, de preferência com um número de exemplo tirado das telas ("R$ 16,69 da ficha técnica + R$ 7,00").
3. A solução mostrada no sistema real, com a tela aparecendo quando a voz cita a função.
4. Um único pedido: tocar no botão e mandar mensagem.

**Conteúdo (aprender algo útil → o sistema faz isso)**
1. Pergunta curiosa ou afirmação contraintuitiva ("O lanche que mais vende nem sempre é o que mais lucra").
2. 3 ou 4 pontos numerados (badges 1, 2, 3 no canto), cada um com a tela que prova.
3. "A boa notícia? Você não precisa ser uma rede pra ter isso." / "No sistema da Sua Hamburgueria, isso já vem pronto."
4. Link da bio.

**Formatos já usados** (varie): a conta, POV sexta 21h, demonstração com cronômetro, lista de sinais, quebra de crença,
cliente que sumiu, perguntas no WhatsApp (diálogo com duas vozes), resultado do dia, comparação com o aplicativo, caixinha
de pergunta, institucional, segredo das grandes, margem do lanche, retenção, 4 números, pedido errado, link que responde,
ninguém baixa app, entrega no prejuízo, loja no bolso.

## Texto para a voz (Davi, eleven_v4)
- 70–90 palavras ≈ 30 s; 100–120 ≈ 40 s (depois do `respirar.py`).
- Primeira pessoa e conversa: "a gente", "me chama", "olha só", "vou ser direto". Sem bordão de locutor ("Prazer, nós
  somos…" soou como propaganda; "Oi! A gente é…" ficou natural).
- Frases de tamanhos diferentes. Evite a cadência de lista ("Tem o… Tem o… Tem o…"): use "Primeiro…", "Aí vem…",
  "Tem também…", "No fim das contas…".
- Uma tag no começo: `[relaxed]`. Para frear uma frase que corre: reticências no meio ou `[slowly]` só naquela frase.
- Preços como se escreve: "R$ 199,90" (o v4 lê certo).
- Palavras que viram outras: "no achismo" → "machismo"; "pediu" → "pedir"; "sexta" às vezes transcrita "cesta" (é a
  transcrição, a voz fala certo). Se a avaliação acusar a mesma palavra em todas as versões, reescreva a frase.

## O que pode e o que não pode afirmar
- Pode: o que aparece nas telas (`references/telas.md`) e nos planos: cardápio digital R$ 199,90/mês; sistema + cardápio em
  site R$ 299,90; sistema + cardápio em app R$ 599,90 (ícone da loja no celular do cliente); tráfego pago R$ 999,99/mês,
  soma a qualquer plano, verba dos anúncios paga direto ao Meta; sem comissão por pedido; a gente monta o cardápio.
- Exemplos com números: tirados das telas de demonstração e ditos como exemplo ("Olha esse exemplo, com dados de
  demonstração…"). A conta de comissão usa "números redondos" e avisa que a comissão varia.
- Não pode: depoimento, número de clientes, "aumente suas vendas em X%", nome de marca de aplicativo, funções que o sistema
  não tem. Generalizações sobre "as grandes redes" sem citar nenhuma.

## História (estilo "Ricks Clips")
Análise completa em `marketing/videos-hamburgueria/v30/HISTORIA-ANALISE.md`. Em resumo:

1. paradoxo no primeiro segundo;
2. "Imagina…";
3. a cena;
4. "Como é que pode?" (entre 35% e 60% do vídeo);
5. a pista;
6. uma analogia do dia a dia;
7. a explicação com as telas reais;
8. o fim que responde o começo e revela o sistema.

Uma imagem literal para cada frase. Personagens e lojas fictícios, aplicativo de entrega genérico.
