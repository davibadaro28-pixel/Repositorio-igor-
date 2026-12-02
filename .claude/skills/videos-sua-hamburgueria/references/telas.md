# Telas reais do sistema (`marketing/videos-hamburgueria/telas/`)

Capturas do sistema com dados de demonstração. Painel: 2880×1800 (o `*_longo` é a página inteira, use `rolar`).
Celular: largura 1296. Coordenadas em fração da imagem: `[x, y, largura, altura]`. As que têm nome estão em
`telas/caixas.json` (`CX[...]`) e em `roteiros.py` (`NOVO`, `COZ`, `REL_H`, `REL_B`).

## Cliente (celular)

| Tela | Mostra | Uso |
| --- | --- | --- |
| `p01_menu` | cardápio: "Os mais pedidos", lanches com foto e preço | "o cliente abre o seu link" (`toque=True`) |
| `p02_produto` | Smash Duplo com o ponto da carne | `zoom={'x': 0.4, 'y': 0.67, 's': 2.0}` |
| `p03_adicionais` | adicionais e "Tirar algum ingrediente? Sem cebola" no fim | `zoom={'x': 0.4, 'y': 0.86, 's': 1.9}` |
| `p04_bacon` | bacon marcado | `toque=True` |
| `p06_batata`, `p07_batata_grande` | escolha da batata | |
| `p08_sacola`, `p09_checkout` | sacola; finalizar (entrega/retirada, nome, WhatsApp, bairro) | |
| `p10_endereco` | bairro com a taxa ("Jardim América — R$ 7,00") | `zoom={'x': 0.35, 'y': 0.2, 's': 2.2}` |
| `p11_pagamento` | Pix, dinheiro, cartão | `zoom={'x': 0.4, 'y': 0.74, 's': 1.8}` |
| `p12_recebido` … `p15_saiu` | acompanhamento do pedido | `p15_saiu`: `zoom={'x': 0.45, 'y': 0.5, 's': 1.7}` |
| `c01_menu` … `c06_pronto` | fluxo de combo (`c02_combo`: combo aberto) | |

## Loja (computador)

| Tela | Mostra | Foco / destaque úteis |
| --- | --- | --- |
| `d_inicio` | painel do dia: vendas, pedidos, ticket, gráfico 30 dias, mais vendidos, vendas por canal, estoque baixo | KPIs `[0.19, 0.12, 0.8, 0.22]`; `CX['inicio_ticket']`, `CX['inicio_maisvendidos']`, 1º mais vendido `[0.7278, 0.37, 0.2556, 0.05]` |
| `d_pedidos_antes` / `d_pedidos_depois` | quadro de pedidos; "depois" tem o pedido novo #295 | `foco=pad(NOVO, 0.03, 0.04)`, `destaque={'caixa': NOVO, ...}`, `som='ding'` |
| `h01_recebendo` / `h02_pausado` | quadro com a chave "Recebendo pedidos" / "Pedidos pausados" | chave `[0.1, 0.0, 0.5, 0.25]`, `CX['pedidos_toggle']`; card #290 (Balcão) `[0.521, 0.418, 0.136, 0.176]` |
| `k01_cozinha` / `k02_cozinha_pronto` | tela da cozinha (KDS), com "Carne bem passada" e "Ao ponto" nos cards | `foco=COZ`, `toque=True` |
| `v01_pdv` … `v03_pdv` | balcão (PDV) | `[0.17, 0.05, 0.56, 0.6]`; carrinho `CX['pdv_carrinho']` |
| `g01_produtos` / `g02_esgotado` | cardápio e produtos com **margem** de cada lanche; Smash Triplo esgotado | lista `[0.38, 0.15, 0.6, 0.4]`; linha Smash Clássico (67%) `[0.385, 0.225, 0.6, 0.085]`, Smash Duplo (59,3%) `[0.385, 0.325, 0.6, 0.085]`; `CX['produtos_triplo']` |
| `d_cmv` | custo e CMV de cada lanche | `[0.19, 0.2, 0.62, 0.55]`, coluna CMV `[0.655, 0.255, 0.082, 0.5]` |
| `d_ficha` | ficha técnica do Cheese Bacon (preço R$ 38,90, custo R$ 16,69, CMV 42,9%) | `[0.28, 0.12, 0.44, 0.66]` |
| `d_estoque`, `d_caixa`, `d_fluxo`, `d_contas` | estoque, caixa, fluxo e contas | `[0.19, 0.14, 0.62, 0.5]`; `CX['caixa_gaveta']` |
| `d_clientes` | clientes com abas (quem mais compra, fiéis, compraram 1 vez, **Sumidos**, aniversariantes), pontos e botão de WhatsApp | abas `pad(CX['clientes_abas'], 0.02, 0.06)`, aba Sumidos `CX['clientes_sumidos']`, coluna do WhatsApp `[0.6, 0.25, 0.39, 0.45]` |
| `d_sumidos` | aba Sumidos **vazia** ("Nenhum cliente encontrado") | **não use**: destaque a aba Sumidos em `d_clientes` |
| `d_aniversariantes` | aniversariantes do mês | `pad(CX['aniv_tabela'], 0.01, 0.04)` |
| `d_cupons` | cupons FRETEGRATIS e PRIMEIRACOMPRA (10%, 1ª compra) | `pad(CX['cupons_tabela'], 0.02, 0.04)`; linha PRIMEIRACOMPRA `[0.195, 0.262, 0.79, 0.048]` |
| `d_bairros` | bairros e taxas ("a taxa entra automaticamente") | `[0.19, 0.15, 0.8, 0.5]`, coluna taxa `[0.625, 0.27, 0.105, 0.66]` |
| `d_acerto` | acerto com entregadores (entregas, taxas, a pagar) | `pad(CX['acerto_tabela'], 0.02, 0.06)` |
| `d_entregas` | entregas em andamento | |
| `d_relatorios_longo` | relatórios (página inteira) | topo `rolar=[0, 0]`: faturamento por canal `[0.19, 0.52, 0.8, 0.3]`, destaque `[0.395, 0.6, 0.6, 0.24]`; `rolar=[REL_H, REL_H]` pedidos por horário `[0.19, 0.36, 0.39, 0.3]`; `rolar=[REL_B, REL_B]` entregas por bairro `[0.71, 0.2, 0.28, 0.6]` |
| `site_desktop` | cardápio em site no computador | topo `[0.12, 0.0, 0.76, 0.4]` |

## Outras

| Tela | Mostra |
| --- | --- |
| `e01_entregador`, `e02_entregador_longo` | app do entregador com rota, valor e "Entregue" (`zoom={'x': 0.4, 'y': 0.27, 's': 1.6}`) |
| `m_inicio_longo`, `m_pedidos`, `m_relatorios_longo`, `m_menu_longo` | painel do dono no celular (use `rolar` nas longas) |
| `ad_V02`, `ad_V03`, `ad_V07`, `ad_V22`, `ad_V29`, `ad_V49` | exemplos de anúncios em imagem (carrossel com `rot: 'Exemplos de anúncios'`) |

Para medir uma coordenada nova: recorte a tela com Pillow, desenhe linhas a cada 0,02 da altura e leia a posição (foi
assim que as linhas do cardápio e do cupom foram medidas).
