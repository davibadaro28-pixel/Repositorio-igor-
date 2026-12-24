import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Maximize2, Minimize2, CalendarClock, Bell, RefreshCw } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { minutesSince, timeBR, dateBR, todayISO, optionsText } from '../lib/format.js';
import { Button, ErrorBox, PageHeader, Spinner, cx, useToast } from '../components/ui.jsx';
import { useAuth, useLive, useSettings, canAccess } from './AdminApp.jsx';
import { segmentCopy } from '../lib/segment.js';
import { TypeIcon, useClock } from './Orders.jsx';
import PlatformBadge from './PlatformBadge.jsx';

function Ticket({ o, onMove, busy }) {
  const mins = minutesSince(o.confirmed_at || o.created_at);
  const late = o.status === 'preparo' && mins > 30;
  return (
    <div className={cx('flex flex-col rounded-2xl bg-white shadow ring-2', late ? 'ring-red-400' : o.status === 'pronto' ? 'ring-emerald-400' : 'ring-transparent')}>
      <div className={cx('flex items-center justify-between gap-2 rounded-t-2xl px-4 py-2 text-white', late ? 'bg-red-600' : o.status === 'pronto' ? 'bg-emerald-600' : o.status === 'preparo' ? 'bg-brand-600' : 'bg-sky-600')}>
        <span className="flex min-w-0 flex-wrap items-center gap-2 text-lg font-bold"><TypeIcon type={o.type} className="size-5 shrink-0" /> #{o.id} <PlatformBadge order={o} /></span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{o.scheduled_for ? `para ${timeBR(o.scheduled_for)}` : mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}`}</span>
      </div>
      <div className="flex-1 px-4 py-3">
        <p className="mb-2 truncate text-sm text-stone-500">{o.customer_name || 'Balcão'}</p>
        <ul className="space-y-1.5">
          {o.items.map((i) => (
            <li key={i.id} className="text-base leading-snug">
              <b className="text-brand-700">{i.qty}x</b> {i.name}
              {i.variant_name && <span className="text-stone-500"> · {i.variant_name}</span>}
              {i.options?.length > 0 && <span className="block text-sm text-stone-600">↳ {optionsText(i.options)}</span>}
              {i.notes && <span className="mt-0.5 block rounded bg-amber-100 px-1.5 py-0.5 text-sm font-medium text-amber-900">⚠ {i.notes}</span>}
            </li>
          ))}
        </ul>
        {o.notes && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-sm text-amber-900">{o.notes}</p>}
      </div>
      <div className="p-3 pt-0">
        {o.status === 'confirmado' && <Button className="w-full" size="lg" loading={busy} onClick={() => onMove(o, 'preparo')}>Iniciar preparo</Button>}
        {o.status === 'preparo' && <Button className="w-full" size="lg" variant="success" loading={busy} onClick={() => onMove(o, 'pronto')}>Pronto ✓</Button>}
        {o.status === 'pronto' && <p className="py-2 text-center text-sm font-medium text-emerald-700">Aguardando {o.type === 'entrega' ? 'entregador' : 'retirada'}</p>}
      </div>
    </div>
  );
}

/** Mantém a tela do tablet acesa enquanto a cozinha está em tela cheia */
function useWakeLock(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null;
    let alive = true;
    const ask = () => navigator.wakeLock.request('screen').then((l) => { if (alive) lock = l; else l.release(); }).catch(() => {});
    const again = () => document.visibilityState === 'visible' && ask();
    ask();
    document.addEventListener('visibilitychange', again);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', again);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

export default function Kitchen() {
  const { tick } = useLive();
  const { user } = useAuth();
  const { settings } = useSettings();
  const board = useApi('/orders/board', [tick]);
  const toast = useToast();
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(null);
  const native = useRef(false); // entrou também na tela cheia do navegador
  useClock();
  useWakeLock(full);

  // se o usuário sair da tela cheia do navegador (Esc, gesto de voltar), sai do modo cozinha também
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && native.current) {
        native.current = false;
        setFull(false);
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (native.current) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  const toggleFull = () => {
    if (!full) {
      setFull(true);
      document.documentElement.requestFullscreen?.().then(() => { native.current = true; }).catch(() => {});
    } else {
      setFull(false);
      if (native.current) {
        native.current = false;
        document.exitFullscreen?.().catch(() => {});
      }
    }
  };

  const move = async (o, status) => {
    setBusy(o.id);
    try {
      await api.post(`/orders/${o.id}/status`, { status });
      await board.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (!board.data) {
    if (board.error) {
      return (
        <div className="space-y-3">
          <ErrorBox>Não foi possível carregar a fila da cozinha: {board.error}</ErrorBox>
          <Button variant="secondary" icon={RefreshCw} onClick={board.reload}>Tentar de novo</Button>
        </div>
      );
    }
    return <Spinner />;
  }
  const t = todayISO();
  const queue = board.data.filter((o) => o.status === 'preparo' || (o.status === 'confirmado' && (!o.scheduled_for || o.scheduled_for.slice(0, 10) <= t)));
  const ready = board.data.filter((o) => o.status === 'pronto');
  const upcoming = board.data.filter((o) => o.status === 'confirmado' && o.scheduled_for?.slice(0, 10) > t);
  const waiting = board.data.filter((o) => o.status === 'novo').length;

  // Produção: soma de itens a produzir agora
  const production = {};
  for (const o of queue) for (const i of o.items) {
    const k = `${i.name}${i.variant_name ? ` · ${i.variant_name}` : ''}`;
    production[k] = (production[k] || 0) + i.qty;
  }

  const content = (
    <div className={cx(full && 'min-h-dvh bg-stone-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]')}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        {full ? <h1 className="text-xl font-semibold text-white">Cozinha · {queue.length} em produção</h1> : <p className="text-sm font-medium text-stone-600">{queue.length} em produção · {ready.length} pronto{ready.length === 1 ? '' : 's'}</p>}
        <Button variant="secondary" icon={full ? Minimize2 : Maximize2} onClick={toggleFull}>{full ? 'Sair da tela cheia' : 'Tela cheia'}</Button>
      </div>
      {waiting > 0 && (
        <p className={cx('mb-4 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-medium', full ? 'bg-amber-400/15 text-amber-200' : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200')}>
          <Bell className="size-4 shrink-0" /> {waiting} pedido{waiting > 1 ? 's' : ''} novo{waiting > 1 ? 's' : ''} aguardando aceite
          {!full && canAccess(user, 'pedidos') && <Link to="/admin/pedidos" className="ml-auto underline">Ver</Link>}
        </p>
      )}
      {Object.keys(production).length > 0 && (
        <div className={cx('mb-4 rounded-2xl p-3', full ? 'bg-stone-800 text-white' : 'bg-white ring-1 ring-stone-200')}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-70">Total a produzir</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(production).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
              <span key={k} className={cx('rounded-full px-3 py-1 text-sm', full ? 'bg-stone-700' : 'bg-brand-50 text-brand-800')}><b>{n}x</b> {k}</span>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {queue.map((o) => <Ticket key={o.id} o={o} busy={busy === o.id} onMove={move} />)}
        {ready.map((o) => <Ticket key={o.id} o={o} busy={busy === o.id} onMove={move} />)}
      </div>
      {!queue.length && !ready.length && <p className="py-16 text-center text-lg text-stone-400">Nada na fila agora {segmentCopy(settings?.store).emoji}</p>}
      {upcoming.length > 0 && (
        <div className={cx('mt-6 rounded-2xl p-4', full ? 'bg-stone-800 text-white' : 'bg-white ring-1 ring-stone-200')}>
          <p className="mb-2 flex items-center gap-2 font-semibold"><CalendarClock className="size-4" /> Próximas encomendas</p>
          <ul className="space-y-1 text-sm">
            {upcoming.slice(0, 12).map((o) => (
              <li key={o.id}>{dateBR(o.scheduled_for)} {timeBR(o.scheduled_for)} — #{o.id} {o.items.map((i) => `${i.qty}x ${i.name}${i.variant_name ? ` (${i.variant_name})` : ''}`).join(', ')}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  if (full) return <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-stone-900">{content}</div>;
  return (
    <>
      <PageHeader title="Cozinha (KDS)" subtitle="Fila de produção em tempo real. Deixe aberta num tablet na cozinha." />
      {content}
    </>
  );
}
