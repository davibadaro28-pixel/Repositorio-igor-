import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bike, Store, ShoppingBag, CalendarClock, Plus, Search, Clock, AlertTriangle, Loader2, Inbox, RefreshCw } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { brl, minutesSince, timeBR, dateTimeBR, dateBR, phone, todayISO, addDaysISO, TYPE, CHANNEL, STATUS } from '../lib/format.js';
import { Badge, Button, Card, Input, PageHeader, Select, Spinner, StatusBadge, Table, Tabs, cx, useToast, Empty, ErrorBox } from '../components/ui.jsx';
import { useAuth, useLive, useSettings, canAccess } from './AdminApp.jsx';
import OrderDrawer, { nextAction } from './OrderDrawer.jsx';
import PlatformBadge from './PlatformBadge.jsx';
import { FISCAL_STATUS } from './FiscalBox.jsx';

const COLUMNS = [
  { status: 'novo', title: 'Novos', short: 'Novos', tone: 'border-amber-400', dot: 'bg-amber-400' },
  { status: 'confirmado', title: 'Confirmados (hoje e amanhã)', short: 'Confirmados', tone: 'border-sky-400', dot: 'bg-sky-400' },
  { status: 'preparo', title: 'Em preparo', short: 'Em preparo', tone: 'border-violet-400', dot: 'bg-violet-400' },
  { status: 'pronto', title: 'Prontos', short: 'Prontos', tone: 'border-emerald-400', dot: 'bg-emerald-400' },
  { status: 'entrega', title: 'Em entrega', short: 'Em entrega', tone: 'border-blue-400', dot: 'bg-blue-400' },
];

export const TypeIcon = ({ type, className = 'size-4' }) => (type === 'entrega' ? <Bike className={className} /> : type === 'retirada' ? <ShoppingBag className={className} /> : <Store className={className} />);

/** Tempo desde o pedido: "12 min", "1h05", "2 dias" */
const elapsed = (mins) => (mins < 60 ? `${mins} min` : mins < 1440 ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}` : `${Math.floor(mins / 1440)} dia${mins >= 2880 ? 's' : ''}`);

/** Redesenha a tela a cada 30 s para os minutos dos pedidos andarem */
export function useClock(ms = 30000) {
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

/** true quando a tela tem pelo menos essa largura (ex.: 768 = tablet) */
function useMinWidth(px) {
  const query = `(min-width: ${px}px)`;
  const [ok, setOk] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setOk(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return ok;
}

export function OrderCard({ o, onOpen, onAdvance, compact, busy }) {
  const mins = minutesSince(o.created_at);
  const next = nextAction(o);
  const late = !o.scheduled_for && ['novo', 'preparo'].includes(o.status) && mins > 40;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onOpen?.()}
      className={cx('min-w-0 cursor-pointer rounded-xl bg-white p-3 shadow-sm ring-1 [contain:inline-size] transition hover:shadow-md active:bg-stone-50', o.status === 'novo' ? 'ring-amber-300' : 'ring-stone-200', late && 'ring-2 ring-red-300')}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex min-w-0 flex-wrap items-center gap-1.5 font-semibold text-stone-900"><TypeIcon type={o.type} /> #{o.id} <PlatformBadge order={o} /></p>
        <span title={`Feito às ${timeBR(o.created_at)}`} className={cx('flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', late ? 'bg-red-100 text-red-700' : 'bg-stone-100 text-stone-600')}>
          <Clock className="size-3" /> {elapsed(mins)}
        </span>
      </div>
      <p className="mt-0.5 truncate text-sm font-medium text-stone-800">{o.customer_name || 'Balcão'}</p>
      <p className="truncate text-xs text-stone-500">{CHANNEL[o.channel]} · {TYPE[o.type]}{o.address?.neighborhood ? ` · ${o.address.neighborhood}` : ''}</p>
      {o.external_sync_error && <p className="mt-1 flex items-start gap-1 rounded-md bg-red-50 px-1.5 py-1 text-[11px] font-medium text-red-700"><AlertTriangle className="mt-px size-3 shrink-0" /> {o.external_sync_error}</p>}
      {(o.fiscal_alert || ['rejeitado', 'denegado'].includes(o.fiscal_status)) && <p className="mt-1 flex items-start gap-1 rounded-md bg-red-50 px-1.5 py-1 text-[11px] font-medium text-red-700"><AlertTriangle className="mt-px size-3 shrink-0" /> {o.fiscal_alert ? 'NFC-e precisa de atenção' : 'NFC-e não emitida: veja o motivo'}</p>}
      {o.scheduled_for && (
        <p className="mt-2 flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-xs font-medium text-brand-800">
          <CalendarClock className="size-3.5" /> {o.scheduled_for.slice(0, 10) === todayISO() ? 'Hoje' : dateBR(o.scheduled_for)} às {timeBR(o.scheduled_for)}
        </p>
      )}
      {!compact && (
        <ul className="mt-2 space-y-0.5 text-xs text-stone-700">
          {o.items.slice(0, 4).map((i) => <li key={i.id} className="truncate"><b>{i.qty}x</b> {i.name}{i.variant_name ? ` · ${i.variant_name}` : ''}</li>)}
          {o.items.length > 4 && <li className="text-stone-400">+ {o.items.length - 4} itens</li>}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-sm font-semibold tabular-nums">{brl(o.total_cents)}</span>
        <span className="flex gap-1.5 text-xs font-medium">
          {o.paid ? <span className="text-emerald-600">pago</span> : <span className="text-amber-700">a receber</span>}
          {o.fiscal_status === 'autorizado' && <span className="text-emerald-600">· NFC-e</span>}
        </span>
      </div>
      {o.courier_name && <p className="mt-1 text-xs text-stone-500">🛵 {o.courier_name}</p>}
      {next && onAdvance && (
        <button
          type="button"
          disabled={busy}
          onClick={(e) => { e.stopPropagation(); onAdvance(o, next.status); }}
          className="mt-2.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 cursor-pointer"
        >
          {busy && <Loader2 className="size-4 animate-spin" />} {next.label}
        </button>
      )}
    </div>
  );
}

function DoneRow({ o, onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-left text-sm ring-1 ring-stone-200 cursor-pointer">
      <span className="min-w-0 truncate">#{o.id} {o.customer_name || 'Balcão'}</span>
      <span className="flex shrink-0 items-center gap-2 tabular-nums">{brl(o.total_cents)} <StatusBadge status={o.status} /></span>
    </button>
  );
}

function Board({ focusNew }) {
  const { tick } = useLive();
  const { settings } = useSettings();
  const { user } = useAuth();
  // a cozinha só muda as etapas do preparo
  const canMove = (o) => user.role !== 'cozinha' || ['confirmado', 'preparo', 'pronto'].includes(nextAction(o)?.status);
  const board = useApi('/orders/board', [tick]);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(null);
  const [tab, setTab] = useState(null); // coluna aberta no celular
  const wide = useMinWidth(768);
  const toast = useToast();
  const chips = useRef({});
  const swipe = useRef(null);
  useClock();

  const advance = async (o, status) => {
    setBusy(o.id);
    try {
      await api.post(`/orders/${o.id}/status`, { status });
      toast(`Pedido #${o.id}: ${STATUS[status].label}`);
      await board.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  // tocar em "N novos" no topo estando nesta tela abre a aba Novos
  useEffect(() => {
    if (focusNew) setTab('novo');
  }, [focusNew]);

  // no celular, a aba escolhida fica visível na barra de abas
  useEffect(() => {
    chips.current[tab]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [tab]);

  if (!board.data) {
    if (board.error) {
      return (
        <div className="space-y-3">
          <ErrorBox>Não foi possível carregar os pedidos: {board.error}</ErrorBox>
          <Button variant="secondary" icon={RefreshCw} onClick={board.reload}>Tentar de novo</Button>
        </div>
      );
    }
    return <Spinner />;
  }
  const done = board.data.filter((o) => ['concluido', 'cancelado'].includes(o.status));
  // encomendas confirmadas para depois de amanhã ficam só na tela de Encomendas
  const horizon = addDaysISO(todayISO(), 1);
  const later = board.data.filter((o) => o.status === 'confirmado' && o.scheduled_for?.slice(0, 10) > horizon);
  const noScheduling = settings?.store?.scheduling_enabled === false;
  const columns = COLUMNS
    .map((c) => ({ ...c, list: board.data.filter((o) => o.status === c.status && !later.includes(o)) }))
    // loja sem encomendas (ex.: hamburgueria): a coluna de confirmados só aparece se tiver pedido
    .filter((c) => !(c.status === 'confirmado' && noScheduling && !c.list.length && !later.length));

  const laterLink = (c) => c.status === 'confirmado' && later.length > 0 && (
    <Link to="/admin/encomendas" className="block rounded-xl bg-white/70 px-3 py-2.5 text-center text-xs font-medium text-brand-700 hover:bg-white">
      + {later.length} encomenda{later.length > 1 ? 's' : ''} para os próximos dias
    </Link>
  );
  const drawer = open && <OrderDrawer id={open} onClose={() => setOpen(null)} onChange={() => board.reload()} />;

  if (!wide) {
    // celular: uma coluna por vez, com abas e troca deslizando o dedo
    const tabs = [...columns.map((c) => ({ key: c.status, label: c.short, n: c.list.length, dot: c.dot })), { key: 'done', label: 'Finalizados', n: done.length, dot: 'bg-stone-400' }];
    const current = tabs.some((t) => t.key === tab) ? tab : (columns.find((c) => c.list.length)?.status || columns[0].status);
    const idx = tabs.findIndex((t) => t.key === current);
    const go = (d) => {
      const t = tabs[idx + d];
      if (t) setTab(t.key);
    };
    const col = columns.find((c) => c.status === current);
    const list = col ? col.list : done;
    return (
      <>
        <div className="sticky top-[calc(43px+max(0.625rem,env(safe-area-inset-top)))] z-20 -mx-4 mb-3 border-b border-stone-200/70 bg-cream/95 px-4 py-2 backdrop-blur">
          <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="tablist" aria-label="Situação dos pedidos">
            {tabs.map((t) => {
              const active = t.key === current;
              const alert = t.key === 'novo' && t.n > 0 && !active;
              return (
                <button
                  key={t.key}
                  ref={(el) => { chips.current[t.key] = el; }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.key)}
                  className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 transition cursor-pointer', active ? 'bg-stone-900 text-white ring-stone-900' : alert ? 'animate-pulse bg-amber-100 text-amber-900 ring-amber-300' : 'bg-white text-stone-700 ring-stone-200')}
                >
                  <span className={cx('size-2 rounded-full', t.dot)} />
                  {t.label}
                  <span className={cx('min-w-5 rounded-full px-1.5 text-center text-xs font-semibold', active ? 'bg-white/20' : 'bg-stone-100 text-stone-700')}>{t.n}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div
          className="min-h-[50dvh]"
          role="tabpanel"
          onTouchStart={(e) => { const p = e.touches[0]; swipe.current = { x: p.clientX, y: p.clientY }; }}
          onTouchEnd={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s) return;
            const p = e.changedTouches[0];
            const dx = p.clientX - s.x;
            const dy = p.clientY - s.y;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
          }}
        >
          <div className="space-y-2">
            {col
              ? list.map((o) => <OrderCard key={o.id} o={o} busy={busy === o.id} onOpen={() => setOpen(o.id)} onAdvance={canMove(o) ? advance : undefined} />)
              : list.map((o) => <DoneRow key={o.id} o={o} onOpen={() => setOpen(o.id)} />)}
            {col && laterLink(col)}
          </div>
          {!list.length && (
            <div className="flex flex-col items-center px-6 py-14 text-center text-sm text-stone-400">
              <Inbox className="mb-2 size-8 text-stone-300" strokeWidth={1.5} />
              {col ? `Nenhum pedido em “${col.short}”` : 'Nenhum pedido finalizado hoje'}
              {idx < tabs.length - 1 && <span className="mt-1 text-xs">Deslize para o lado para ver as outras etapas</span>}
            </div>
          )}
        </div>
        {drawer}
      </>
    );
  }

  return (
    <>
      {/* tablet: colunas lado a lado, arrastando para o lado; computador grande: todas na tela */}
      <div className={cx('-mx-4 flex snap-x snap-mandatory scroll-px-4 items-start gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:scroll-px-6 sm:px-6 xl:mx-0 xl:grid xl:snap-none xl:overflow-visible xl:px-0 xl:pb-0', columns.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-5')}>
        {columns.map((c) => (
          <section key={c.status} className={cx('flex min-h-40 w-[18rem] shrink-0 snap-start flex-col rounded-2xl border-t-4 bg-stone-100/70 p-2.5 xl:w-auto xl:min-w-0', c.tone)}>
            <h2 className="mb-2 flex items-center justify-between gap-2 px-1 text-sm font-semibold text-stone-700">
              {c.title} <span className="rounded-full bg-white px-2 text-xs">{c.list.length}</span>
            </h2>
            <div className="space-y-2">
              {c.list.map((o) => <OrderCard key={o.id} o={o} busy={busy === o.id} onOpen={() => setOpen(o.id)} onAdvance={canMove(o) ? advance : undefined} />)}
              {!c.list.length && <p className="py-6 text-center text-xs text-stone-400">Nenhum pedido</p>}
              {laterLink(c)}
            </div>
          </section>
        ))}
      </div>
      {done.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-medium text-stone-600">Finalizados hoje ({done.length})</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {done.map((o) => <DoneRow key={o.id} o={o} onOpen={() => setOpen(o.id)} />)}
          </div>
        </details>
      )}
      {drawer}
    </>
  );
}

function History() {
  const [from, setFrom] = useState(addDaysISO(todayISO(), -6));
  const [to, setTo] = useState(todayISO());
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const { tick } = useLive();
  const LIMIT = 500;
  const list = useApi(`/orders?from=${from}&to=${to}&status=${status}&channel=${channel}&q=${encodeURIComponent(query)}&limit=${LIMIT}`, [tick]);
  const [open, setOpen] = useState(null);
  const rows = list.data || [];
  const total = rows.filter((o) => o.status !== 'cancelado').reduce((s, o) => s + o.total_cents, 0);
  const label = 'block text-xs text-stone-500';
  return (
    <>
      <Card className="mb-4 grid grid-cols-2 gap-3 p-3 md:flex md:flex-wrap md:items-end">
        <label className={label}>De<Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className={label}>Até<Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <label className={label}>Status
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </label>
        <label className={label}>Canal
          <Select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(CHANNEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </label>
        <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }} className="col-span-2 flex gap-2 md:min-w-72 md:flex-1">
          <Input type="search" enterKeyHint="search" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setQuery(''); }} placeholder="Nome, telefone ou nº do pedido" className="min-w-0" />
          <Button type="submit" variant="secondary" icon={Search} className="shrink-0" aria-label="Buscar"><span className="hidden sm:inline">Buscar</span></Button>
        </form>
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-stone-100 px-4 py-3 text-sm">
          <span>{list.loading && !list.data ? 'Carregando…' : `${rows.length} pedido${rows.length === 1 ? '' : 's'}`}{rows.length >= LIMIT && <span className="text-xs text-stone-500"> (os {LIMIT} mais recentes; diminua o período)</span>}</span>
          <span className="font-semibold tabular-nums" title="Soma sem os cancelados">{brl(total)}<span className="ml-1 text-xs font-normal text-stone-500">sem cancelados</span></span>
        </div>
        {list.error ? <div className="p-4"><ErrorBox>{list.error}</ErrorBox></div> : !rows.length ? (list.loading ? <Spinner /> : <Empty title="Nenhum pedido no período" />) : (
          <>
            {/* celular: lista de toque */}
            <ul className="divide-y divide-stone-100 md:hidden">
              {rows.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => setOpen(o.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-stone-50 cursor-pointer">
                    <div className="min-w-0 flex-1">
                      <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-stone-900">
                        <TypeIcon type={o.type} className="size-4 shrink-0 text-stone-500" /> #{o.id}
                        <span className="truncate font-normal text-stone-700">{o.customer_name || 'Balcão'}</span>
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-stone-500">{dateTimeBR(o.created_at)} · {o.external_platform ? <PlatformBadge order={o} /> : CHANNEL[o.channel]}</p>
                    </div>
                    <div className="shrink-0 space-y-1 text-right">
                      <p className="text-sm font-semibold tabular-nums">{brl(o.total_cents)}</p>
                      <StatusBadge status={o.status} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <Table className="hidden md:block">
              <thead><tr><th>#</th><th>Data</th><th>Cliente</th><th>Canal</th><th>Tipo</th><th>Status</th><th>Nota</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="cursor-pointer hover:bg-brand-50/40" onClick={() => setOpen(o.id)}>
                    <td className="font-medium">{o.id}</td>
                    <td className="whitespace-nowrap">{dateTimeBR(o.created_at)}</td>
                    <td>{o.customer_name || '—'}<span className="block text-xs text-stone-500">{phone(o.customer_phone)}</span></td>
                    <td><span className="flex items-center gap-1.5">{o.external_platform ? <PlatformBadge order={o} /> : CHANNEL[o.channel]}</span></td>
                    <td>{TYPE[o.type]}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td>{FISCAL_STATUS[o.fiscal_status] ? <Badge className={FISCAL_STATUS[o.fiscal_status].color}>{FISCAL_STATUS[o.fiscal_status].label.replace('NFC-e ', '')}</Badge> : <span className="text-stone-300">—</span>}</td>
                    <td className="text-right font-medium tabular-nums">{brl(o.total_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </>
        )}
      </Card>
      {open && <OrderDrawer id={open} onClose={() => setOpen(null)} onChange={() => list.reload()} />}
    </>
  );
}

export default function Orders() {
  const { user } = useAuth();
  const [tab, setTab] = useState('board');
  const location = useLocation();
  const firstKey = useRef(location.key);
  const [focusNew, setFocusNew] = useState(0);
  // voltou para Pedidos por um link (ex.: "3 novos" no topo): mostra o quadro na aba Novos
  useEffect(() => {
    if (location.key === firstKey.current) return;
    setTab('board');
    setFocusNew((n) => n + 1);
  }, [location.key]);
  return (
    <>
      <PageHeader title="Pedidos" subtitle="Acompanhe e avance os pedidos em tempo real">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'board', label: 'Quadro' }, { value: 'history', label: 'Histórico' }]} />
        {canAccess(user, 'pdv') && <Link to="/admin/pdv"><Button icon={Plus}>Novo pedido</Button></Link>}
      </PageHeader>
      {tab === 'board' ? <Board focusNew={focusNew} /> : <History />}
    </>
  );
}
