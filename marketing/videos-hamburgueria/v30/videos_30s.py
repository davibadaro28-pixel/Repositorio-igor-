"""Cinco vídeos de ~30 s para vender a Sua Hamburgueria, cada um com um conceito de anúncio diferente, editados no tempo
da narração (a voz manda: cada cena começa na palavra em que a fala chega nela, e as legendas seguem palavra por palavra).

Conceitos (formatos que mais aparecem entre os anúncios que escalam no Meta, e diferentes entre si de propósito):
  C1 A conta                  resultado/dados: quanto a comissão custa em um ano
  C2 Sexta, 21h               história/POV: o caos no WhatsApp e a mesma noite organizada
  C3 Do clique à entrega      demonstração do sistema real, com cronômetro
  C4 3 sinais                 lista/educativo: "vende bem, mas o dinheiro não sobra"
  C5 Impulsionar não é tráfego  contrário/quebra de crença sobre tráfego pago

Segunda leva (outros formatos, para o Meta ter conceitos bem diferentes entre si):
  C6 O cliente que sumiu      retenção: o cliente que parou de pedir e como chamar de volta (clientes, sumidos, cupons)
  C7 Perguntas no WhatsApp    conversa encenada com duas vozes: o dono pergunta, a Sua Hamburgueria responde as objeções
  C8 23h, loja fechada        resultado do dia no painel: vendas, ticket, mais vendidos, pico, bairros
  C9 Só tem você              comparação com o aplicativo (concorrentes na mesma tela) e o app com o ícone da loja
  C10 Pergunta rápida         caixinha de pergunta + 3 imprevistos resolvidos com um toque (esgotado, pausa, balcão)

Uso:
  python3 videos_30s.py textos                       → falas/<id>.txt (uma frase por linha) e falas/<id>.elevenlabs.txt
  python3 videos_30s.py montar C1 narracao/C1.wav     → ../roteiros/C1.json (cenas com duração, legendas, extras)
                                                       e tempos/C1.json (o tempo de cada palavra)
"""
import json
import re
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
SKILL = AQUI.parents[2] / '.claude' / 'skills' / 'narracao' / 'scripts'
sys.path.insert(0, str(SKILL))
sys.path.insert(0, str(AQUI.parent))

from roteiros import COZ, CX, NOVO, REL_B, REL_H, TOQUE, pad  # noqa: E402

RT_ANUNCIO = 'Exemplos de anúncios'


def T(ancora, img, **k):
    d = {'img': img, 'ancora': ancora}
    d.update(k)
    if d.get('toque') is True:          # o ponto do toque gravado na captura da tela
        d['toque'] = TOQUE[img]
    return d


V = {
    'C1': {
        'titulo': 'A conta', 'paleta': 'creme', 'musica': 'boombap',
        'voz': {'elevenlabs': ('F6z5r8W1ZxTsvUyVlvpG', 'Samuel - Deep & Corporate'), 'kokoro': 'pm_santa'},
        'fala': '[confident] Faz essa conta comigo. Pedido médio de R$ 50. Seiscentos pedidos por mês. Se o aplicativo fica com 23%, são '
                'R$ 6.900 por mês. Em um ano, passa de R$ 82 mil. Agora pensa: e se metade viesse pelo seu próprio cardápio? Sem comissão. '
                'Mensalidade fixa de R$ 199,90. O cliente pede pelo seu link, e o pedido cai direto no seu painel. Manda uma mensagem, e a gente '
                'faz essa conta com os seus números.',
        'cenas': [
            {'ancora': 'Faz essa conta', 'tipo': 'texto', 'texto': 'Faz essa *conta* comigo.', 'etiqueta': 'Para donos de hamburgueria', 'sem_legenda': True},
            {'ancora': 'Pedido médio', 'tipo': 'conta', 'titulo': 'EXEMPLO COM NÚMEROS REDONDOS',
             'linhas': [{'rotulo': 'Pedido médio', 'valor': 50, 'prefixo': 'R$ ', 'ancora': 'Pedido médio'},
                        {'rotulo': 'Pedidos por mês', 'valor': 600, 'ancora': 'Seiscentos'},
                        {'rotulo': 'Comissão de 23%', 'valor': 6900, 'prefixo': 'R$ ', 'sufixo': '/mês', 'tipo': 'tot', 'ancora': 'são'},
                        {'rotulo': 'Em 12 meses', 'valor': 82800, 'prefixo': 'R$ ', 'tipo': 'ano', 'ancora': 'Em um ano'}],
             'rodape': 'A comissão muda conforme o aplicativo e o plano.', 'leg_y': 1420},
            {'ancora': 'Agora pensa', 'tipo': 'texto', 'texto': 'E se *metade* viesse pelo seu próprio cardápio?', 'foto': 'smash-duplo', 'sem_legenda': True},
            {'ancora': 'Sem comissão', 'tipo': 'preco', 'plano': 'Cardápio digital', 'valor': '199,90', 'texto': 'Mensalidade fixa',
             'itens': ['Sem comissão por pedido', 'Pedidos em tempo real', 'Link e QR Code'], 'leg_y': 1420},
            {'ancora': 'O cliente pede', 'tipo': 'celular', 'telas': [T('O cliente pede', 'p01_menu', toque=True), T('seu link', 'p02_produto', toque=True)]},
            {'ancora': 'e o pedido cai', 'tipo': 'painel', 'telas': [T('e o pedido cai', 'd_pedidos_depois', foco=pad(NOVO, 0.03, 0.04), destaque={'caixa': NOVO, 'rotulo': 'Pedido novo'}, som='ding')]},
            {'ancora': 'Manda uma mensagem', 'tipo': 'marca', 'linha': 'Cardápio digital sem comissão', 'botao': 'Faça a conta com a gente', 'rodape': 'Fale com a nossa equipe no WhatsApp', 'leg_y': 1290},
        ],
    },
    'C2': {
        'titulo': 'Sexta, 21h', 'paleta': 'noite', 'musica': 'house',
        'voz': {'elevenlabs': ('RPK3rjRcGgrmLKag7pHZ', 'Viviane - Vendedora Simpática e Natural'), 'kokoro': 'pf_dora'},
        'fala': '[tired] Sexta, nove da noite. O WhatsApp não para de apitar. Um quer sem cebola, outro pergunta o preço, outro cobra o lanche. '
                'E você anotando tudo no papel, com a chapa cheia. [relieved] Agora, a mesma sexta com a Sua Hamburgueria. O pedido chega pronto, '
                'do jeito que o cliente escolheu. A cozinha vê tudo na tela, na ordem certa. O motoboy sai com a rota. E você só acompanha. '
                'Quer ver isso na sua loja? Fala com a gente.',
        'cenas': [
            {'ancora': 'Sexta, nove', 'tipo': 'relogio', 'dia': 'Sexta-feira', 'de': '20:59', 'para': '21:00'},
            {'ancora': 'O WhatsApp', 'tipo': 'avisos', 'texto': 'O WhatsApp *não para.*', 'tela': False, 'rotulo': 'Ilustração', 'passo': 0.5,
             'itens': [['WhatsApp · Carlos', 'Tem sem cebola?', '21:00', 'vd'], ['WhatsApp · Ana', 'Quanto tá o combo?', '21:00', 'vd'],
                       ['WhatsApp · Rafael', 'Meu lanche não chegou ainda', '21:01', 'vd'], ['WhatsApp · Júlia', 'Aceita Pix?', '21:01', 'vd']],
             'ancoras_itens': ['O WhatsApp', 'Um quer', 'outro pergunta', 'outro cobra'], 'leg_y': 1420},
            {'ancora': 'E você anotando', 'tipo': 'nota', 'nota': 'smash duplo\nsem cebola!!\n+ bacon\nentrega?? pix??', 'texto': 'E você *anotando no papel.*', 'atraso': 0.5, 'sem_legenda': True},
            {'ancora': 'Agora, a mesma', 'tipo': 'texto', 'texto': 'A mesma sexta, *organizada.*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'O pedido chega', 'tipo': 'painel', 'telas': [T('O pedido chega', 'd_pedidos_depois', foco=pad(NOVO, 0.03, 0.04), destaque={'caixa': NOVO, 'rotulo': 'Pedido novo'}, som='ding')]},
            {'ancora': 'A cozinha vê', 'tipo': 'painel', 'telas': [T('A cozinha vê', 'k01_cozinha', foco=COZ, toque=True), T('na ordem certa', 'k02_cozinha_pronto', foco=COZ, som='success')]},
            {'ancora': 'O motoboy sai', 'tipo': 'celular', 'telas': [T('O motoboy sai', 'e01_entregador', zoom={'x': 0.4, 'y': 0.27, 's': 1.6})]},
            {'ancora': 'E você só', 'tipo': 'celular', 'telas': [T('E você só', 'm_inicio_longo', rolar=[0, 0.3])]},
            {'ancora': 'Quer ver isso', 'tipo': 'marca', 'linha': 'Pedidos, cozinha e entrega num sistema só', 'botao': 'Ver na minha loja', 'rodape': 'Fale com a gente no WhatsApp', 'leg_y': 1290},
        ],
    },
    'C3': {
        'titulo': 'Do clique à entrega', 'paleta': None, 'musica': 'pop',
        'voz': {'elevenlabs': ('gHd1exuPmjC5yOMlzA9t', 'Cajó - Natural, Articulate Brazilian'), 'kokoro': 'pm_alex'},
        # reticências seguram o ritmo da Cajó (sem elas a voz passa de 8 sílabas/s e o vídeo fica com 26 s)
        'fala': '[warmly] Olha… o caminho de um pedido no seu delivery. O cliente abre o seu link e escolhe o lanche: ponto da carne, adicional de '
                'bacon, batata grande. Escolhe o bairro… e a taxa de entrega entra sozinha. Paga no Pix. Na mesma hora, o pedido apita no seu '
                'painel. A cozinha vê na tela… e marca como pronto. O motoboy recebe a rota… e o valor. E o cliente acompanha tudo… pelo '
                'celular. Teste esse mesmo sistema agora, no nosso site.',
        'cenas': [
            {'ancora': 'Olha o caminho', 'tipo': 'texto', 'texto': 'Do clique à entrega, *em tempo real.*', 'etiqueta': 'Sistema real · dados de demonstração', 'sem_legenda': True},
            {'ancora': 'O cliente abre', 'tipo': 'celular', 'telas': [
                T('O cliente abre', 'p01_menu', toque=True), T('ponto da carne', 'p02_produto', zoom={'x': 0.4, 'y': 0.67, 's': 2.0}),
                T('adicional de', 'p04_bacon', toque=True), T('batata grande', 'p07_batata_grande', toque=True)]},
            {'ancora': 'Escolhe o bairro', 'tipo': 'celular', 'telas': [
                T('Escolhe o bairro', 'p10_endereco', zoom={'x': 0.35, 'y': 0.2, 's': 2.2}), T('Paga no Pix', 'p11_pagamento', zoom={'x': 0.4, 'y': 0.74, 's': 1.8})]},
            {'ancora': 'Na mesma hora', 'tipo': 'painel', 'telas': [T('Na mesma hora', 'd_pedidos_depois', foco=pad(NOVO, 0.03, 0.04), destaque={'caixa': NOVO, 'rotulo': 'Pedido novo'}, som='ding')]},
            {'ancora': 'A cozinha vê', 'tipo': 'painel', 'telas': [T('A cozinha vê', 'k01_cozinha', foco=COZ, toque=True), T('marca como pronto', 'k02_cozinha_pronto', foco=COZ, som='success')]},
            {'ancora': 'O motoboy recebe', 'tipo': 'celular', 'telas': [T('O motoboy recebe', 'e01_entregador', zoom={'x': 0.4, 'y': 0.27, 's': 1.6})]},
            {'ancora': 'E o cliente acompanha', 'tipo': 'celular', 'telas': [T('E o cliente acompanha', 'p15_saiu', zoom={'x': 0.45, 'y': 0.5, 's': 1.7})]},
            {'ancora': 'Teste esse mesmo', 'tipo': 'marca', 'linha': 'Cardápio, painel, cozinha e entrega', 'botao': 'Testar o sistema', 'rodape': 'Demonstração aberta no nosso site', 'leg_y': 1290},
        ],
        'extras': [{'tipo': 'crono', 'de_cena': 1, 'ate_cena': 6}],
    },
    'C4': {
        'titulo': '3 sinais', 'paleta': 'mostarda', 'musica': 'funk',
        'voz': {'elevenlabs': ('Vt2wXa5zSaS5HQMb3E9Q', 'Marianne - Advertisement'), 'kokoro': 'pf_dora'},
        'fala': 'Três sinais de que a sua hamburgueria vende bem, mas o dinheiro não sobra. Um: você não sabe quanto custa o seu lanche. Sem '
                'ficha técnica, o preço é chute. Dois: o pão acaba no meio da sexta, e ninguém avisou. Três: no fim da noite, o caixa nunca bate. '
                'Viu dois desses? O problema não é venda. É controle. O nosso sistema mostra o custo de cada lanche, avisa o estoque e fecha o '
                'caixa. Fala com a gente.',
        'cenas': [
            {'ancora': 'Três sinais', 'tipo': 'texto', 'texto': '3 sinais de que *o dinheiro não sobra*', 'etiqueta': 'Dono de hamburgueria', 'sem_legenda': True},
            {'ancora': 'Um: você', 'tipo': 'burger', 'texto': 'Quanto custa *o seu lanche?*', 'rotulo': 'Ilustração 3D',
             'camadas': [{'camada': 'pao_cima', 'nome': 'Pão', 'valor': 'R$ ?'}, {'camada': 'bacon', 'nome': 'Bacon', 'valor': 'R$ ?'},
                         {'camada': 'queijo', 'nome': 'Cheddar', 'valor': 'R$ ?'}, {'camada': 'carne', 'nome': 'Blend', 'valor': 'R$ ?'}],
             'total': 'Preço no chute', 'explode': 0.9, 'leg_y': 1420},
            {'ancora': 'Dois: o pão', 'tipo': 'nota', 'nota': 'ACABOU O PÃO!!\n(sexta, 21h40)', 'texto': 'E *ninguém avisou.*', 'atraso': 0.6, 'sem_legenda': True},
            {'ancora': 'Três: no fim', 'tipo': 'conta', 'titulo': 'FECHAMENTO DO CAIXA · EXEMPLO',
             'linhas': [{'rotulo': 'No sistema', 'valor': 1840, 'prefixo': 'R$ ', 'ancora': 'no fim'},
                        {'rotulo': 'Na gaveta', 'valor': 1712, 'prefixo': 'R$ ', 'ancora': 'da noite'},
                        {'rotulo': 'Diferença', 'valor': 128, 'prefixo': '− R$ ', 'tipo': 'tot', 'ancora': 'nunca bate'}], 'leg_y': 1420},
            {'ancora': 'Viu dois', 'tipo': 'texto', 'texto': 'Não é venda. *É controle.*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'O nosso sistema', 'tipo': 'painel', 'telas': [
                T('mostra o custo', 'd_cmv', foco=[0.19, 0.2, 0.62, 0.55], destaque={'caixa': [0.655, 0.255, 0.082, 0.5], 'rotulo': 'CMV'}),
                T('avisa o estoque', 'd_estoque', foco=[0.19, 0.14, 0.62, 0.5]),
                T('fecha o caixa', 'd_caixa', foco=pad(CX['caixa_gaveta'], 0.03, 0.04))]},
            {'ancora': 'Fala com a gente', 'tipo': 'marca', 'linha': 'Custo, estoque e caixa sob controle', 'botao': 'Fale com a equipe', 'rodape': 'Sistema + cardápio a partir de <b>R$ 299,90</b>/mês', 'leg_y': 1290},
        ],
        'extras': [{'tipo': 'badge', 'texto': '1', 'cena': 1}, {'tipo': 'badge', 'texto': '2', 'cena': 2}, {'tipo': 'badge', 'texto': '3', 'cena': 3}],
    },
    'C5': {
        'titulo': 'Impulsionar não é tráfego', 'paleta': 'vinho', 'musica': 'trap',
        'voz': {'elevenlabs': ('PKoLMZQNTkKzc8W7Fy4P', 'Mateus - Anúncio, Notícia e Explicação'), 'kokoro': 'pm_alex'},
        'fala': '[confident] Impulsionar post não é tráfego pago. O botão azul compra curtida, não pedido. Tráfego de verdade fala com quem está com '
                'fome, hoje, perto da sua loja. A gente cria vídeos pra sua hamburgueria, testa vários ângulos e mede quanto custa cada conversa '
                'que chega no seu WhatsApp. E quando o cliente chama, o seu cardápio digital fecha o pedido. Tráfego pago por R$ 999,99 por mês, '
                'somando a qualquer plano. [slowly] Fala com a nossa equipe.',   # sem [slowly] o fechamento sai a 10 sílabas/s
        'cenas': [
            {'ancora': 'Impulsionar post', 'tipo': 'botao', 'texto': 'Impulsionar *não é* tráfego pago.', 'foto': 'smash-duplo', 'carimbo': 'curtida ≠ pedido',
             'ancora_carimbo': 'compra curtida', 'sem_legenda': True},
            {'ancora': 'Tráfego de verdade', 'tipo': 'texto', 'texto': 'Quem está *com fome*, hoje, perto da sua loja.', 'foto': 'cheese-bacon', 'sem_legenda': True},
            {'ancora': 'A gente cria', 'tipo': 'carrossel', 'rot': RT_ANUNCIO, 'telas': [
                {'img': 'ad_V07', 'legenda': 'Vídeos para *hamburgueria*'}, {'img': 'ad_V03', 'legenda': 'Vários *ângulos*'}, {'img': 'ad_V02', 'legenda': 'Cada um com *um problema*'}]},
            {'ancora': 'e mede', 'tipo': 'lista', 'texto': 'Todo mês, *você vê*:', 'icone': 'ok',
             'itens': ['Quanto investiu', 'Quantas conversas chegaram', 'Quanto custou cada uma'], 'ancoras_itens': ['e mede', 'quanto custa', 'que chega'], 'leg_y': 1420},
            {'ancora': 'E quando o cliente', 'tipo': 'chat', 'nome': 'cliente.novo', 'gap': 0.45,
             'msgs': [['r', 'Oi! Vi o vídeo de vocês'], ['r', 'Tem smash duplo hoje?'], ['l', 'Tem sim! Pede pelo link 👇']], 'leg_y': 1420},
            {'ancora': 'o seu cardápio', 'tipo': 'celular', 'telas': [T('o seu cardápio', 'p01_menu', toque=True), T('fecha o pedido', 'p12_recebido')]},
            {'ancora': 'Tráfego pago por', 'tipo': 'preco', 'plano': 'Tráfego pago', 'valor': '999,99', 'texto': 'Soma a qualquer plano',
             'itens': ['Criação dos vídeos', 'Gestão das campanhas', 'Relatório mensal'], 'nota': 'A verba dos anúncios é paga direto ao Meta.', 'leg_y': 1420},
            {'ancora': 'Fala com a nossa', 'tipo': 'marca', 'linha': 'Anúncios que trazem conversa', 'botao': 'Fale com a equipe', 'rodape': 'Tráfego, cardápio e sistema', 'leg_y': 1290},
        ],
    },
    # ------------------------------------------------------------------ segunda leva (C6–C10)
    'C6': {
        'titulo': 'O cliente que sumiu', 'paleta': 'azul', 'musica': 'boombap',
        'voz': {'elevenlabs': ('Pxxu743NJcLUqO1QxfD6', 'Isabela - Commercial & Corporate'), 'kokoro': 'pf_dora'},
        'fala': '[warmly] Lembra daquele cliente que pedia toda sexta? Faz um mês que ele sumiu. E se ele pedia pelo aplicativo, você nem '
                'tem o telefone dele. No sistema da Sua Hamburgueria, todo pedido vira cadastro: nome, telefone e tudo o que o cliente já '
                'comprou. Com um toque, você vê quem sumiu há mais de trinta dias e quem faz aniversário no mês. Aí é só mandar uma mensagem '
                'pronta no WhatsApp, com um cupom. Chama a gente, e traz esse cliente de volta.',
        'cenas': [
            {'ancora': 'Lembra daquele', 'tipo': 'texto', 'texto': 'Lembra daquele cliente *de toda sexta?*', 'foto': 'smash-duplo',
             'etiqueta': 'Para donos de hamburgueria', 'sem_legenda': True},
            {'ancora': 'Faz um mês', 'tipo': 'numero', 'antes': 'Último pedido há', 'de': 0, 'para': 30, 'sufixo': ' dias', 'conta': 0.9,
             'texto': 'E ele *não voltou.*', 'sem_legenda': True},
            {'ancora': 'E se ele', 'tipo': 'texto', 'texto': 'E o telefone *dele?*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'No sistema da', 'tipo': 'painel', 'telas': [
                T('No sistema da', 'd_clientes', foco=[0.19, 0.25, 0.7, 0.45]),
                T('tudo o que', 'd_clientes', foco=[0.55, 0.26, 0.44, 0.5])]},
            {'ancora': 'Com um toque', 'tipo': 'painel', 'telas': [
                T('Com um toque', 'd_clientes', foco=pad(CX['clientes_abas'], 0.02, 0.06), destaque={'caixa': CX['clientes_sumidos'], 'rotulo': 'Sumidos'}),
                T('quem faz aniversário', 'd_aniversariantes', foco=pad(CX['aniv_tabela'], 0.01, 0.04))]},
            {'ancora': 'Aí é só', 'tipo': 'painel', 'telas': [
                T('Aí é só', 'd_aniversariantes', foco=[0.6, 0.25, 0.39, 0.45]),
                T('com um cupom', 'd_cupons', foco=pad(CX['cupons_tabela'], 0.02, 0.04))]},
            {'ancora': 'Chama a gente', 'tipo': 'marca', 'linha': 'Clientes que voltam a pedir', 'botao': 'Trazer clientes de volta',
             'rodape': 'Fale com a nossa equipe no WhatsApp', 'leg_y': 1290},
        ],
    },
    'C7': {
        'titulo': 'Perguntas no WhatsApp', 'paleta': 'floresta', 'musica': 'pop',
        # diálogo: o dono pergunta, a atendente da Sua Hamburgueria responde (duas vozes, gerado de uma vez)
        'dialogo': [
            ('dono', '[curious] Oi! Vocês cobram comissão por pedido?'),
            ('atendente', '[warmly] Não! É mensalidade fixa. O cardápio digital sai por R$ 199,90 por mês.'),
            ('dono', 'E o meu cliente vai saber usar?'),
            ('atendente', 'Vai sim. Ele escolhe o lanche, os adicionais, e paga no Pix. Igual aplicativo, só que a loja é sua.'),
            ('dono', 'E quem monta o cardápio?'),
            ('atendente', 'A gente monta, com as suas fotos e os seus preços.'),
            ('dono', 'Dá pra ver funcionando?'),
            ('atendente', '[excited] Dá! Manda uma mensagem que a gente te mostra.'),
        ],
        'vozes': {'dono': ('BECjFqjKpX1jVslC0trK', 'Gabriel - Casual'), 'atendente': ('RGymW84CSmfVugnA5tvA', 'Roberta - Smooth and Confident')},
        'voz': {'elevenlabs': ('RGymW84CSmfVugnA5tvA', 'Roberta - Smooth and Confident (+ Gabriel - Casual)'), 'kokoro': 'pf_dora'},
        'cenas': [
            {'ancora': 'Oi! Vocês', 'tipo': 'chat', 'nome': 'Sua Hamburgueria', 'texto': 'Perguntas que *todo dono* faz',
             'msgs': [['l', 'Vocês cobram comissão por pedido?'], ['r', 'Não! Mensalidade fixa 😉']], 'ancoras_itens': ['Oi! Vocês', 'Não! É'], 'sem_legenda': True},
            {'ancora': 'O cardápio digital', 'tipo': 'preco', 'plano': 'Cardápio digital', 'valor': '199,90', 'texto': 'Mensalidade fixa',
             'itens': ['Sem comissão por pedido', 'Pedidos em tempo real', 'Link e QR Code'], 'leg_y': 1420},
            {'ancora': 'E o meu cliente', 'tipo': 'chat', 'nome': 'Sua Hamburgueria',
             'msgs': [['l', 'E o meu cliente vai saber usar?'], ['r', 'Vai sim! É igual aplicativo 👇']], 'ancoras_itens': ['E o meu cliente', 'Vai sim'], 'sem_legenda': True},
            {'ancora': 'Ele escolhe', 'tipo': 'celular', 'telas': [
                T('Ele escolhe', 'p01_menu', toque=True), T('os adicionais', 'p04_bacon', toque=True),
                T('paga no Pix', 'p11_pagamento', zoom={'x': 0.4, 'y': 0.74, 's': 1.8})]},
            {'ancora': 'E quem monta', 'tipo': 'chat', 'nome': 'Sua Hamburgueria',
             'msgs': [['l', 'E quem monta o cardápio?'], ['r', 'A gente monta 🙌']], 'ancoras_itens': ['E quem monta', 'A gente monta'], 'sem_legenda': True},
            {'ancora': 'com as suas fotos', 'tipo': 'painel', 'telas': [T('com as suas fotos', 'g01_produtos', foco=[0.38, 0.15, 0.6, 0.5])]},
            {'ancora': 'Dá pra ver', 'tipo': 'chat', 'nome': 'Sua Hamburgueria',
             'msgs': [['l', 'Dá pra ver funcionando?'], ['r', 'Dá! Chama a gente 👋']], 'ancoras_itens': ['Dá pra ver', 'Dá! Manda'], 'sem_legenda': True},
            {'ancora': 'Manda uma mensagem', 'tipo': 'marca', 'linha': 'Cardápio digital sem comissão', 'botao': 'Tirar minhas dúvidas',
             'rodape': 'Fale com a nossa equipe no WhatsApp', 'leg_y': 1290},
        ],
    },
    'C8': {
        'titulo': '23h, loja fechada', 'paleta': 'noite', 'musica': 'lofi',
        'voz': {'elevenlabs': ('FB9t7w9dj2IYiysoM5p6', 'Paulo - Natural Brazilian Voice'), 'kokoro': 'pm_santa'},
        'fala': 'Onze da noite. Loja fechada. Você sabe quanto vendeu hoje? No painel da Sua Hamburgueria, a resposta já está pronta: vendas do '
                'dia, número de pedidos e ticket médio. Os lanches que mais saíram, e a margem de cada um. O horário de pico, pra você escalar '
                'a equipe. E os bairros que mais pedem, pra saber onde anunciar. Decisão com número, e não no chute. Sistema e cardápio por '
                'R$ 299,90 por mês. [slowly] Fala com a gente.',
        'cenas': [
            {'ancora': 'Onze da noite', 'tipo': 'relogio', 'dia': 'SEXTA-FEIRA', 'de': '22:59', 'para': '23:00', 'texto': 'Loja *fechada.*', 'sem_legenda': True},
            {'ancora': 'Você sabe', 'tipo': 'texto', 'texto': 'Quanto você *vendeu hoje?*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'No painel da', 'tipo': 'painel', 'telas': [
                T('No painel da', 'd_inicio'),
                T('vendas do', 'd_inicio', foco=[0.19, 0.12, 0.8, 0.22]),
                T('e ticket médio', 'd_inicio', foco=pad(CX['inicio_ticket'], 0.05, 0.05), destaque={'caixa': CX['inicio_ticket'], 'rotulo': 'Ticket médio'})]},
            {'ancora': 'Os lanches que', 'tipo': 'painel', 'telas': [
                T('Os lanches que', 'd_inicio', foco=pad(CX['inicio_maisvendidos'], 0.02, 0.03), destaque={'caixa': CX['inicio_maisvendidos'], 'rotulo': 'Mais vendidos'}),
                T('e a margem', 'g01_produtos', foco=[0.38, 0.2, 0.6, 0.45])]},
            {'ancora': 'O horário de pico', 'tipo': 'painel', 'telas': [
                T('O horário de pico', 'd_relatorios_longo', rolar=[REL_H, REL_H], foco=[0.19, 0.36, 0.39, 0.3])]},
            {'ancora': 'E os bairros', 'tipo': 'painel', 'telas': [
                T('E os bairros', 'd_relatorios_longo', rolar=[REL_B, REL_B], foco=[0.71, 0.2, 0.28, 0.6])]},
            {'ancora': 'Decisão com número', 'tipo': 'texto', 'texto': 'Decisão com *número.* Não no chute.', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'Sistema e cardápio', 'tipo': 'preco', 'plano': 'Sistema + cardápio', 'valor': '299,90', 'texto': 'Tudo num lugar só',
             'itens': ['Painel do dia e relatórios', 'Caixa, estoque e financeiro', 'Cardápio digital sem comissão'], 'leg_y': 1420},
            {'ancora': 'Fala com a gente', 'tipo': 'marca', 'linha': 'O seu delivery em números', 'botao': 'Ver o painel',
             'rodape': 'Demonstração com a nossa equipe', 'leg_y': 1290},
        ],
    },
    'C9': {
        'titulo': 'Só tem você', 'paleta': 'creme', 'musica': 'house',
        'voz': {'elevenlabs': ('RqO9a86p7KIlAA8RMw0I', 'Betina - Commercial & Vibrant'), 'kokoro': 'pf_dora'},
        'fala': '[confident] No aplicativo, o seu lanche divide a tela com dezenas de concorrentes. Promoção do vizinho, frete grátis do outro, '
                'e o cliente rolando. No seu cardápio digital, só tem você: seus lanches, suas fotos, seus combos. Nenhum concorrente do lado. '
                'E no plano com app, o ícone da sua loja fica na tela do celular do cliente. Ele toca… e já cai no seu cardápio. App próprio '
                'por R$ 599,90 por mês, sem comissão. [slowly] Fala com a gente.',
        'cenas': [
            {'ancora': 'No aplicativo', 'tipo': 'texto', 'texto': 'Seu lanche *do lado de dezenas* de concorrentes.', 'foto': 'cheese-bacon', 'sem_legenda': True},
            {'ancora': 'Promoção do vizinho', 'tipo': 'split', 'texto': 'Na mesma tela:', 'rotulos': ['No aplicativo', 'No seu cardápio'],
             'antes': ['Dezenas de lojas', 'Promoção do vizinho', 'Frete grátis do outro'], 'depois': ['Só a sua loja', 'Suas promoções', 'Seus combos'],
             'ancora_depois': 'No seu cardápio', 'leg_y': 1500},
            {'ancora': 'seus lanches', 'tipo': 'celular', 'telas': [T('seus lanches', 'p01_menu'), T('seus combos', 'c02_combo')]},
            {'ancora': 'E no plano', 'tipo': 'appicone', 'ancora_menu': 'Ele toca', 'legenda1': 'O ícone *da sua loja*', 'legenda2': 'Tocou, *abriu o seu cardápio*',
             'rotulo': 'Ilustração · o cardápio que abre é a tela real'},
            {'ancora': 'App próprio', 'tipo': 'preco', 'plano': 'Sistema + cardápio em app', 'valor': '599,90', 'texto': 'App com o seu ícone',
             'itens': ['Ícone da loja no celular do cliente', 'Sem comissão por pedido', 'Sistema de gestão incluso'], 'leg_y': 1420},
            {'ancora': 'Fala com a gente', 'tipo': 'marca', 'linha': 'Um cardápio só seu', 'botao': 'Quero o meu app',
             'rodape': 'Cardápio em site a partir de <b>R$ 199,90</b>/mês', 'leg_y': 1290},
        ],
    },
    'C10': {
        'titulo': 'Pergunta rápida', 'paleta': 'mostarda', 'musica': 'trap',
        'voz': {'elevenlabs': ('rpNe0HOx7heUulPiOEaG', 'Diego - Confident Announcer'), 'kokoro': 'pm_alex'},   # Marcio e Gabriel (Shorts) corriam demais
        'fala': 'Pergunta rápida: o smash triplo acabou no meio da sexta. O que você faz? Avisa cliente por cliente? No sistema, é um toque… e o '
                'lanche fica esgotado no cardápio. A cozinha lotou? Outro toque… pausa os pedidos online, até a equipe respirar. Chegou gente no '
                'balcão? Lança no PDV… e o pedido entra no mesmo quadro do delivery. Três imprevistos, três toques. Fala com a gente e veja '
                'funcionando.',
        'cenas': [
            {'ancora': 'Pergunta rápida', 'tipo': 'pergunta', 'pergunta': 'Acabou o smash triplo no meio da sexta. E agora?',
             'resposta': 'aviso cliente por cliente 😩', 'ancora_resposta': 'Avisa cliente', 'sem_legenda': True},
            {'ancora': 'No sistema', 'tipo': 'painel', 'telas': [
                T('No sistema', 'g01_produtos', foco=[0.38, 0.3, 0.6, 0.38], toque=True),
                T('fica esgotado', 'g02_esgotado', foco=[0.38, 0.3, 0.6, 0.38], destaque={'caixa': CX['produtos_triplo'], 'rotulo': 'Esgotado'})]},
            {'ancora': 'A cozinha lotou', 'tipo': 'painel', 'telas': [
                T('A cozinha lotou', 'h01_recebendo'),
                T('Outro toque', 'h01_recebendo', foco=[0.1, 0.0, 0.5, 0.25], toque=True),
                T('pausa os pedidos', 'h02_pausado', foco=[0.1, 0.0, 0.5, 0.25], destaque={'caixa': CX['pedidos_toggle'], 'rotulo': 'Pausado'})]},
            {'ancora': 'Chegou gente', 'tipo': 'painel', 'telas': [
                T('Chegou gente', 'v01_pdv', toque=True, foco=[0.17, 0.05, 0.56, 0.6]),
                T('Lança no PDV', 'v02_pdv', toque=True, foco=[0.17, 0.05, 0.56, 0.6]),
                T('e o pedido entra', 'h01_recebendo', foco=[0.33, 0.2, 0.45, 0.45], destaque={'caixa': [0.521, 0.418, 0.136, 0.176], 'rotulo': 'Balcão'})]},
            {'ancora': 'Três imprevistos', 'tipo': 'texto', 'texto': '3 imprevistos. *3 toques.*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'Fala com a gente', 'tipo': 'marca', 'linha': 'Sexta sem susto', 'botao': 'Ver funcionando',
             'rodape': 'Sistema + cardápio a partir de <b>R$ 299,90</b>/mês', 'leg_y': 1290},
        ],
        'extras': [{'tipo': 'badge', 'texto': '1', 'cena': 1}, {'tipo': 'badge', 'texto': '2', 'cena': 2}, {'tipo': 'badge', 'texto': '3', 'cena': 3}],
    },
    # ------------------------------------------------------------------ Instagram (orgânico): série institucional
    # Tom de conversa, não de anúncio: primeira pessoa, frases curtas, sem bordão, voz de gente (não de locutor).
    'I1': {
        'titulo': 'O que é a Sua Hamburgueria', 'paleta': None, 'musica': 'lofi',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},   # escolhida pelo usuário entre 4 amostras
        'fala': '[relaxed] Oi! A gente é a Sua Hamburgueria. Deixa eu te contar o que a gente faz. Basicamente, a gente trabalha só com '
                'hamburgueria, e junta num lugar só tudo o que o seu delivery precisa. Primeiro, o cardápio digital: é o link onde o seu '
                'cliente faz o pedido, e você não paga comissão. Aí vem o sistema, que organiza os pedidos, a cozinha, o caixa e o estoque. '
                'Tem também o site da sua loja. E o tráfego pago, que é a gente cuidando dos anúncios pra sua loja aparecer pra quem tá com '
                'fome ali perto. No fim das contas, você cuida do lanche, e a gente cuida do resto. O link tá na bio.',
        'cenas': [
            {'ancora': 'Oi! A gente', 'tipo': 'texto', 'texto': 'Oi! A gente é a *Sua Hamburgueria.*', 'etiqueta': 'Quem somos', 'sem_legenda': True},
            {'ancora': 'Deixa eu te', 'tipo': 'texto', 'texto': 'Deixa eu te contar *o que a gente faz.*', 'sem_legenda': True},
            {'ancora': 'a gente trabalha', 'tipo': 'texto', 'texto': 'Só *hamburgueria.*', 'foto': 'smash-duplo', 'sem_legenda': True},
            {'ancora': 'e junta num', 'tipo': 'texto', 'texto': 'Tudo o que o delivery precisa, *num lugar só.*', 'sem_legenda': True},
            {'ancora': 'Primeiro, o cardápio', 'tipo': 'celular', 'telas': [T('Primeiro, o cardápio', 'p01_menu', toque=True), T('faz o pedido', 'p02_produto', toque=True)]},
            {'ancora': 'Aí vem o sistema', 'tipo': 'painel', 'telas': [
                T('Aí vem o sistema', 'd_pedidos_depois'), T('a cozinha, o', 'k01_cozinha', foco=COZ), T('e o estoque', 'd_estoque', foco=[0.19, 0.14, 0.62, 0.5])]},
            {'ancora': 'Tem também o site', 'tipo': 'painel', 'telas': [T('Tem também o site', 'site_desktop', foco=[0.12, 0.0, 0.76, 0.4])]},
            {'ancora': 'E o tráfego pago', 'tipo': 'carrossel', 'rot': RT_ANUNCIO, 'telas': [
                {'img': 'ad_V07', 'legenda': 'Anúncios *da sua loja*'}, {'img': 'ad_V22', 'legenda': 'Pra quem tá *com fome*'}, {'img': 'ad_V29', 'legenda': 'Ali *perto*'}]},
            {'ancora': 'No fim das contas', 'tipo': 'texto', 'texto': 'Você cuida do *lanche.* A gente cuida *do resto.*', 'sem_legenda': True},
            {'ancora': 'O link tá', 'tipo': 'marca', 'linha': 'Cardápio, sistema, site e tráfego para hamburguerias', 'botao': 'Link na bio',
             'rodape': 'Fale com a gente no WhatsApp', 'leg_y': 1290},
        ],
    },
    'I2': {
        'titulo': 'Como funciona na prática', 'paleta': None, 'musica': 'lofi',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},   # escolhida pelo usuário entre 4 amostras
        'fala': '[relaxed] Quer ver como funciona na prática? Vou te mostrar o caminho de um pedido, do começo ao fim. Começa no anúncio. A '
                'gente faz os vídeos e mostra a sua loja pra quem tá com fome ali perto. Aí o cliente chama no WhatsApp, e você manda o link '
                'do cardápio. Ele escolhe o lanche, coloca um bacon, paga no Pix, e pronto. Na hora, o pedido apita no seu painel. A cozinha '
                'já vê na tela, e o motoboy sai com a rota. E no fim do dia, você vê quanto vendeu e por onde veio cada pedido. É tudo '
                'ligado. Quer ver isso com o seu cardápio? Me chama pelo link da bio.',
        'cenas': [
            {'ancora': 'Quer ver como', 'tipo': 'texto', 'texto': 'O caminho *de um pedido*', 'etiqueta': 'Como funciona', 'sem_legenda': True},
            {'ancora': 'Começa no anúncio', 'tipo': 'carrossel', 'rot': RT_ANUNCIO, 'telas': [
                {'img': 'ad_V07', 'legenda': 'Começa *no anúncio*'}, {'img': 'ad_V22', 'legenda': 'Vídeos *da sua loja*'}, {'img': 'ad_V29', 'legenda': 'Pra quem tá *perto*'}]},
            {'ancora': 'Aí o cliente', 'tipo': 'chat', 'nome': 'cliente.novo', 'msgs': [['r', 'Oi! Vi o anúncio de vocês 😋'], ['l', 'Oi! Pede pelo link 👇']],
             'ancoras_itens': ['Aí o cliente', 'e você manda'], 'leg_y': 1420},
            {'ancora': 'Ele escolhe', 'tipo': 'celular', 'telas': [
                T('Ele escolhe', 'p01_menu', toque=True), T('coloca um bacon', 'p04_bacon', toque=True), T('paga no Pix', 'p11_pagamento', zoom={'x': 0.4, 'y': 0.74, 's': 1.8})]},
            {'ancora': 'o pedido apita', 'tipo': 'painel', 'telas': [
                T('o pedido apita', 'd_pedidos_depois', foco=pad(NOVO, 0.03, 0.04), destaque={'caixa': NOVO, 'rotulo': 'Pedido novo'}, som='ding'),
                T('a cozinha já', 'k01_cozinha', foco=COZ, toque=True)]},
            {'ancora': 'e o motoboy', 'tipo': 'celular', 'telas': [T('e o motoboy', 'e01_entregador', zoom={'x': 0.4, 'y': 0.27, 's': 1.6})]},
            {'ancora': 'E no fim do dia', 'tipo': 'painel', 'telas': [
                T('E no fim do dia', 'd_relatorios_longo', rolar=[0, 0]),
                T('por onde veio', 'd_relatorios_longo', rolar=[0, 0], foco=[0.19, 0.52, 0.8, 0.3], destaque={'caixa': [0.395, 0.6, 0.6, 0.24], 'rotulo': 'Por canal'})]},
            {'ancora': 'É tudo ligado', 'tipo': 'texto', 'texto': 'Tudo ligado, *do anúncio até a entrega.*', 'sem_legenda': True},
            {'ancora': 'Quer ver isso', 'tipo': 'marca', 'linha': 'Do anúncio até a entrega', 'botao': 'Me chama pelo link da bio', 'rodape': 'Sua Hamburgueria', 'leg_y': 1290},
        ],
    },
    'I3': {
        'titulo': 'Planos', 'paleta': None, 'musica': 'lofi',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},   # escolhida pelo usuário entre 4 amostras
        'fala': '[relaxed] Vamos falar de preço? Vou ser direto com você. Se você quer só o cardápio digital, fica R$ 199,90 por mês. Se quer '
                'o sistema completo, com caixa, cozinha, estoque e o cardápio em site, aí é R$ 299,90. Quer também o app, com o ícone da '
                'sua loja no celular do cliente? R$ 599,90. O tráfego pago é à parte: R$ 999,99, e dá pra somar com qualquer plano. Tudo '
                'mensal, e sem comissão nenhuma por pedido. Ah, e o cardápio a gente monta pra você, com as suas fotos e os seus preços. '
                'Ficou alguma dúvida? Me chama pelo link da bio.',
        'cenas': [
            {'ancora': 'Vamos falar', 'tipo': 'texto', 'texto': 'Vamos falar *de preço?*', 'foto': 'combo-smash', 'sem_legenda': True},
            {'ancora': 'só o cardápio', 'tipo': 'preco', 'plano': 'Cardápio digital', 'valor': '199,90', 'texto': 'Só o cardápio',
             'itens': ['Pedidos pelo seu link', 'Link e QR Code', 'Sem comissão por pedido'], 'leg_y': 1420},
            {'ancora': 'o sistema completo', 'tipo': 'painel', 'telas': [
                T('o sistema completo', 'd_inicio'), T('com caixa', 'd_caixa', foco=pad(CX['caixa_gaveta'], 0.03, 0.04)),
                T('estoque e o', 'd_estoque', foco=[0.19, 0.14, 0.62, 0.5])]},
            {'ancora': 'aí é', 'tipo': 'preco', 'plano': 'Sistema + cardápio em site', 'valor': '299,90', 'texto': 'O sistema completo',
             'itens': ['Caixa, cozinha e balcão', 'Estoque e financeiro', 'Relatórios'], 'leg_y': 1420},
            {'ancora': 'Quer também o app', 'tipo': 'appicone', 'ancora_menu': 'no celular', 'legenda1': 'O ícone *da sua loja*',
             'legenda2': 'no celular *do cliente*', 'rotulo': 'Ilustração · o cardápio que abre é a tela real'},
            {'ancora': 'R$599,90', 'tipo': 'preco', 'plano': 'Sistema + cardápio em app', 'valor': '599,90', 'texto': 'Com app',
             'itens': ['Ícone da loja no celular do cliente', 'Tudo do sistema completo', 'Sem comissão por pedido'], 'leg_y': 1420},
            {'ancora': 'O tráfego pago é', 'tipo': 'preco', 'plano': 'Tráfego pago', 'valor': '999,99', 'texto': 'À parte, soma a qualquer plano',
             'itens': ['Criação dos vídeos', 'Gestão das campanhas', 'Relatório mensal'], 'nota': 'A verba dos anúncios é paga direto ao Meta.', 'leg_y': 1420},
            {'ancora': 'Tudo mensal', 'tipo': 'texto', 'texto': 'Tudo mensal. *Sem comissão* por pedido.', 'sem_legenda': True},
            {'ancora': 'Ah, e o cardápio', 'tipo': 'painel', 'telas': [T('Ah, e o cardápio', 'g01_produtos', foco=[0.38, 0.15, 0.6, 0.5])]},
            {'ancora': 'Ficou alguma', 'tipo': 'marca', 'linha': 'Planos a partir de R$ 199,90 por mês', 'botao': 'Me chama pelo link da bio', 'rodape': 'Sua Hamburgueria', 'leg_y': 1290},
        ],
    },
    'I4': {
        'titulo': 'O segredo das grandes hamburguerias', 'paleta': None, 'musica': 'lofi',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Sabe qual é o segredo das grandes hamburguerias? Não é só o lanche. É o jeito que elas trabalham. Primeiro, elas '
                'têm o próprio canal de pedido: o cliente pede direto pra loja, sem depender de aplicativo. Segundo, cada lanche tem ficha '
                'técnica. Elas sabem quanto custa cada um, e o lanche sai igual toda vez. Terceiro, a cozinha trabalha com tela, na ordem '
                'certa, sem papelzinho. E quarto, elas olham os números todo dia, e chamam de volta o cliente que sumiu. A boa notícia? '
                'Você não precisa ser uma rede pra ter isso. Na Sua Hamburgueria, tá tudo num sistema só. Quer ver? Me chama pelo link da bio.',
        'cenas': [
            {'ancora': 'Sabe qual é', 'tipo': 'texto', 'texto': 'O segredo das *grandes hamburguerias*', 'foto': 'monstro-duplo',
             'etiqueta': 'Sua Hamburgueria', 'sem_legenda': True},
            {'ancora': 'Não é só', 'tipo': 'texto', 'texto': 'Não é só o lanche. *É o jeito de trabalhar.*', 'sem_legenda': True},
            {'ancora': 'Primeiro, elas', 'tipo': 'celular', 'telas': [
                T('Primeiro, elas', 'p01_menu'), T('o cliente pede', 'p02_produto', toque=True), T('sem depender', 'p12_recebido')]},
            {'ancora': 'Segundo, cada', 'tipo': 'painel', 'telas': [
                T('Segundo, cada', 'd_ficha', foco=[0.28, 0.12, 0.44, 0.66]),
                T('e o lanche sai', 'd_cmv', foco=[0.19, 0.2, 0.62, 0.55], destaque={'caixa': [0.655, 0.255, 0.082, 0.5], 'rotulo': 'Custo de cada um'})]},
            {'ancora': 'Terceiro, a cozinha', 'tipo': 'painel', 'telas': [
                T('Terceiro, a cozinha', 'k01_cozinha', foco=COZ), T('sem papelzinho', 'k02_cozinha_pronto', foco=COZ, som='success')]},
            {'ancora': 'E quarto', 'tipo': 'painel', 'telas': [
                T('E quarto', 'd_inicio', foco=[0.19, 0.12, 0.8, 0.22]),
                T('e chamam de volta', 'd_clientes', foco=pad(CX['clientes_abas'], 0.02, 0.06), destaque={'caixa': CX['clientes_sumidos'], 'rotulo': 'Sumidos'})]},
            {'ancora': 'A boa notícia', 'tipo': 'texto', 'texto': 'Você não precisa ser *uma rede* pra ter isso.', 'sem_legenda': True},
            {'ancora': 'Na Sua Hamburgueria', 'tipo': 'carrossel', 'rot': 'Tela real do sistema · dados de demonstração', 'telas': [
                {'img': 'p01_menu', 'legenda': 'O seu *cardápio*'}, {'img': 'k01_cozinha', 'legenda': 'A sua *cozinha*'}, {'img': 'd_inicio', 'legenda': 'O seu *painel*'}]},
            {'ancora': 'Quer ver', 'tipo': 'marca', 'linha': 'O jeito das grandes, no tamanho da sua loja', 'botao': 'Me chama pelo link da bio',
             'rodape': 'Sua Hamburgueria', 'leg_y': 1290},
        ],
        'extras': [{'tipo': 'badge', 'texto': '1', 'cena': 2}, {'tipo': 'badge', 'texto': '2', 'cena': 3},
                   {'tipo': 'badge', 'texto': '3', 'cena': 4}, {'tipo': 'badge', 'texto': '4', 'cena': 5}],
    },
    # ------------------------------------------------------------------ Instagram: conteúdo, cada um com um design diferente
    'I5': {
        'titulo': 'O lanche que mais vende', 'paleta': 'creme', 'design': 'editorial', 'musica': 'boombap',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Sabia que o seu lanche mais vendido pode não ser o que mais te dá lucro? Parece estranho, mas faz sentido. Olha '
                'esse exemplo, com dados de demonstração. Aqui, o Smash Duplo é o que mais vende. Depois de pagar os ingredientes, sobra 59% '
                'do preço. Já o Smash Clássico vende menos, mas deixa 67%. Quem mostra isso é a ficha técnica: o custo de cada ingrediente, '
                'grama por grama. Com esse número na mão, dá pra ajustar o preço, mexer na porção, ou colocar no combo o lanche que te dá mais '
                'lucro. No sistema da Sua Hamburgueria, a margem de cada lanche aparece do lado do preço. Quer ver a do seu? Me chama pelo '
                'link da bio.',
        'cenas': [
            {'ancora': 'Sabia que', 'tipo': 'texto', 'texto': 'O lanche que mais vende *nem sempre é o que mais lucra.*', 'foto': 'smash-duplo',
             'etiqueta': 'Gestão de hamburgueria', 'sem_legenda': True},
            {'ancora': 'Parece estranho', 'tipo': 'texto', 'texto': 'Parece estranho. *Mas faz sentido.*', 'sem_legenda': True},
            {'ancora': 'Olha esse exemplo', 'tipo': 'painel', 'telas': [
                T('Olha esse exemplo', 'd_inicio', foco=pad(CX['inicio_maisvendidos'], 0.02, 0.03), destaque={'caixa': [0.7278, 0.37, 0.2556, 0.05], 'rotulo': 'O que mais vende'})]},
            {'ancora': 'Depois de pagar', 'tipo': 'painel', 'telas': [
                T('Depois de pagar', 'g01_produtos', foco=[0.38, 0.15, 0.6, 0.4], destaque={'caixa': [0.385, 0.325, 0.6, 0.085], 'rotulo': 'Sobra 59%'}),
                T('Já o Smash', 'g01_produtos', foco=[0.38, 0.15, 0.6, 0.4], destaque={'caixa': [0.385, 0.225, 0.6, 0.085], 'rotulo': 'Sobra 67%'})]},
            {'ancora': 'Quem mostra isso', 'tipo': 'painel', 'telas': [T('Quem mostra isso', 'd_ficha', foco=[0.28, 0.12, 0.44, 0.66])]},
            {'ancora': 'Com esse número', 'tipo': 'lista', 'texto': 'Com esse número *na mão:*', 'icone': 'ok',
             'itens': ['Ajustar o preço', 'Mexer na porção', 'Montar o combo certo'],
             'ancoras_itens': ['ajustar o preço', 'mexer na porção', 'colocar no combo'], 'leg_y': 1560},
            {'ancora': 'No sistema da', 'tipo': 'painel', 'telas': [T('No sistema da', 'g01_produtos', foco=[0.38, 0.15, 0.6, 0.5])]},
            {'ancora': 'Quer ver a', 'tipo': 'marca', 'linha': 'A margem de cada lanche, do lado do preço', 'botao': 'Me chama pelo link da bio',
             'rodape': 'Sua Hamburgueria', 'leg_y': 1290},
        ],
    },
    'I6': {
        'titulo': '3 jeitos de fazer o cliente voltar', 'paleta': 'tomate', 'design': 'poster', 'musica': 'funk',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Conseguir cliente novo dá trabalho e custa caro. Fazer ele voltar costuma sair bem mais barato. Então anota aí: três '
                'jeitos de fazer o cliente pedir de novo. Um: cupom de primeira compra. Quem já comprou uma vez ganha um motivo pra voltar. '
                'Dois: aniversário. Uma mensagem no dia, com um presente, e ele lembra de você. Três: o cliente que sumiu. Passou um mês sem '
                'pedir? Manda um oi, com uma oferta. No sistema da Sua Hamburgueria, isso já vem separado: os cupons, os aniversariantes do mês '
                'e quem sumiu, com a mensagem pronta no WhatsApp. Me chama pelo link da bio que eu te mostro.',
        'cenas': [
            {'ancora': 'Conseguir cliente', 'tipo': 'texto', 'texto': 'Cliente novo *custa caro.*', 'foto': 'cheese-bacon', 'sem_legenda': True},
            {'ancora': 'Fazer ele voltar', 'tipo': 'texto', 'texto': 'Fazer ele voltar *sai mais barato.*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'Então anota', 'tipo': 'texto', 'texto': '3 jeitos de fazer o cliente *pedir de novo*', 'sem_legenda': True},
            {'ancora': 'Um: cupom', 'tipo': 'painel', 'telas': [
                T('Um: cupom', 'd_cupons', foco=pad(CX['cupons_tabela'], 0.02, 0.04), destaque={'caixa': [0.195, 0.262, 0.79, 0.048], 'rotulo': 'Primeira compra'})]},
            {'ancora': 'Dois: aniversário', 'tipo': 'painel', 'telas': [
                T('Dois: aniversário', 'd_aniversariantes', foco=pad(CX['aniv_tabela'], 0.01, 0.04)),
                T('e ele lembra', 'd_aniversariantes', foco=[0.6, 0.25, 0.39, 0.45])]},
            {'ancora': 'Três: o cliente', 'tipo': 'painel', 'telas': [
                T('Três: o cliente', 'd_clientes', foco=pad(CX['clientes_abas'], 0.02, 0.06), destaque={'caixa': CX['clientes_sumidos'], 'rotulo': 'Sumidos'})]},
            {'ancora': 'No sistema da', 'tipo': 'carrossel', 'rot': 'Tela real do sistema · dados de demonstração', 'telas': [
                {'img': 'd_cupons', 'legenda': 'Os *cupons*'}, {'img': 'd_aniversariantes', 'legenda': 'Os *aniversariantes*'}, {'img': 'd_clientes', 'legenda': 'Quem *sumiu*'}]},
            {'ancora': 'Me chama pelo', 'tipo': 'marca', 'linha': 'Clientes que voltam a pedir', 'botao': 'Me chama pelo link da bio',
             'rodape': 'Sua Hamburgueria', 'leg_y': 1290},
        ],
        'extras': [{'tipo': 'badge', 'texto': '1', 'cena': 3}, {'tipo': 'badge', 'texto': '2', 'cena': 4}, {'tipo': 'badge', 'texto': '3', 'cena': 5}],
    },
    'I7': {
        'titulo': '4 números para olhar toda semana', 'paleta': 'painel', 'design': 'dados', 'musica': 'house',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Tem quatro números que todo dono de hamburgueria devia olhar toda semana. Primeiro, o ticket médio: quanto cada '
                'cliente gasta por pedido. Se ele sobe, você tá vendendo melhor, com adicional, combo e bebida. Segundo, o CMV: quanto do preço '
                'vai embora em ingrediente. Terceiro, o horário de pico: é ele que diz quando reforçar a equipe. E quarto, de onde vem o pedido: '
                'cardápio próprio, balcão ou aplicativo, porque cada canal deixa uma margem diferente. No painel da Sua Hamburgueria, esses '
                'quatro números já aparecem prontos. Quer ver os seus? Me chama pelo link da bio.',
        'cenas': [
            {'ancora': 'Tem quatro números', 'tipo': 'texto', 'texto': '4 números que todo dono *devia olhar*', 'etiqueta': 'toda semana', 'sem_legenda': True},
            {'ancora': 'Primeiro, o ticket', 'tipo': 'painel', 'telas': [
                T('Primeiro, o ticket', 'd_inicio', foco=pad(CX['inicio_ticket'], 0.05, 0.05), destaque={'caixa': CX['inicio_ticket'], 'rotulo': 'Ticket médio'})]},
            {'ancora': 'Se ele sobe', 'tipo': 'celular', 'telas': [T('Se ele sobe', 'p04_bacon', toque=True), T('combo e bebida', 'c02_combo')]},
            {'ancora': 'Segundo, o CMV', 'tipo': 'painel', 'telas': [
                T('Segundo, o CMV', 'd_cmv', foco=[0.19, 0.2, 0.62, 0.55], destaque={'caixa': [0.655, 0.255, 0.082, 0.5], 'rotulo': 'CMV'})]},
            {'ancora': 'Terceiro, o horário', 'tipo': 'painel', 'telas': [
                T('Terceiro, o horário', 'd_relatorios_longo', rolar=[REL_H, REL_H], foco=[0.19, 0.36, 0.39, 0.3])]},
            {'ancora': 'E quarto', 'tipo': 'painel', 'telas': [
                T('E quarto', 'd_relatorios_longo', rolar=[0, 0], foco=[0.19, 0.52, 0.8, 0.3], destaque={'caixa': [0.395, 0.6, 0.6, 0.24], 'rotulo': 'Por canal'})]},
            {'ancora': 'No painel da', 'tipo': 'painel', 'telas': [T('No painel da', 'd_inicio')]},
            {'ancora': 'Quer ver os', 'tipo': 'marca', 'linha': 'Os números da sua loja, prontos', 'botao': 'Me chama pelo link da bio',
             'rodape': 'Sua Hamburgueria', 'leg_y': 1290},
        ],
        'extras': [{'tipo': 'badge', 'texto': '1', 'cena': 1}, {'tipo': 'badge', 'texto': '1', 'cena': 2}, {'tipo': 'badge', 'texto': '2', 'cena': 3},
                   {'tipo': 'badge', 'texto': '3', 'cena': 4}, {'tipo': 'badge', 'texto': '4', 'cena': 5}],
    },
    # ------------------------------------------------------------------ anúncios para o Meta com a voz do Davi (botão: Enviar mensagem / WhatsApp)
    # Sem selo no topo e legendas mais altas: no Reels o Meta cobre o topo (~14%) e a parte de baixo (texto do anúncio e botão).
    'A1': {
        'titulo': 'Quanto custa um pedido errado', 'paleta': 'tomate', 'design': 'poster', 'musica': 'trap',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Quanto custa um pedido errado? Faz a conta comigo. O lanche que volta, você faz de novo. O motoboy sai outra vez. '
                'E o cliente, chateado, pode nem pedir mais. E onde esse erro começa? No pedido anotado às pressas: no papel, no áudio, na '
                'mensagem. No cardápio digital, o próprio cliente escolhe o ponto da carne, o adicional, e marca o que quer tirar. E a cozinha '
                'vê exatamente isso, na tela. Quer parar de pagar o lanche duas vezes? Toca no botão aqui embaixo e me chama no WhatsApp.',
        'cenas': [
            {'ancora': 'Quanto custa', 'tipo': 'texto', 'texto': 'Quanto custa *um pedido errado?*', 'foto': 'cheese-bacon', 'sem_legenda': True},
            {'ancora': 'Faz a conta', 'tipo': 'conta', 'titulo': 'UM PEDIDO ERRADO · EXEMPLO',
             'linhas': [{'rotulo': 'Lanche refeito (custo)', 'valor': 16.69, 'prefixo': 'R$ ', 'casas': 2, 'ancora': 'O lanche que volta'},
                        {'rotulo': 'Nova corrida do motoboy', 'valor': 7, 'prefixo': 'R$ ', 'casas': 2, 'ancora': 'O motoboy sai'},
                        {'rotulo': 'Prejuízo no pedido', 'valor': 23.69, 'prefixo': 'R$ ', 'casas': 2, 'tipo': 'tot', 'ancora': 'E o cliente'}],
             'rodape': 'Custo do Cheese Bacon pela ficha técnica e a taxa de um bairro. Fora o cliente que pode não voltar.', 'leg_y': 1330},
            {'ancora': 'E onde esse', 'tipo': 'nota', 'nota': 'smash SEM cebola??\nou COM?? 🤔', 'texto': 'Pedido *anotado às pressas.*', 'atraso': 0.6, 'sem_legenda': True},
            {'ancora': 'No cardápio digital', 'tipo': 'celular', 'telas': [
                T('No cardápio digital', 'p02_produto', zoom={'x': 0.4, 'y': 0.67, 's': 2.0}), T('o adicional', 'p04_bacon', toque=True),
                T('e marca o que', 'p03_adicionais', zoom={'x': 0.4, 'y': 0.86, 's': 1.9})]},
            {'ancora': 'E a cozinha vê', 'tipo': 'painel', 'telas': [T('E a cozinha vê', 'k01_cozinha', foco=COZ)], 'centroY': 1000, 'leg_y': 1330},
            {'ancora': 'Quer parar', 'tipo': 'marca', 'linha': 'Pedido certo, do cliente direto pra cozinha', 'botao': 'Chamar no WhatsApp', 'rodape': 'Toque no botão aqui embaixo', 'leg_y': 1290},
        ],
    },
    'A2': {
        'titulo': 'Um link responde tudo', 'paleta': 'floresta', 'musica': 'pop',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Qual o preço? Tem combo? Entrega no meu bairro? Aceita Pix? Se você passa a noite respondendo isso no WhatsApp, '
                'presta atenção. Um link responde tudo. No cardápio digital, o cliente vê a foto e o preço de cada lanche, os combos, a taxa do '
                'bairro dele, e paga no Pix. Você não digita nada. Só confirma o pedido, que já chega pronto no painel. Quer o seu link? Toca no '
                'botão aqui embaixo e me chama no WhatsApp.',
        'cenas': [
            {'ancora': 'Qual o preço', 'tipo': 'avisos', 'texto': 'O WhatsApp *a noite inteira.*', 'tela': False, 'rotulo': 'Ilustração',
             'itens': [['WhatsApp · Carlos', 'Qual o preço do smash?', '21:02', 'vd'], ['WhatsApp · Ana', 'Tem combo?', '21:02', 'vd'],
                       ['WhatsApp · Júlia', 'Entrega no Jardim América?', '21:03', 'vd'], ['WhatsApp · Rafael', 'Aceita Pix?', '21:03', 'vd']],
             'ancoras_itens': ['Qual o preço', 'Tem combo', 'Entrega no meu', 'Aceita Pix'], 'sem_legenda': True},
            {'ancora': 'Se você passa', 'tipo': 'texto', 'texto': 'Passa a noite *respondendo isso?*', 'sem_legenda': True},
            {'ancora': 'Um link responde', 'tipo': 'texto', 'texto': 'Um link *responde tudo.*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'No cardápio digital', 'tipo': 'celular', 'telas': [
                T('No cardápio digital', 'p01_menu'), T('os combos', 'c01_menu'),
                T('a taxa do', 'p10_endereco', zoom={'x': 0.35, 'y': 0.2, 's': 2.2}), T('e paga no Pix', 'p11_pagamento', zoom={'x': 0.4, 'y': 0.74, 's': 1.8})]},
            {'ancora': 'Só confirma', 'tipo': 'painel', 'telas': [
                T('Só confirma', 'd_pedidos_depois', foco=pad(NOVO, 0.03, 0.04), destaque={'caixa': NOVO, 'rotulo': 'Pedido pronto'}, som='ding')], 'centroY': 1000, 'leg_y': 1330},
            {'ancora': 'Quer o seu link', 'tipo': 'marca', 'linha': 'Um link que atende por você', 'botao': 'Quero o meu link', 'rodape': 'Toque no botão aqui embaixo', 'leg_y': 1290},
        ],
    },
    'A3': {
        'titulo': 'Ninguém quer baixar mais um app', 'paleta': 'azul', 'design': 'editorial', 'musica': 'boombap',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Seu cliente não quer baixar mais um aplicativo. E nem precisa. O cardápio digital é um link: abre direto no celular, '
                'sem instalar nada. E esse link vai onde o seu cliente já está. Na bio do Instagram. Na resposta do WhatsApp. E num QR Code '
                'colado na embalagem, pra ele pedir de novo da próxima vez. Três lugares, um link só, e o pedido cai direto no seu painel. Quer '
                'o seu? Toca no botão aqui embaixo e me chama no WhatsApp.',
        'cenas': [
            {'ancora': 'Seu cliente não', 'tipo': 'texto', 'texto': 'Ninguém quer baixar *mais um app.*', 'foto': 'smash-classico', 'sem_legenda': True},
            {'ancora': 'O cardápio digital', 'tipo': 'celular', 'telas': [T('O cardápio digital', 'p01_menu', toque=True), T('sem instalar', 'p02_produto')]},
            {'ancora': 'Na bio do', 'tipo': 'perfil', 'texto': 'Na *bio* do Instagram', 'sem_legenda': True},
            {'ancora': 'Na resposta do', 'tipo': 'chat', 'nome': 'cliente.novo', 'msgs': [['r', 'Boa noite! Tem cardápio?'], ['l', 'Tem sim! Pede por aqui 👇']],
             'ancoras_itens': ['Na resposta do', 'do WhatsApp'], 'sem_legenda': True},
            {'ancora': 'E num QR', 'tipo': 'nota', 'nota': '📦 Gostou?\nAponte a câmera\ne peça de novo', 'texto': 'Um *QR Code* na embalagem.', 'atraso': 0.6, 'sem_legenda': True},
            {'ancora': 'Três lugares', 'tipo': 'painel', 'telas': [
                T('Três lugares', 'd_pedidos_depois', foco=pad(NOVO, 0.03, 0.04), destaque={'caixa': NOVO, 'rotulo': 'Pedido novo'}, som='ding')], 'centroY': 1000, 'leg_y': 1330},
            {'ancora': 'Quer o seu', 'tipo': 'marca', 'linha': 'O seu cardápio onde o cliente já está', 'botao': 'Quero o meu link', 'rodape': 'Toque no botão aqui embaixo', 'leg_y': 1290},
        ],
    },
    'A4': {
        'titulo': 'Entrega no prejuízo', 'paleta': 'painel', 'design': 'dados', 'musica': 'house',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Você cobra a mesma taxa de entrega pra qualquer bairro? Então tem entrega que você paga pra fazer. O bairro do lado e o '
                'do outro lado da cidade não podem custar igual. No sistema da Sua Hamburgueria, cada bairro tem a sua taxa, e ela entra sozinha '
                'no pedido. O motoboy recebe a rota e o valor da entrega. E no fim da noite, o acerto com ele sai pronto, sem conta de cabeça. '
                'Quer acertar as suas entregas? Toca no botão aqui embaixo e me chama no WhatsApp.',
        'cenas': [
            {'ancora': 'Você cobra', 'tipo': 'texto', 'texto': 'A mesma taxa *pra todo bairro?*', 'sem_legenda': True},
            {'ancora': 'Então tem entrega', 'tipo': 'texto', 'texto': 'Tem entrega que *você paga pra fazer.*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'O bairro do lado', 'tipo': 'texto', 'texto': 'Perto e longe *não custam igual.*', 'sem_legenda': True},
            {'ancora': 'No sistema da', 'tipo': 'painel', 'telas': [
                T('No sistema da', 'd_bairros', foco=[0.19, 0.15, 0.8, 0.5], destaque={'caixa': [0.625, 0.27, 0.105, 0.66], 'rotulo': 'Taxa por bairro'})], 'centroY': 1000, 'leg_y': 1330},
            {'ancora': 'e ela entra', 'tipo': 'celular', 'telas': [T('e ela entra', 'p10_endereco', zoom={'x': 0.35, 'y': 0.2, 's': 2.2})]},
            {'ancora': 'O motoboy recebe', 'tipo': 'celular', 'telas': [T('O motoboy recebe', 'e01_entregador', zoom={'x': 0.4, 'y': 0.27, 's': 1.6})]},
            {'ancora': 'E no fim da noite', 'tipo': 'painel', 'telas': [
                T('E no fim da noite', 'd_acerto', foco=pad(CX['acerto_tabela'], 0.02, 0.06), destaque={'caixa': CX['acerto_tabela'], 'rotulo': 'Acerto pronto'})], 'centroY': 1000, 'leg_y': 1330},
            {'ancora': 'Quer acertar', 'tipo': 'marca', 'linha': 'A taxa certa em cada entrega', 'botao': 'Chamar no WhatsApp', 'rodape': 'Toque no botão aqui embaixo', 'leg_y': 1290},
        ],
    },
    'A5': {
        'titulo': 'A loja no seu bolso', 'paleta': 'noite', 'musica': 'lofi',
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': '[relaxed] Quando foi a última vez que você tirou uma folga da hamburgueria? Se a loja só anda com você lá dentro, é porque tudo '
                'passa por você. Com a Sua Hamburgueria, você acompanha tudo pelo celular: os pedidos entrando, as vendas do dia, o ticket médio '
                'e o que mais vendeu. A equipe trabalha pela tela, no balcão e na cozinha. E você vê tudo de onde estiver. Quer ter essa '
                'liberdade? Toca no botão aqui embaixo e me chama no WhatsApp.',
        'cenas': [
            {'ancora': 'Quando foi', 'tipo': 'texto', 'texto': 'Quando foi a sua última *folga?*', 'foto': 'combo-casal', 'sem_legenda': True},
            {'ancora': 'Se a loja', 'tipo': 'texto', 'texto': 'Tudo passa *por você?*', 'modo': 'bate', 'sem_legenda': True},
            {'ancora': 'Com a Sua', 'tipo': 'celular', 'telas': [
                T('Com a Sua', 'm_inicio_longo'), T('os pedidos entrando', 'm_pedidos'), T('as vendas do', 'm_inicio_longo'),
                T('e o que mais', 'm_inicio_longo', rolar=[0.18, 0.3])]},
            {'ancora': 'A equipe trabalha', 'tipo': 'painel', 'telas': [
                T('A equipe trabalha', 'v01_pdv', foco=[0.17, 0.05, 0.56, 0.6]), T('e na cozinha', 'k01_cozinha', foco=COZ)], 'centroY': 1000, 'leg_y': 1330},
            {'ancora': 'E você vê', 'tipo': 'texto', 'texto': 'Tudo na *palma da mão.*', 'sem_legenda': True},
            {'ancora': 'Quer ter', 'tipo': 'marca', 'linha': 'A sua loja no seu bolso', 'botao': 'Chamar no WhatsApp', 'rodape': 'Toque no botão aqui embaixo', 'leg_y': 1290},
        ],
    },
    # ------------------------------------------------------------------ história animada em 3D (estilo "story clip"), tudo gerado no motor
    'H1': {
        'titulo': 'O Zé vendia o dobro', 'paleta': 'noite', 'design': 'historia', 'musica': 'lofi', 'leg_palavras': 2, 'leg_letras': 13,
        'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
        'fala': 'O Zé vendia o dobro do vizinho. E todo fim de mês, quem fechava no vermelho era ele. Imagina: sexta à noite, fila na porta, '
                'motoboy saindo sem parar. Do outro lado da rua, o Toninho com metade do movimento. Como é que pode? O lanche do Zé era ótimo, e '
                'ele trabalhava mais que todo mundo. Até que um dia ele fez as contas, pedido por pedido, e achou três furos. Quase todo pedido '
                'vinha pelo aplicativo, e um pedaço de cada lanche ficava de comissão. O lanche que mais vendia era justamente o que menos sobrava. '
                'E a entrega custava igual pra qualquer bairro, então as mais longe saíam do bolso dele. É um balde furado: quanto mais você enche, '
                'mais vaza. O Toninho vendia menos, mas o pedido vinha pelo link dele, sem comissão, com o custo de cada lanche e a taxa de cada '
                'bairro na tela. O Zé não precisava vender mais. Precisava tapar os furos. E sabe o que o Toninho usava? A Sua Hamburgueria.',
        'cenas': [
            {'ancora': 'O Zé vendia', 'tipo': 'historia', 'leg_y': 1300, 'tomadas': [
                {'ancora': 'O Zé vendia', 'cena': 'abertura'},
                {'ancora': 'E todo fim', 'cena': 'vermelho', 'marcas': {'verm': 'no vermelho'}},
                {'ancora': 'Imagina', 'cena': 'rua'},
                {'ancora': 'Do outro lado', 'cena': 'vizinho'},
                {'ancora': 'Como é que', 'cena': 'duvida'},
                {'ancora': 'O lanche do Zé', 'cena': 'chapa', 'marcas': {'trab': 'ele trabalhava'}},
                {'ancora': 'Até que um dia', 'cena': 'contas', 'marcas': {'pedido': 'pedido por pedido', 'furos': 'três furos'}},
                {'ancora': 'Quase todo pedido', 'cena': 'furo_app', 'marcas': {'pedaco': 'um pedaço'}},
                {'ancora': 'O lanche que mais', 'cena': 'furo_lanche', 'marcas': {'menos': 'o que menos'}},
                {'ancora': 'E a entrega', 'cena': 'furo_entrega', 'marcas': {'longe': 'as mais longe'}},
                {'ancora': 'É um balde', 'cena': 'balde', 'marcas': {'vaza': 'mais vaza'}},
                {'ancora': 'O Toninho vendia', 'cena': 'toninho', 'marcas': {'link': 'pelo link', 'custo': 'o custo de', 'taxa': 'a taxa de'}},
                {'ancora': 'O Zé não precisava', 'cena': 'tapar', 'marcas': {'tapar': 'Precisava tapar'}},
                {'ancora': 'E sabe o que', 'cena': 'final', 'marcas': {'usava': 'o Toninho usava'}}]},
            {'ancora': 'A Sua Hamburgueria', 'tipo': 'marca', 'linha': 'Cardápio digital e sistema para hamburguerias', 'botao': 'Fale com a gente',
             'rodape': 'História ilustrativa · personagens fictícios', 'sem_legenda': True},
        ],
    },
}

# H1 v2: a mesma história e a mesma narração, refeita no estilo dos story clips analisados quadro a quadro
# (personagens 2D recortados no cenário 3D, câmera que segura e golpeia, dissolves, desfoque e grão — motor/historia2.js)
V['H1b'] = {**V['H1'], 'design': 'historia2', 'leg_palavras': 2, 'leg_letras': 12, 'tempos_de': 'H1',
            'cenas': [{**V['H1']['cenas'][0], 'tipo': 'historia2', 'leg_y': 1312}, {**V['H1']['cenas'][1], 'corte': False}]}

# ------------------------------------------------------------------ tour pelo sistema (2 min+): o painel e o sistema por dentro, tela por tela
RT_REAL = 'Tela real do sistema · dados de demonstração'
V['T1'] = {
    'titulo': 'Tour pelo sistema', 'paleta': None, 'musica': 'lofi',
    'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
    'fala': '[relaxed] Oi! Neste vídeo eu vou te mostrar o sistema da Sua Hamburgueria por dentro, tela por tela. São só alguns minutinhos, '
            'e no final você vai saber direitinho como ele funciona no dia a dia de uma hamburgueria. '
            'Começa pelo painel. Assim que você entra, já vê como está o dia: quanto a loja vendeu, quantos pedidos entraram, o ticket médio, '
            'o faturamento dos últimos trinta dias e os lanches que mais saíram. '
            'Agora, o lado do cliente. Ele abre o seu link e vê o cardápio, com foto e preço de cada lanche. Escolhe o hambúrguer e o ponto da '
            'carne, coloca um bacon e ainda pode tirar o que não quer, como a cebola. Na hora de finalizar, escolhe o bairro, e a taxa de entrega '
            'entra sozinha. Depois é só pagar: no Pix, no cartão ou em dinheiro, com troco. '
            'E o pedido cai aqui, no quadro de pedidos, com aviso sonoro. Cada pedido mostra há quanto tempo está esperando e vai passando pelas '
            'colunas: novo, confirmado, em preparo, pronto e em entrega. '
            'A cozinha recebe tudo numa tela só dela, com o ponto da carne e as observações em destaque. Quando o lanche fica pronto, é um toque. '
            'Pedido de balcão também entra no sistema, pelo PDV, e vai pro mesmo quadro. Se acabar um ingrediente, você marca o lanche como '
            'esgotado. E se a cozinha apertar, dá pra pausar os pedidos com um botão. '
            'Na entrega, cada bairro tem a sua taxa. O motoboy recebe a rota no app do entregador, com o valor a cobrar e o troco. E no fim da '
            'noite, o acerto com cada entregador já sai pronto. '
            'Agora, a parte que mais mexe no seu bolso: o custo de cada lanche. Na ficha técnica, você cadastra o que vai em cada hambúrguer. '
            'Nesse exemplo, o Cheese Bacon custa R$ 16,69 pra fazer e sai por R$ 38,90. E o sistema mostra o custo e a margem de todo o cardápio. '
            'Com a ficha técnica, o estoque dá baixa sozinho a cada venda, e o sistema te avisa quando um insumo está acabando. '
            'No caixa, você abre com o fundo de troco, registra a sangria e fecha conferindo cada forma de pagamento. E as contas a pagar ficam '
            'no financeiro, junto com o fluxo de caixa. '
            'Todo cliente que pede fica cadastrado, com o histórico, os pontos de fidelidade e até quem sumiu. Dá pra chamar no WhatsApp com um '
            'toque e oferecer um cupom pra ele voltar. '
            'Nos relatórios, você vê o faturamento por dia e por horário, os bairros que mais pedem e por onde veio cada pedido. '
            'Cada pessoa da equipe tem o seu login e vê só o que precisa. E você acompanha tudo pelo celular, de onde estiver. '
            'E o melhor: não tem comissão por pedido, e o seu cardápio a gente monta pra você. Quer ver o sistema funcionando com os seus '
            'lanches? Me chama no WhatsApp.',
    'cenas': [
        {'ancora': 'Oi! Neste vídeo', 'tipo': 'texto', 'texto': 'O sistema da Sua Hamburgueria, *tela por tela.*', 'etiqueta': 'Tour pelo sistema', 'sem_legenda': True},
        {'ancora': 'São só alguns', 'tipo': 'carrossel', 'rot': RT_REAL, 'telas': [
            {'img': 'p01_menu', 'legenda': 'O *cardápio*'}, {'img': 'k01_cozinha', 'legenda': 'A *cozinha*'}, {'img': 'd_inicio', 'legenda': 'O *painel*'}]},
        {'ancora': 'Começa pelo painel', 'tipo': 'painel', 'telas': [
            T('Começa pelo painel', 'd_inicio'),
            T('quanto a loja vendeu', 'd_inicio', foco=[0.19, 0.12, 0.8, 0.22], destaque={'caixa': CX['inicio_vendas'], 'rotulo': 'Vendas do dia'}),
            T('o faturamento dos', 'd_inicio', foco=pad(CX['inicio_grafico'], 0.02, 0.03)),
            T('e os lanches que', 'd_inicio', foco=pad(CX['inicio_maisvendidos'], 0.02, 0.03), destaque={'caixa': [0.7278, 0.37, 0.2556, 0.05], 'rotulo': 'Mais vendido'})]},
        {'ancora': 'Agora, o lado', 'tipo': 'celular', 'telas': [
            T('Agora, o lado', 'p01_menu', toque=True), T('Escolhe o hambúrguer', 'p02_produto', zoom={'x': 0.4, 'y': 0.67, 's': 2.0}),
            T('coloca um bacon', 'p04_bacon', toque=True), T('e ainda pode tirar', 'p03_adicionais', zoom={'x': 0.4, 'y': 0.86, 's': 1.9})]},
        {'ancora': 'Na hora de finalizar', 'tipo': 'celular', 'telas': [
            T('Na hora de finalizar', 'p10_endereco', zoom={'x': 0.35, 'y': 0.2, 's': 2.2}),
            T('Depois é só pagar', 'p11_pagamento', zoom={'x': 0.4, 'y': 0.74, 's': 1.8})]},
        {'ancora': 'E o pedido cai', 'tipo': 'painel', 'telas': [
            T('E o pedido cai', 'd_pedidos_depois', foco=pad(NOVO, 0.03, 0.04), destaque={'caixa': NOVO, 'rotulo': 'Pedido novo'}, som='ding'),
            T('Cada pedido mostra', 'd_pedidos_depois')]},
        {'ancora': 'A cozinha recebe', 'tipo': 'painel', 'telas': [
            T('A cozinha recebe', 'k01_cozinha', foco=COZ), T('Quando o lanche', 'k02_cozinha_pronto', foco=COZ, toque=True, som='success')]},
        {'ancora': 'Pedido de balcão', 'tipo': 'painel', 'telas': [
            T('Pedido de balcão', 'v01_pdv', foco=[0.17, 0.05, 0.56, 0.6]),
            T('e vai pro mesmo', 'h01_recebendo', foco=pad([0.521, 0.418, 0.136, 0.176], 0.05, 0.06), destaque={'caixa': [0.521, 0.418, 0.136, 0.176], 'rotulo': 'Balcão'})]},
        {'ancora': 'Se acabar um', 'tipo': 'painel', 'telas': [
            T('Se acabar um', 'g02_esgotado', foco=pad(CX['produtos_triplo'], 0.02, 0.08), destaque={'caixa': CX['produtos_triplo'], 'rotulo': 'Esgotado'}),
            T('E se a cozinha', 'h02_pausado', foco=[0.1, 0.0, 0.5, 0.25], destaque={'caixa': CX['pedidos_toggle'], 'rotulo': 'Pedidos pausados'})]},
        {'ancora': 'Na entrega', 'tipo': 'painel', 'telas': [
            T('Na entrega', 'd_bairros', foco=[0.19, 0.15, 0.8, 0.5], destaque={'caixa': [0.625, 0.27, 0.105, 0.66], 'rotulo': 'Taxa por bairro'})]},
        {'ancora': 'O motoboy recebe', 'tipo': 'celular', 'telas': [T('O motoboy recebe', 'e01_entregador', zoom={'x': 0.4, 'y': 0.27, 's': 1.6})]},
        {'ancora': 'E no fim da', 'tipo': 'painel', 'telas': [T('E no fim da', 'd_acerto', foco=pad(CX['acerto_tabela'], 0.02, 0.06))]},
        {'ancora': 'Agora, a parte', 'tipo': 'texto', 'texto': 'O custo de *cada lanche.*', 'foto': 'cheese-bacon', 'sem_legenda': True},
        {'ancora': 'Na ficha técnica', 'tipo': 'painel', 'telas': [
            T('Na ficha técnica', 'd_ficha', foco=[0.28, 0.12, 0.44, 0.66]),
            T('E o sistema mostra', 'd_cmv', foco=[0.19, 0.2, 0.62, 0.55], destaque={'caixa': [0.655, 0.255, 0.082, 0.5], 'rotulo': 'CMV de cada lanche'})]},
        {'ancora': 'Com a ficha técnica', 'tipo': 'painel', 'telas': [T('Com a ficha técnica', 'd_estoque', foco=[0.19, 0.14, 0.62, 0.5])]},
        {'ancora': 'No caixa', 'tipo': 'painel', 'telas': [
            T('No caixa', 'd_caixa', foco=pad(CX['caixa_gaveta'], 0.03, 0.04)),
            T('fecha conferindo', 'd_caixa', foco=pad(CX['caixa_formas'], 0.03, 0.04)),
            T('E as contas', 'd_contas', foco=[0.19, 0.14, 0.62, 0.5]),
            T('junto com o fluxo', 'd_fluxo', foco=pad(CX['fluxo_grafico'], 0.02, 0.04))]},
        {'ancora': 'Todo cliente que', 'tipo': 'painel', 'telas': [
            T('Todo cliente que', 'd_clientes', foco=pad(CX['clientes_abas'], 0.02, 0.06)),
            T('e até quem sumiu', 'd_clientes', foco=pad(CX['clientes_abas'], 0.02, 0.06), destaque={'caixa': CX['clientes_sumidos'], 'rotulo': 'Sumidos'}),
            T('Dá pra chamar', 'd_clientes', foco=[0.6, 0.25, 0.39, 0.45]),
            T('e oferecer um cupom', 'd_cupons', foco=pad(CX['cupons_tabela'], 0.02, 0.04))]},
        {'ancora': 'Nos relatórios', 'tipo': 'painel', 'telas': [
            T('Nos relatórios', 'd_relatorios_longo', rolar=[0, 0]),
            T('e por horário', 'd_relatorios_longo', rolar=[REL_H, REL_H], foco=[0.19, 0.36, 0.39, 0.3]),
            T('os bairros que', 'd_relatorios_longo', rolar=[REL_B, REL_B], foco=[0.71, 0.2, 0.28, 0.6]),
            T('e por onde veio', 'd_relatorios_longo', rolar=[0, 0], foco=[0.19, 0.52, 0.8, 0.3], destaque={'caixa': [0.395, 0.6, 0.6, 0.24], 'rotulo': 'Por canal'})]},
        {'ancora': 'Cada pessoa da', 'tipo': 'painel', 'telas': [
            T('Cada pessoa da', 'd_usuarios', foco=pad(CX['usuarios_tabela'], 0.02, 0.05), destaque={'caixa': CX['usuarios_perfis'], 'rotulo': 'Perfis'})]},
        {'ancora': 'E você acompanha', 'tipo': 'celular', 'telas': [T('E você acompanha', 'm_inicio_longo'), T('de onde estiver', 'm_pedidos')]},
        {'ancora': 'E o melhor', 'tipo': 'texto', 'texto': 'Sem comissão por pedido. *O cardápio a gente monta.*', 'sem_legenda': True},
        {'ancora': 'Quer ver o sistema', 'tipo': 'marca', 'linha': 'O sistema completo para hamburguerias', 'botao': 'Me chama no WhatsApp',
         'rodape': 'Telas reais do sistema · dados de demonstração', 'leg_y': 1290},
    ],
}

# ------------------------------------------------------------------ T2: o serviço em 2 min, horizontal 16:9, para mandar no WhatsApp a quem quer conhecer
V['T2'] = {
    'titulo': 'Como funciona (WhatsApp)', 'formato': '16x9', 'paleta': None, 'musica': 'lofi', 'leg_palavras': 7, 'leg_letras': 46,
    'voz': {'elevenlabs': ('2CECaLAGTS5NRGxgbcxr', 'Davi Andrei'), 'kokoro': 'pm_alex'},
    'fala': '[relaxed] Oi! Que bom que você quer conhecer a Sua Hamburgueria. Gravei esse vídeo pra te mostrar, em uns dois minutinhos, como '
            'funciona na prática. '
            'A gente junta duas coisas pra sua loja. A primeira é o cardápio digital: um link só seu, onde o cliente faz o pedido e você não '
            'paga comissão. A segunda é o sistema, que organiza a hamburgueria inteira, do pedido até o caixa. '
            'Olha como fica do lado do cliente. Ele abre o seu link e vê os lanches com foto e preço. Escolhe o ponto da carne e os adicionais. '
            'Coloca o endereço, e a taxa do bairro entra sozinha. Aí é só pagar: no Pix, no cartão ou em dinheiro. E ele acompanha o pedido pelo '
            'celular, do preparo até a entrega. '
            'E o pedido apita aqui, no seu painel, já completinho. Ninguém precisa anotar nem digitar nada. A cozinha vê o pedido na tela dela, '
            'com o ponto da carne e as observações. E o motoboy recebe a rota no celular, com o valor a cobrar. '
            'O pedido de balcão entra no mesmo lugar, pelo PDV. Então tudo o que a loja vende fica num sistema só. '
            'E aí vem o controle. Na ficha técnica, você vê quanto custa cada lanche e quanto sobra em cada um. Assim você sabe se o preço tá certo. O estoque dá baixa sozinho a '
            'cada venda. No caixa, você fecha a noite conferindo cada forma de pagamento. E nos relatórios, você vê o que mais vende, os '
            'horários de pico e os bairros que mais pedem. '
            'Todo cliente fica cadastrado, então dá pra chamar de volta quem sumiu, com um cupom, direto no WhatsApp. E você acompanha tudo '
            'pelo celular, de onde estiver. '
            'Pra começar é simples: você me manda o cardápio que já tem, e a gente monta tudo, com as suas fotos e os seus preços. A '
            'mensalidade é fixa, sem comissão por pedido, e o suporte é aqui pelo WhatsApp mesmo. E se você quiser vender mais, a gente '
            'também cuida dos seus anúncios e do seu Instagram. '
            'Ficou alguma dúvida? É só responder essa mensagem, que eu te mostro o sistema com os lanches da sua loja.',
    'cenas': [
        {'ancora': 'Oi! Que bom', 'tipo': 'texto', 'texto': 'Como funciona a *Sua Hamburgueria*', 'etiqueta': 'Em 2 minutos', 'foto': 'smash-duplo', 'sem_legenda': True},
        {'ancora': 'A gente junta', 'tipo': 'duas', 'texto': 'Duas coisas *para a sua loja*', 'sem_legenda': True,
         'itens': [{'titulo': 'Cardápio digital', 'texto': 'O cliente pede pelo seu link, sem comissão', 'img': 'p01_menu', 'forma': 'cel'},
                   {'titulo': 'Sistema de gestão', 'texto': 'A hamburgueria inteira, do pedido até o caixa', 'img': 'd_inicio', 'forma': 'pc'}],
         'ancoras_itens': ['A primeira', 'A segunda']},
        {'ancora': 'Olha como fica', 'tipo': 'celular', 'secao': 'Do lado do cliente', 'titulo': 'O cliente pede pelo seu link',
         'itens': ['Lanches com foto e preço', 'Ponto da carne e adicionais', 'Taxa do bairro automática', 'Pix, cartão ou dinheiro', 'Acompanha até a entrega'],
         'ancoras_itens': ['Ele abre', 'Escolhe o ponto', 'Coloca o endereço', 'Aí é só pagar', 'E ele acompanha'],
         'telas': [T('Olha como fica', 'p01_menu', toque=True), T('Escolhe o ponto', 'p02_produto', zoom={'x': 0.5, 'y': 0.67, 's': 1.45}),
                   T('e os adicionais', 'p04_bacon', toque=True), T('Coloca o endereço', 'p10_endereco', zoom={'x': 0.5, 'y': 0.22, 's': 1.4}),
                   T('Aí é só pagar', 'p11_pagamento', zoom={'x': 0.5, 'y': 0.74, 's': 1.4}),
                   T('E ele acompanha', 'p15_saiu', zoom={'x': 0.5, 'y': 0.5, 's': 1.3})]},
        {'ancora': 'E o pedido apita', 'tipo': 'painel', 'secao': 'O pedido chega', 'titulo': 'Direto no seu painel',
         'itens': ['Aviso sonoro de pedido novo', 'Pedido completo, sem digitar'], 'ancoras_itens': ['E o pedido apita', 'Ninguém precisa'],
         'telas': [T('E o pedido apita', 'd_pedidos_depois', foco=pad(NOVO, 0.06, 0.08), destaque={'caixa': NOVO, 'rotulo': 'Pedido novo'}, som='ding'),
                   T('Ninguém precisa', 'd_pedidos_depois')]},
        {'ancora': 'A cozinha vê', 'tipo': 'painel', 'secao': 'Cozinha', 'titulo': 'A cozinha vê na tela',
         'itens': ['Tela só da cozinha', 'Ponto da carne e observações em destaque'], 'ancoras_itens': ['A cozinha vê', 'com o ponto'],
         'telas': [T('A cozinha vê', 'k01_cozinha', foco=COZ)]},
        {'ancora': 'E o motoboy', 'tipo': 'celular', 'secao': 'Entrega', 'titulo': 'App do entregador',
         'itens': ['Rota no celular', 'Valor a cobrar e troco'], 'ancoras_itens': ['E o motoboy', 'com o valor'],
         'telas': [T('E o motoboy', 'e01_entregador', zoom={'x': 0.5, 'y': 0.27, 's': 1.3})]},
        {'ancora': 'O pedido de balcão', 'tipo': 'painel', 'secao': 'Balcão', 'titulo': 'Balcão no mesmo quadro',
         'itens': ['Venda no balcão pelo PDV', 'Tudo num sistema só'], 'ancoras_itens': ['O pedido de balcão', 'Então tudo'],
         'telas': [T('O pedido de balcão', 'v01_pdv', foco=[0.17, 0.05, 0.56, 0.6]),
                   T('Então tudo', 'h01_recebendo', foco=pad([0.521, 0.418, 0.136, 0.176], 0.12, 0.16), destaque={'caixa': [0.521, 0.418, 0.136, 0.176], 'rotulo': 'Balcão'})]},
        {'ancora': 'E aí vem o controle', 'tipo': 'painel', 'secao': 'Controle', 'titulo': 'O custo de cada lanche',
         'itens': ['Ficha técnica', 'Custo e margem de cada lanche'], 'ancoras_itens': ['Na ficha técnica', 'e quanto sobra'],
         'telas': [T('E aí vem o controle', 'd_ficha', foco=[0.28, 0.12, 0.44, 0.66]),
                   T('e quanto sobra', 'g01_produtos', foco=[0.38, 0.15, 0.6, 0.4], destaque={'caixa': [0.385, 0.225, 0.6, 0.085], 'rotulo': 'Margem'})]},
        {'ancora': 'O estoque dá baixa', 'tipo': 'painel', 'secao': 'Controle', 'titulo': 'Estoque e caixa',
         'itens': ['Baixa automática a cada venda', 'Caixa fechado e conferido'], 'ancoras_itens': ['O estoque dá baixa', 'No caixa'],
         'telas': [T('O estoque dá baixa', 'd_estoque', foco=[0.19, 0.14, 0.62, 0.5]), T('No caixa', 'd_caixa', foco=pad(CX['caixa_formas'], 0.04, 0.06))]},
        {'ancora': 'E nos relatórios', 'tipo': 'painel', 'secao': 'Controle', 'titulo': 'Relatórios',
         'itens': ['O que mais vende', 'Horários de pico', 'Bairros que mais pedem'], 'ancoras_itens': ['o que mais vende', 'os horários de pico', 'e os bairros'],
         'telas': [T('E nos relatórios', 'd_relatorios_longo', rolar=[0, 0]),
                   T('o que mais vende', 'd_inicio', foco=pad(CX['inicio_maisvendidos'], 0.04, 0.05), destaque={'caixa': [0.7278, 0.37, 0.2556, 0.05], 'rotulo': 'Mais vendido'}),
                   T('os horários de pico', 'd_relatorios_longo', rolar=[REL_H, REL_H], foco=[0.19, 0.36, 0.39, 0.3]),
                   T('e os bairros', 'd_relatorios_longo', rolar=[REL_B, REL_B], foco=[0.71, 0.2, 0.28, 0.6])]},
        {'ancora': 'Todo cliente fica', 'tipo': 'painel', 'secao': 'Clientes', 'titulo': 'Clientes cadastrados',
         'itens': ['Histórico de cada cliente', 'Quem sumiu', 'Cupom pelo WhatsApp'], 'ancoras_itens': ['Todo cliente fica', 'chamar de volta', 'com um cupom'],
         'telas': [T('Todo cliente fica', 'd_clientes', foco=pad(CX['clientes_abas'], 0.02, 0.06)),
                   T('chamar de volta', 'd_clientes', foco=pad(CX['clientes_abas'], 0.02, 0.06), destaque={'caixa': CX['clientes_sumidos'], 'rotulo': 'Sumidos'}),
                   T('com um cupom', 'd_cupons', foco=pad(CX['cupons_tabela'], 0.02, 0.04))]},
        {'ancora': 'E você acompanha', 'tipo': 'celular', 'secao': 'No seu celular', 'titulo': 'A loja no seu bolso',
         'itens': ['Vendas e pedidos de onde estiver'], 'ancoras_itens': ['E você acompanha'],
         'telas': [T('E você acompanha', 'm_inicio_longo', rolar=[0, 0.22], zoom={'x': 0.5, 'y': 0.3, 's': 1.35})]},
        {'ancora': 'Pra começar', 'tipo': 'passos', 'texto': 'Pra começar *é simples*', 'sem_legenda': True,
         'itens': [{'titulo': 'Você manda o cardápio', 'texto': 'Do jeito que ele já está: PDF, foto ou lista'},
                   {'titulo': 'A gente monta tudo', 'texto': 'Com as suas fotos e os seus preços'},
                   {'titulo': 'Sem comissão', 'texto': 'Mensalidade fixa e suporte pelo WhatsApp'}],
         'ancoras_itens': ['você me manda', 'e a gente monta', 'A mensalidade é fixa']},
        {'ancora': 'E se você quiser', 'tipo': 'carrossel', 'texto': 'Anúncios e Instagram, *se você quiser*', 'rot': 'Exemplos de anúncios', 'telas': [
            {'img': 'ad_V07'}, {'img': 'ad_V22'}, {'img': 'ad_V29'}, {'img': 'ad_V02'}]},
        {'ancora': 'Ficou alguma dúvida', 'tipo': 'marca', 'linha': 'Cardápio digital e sistema para hamburguerias', 'botao': 'Responda esta mensagem',
         'rodape': 'Telas reais do sistema · dados de demonstração'},
    ],
}

TAG = re.compile(r'\[[^\]]+\]\s*')
for _v in V.values():
    if 'dialogo' in _v:
        _v['fala'] = ' '.join(txt for _, txt in _v['dialogo'])
SEM_ACENTO = str.maketrans('áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÜÇ', 'aaaaeeiooouucAAAAEEIOOOUUC')


def limpa(fala):
    return re.sub(r'\s+', ' ', TAG.sub('', fala)).strip()


def norm(w):
    return re.sub(r'[^\w$%]', '', w.translate(SEM_ACENTO).lower())


def textos():
    out = AQUI / 'falas'
    out.mkdir(exist_ok=True)
    for vid, v in V.items():
        frases = re.split(r'(?<=[.!?])\s+', limpa(v['fala']))
        (out / f'{vid}.txt').write_text('\n'.join(frases) + '\n', encoding='utf-8')
        (out / f'{vid}.elevenlabs.txt').write_text(v['fala'] + '\n', encoding='utf-8')
    print('falas em', out)


# ---------------------------------------------------------------- montagem no tempo da voz
def tempos_palavras(audio, fala, modelo='medium'):
    import avaliar as av
    import texto_falado as tf
    x = av.carregar(audio)
    asr = av.transcrever(x, modelo)
    frases = tf.ler_roteiro(limpa(fala))
    pals, difs = av.alinhar(frases, asr)
    # palavras sem tempo (a transcrição não reconheceu) ficam entre as vizinhas
    for i, p in enumerate(pals):
        if p['ini'] is None:
            ant = next((pals[j] for j in range(i - 1, -1, -1) if pals[j]['ini'] is not None), None)
            prox = next((pals[j] for j in range(i + 1, len(pals)) if pals[j]['ini'] is not None), None)
            a = ant['fim'] if ant else 0.0
            b = prox['ini'] if prox else a + 0.3
            p['ini'], p['fim'] = a, max(a + 0.05, b)
    # o fim real da fala pelo som (o reconhecedor marca o fim da última palavra cedo)
    pr = av.prosodia(x)
    soando = [(a, b) for a, b, lab in pr['intervalos'] if lab == 'sounding']
    fim_fala = soando[-1][1] if soando else pals[-1]['fim']
    return [{'p': p['p'], 'pont': p['pont'], 'ini': round(p['ini'], 3), 'fim': round(p['fim'], 3)} for p in pals], difs, fim_fala, len(x) / 16000


class Ancoras:
    def __init__(self, pals):
        self.pals = pals
        self.n = [norm(p['p']) for p in pals]

    def acha(self, texto, desde=0):
        alvo = [norm(w) for w in texto.split() if norm(w)]
        for i in range(desde, len(self.n) - len(alvo) + 1):
            if self.n[i:i + len(alvo)] == alvo:
                return i
        for i in range(0, len(self.n) - len(alvo) + 1):          # fora de ordem (âncora repetida antes)
            if self.n[i:i + len(alvo)] == alvo:
                return i
        raise SystemExit(f'âncora não encontrada na fala: "{texto}"')

    def t(self, texto, desde=0):
        return self.pals[self.acha(texto, desde)]['ini']


def legendas(pals, cortes, sem, y_cena, max_pal=3, max_let=17):
    """Blocos de até 3 palavras (ou 20 letras), quebrando na pontuação e nas pausas."""
    def cena_de(t):
        k = 0
        while k + 1 < len(cortes) and cortes[k + 1] <= t + 1e-6:
            k += 1
        return k
    blocos, cur = [], []
    for i, p in enumerate(pals):
        if cena_de(p['ini']) in sem:
            if cur:
                blocos.append(cur)
                cur = []
            continue
        cur.append(p)
        txt = ' '.join(re.sub(r'^R\$', 'R$ ', q['p']) for q in cur)
        prox = pals[i + 1] if i + 1 < len(pals) else None
        quebra = (len(cur) >= max_pal or len(txt) >= max_let or re.search(r'[.!?:;,]', p['pont'] or '')
                  or (prox and prox['ini'] - p['fim'] > 0.35) or (prox and cena_de(prox['ini']) != cena_de(p['ini'])))
        if quebra:
            blocos.append(cur)
            cur = []
    if cur:
        blocos.append(cur)
    out = []
    for k, b in enumerate(blocos):
        t0 = max(0.0, b[0]['ini'] - 0.04)
        t1 = b[-1]['fim'] + 0.3
        if k + 1 < len(blocos):
            t1 = min(t1, blocos[k + 1][0]['ini'] - 0.04)
        ws = [{'p': re.sub(r'^R\$', 'R$ ', w['p']) + ('?' if '?' in (w['pont'] or '') else ''), 'ini': round(w['ini'], 3)} for w in b]
        y = y_cena[cena_de(b[0]['ini'])]
        out.append({'t0': round(t0, 3), 't1': round(max(t1, t0 + 0.2), 3), 'palavras': ws, **({'y': y} if y else {})})
    return out


def montar(vid, audio):
    v = V[vid]
    if v.get('tempos_de') and (AQUI / 'tempos' / f"{v['tempos_de']}.json").exists():   # mesma narração: reaproveita o alinhamento
        import wave
        tp = json.loads((AQUI / 'tempos' / f"{v['tempos_de']}.json").read_text(encoding='utf-8'))
        pals, difs, fim_fala = tp['palavras'], tp['divergencias'], tp['fim_fala']
        with wave.open(str(audio)) as wv:
            dur_audio = wv.getnframes() / wv.getframerate()
    else:
        pals, difs, fim_fala, dur_audio = tempos_palavras(audio, v['fala'])
    A = Ancoras(pals)
    cenas = v['cenas']
    ini = []
    pos = 0
    for k, c in enumerate(cenas):
        i = A.acha(c['ancora'], pos)
        pos = i
        t = 0.0 if k == 0 else max(ini[-1] + 0.8, pals[i]['ini'] - 0.12)
        ini.append(round(t, 3))
    fim_video = max(fim_fala + 1.6, dur_audio + 0.3)
    cortes = ini + [fim_video]
    saida = []
    for k, c in enumerate(cenas):
        t0, t1 = cortes[k], cortes[k + 1]
        D = round(t1 - t0, 3)
        s = {kk: vv for kk, vv in c.items() if kk not in ('ancora', 'sem_legenda', 'leg_y', 'ancoras_itens', 'ancora_carimbo',
                                                         'ancora_menu', 'ancora_depois', 'ancora_resposta')}
        rel = lambda txt: max(0.15, A.t(txt) - t0)  # noqa: E731
        if c['tipo'] in ('celular', 'painel'):
            telas = [dict(x) for x in c['telas']]
            starts = []
            for j, tl_ in enumerate(telas):
                a = t0 + 0.6 if j == 0 else max(starts[-1] + 0.6, A.t(tl_['ancora']) - 0.1) if tl_.get('ancora') else None
                starts.append(a)
            # telas sem âncora dividem o tempo que sobra
            fim3d = t1 - 0.35
            for j, tl_ in enumerate(telas):
                b = starts[j + 1] if j + 1 < len(telas) and starts[j + 1] is not None else fim3d
                tl_['dur'] = round(max(0.6, b - starts[j]), 3)
                tl_.pop('ancora', None)
            ajuste = (fim3d - (t0 + 0.6)) - sum(x['dur'] for x in telas)
            telas[-1]['dur'] = round(telas[-1]['dur'] + ajuste, 3)
            s['telas'] = telas
        elif c['tipo'] == 'carrossel':
            s['passo'] = round((D - 0.8) / len(c['telas']), 3)
        elif c['tipo'] in ('historia', 'historia2'):   # história 3D: cada tomada começa quando a fala chega na sua âncora
            tom = [dict(x) for x in c['tomadas']]
            ini_t = [t0] + [max(t0 + 0.8, A.t(x['ancora']) - 0.1) for x in tom[1:]]
            for j, x in enumerate(tom):
                x['dur'] = round((ini_t[j + 1] if j + 1 < len(tom) else t1) - ini_t[j], 3)
                x.pop('ancora', None)
                x['m'] = {k: round(max(0.0, A.t(w) - ini_t[j]), 3) for k, w in x.pop('marcas', {}).items()}
            s['tomadas'] = tom
            s['dur'] = D
            if c['tipo'] == 'historia2':     # palavras no tempo da cena (a câmera golpeia nas palavras)
                s['palavras'] = [[p['p'], round(p['ini'] - t0, 3)] for p in pals if t0 - 0.5 <= p['ini'] <= t1 + 0.5]
        elif c['tipo'] == 'appicone':        # tela inicial até a fala chegar no cardápio, depois o cardápio
            s['durHome'] = round(max(1.0, A.t(c['ancora_menu']) - 0.1 - (t0 + 0.6)), 3)
            s['durMenu'] = round(max(0.8, (t1 - 0.35) - (t0 + 0.6) - s['durHome']), 3)
        else:
            s['dur'] = D
        if c['tipo'] == 'conta':
            s['linhas'] = [{**{kk: vv for kk, vv in ln.items() if kk != 'ancora'}, 'em': round(rel(ln['ancora']), 3)} for ln in c['linhas']]
        if c.get('ancoras_itens'):
            s['tempos'] = [round(rel(x), 3) for x in c['ancoras_itens']]
        if c.get('ancora_carimbo'):
            s['em'] = round(rel(c['ancora_carimbo']), 3)
        if c.get('ancora_depois'):           # comparação: a coluna da solução entra quando a fala chega nela
            s['tDepois'] = round(rel(c['ancora_depois']), 3)
        if c.get('ancora_resposta'):         # pergunta: a resposta é digitada quando a fala chega nela
            s['tResp'] = round(rel(c['ancora_resposta']), 3)
        saida.append(s)
    extras = []
    for e in v.get('extras', []):
        if e['tipo'] == 'badge':
            extras.append({'tipo': 'badge', 'texto': e['texto'], 'ini': round(cortes[e['cena']] + 0.15, 3), 'fim': round(cortes[e['cena'] + 1], 3), 'x': 860, 'y': 96})
        elif e['tipo'] == 'crono':
            extras.append({'tipo': 'crono', 'ini': round(cortes[e['de_cena']], 3), 'fim': round(cortes[e['ate_cena'] + 1], 3)})
    sem = {k for k, c in enumerate(cenas) if c.get('sem_legenda')}
    y_cena = [c.get('leg_y', 1440 if c['tipo'] == 'painel' else None) for c in cenas]   # no painel a legenda fica abaixo do pedido
    legs = legendas(pals, cortes, sem, y_cena, v.get('leg_palavras', 3), v.get('leg_letras', 17))
    spec = {'id': vid, 'tema': 'pro', 'paleta': v['paleta'], 'design': v.get('design'), 'formato': v.get('formato'), 'musica': v['musica'], 'cenas': saida, 'legendas': legs, 'extras': extras}
    (AQUI.parent / 'roteiros' / f'{vid}.json').write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding='utf-8')
    (AQUI / 'tempos').mkdir(exist_ok=True)
    (AQUI / 'tempos' / f'{vid}.json').write_text(json.dumps({'audio': str(audio), 'fim_fala': fim_fala, 'fim_video': fim_video, 'cortes': cortes,
                                                             'palavras': pals, 'divergencias': difs}, ensure_ascii=False, indent=1, default=str), encoding='utf-8')
    print(f'{vid}: {len(cenas)} cenas, vídeo de {fim_video:.1f} s (fala até {fim_fala:.1f} s), {len(legs)} legendas, '
          f'{len(difs)} divergência(s) de texto: ' + '; '.join(f'{d["esperado"]}→{d["ouvido"]}' for d in difs[:4]))
    for k, c in enumerate(cenas):
        print(f'   {cortes[k]:5.2f}–{cortes[k + 1]:5.2f}  {c["tipo"]:9s} {c["ancora"]}')


if __name__ == '__main__':
    if sys.argv[1] == 'textos':
        textos()
    elif sys.argv[1] == 'montar':
        montar(sys.argv[2], sys.argv[3])
