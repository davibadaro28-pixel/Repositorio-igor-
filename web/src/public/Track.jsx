import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChefHat, PackageCheck, Bike, Home, ClipboardCheck, MessageCircle, ArrowLeft, XCircle, RotateCw, CalendarClock, Clock, Store } from 'lucide-react';
import { useApi } from '../lib/api.js';
import { BrandLogo } from '../components/Brand.jsx';
import { applyTheme } from '../lib/theme.js';
import { segmentCopy } from '../lib/segment.js';
import { brl, dateTimeBR, timeBR, parseSP, addressLine, itemLine, waLink, TYPE } from '../lib/format.js';
import { Button, Card, Spinner, cx } from '../components/ui.jsx';

// margem das laterais que respeita o recorte da câmera do iPhone deitado
const SIDES = 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]';
const FINAL = ['concluido', 'cancelado'];
const PAYMENT = { pix: 'Pix', dinheiro: 'Dinheiro', credito: 'Cartão de crédito', debito: 'Cartão de débito', vr: 'Vale-refeição', va: 'Vale-alimentação' };

function steps(order) {
  const list = [
    { key: 'novo', label: 'Pedido recebido', icon: ClipboardCheck, at: order.created_at },
    { key: 'confirmado', label: 'Confirmado pela loja', icon: CheckCircle2, at: order.confirmed_at },
    { key: 'preparo', label: 'Em preparo', icon: ChefHat, at: null },
    { key: 'pronto', label: order.type === 'entrega' ? 'Pronto, aguardando entregador' : 'Pronto para retirada', icon: PackageCheck, at: order.ready_at },
  ];
  if (order.type === 'entrega') list.push({ key: 'entrega', label: 'Saiu para entrega', icon: Bike, at: order.dispatched_at });
  list.push({ key: 'concluido', label: order.type === 'entrega' ? 'Entregue' : 'Retirado', icon: Home, at: order.completed_at });
  return list;
}

const ORDER = ['novo', 'confirmado', 'preparo', 'pronto', 'entrega', 'concluido'];

// frase grande do topo, conforme o andamento
function headline(o) {
  const entrega = o.type === 'entrega';
  return {
    novo: ['Pedido enviado', 'Aguardando a loja confirmar.'],
    confirmado: ['Pedido confirmado', 'A loja já vai começar a preparar.'],
    preparo: ['Em preparo', entrega ? 'Logo sai para entrega.' : 'Avisamos quando estiver pronto.'],
    pronto: entrega ? ['Pronto', 'Aguardando o entregador sair.'] : ['Pronto para retirar', 'Pode vir buscar!'],
    entrega: ['Saiu para entrega', 'O entregador está a caminho.'],
    concluido: [entrega ? 'Pedido entregue' : 'Pedido retirado', 'Obrigado pela preferência! Bom apetite.'],
  }[o.status] || ['Pedido', ''];
}

export default function Track() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const order = useApi(`/public/orders/${code}`);
  const store = useApi('/public/store');
  useEffect(() => applyTheme(store.data), [store.data]);
  // abre sempre do topo (vindo do cardápio, a página estava rolada)
  // (com chaves: no Chrome novo o scrollTo devolve uma promessa, e o React chamaria isso como limpeza do efeito)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [code]);

  // atualiza sozinho até o pedido terminar; com a tela apagada espera e atualiza ao voltar
  const status = order.data?.status;
  useEffect(() => {
    if (FINAL.includes(status)) return undefined;
    const tick = () => document.visibilityState !== 'hidden' && order.reload();
    const t = setInterval(tick, 10000);
    const onShow = () => document.visibilityState === 'visible' && order.reload();
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', onShow);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('online', onShow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, status]);

  if (!order.data) {
    if (!order.error) return <Spinner className="min-h-dvh" />;
    const missing = /não encontrado/i.test(order.error);
    return (
      <div className={cx('grid min-h-dvh place-items-center bg-cream py-10 text-center', SIDES)}>
        <div className="max-w-xs">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-brand-50 text-brand-500"><ClipboardCheck className="size-6" /></span>
          <p className="mt-3 font-medium text-stone-800">{missing ? 'Pedido não encontrado' : 'Não foi possível carregar o pedido'}</p>
          <p className="mt-1 text-sm text-stone-500">{missing ? 'Confira o link que você recebeu.' : 'Confira sua internet e tente de novo.'}</p>
          <div className="mt-5 flex flex-col gap-2">
            {!missing && <Button icon={RotateCw} onClick={() => order.reload()}>Tentar de novo</Button>}
            <Link to="/" className="inline-flex h-10 items-center justify-center rounded-xl font-medium text-brand-700 hover:bg-brand-50">Voltar ao cardápio</Link>
          </div>
        </div>
      </div>
    );
  }
  const o = order.data;
  const s = store.data;
  const idx = ORDER.indexOf(o.status);
  const cancelled = o.status === 'cancelado';
  const done = o.status === 'concluido';
  const [title, subtitle] = headline(o);
  const payLabel = s?.payment_methods?.find((m) => m.id === o.payment_method)?.label || PAYMENT[o.payment_method] || o.payment_method;
  // bairro da lista de entrega = taxa definida (grátis se zero); fora da lista = taxa a combinar
  const zone = o.type === 'entrega' && (o.zone_id ? true : s?.zones?.find((z) => z.name === o.address?.neighborhood));
  // previsão: hora do pedido + tempo médio de entrega (ou de preparo, na retirada)
  const minutes = o.type === 'entrega' ? s?.delivery_time_min : s?.prep_time_min;
  const eta = !o.scheduled_for && !cancelled && !done && minutes > 0 && parseSP(o.created_at)
    ? new Date(parseSP(o.created_at).getTime() + minutes * 60000).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
    : '';

  const message = [
    `Olá! Acabei de fazer o pedido *#${o.id}* pelo cardápio digital ${segmentCopy(s).emoji}`,
    '',
    ...o.items.map((i) => `• ${itemLine(i)} — ${brl(i.total_cents)}`),
    '',
    `*Total: ${brl(o.total_cents)}*`,
    `${TYPE[o.type]}${o.scheduled_for ? ` agendada para ${dateTimeBR(o.scheduled_for)}` : ''}`,
    o.type === 'entrega' ? `Endereço: ${addressLine(o.address)}` : null,
    payLabel ? `Pagamento: ${payLabel}${o.change_for_cents ? ` (troco para ${brl(o.change_for_cents)})` : ''}` : null,
    `Acompanhar: ${window.location.origin}/pedido/${o.code}`,
  ].filter((l) => l !== null).join('\n');

  return (
    <div className="min-h-dvh bg-cream pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <header className="bg-gradient-to-b from-brand-700 to-brand-500 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))] text-white">
        <div className={cx('mx-auto flex max-w-xl items-center gap-3', SIDES)}>
          <Link to="/" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 hover:bg-white/25" aria-label="Voltar ao cardápio"><ArrowLeft className="size-5" /></Link>
          <BrandLogo store={s} className="size-10 shrink-0 text-sm ring-2 ring-white" />
          <div className="min-w-0">
            <p className="truncate font-script leading-none" style={{ fontSize: 'calc(1.5rem * var(--font-script-scale, 1))' }}>{s?.name}</p>
            <p className="text-xs text-white/80">Pedido #{o.id}</p>
          </div>
        </div>
      </header>

      <main className={cx('mx-auto -mt-12 max-w-xl space-y-4', SIDES)}>
        {params.get('novo') && !cancelled && (
          <Card className="border-l-4 border-emerald-500 p-4">
            <p className="font-semibold text-emerald-800">Pedido enviado com sucesso! {segmentCopy(s).confirmEmoji}</p>
            <p className="mt-1 text-sm text-stone-600">A loja já recebeu seu pedido e esta tela atualiza sozinha.{s?.whatsapp ? ' Se quiser, envie também o resumo no WhatsApp.' : ''}</p>
            {s?.whatsapp && (
              <a href={waLink(s.whatsapp, message)} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-center font-medium leading-tight text-white shadow-sm transition hover:bg-emerald-700">
                <MessageCircle className="size-5 shrink-0" /> Enviar resumo no WhatsApp
              </a>
            )}
          </Card>
        )}

        <Card className="p-5">
          {cancelled ? (
            <div className="flex items-start gap-3 text-red-700">
              <XCircle className="size-6 shrink-0" />
              <div>
                <p className="font-semibold">Pedido cancelado</p>
                {o.cancel_reason && <p className="text-sm">{o.cancel_reason}</p>}
                {s?.whatsapp && <p className="mt-1 text-sm text-stone-600">Alguma dúvida? Fale com a loja pelo WhatsApp.</p>}
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4">
                <p className="text-xl font-semibold text-stone-900">{title}</p>
                {subtitle && <p className="text-sm text-stone-500">{subtitle}</p>}
                {o.scheduled_for ? (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800"><CalendarClock className="size-4 shrink-0" /> <span>{o.type === 'entrega' ? 'Entrega' : 'Retirada'} agendada para <b>{dateTimeBR(o.scheduled_for)}</b></span></p>
                ) : eta && (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800"><Clock className="size-4 shrink-0" /> <span>Previsão: {o.type === 'entrega' ? 'chega' : 'fica pronto'} por volta das <b>{eta}</b></span></p>
                )}
              </div>
              <ol>
                {steps(o).map((st, i, arr) => {
                  const reached = ORDER.indexOf(st.key) <= idx;
                  const current = st.key === o.status;
                  const Icon = st.icon;
                  return (
                    <li key={st.key} className="flex gap-3" aria-current={current ? 'step' : undefined}>
                      <div className="flex flex-col items-center">
                        <span className={cx('grid size-9 place-items-center rounded-full', reached ? 'bg-brand-600 text-white' : 'bg-stone-100 text-stone-400', current && !done && 'animate-ring')}>
                          <Icon className="size-4" />
                        </span>
                        {i < arr.length - 1 && <span className={cx('my-1 h-6 w-0.5', ORDER.indexOf(arr[i + 1].key) <= idx ? 'bg-brand-400' : 'bg-stone-200')} />}
                      </div>
                      <div className="pt-1.5">
                        <p className={cx('text-sm', current ? 'font-semibold text-stone-900' : reached ? 'font-medium text-stone-900' : 'font-medium text-stone-400')}>{st.label}</p>
                        {reached && st.at && <p className="text-xs text-stone-500">{timeBR(st.at)}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold text-stone-900">Resumo</h2>
          <ul className="space-y-2 text-sm">
            {o.items.map((i, k) => (
              <li key={k} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{itemLine(i)}{i.notes && <span className="block text-xs italic text-stone-500">“{i.notes}”</span>}</span>
                <span className="shrink-0 tabular-nums">{brl(i.total_cents)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
            <div className="flex justify-between gap-3"><span>Subtotal</span><span className="tabular-nums">{brl(o.subtotal_cents)}</span></div>
            {o.type === 'entrega' && <div className="flex justify-between gap-3"><span>Entrega</span><span className="tabular-nums">{o.delivery_fee_cents > 0 ? brl(o.delivery_fee_cents) : zone ? 'Grátis' : 'a combinar'}</span></div>}
            {o.discount_cents > 0 && <div className="flex justify-between gap-3 text-emerald-700"><span>Desconto</span><span className="tabular-nums">− {brl(o.discount_cents)}</span></div>}
            <div className="flex justify-between gap-3 text-base font-semibold"><span>Total</span><span className="tabular-nums">{brl(o.total_cents)}</span></div>
          </div>
          <div className="mt-3 space-y-1.5 border-t border-stone-100 pt-3 text-sm text-stone-600">
            <p className="flex items-start gap-2 break-words">
              {o.type === 'entrega' ? <Bike className="mt-0.5 size-4 shrink-0 text-brand-600" /> : <Store className="mt-0.5 size-4 shrink-0 text-brand-600" />}
              <span><b>{TYPE[o.type]}</b>{o.type === 'entrega' && `: ${addressLine(o.address)}`}{o.type === 'retirada' && s?.address && `: ${s.address}`}</span>
            </p>
            {payLabel && <p>Pagamento: {payLabel}{o.change_for_cents ? ` · troco para ${brl(o.change_for_cents)}` : ''}{o.paid ? ' · pago' : ''}</p>}
            {o.notes && <p className="break-words">Obs.: {o.notes}</p>}
          </div>
        </Card>

        <div className="flex flex-col items-center gap-1 pt-1">
          {s?.whatsapp && (
            <a href={waLink(s.whatsapp, `Olá! Tenho uma dúvida sobre o pedido #${o.id}`)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-brand-700 hover:bg-brand-50">
              <MessageCircle className="size-4" /> Falar com a loja
            </a>
          )}
          <Link to="/" className="inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-stone-600 hover:bg-white">{done || cancelled ? 'Fazer um novo pedido' : 'Voltar ao cardápio'}</Link>
        </div>
      </main>
    </div>
  );
}
