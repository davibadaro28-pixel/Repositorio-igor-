import { useEffect, useState } from 'react';
import { MapPin, Phone, Navigation, CheckCircle2, LogOut, RefreshCw, Bike, Banknote, MessageCircle, CalendarClock, RotateCw, PackageCheck } from 'lucide-react';
import { api, getToken, setToken, useApi, useLiveEvents } from '../lib/api.js';
import { brl, phone, addressLine, timeBR, dateTimeBR, waLink, routeLinks, plural } from '../lib/format.js';
import { Button, Card, Field, Input, Spinner, ErrorBox, useToast, cx } from '../components/ui.jsx';
import { BrandLogo, useStoreBrand } from '../components/Brand.jsx';
import { InstallApp, useAppManifest } from '../components/InstallApp.jsx';
import { Sheet } from '../components/Sheet.jsx';

const SIDES = 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]';
const PAYMENT = { pix: 'Pix', dinheiro: 'Dinheiro', credito: 'Cartão de crédito', debito: 'Cartão de débito', vr: 'Vale-refeição', va: 'Vale-alimentação', ifood: 'Pago no iFood', '99food': 'Pago na 99Food' };
const payLabel = (id) => PAYMENT[id] || id || 'a combinar';

/** App do entregador: lista de entregas atribuídas, rota no Maps/Waze e confirmação */
export default function Courier() {
  useAppManifest('entregador');
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(!!getToken());
  useEffect(() => {
    if (!getToken()) return;
    api.get('/auth/me').then(setUser).catch(() => setToken(null)).finally(() => setChecking(false));
  }, []);
  // sessão expirou em outra chamada: volta para o login
  useEffect(() => {
    const out = () => setUser(null);
    window.addEventListener('lacos:logout', out);
    return () => window.removeEventListener('lacos:logout', out);
  }, []);
  if (checking) return <Spinner className="min-h-dvh" />;
  if (!user) return <Login onLogin={setUser} />;
  return <Deliveries user={user} onLogout={() => { api.post('/auth/logout').catch(() => {}); setToken(null); setUser(null); }} />;
}

function Login({ onLogin }) {
  const brand = useStoreBrand();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!login.trim() || !password) return setErr('Informe o login e a senha');
    setErr('');
    setBusy(true);
    try {
      const r = await api.post('/auth/login', { login: login.trim(), password });
      setToken(r.token);
      onLogin(r.user);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
    return undefined;
  };
  return (
    <div className={cx('grid min-h-dvh place-items-center bg-brand-700 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]', SIDES)}>
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-6 shadow-xl">
        <div className="text-center">
          {brand ? <BrandLogo store={brand} className="mx-auto size-16 text-xl ring-2 ring-brand-100" /> : <Bike className="mx-auto size-10 text-brand-600" />}
          <h1 className="mt-3 text-lg font-semibold">Entregas{brand?.name ? ` · ${brand.name}` : ''}</h1>
          <p className="text-sm text-stone-500">Entre com o login que a loja te passou</p>
        </div>
        <Field label="Login"><Input value={login} onChange={(e) => setLogin(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" enterKeyHint="next" /></Field>
        <Field label="Senha"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" enterKeyHint="go" /></Field>
        <ErrorBox>{err}</ErrorBox>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Entrar</Button>
      </form>
    </div>
  );
}

function Deliveries({ user, onLogout }) {
  const list = useApi('/courier/orders');
  const brand = useStoreBrand();
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);
  useLiveEvents(() => list.reload());
  // sem tempo real (internet fraca): confere a cada 30 s e quando o celular volta a ficar ativo
  useEffect(() => {
    const tick = () => document.visibilityState !== 'hidden' && list.reload();
    const t = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('online', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('online', tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = async (o, status) => {
    setBusy(o.id);
    try {
      await api.post(`/courier/orders/${o.id}/status`, { status });
      toast(status === 'concluido' ? `Entrega #${o.id} confirmada!` : 'Boa entrega! 🛵');
      setConfirm(null);
      list.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const active = (list.data || []).filter((o) => o.status !== 'concluido');
  const done = (list.data || []).filter((o) => o.status === 'concluido');
  const cashOrders = done.filter((o) => o.payment_method === 'dinheiro');
  const cash = cashOrders.reduce((s, o) => s + o.total_cents, 0);

  return (
    <div className="min-h-dvh bg-cream pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className={cx('sticky top-0 z-10 flex items-center justify-between gap-3 bg-brand-700 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white shadow-sm', SIDES)}>
        <div className="min-w-0">
          <p className="text-xs text-brand-200">Entregador{brand?.name ? ` · ${brand.name}` : ''}</p>
          <p className="truncate font-semibold">{user.name}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={() => list.reload()} className="grid size-11 place-items-center rounded-full hover:bg-white/10 cursor-pointer" aria-label="Atualizar"><RefreshCw className={cx('size-5', list.loading && 'animate-spin')} /></button>
          <button type="button" onClick={onLogout} className="grid size-11 place-items-center rounded-full hover:bg-white/10 cursor-pointer" aria-label="Sair"><LogOut className="size-5" /></button>
        </div>
      </header>
      <main className={cx('mx-auto max-w-lg space-y-3 py-4', SIDES)}>
        {!list.data ? (list.error ? (
          <Card className="p-6 text-center">
            <p className="text-stone-700">Não foi possível carregar as entregas.</p>
            <Button className="mt-3" icon={RotateCw} onClick={() => list.reload()}>Tentar de novo</Button>
          </Card>
        ) : <Spinner />) : !active.length ? (
          <Card className="flex flex-col items-center p-8 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-brand-50 text-brand-500"><Bike className="size-6" /></span>
            <p className="mt-3 font-medium text-stone-800">Nenhuma entrega para você agora</p>
            <p className="mt-1 text-sm text-stone-500">Quando a loja te passar um pedido, ele aparece aqui sozinho.</p>
          </Card>
        ) : active.map((o) => <DeliveryCard key={o.id} o={o} storeAddress={brand?.address} busy={busy === o.id} onGo={() => move(o, 'entrega')} onDone={() => setConfirm(o)} />)}

        {done.length > 0 && (
          <Card className="p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold"><PackageCheck className="size-4 text-emerald-600" /> Hoje: {plural(done.length, 'entrega concluída', 'entregas concluídas')}</p>
            <p className="mt-1 text-stone-600">Dinheiro recebido de clientes: <b>{brl(cash)}</b>{cashOrders.length > 0 && <span className="text-stone-500"> ({plural(cashOrders.length, 'pedido', 'pedidos')})</span>}</p>
            <ul className="mt-2 divide-y divide-stone-100 text-stone-600">
              {done.map((o) => (
                <li key={o.id} className="flex justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate">#{o.id} · {o.customer_name || 'Cliente'}</span>
                  <span className="shrink-0 tabular-nums">{timeBR(o.completed_at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <div className="rounded-2xl bg-brand-700 p-1 empty:hidden"><InstallApp className="w-full" label="Instalar o app de entregas no celular" /></div>
      </main>

      <Sheet
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm ? `Confirmar entrega #${confirm.id}?` : ''}
        size="sm"
        footer={confirm && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={() => setConfirm(null)}>Voltar</Button>
            <Button variant="success" size="lg" loading={busy === confirm.id} onClick={() => move(confirm, 'concluido')} icon={CheckCircle2}>Entreguei</Button>
          </div>
        )}
      >
        {confirm && (
          <div className="space-y-2 text-sm text-stone-700">
            <p><b>{confirm.customer_name || 'Cliente'}</b> · {addressLine(confirm.address)}</p>
            {confirm.paid
              ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">Pedido já pago. Só entregar.</p>
              : (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                  Recebeu <b>{brl(confirm.total_cents)}</b> ({payLabel(confirm.payment_method)})?
                  {confirm.change_for_cents > confirm.total_cents && <> Troco de <b>{brl(confirm.change_for_cents - confirm.total_cents)}</b>.</>}
                </p>
              )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

function DeliveryCard({ o, storeAddress, busy, onGo, onDone }) {
  const route = routeLinks(o.address, storeAddress);
  const onRoute = o.status === 'entrega';
  const change = o.change_for_cents > o.total_cents ? o.change_for_cents - o.total_cents : 0;
  const first = String(o.customer_name || '').split(' ')[0];
  return (
    <Card className={cx('overflow-hidden', onRoute && 'ring-2 ring-blue-400')}>
      <div className={cx('flex items-center justify-between gap-3 px-4 py-2 text-white', onRoute ? 'bg-blue-600' : 'bg-emerald-600')}>
        <span className="font-semibold">#{o.id} · {onRoute ? 'Em rota' : 'Pronto para sair'}</span>
        <span className="shrink-0 text-sm">{timeBR(o.dispatched_at || o.ready_at || o.created_at)}</span>
      </div>
      <div className="space-y-2.5 p-4 text-sm">
        <p className="break-words text-base font-semibold">{o.customer_name || 'Cliente'}</p>
        {o.scheduled_for && <p className="flex items-center gap-2 text-brand-800"><CalendarClock className="size-4 shrink-0" /> Agendado para {dateTimeBR(o.scheduled_for)}</p>}
        <p className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" /> <span className="min-w-0 break-words">{addressLine(o.address) || 'Endereço não informado'}{o.address?.reference && <span className="block text-stone-500">Ref.: {o.address.reference}</span>}</span></p>
        <p className="flex items-start gap-2">
          <Banknote className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          {o.paid ? <b className="text-emerald-700">Já pago</b> : (
            <span>
              Cobrar <b>{brl(o.total_cents)}</b> · {payLabel(o.payment_method)}
              {change > 0 && <span className="block font-medium text-amber-800">Levar troco de {brl(change)} (para {brl(o.change_for_cents)})</span>}
            </span>
          )}
        </p>
        <p className="break-words text-xs text-stone-500">{o.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}</p>
        {o.notes && <p className="break-words rounded-lg bg-amber-50 px-2 py-1 text-amber-900">{o.notes}</p>}
        {o.customer_phone && (
          <div className="grid grid-cols-2 gap-2">
            <a href={`tel:${o.customer_phone}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"><Phone className="size-4" /> Ligar</a>
            <a href={waLink(o.customer_phone, `Olá${first ? `, ${first}` : ''}! Sou o entregador do pedido #${o.id}. ${onRoute ? 'Estou a caminho!' : ''}`.trim())} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl font-medium text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"><MessageCircle className="size-4" /> WhatsApp</a>
            <p className="col-span-2 -mt-1 text-center text-xs text-stone-500">{phone(o.customer_phone)}</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <a href={route.maps} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"><Navigation className="size-4" /> Google Maps</a>
          <a href={route.waze} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"><Navigation className="size-4" /> Waze</a>
        </div>
        {onRoute
          ? <Button variant="success" size="lg" className="w-full" loading={busy} onClick={onDone} icon={CheckCircle2}>Entreguei</Button>
          : <Button size="lg" className="w-full" loading={busy} onClick={onGo} icon={Bike}>Saí para entrega</Button>}
      </div>
    </Card>
  );
}
