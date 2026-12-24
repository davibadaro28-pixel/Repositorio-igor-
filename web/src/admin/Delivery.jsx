import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, Save, Bike, Smartphone } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { brl, phone, todayISO, addDaysISO } from '../lib/format.js';
import { Button, Card, ConfirmButton, DateRange, ErrorBox, Input, MoneyInput, PageHeader, Spinner, Table, Tabs, Toggle, useToast, Empty, cx } from '../components/ui.jsx';
import { useAuth, useLive, canAccess } from './AdminApp.jsx';
import { OrderCard } from './Orders.jsx';
import OrderDrawer from './OrderDrawer.jsx';

export default function Delivery() {
  const [tab, setTab] = useState('rota');
  return (
    <>
      <PageHeader title="Entregas" subtitle="Bairros atendidos, taxas, entregadores e acerto">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'rota', label: 'Em andamento' }, { value: 'zonas', label: 'Bairros e taxas' }, { value: 'acerto', label: 'Acerto com entregadores' }]} />
      </PageHeader>
      {tab === 'rota' && <OnRoute />}
      {tab === 'zonas' && <Zones />}
      {tab === 'acerto' && <Settlement />}
    </>
  );
}

function OnRoute() {
  const { tick } = useLive();
  const board = useApi('/orders/board', [tick]);
  const couriers = useApi('/couriers', [tick]);
  const [open, setOpen] = useState(null);
  const { user } = useAuth();
  if ((board.error && !board.data) || (couriers.error && !couriers.data)) return <ErrorBox>{board.error || couriers.error}</ErrorBox>;
  if (!board.data || !couriers.data) return <Spinner />;
  const deliveries = board.data.filter((o) => o.type === 'entrega' && ['pronto', 'entrega', 'preparo', 'confirmado', 'novo'].includes(o.status));
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        {!deliveries.length ? <Card><Empty icon={Bike} title="Nenhuma entrega em andamento" /></Card> : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {deliveries.map((o) => <OrderCard key={o.id} o={o} onOpen={() => setOpen(o.id)} />)}
          </div>
        )}
      </div>
      <Card className="h-fit p-4">
        <h3 className="mb-3 font-semibold">Entregadores ativos</h3>
        {!couriers.data.length ? (
          <p className="text-sm text-stone-500">Nenhum entregador cadastrado. {canAccess(user, 'usuarios') && <Link to="/admin/usuarios" className="text-brand-700 underline">Cadastre em Usuários</Link>} com o perfil “Entregador”.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {couriers.data.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0">{c.name}<span className="block text-xs text-stone-500">{phone(c.phone)}</span></span>
                <span className={cx('shrink-0', c.on_route ? 'font-medium text-blue-700' : 'text-stone-400')}>{c.on_route ? `${c.on_route} em rota` : 'livre'}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-stone-50 p-3 text-xs text-stone-600">
          <Smartphone className="size-4 shrink-0" /> <span className="min-w-0">O entregador acessa <b className="break-all">{window.location.origin}/entregador</b> no celular com o login dele, vê as entregas atribuídas, abre a rota no Google Maps e confirma a entrega.</span>
        </p>
      </Card>
      {open && <OrderDrawer id={open} onClose={() => setOpen(null)} onChange={() => board.reload()} />}
    </div>
  );
}

function Zones() {
  const list = useApi('/zones');
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [saving, setSaving] = useState(false);
  const data = rows || list.data;
  if (list.error && !data) return <ErrorBox>{list.error}</ErrorBox>;
  if (!data) return <Spinner />;
  const dirty = data.some((z) => z.dirty);
  const set = (i, patch) => setRows(data.map((z, k) => (k === i ? { ...z, ...patch, dirty: true } : z)));
  const save = async () => {
    const bad = data.find((z) => z.dirty && !z.name.trim());
    if (bad) return toast('Dê um nome para cada bairro', 'error');
    setSaving(true);
    let current = data;
    try {
      for (const z of data.filter((x) => x.dirty)) {
        const saved = z.id ? await api.put(`/zones/${z.id}`, z) : await api.post('/zones', z);
        // o que já foi salvo não é enviado de novo se outro bairro der erro
        current = current.map((x) => (x === z ? { ...z, ...(saved && typeof saved === 'object' ? saved : {}), dirty: false } : x));
      }
      setRows(null);
      list.reload();
      toast('Bairros salvos');
    } catch (e) {
      setRows(current);
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };
  const del = async (z, i) => {
    try {
      if (z.id) await api.del(`/zones/${z.id}`);
      setRows(data.filter((_, k) => k !== i));
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 p-3">
          <p className="text-sm text-stone-500">O cliente escolhe o bairro no cardápio e a taxa entra automaticamente.</p>
          <div className="flex gap-2">
            <Button variant="secondary" icon={Plus} onClick={() => setRows([...data, { name: '', fee_cents: 1200, min_order_cents: 0, active: 1, dirty: true }])}>Bairro</Button>
            <Button icon={Save} loading={saving} onClick={save} disabled={!dirty} className="max-sm:hidden">Salvar alterações</Button>
          </div>
        </div>
        {!data.length ? <Empty icon={Bike} title="Nenhum bairro cadastrado">Cadastre os bairros que a loja atende e a taxa de cada um.</Empty> : (
          <Table cards={2}>
            <thead><tr><th>Bairro</th><th>Taxa</th><th>Pedido mínimo</th><th>Ativo</th><th /></tr></thead>
            <tbody>
              {data.map((z, i) => (
                <tr key={z.id || `n${i}`}>
                  <td><Input value={z.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Nome do bairro" aria-label="Bairro" /></td>
                  <td className="sm:w-40"><MoneyInput value={z.fee_cents} onChange={(v) => set(i, { fee_cents: v })} aria-label="Taxa de entrega" /></td>
                  <td className="sm:w-40"><MoneyInput value={z.min_order_cents} onChange={(v) => set(i, { min_order_cents: v })} aria-label="Pedido mínimo" /></td>
                  <td><Toggle checked={!!z.active} onChange={(v) => set(i, { active: v ? 1 : 0 })} /></td>
                  <td className="max-sm:!top-3">
                    {z.id
                      ? <ConfirmButton size="sm" onConfirm={() => del(z, i)} confirmLabel="Excluir?" aria-label={`Excluir ${z.name}`}>{''}</ConfirmButton>
                      : <Button size="sm" variant="ghost" icon={Trash2} className="text-stone-400 hover:text-red-600" onClick={() => del(z, i)} aria-label="Tirar bairro novo" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {/* celular: botão de salvar fixo acima das abas enquanto houver mudança */}
      {dirty && (
        <div className="sticky bottom-[calc(var(--nav-h,0px)+0.75rem)] z-20 mt-3 sm:hidden">
          <Button icon={Save} size="lg" loading={saving} onClick={save} className="w-full shadow-lg">Salvar alterações</Button>
        </div>
      )}
    </>
  );
}

function Settlement() {
  const [from, setFrom] = useState(addDaysISO(todayISO(), -6));
  const [to, setTo] = useState(todayISO());
  const { data, error } = useApi(`/couriers/report?from=${from}&to=${to}`);
  return (
    <>
      <Card className="mb-4 p-3">
        <DateRange from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} presets={[['Hoje', todayISO(), todayISO()], ['7 dias', addDaysISO(todayISO(), -6), todayISO()], ['15 dias', addDaysISO(todayISO(), -14), todayISO()], ['30 dias', addDaysISO(todayISO(), -29), todayISO()]]} />
      </Card>
      <Card>
        {error && !data ? <div className="p-4"><ErrorBox>{error}</ErrorBox></div> : !data ? <Spinner /> : !data.couriers.length ? <Empty icon={Bike} title="Nenhum entregador cadastrado">Cadastre em Usuários com o perfil “Entregador”.</Empty> : (
          <Table cards={2}>
            <thead><tr><th>Entregador</th><th className="text-right">Entregas</th><th className="text-right">Taxas cobradas dos clientes</th><th className="text-right">Dinheiro com o entregador</th><th className="text-right">A pagar ao entregador</th></tr></thead>
            <tbody>
              {data.couriers.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">{c.name}<span className="block text-xs font-normal text-stone-500">{brl(c.delivery_fee_cents)} por entrega</span></td>
                  <td className="text-right">{c.deliveries}</td>
                  <td className="text-right">{brl(c.fees_charged_cents)}</td>
                  <td className="text-right">{brl(c.cash_collected_cents)}</td>
                  <td className="text-right font-semibold">{brl(c.to_pay_cents)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
