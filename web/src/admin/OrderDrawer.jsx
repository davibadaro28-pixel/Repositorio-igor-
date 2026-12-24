import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { newTab } from '../lib/env.js';
import PlatformBadge from './PlatformBadge.jsx';
import FiscalBox from './FiscalBox.jsx';
import { Printer, MessageCircle, XCircle, Phone, MapPin, CreditCard, Bike, CalendarClock, AlertTriangle } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { brl, dateTimeBR, phone, addressLine, waLink, methodLabel, TYPE, CHANNEL, STATUS, optionsText } from '../lib/format.js';
import { Button, Field, Modal, Select, StatusBadge, Textarea, MoneyInput, cx, useToast, ErrorBox } from '../components/ui.jsx';
import { useAuth, useSettings, canAccess } from './AdminApp.jsx';
import { segmentCopy } from '../lib/segment.js';

/** Próxima ação principal de acordo com o status */
export function nextAction(o) {
  switch (o.status) {
    case 'novo': return o.scheduled_for ? { status: 'confirmado', label: 'Confirmar encomenda' } : { status: 'preparo', label: 'Aceitar e preparar' };
    case 'confirmado': return { status: 'preparo', label: 'Iniciar preparo' };
    case 'preparo': return { status: 'pronto', label: 'Marcar como pronto' };
    case 'pronto':
      if (o.type !== 'entrega') return { status: 'concluido', label: o.type === 'retirada' ? 'Cliente retirou' : 'Concluir' };
      return { status: 'entrega', label: o.external_delivered_by === 'platform' ? 'Entregador do app retirou' : 'Saiu para entrega' };
    case 'entrega': return { status: 'concluido', label: 'Entregue' };
    default: return null;
  }
}

export function customerMessage(o, storeName = 'nossa loja', t = segmentCopy()) {
  const first = (o.customer_name || '').trim().split(' ')[0] || '';
  const hi = first ? `Olá ${first}` : 'Olá';
  const link = `${window.location.origin}/pedido/${o.code}`;
  const msgs = {
    novo: `${hi}! Recebemos seu pedido #${o.id} ${t.emoji}`,
    confirmado: `${hi}! Sua encomenda #${o.id} está confirmada para ${dateTimeBR(o.scheduled_for)} ${t.confirmEmoji}`,
    preparo: `${hi}! Seu pedido #${o.id} foi aceito e já está sendo preparado com muito carinho ${t.emoji}`,
    pronto: o.type === 'entrega' ? `${hi}! Seu pedido #${o.id} está pronto e logo sai para entrega 🛵` : `${hi}! Seu pedido #${o.id} está pronto para retirada ${t.emoji}`,
    entrega: `${hi}! Seu pedido #${o.id} saiu para entrega 🛵`,
    concluido: `Agradecemos a preferência${first ? `, ${first}` : ''}! Esperamos que goste ${t.emoji} — ${storeName}`,
    cancelado: `${hi}, infelizmente seu pedido #${o.id} foi cancelado.${o.cancel_reason ? ` Motivo: ${o.cancel_reason}` : ''}`,
  };
  return `${msgs[o.status] || ''}\nAcompanhe: ${link}`;
}

/** Cidade da loja tirada do endereço ("…, Cataguases – MG"), para o mapa não procurar a rua em outra cidade */
export function storeCity(address) {
  const m = [...String(address || '').matchAll(/([A-Za-zÀ-ÿ' .]+?)\s*[–—/-]\s*([A-Z]{2})\b/g)].pop();
  return m ? `${m[1].trim()} - ${m[2]}` : '';
}

/** Botão de ação do rodapé: ícone em cima e nome embaixo no celular, botão comum no computador */
function Action({ as: Tag = 'button', icon: Icon, children, className, ...props }) {
  return (
    <Tag {...(Tag === 'button' ? { type: 'button' } : {})} className={cx('flex h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium ring-1 transition cursor-pointer sm:h-10 sm:flex-row sm:gap-2 sm:px-4 sm:text-sm', className || 'bg-white text-brand-700 ring-brand-200 hover:bg-brand-50')} {...props}>
      <Icon className="size-5 sm:size-4" /> {children}
    </Tag>
  );
}

export default function OrderDrawer({ id, onClose, onChange }) {
  const { data: o, error, reload, setData } = useApi(id ? `/orders/${id}` : null, [id]);
  const { settings } = useSettings();
  const { user } = useAuth();
  const toast = useToast();
  const couriers = useApi(canAccess(user, 'pdv') || canAccess(user, 'caixa') ? '/couriers' : null);
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => setErr(''), [id]);
  if (!id) return null;
  const methods = settings?.payment_methods || [];

  const change = async (status, extra = {}) => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.post(`/orders/${id}/status`, { status, ...extra });
      setData(r);
      onChange?.(r);
      toast(`Pedido #${id}: ${STATUS[status].label}`);
    } catch (e) {
      setErr(e.message);
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const patch = async (body) => {
    try {
      const r = await api.patch(`/orders/${id}`, body);
      setData(r);
      onChange?.(r);
      if ('courier_id' in body) toast(body.courier_id ? `Entregador: ${r.courier_name}` : 'Entregador removido');
    } catch (e) {
      setErr(e.message);
    }
  };

  const resync = async () => {
    setBusy(true);
    try {
      const r = await api.post(`/integrations/orders/${id}/resync`);
      setData(r);
      onChange?.(r);
      toast('Plataforma atualizada');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const next = o && nextAction(o);
  const paid = o?.payments.reduce((s, p) => s + p.amount_cents, 0) || 0;
  const refunded = -(o?.payments.filter((p) => p.amount_cents < 0).reduce((s, p) => s + p.amount_cents, 0) || 0);
  // receber pagamento e trocar entregador: só quem tem PDV ou caixa (a cozinha só acompanha e muda o preparo)
  const canManage = canAccess(user, 'pdv') || canAccess(user, 'caixa');
  const canFiscal = canManage || canAccess(user, 'fiscal');
  const canCancel = o && o.status !== 'cancelado' && (o.status !== 'concluido' || ['admin', 'gerente'].includes(user.role)) && user.role !== 'cozinha';
  const canAdvance = next && (user.role !== 'cozinha' || ['confirmado', 'preparo', 'pronto'].includes(next.status));
  const city = storeCity(settings?.store?.address);
  // troco: só mostra quanto levar quando a nota é maior que o total
  const changeInfo = o?.change_for_cents ? (o.change_for_cents > o.total_cents ? ` · troco p/ ${brl(o.change_for_cents)} (levar ${brl(o.change_for_cents - o.total_cents)})` : ` · troco p/ ${brl(o.change_for_cents)} (confira: menor que o total)`) : '';

  return (
    <Modal open onClose={onClose} size="lg" title={o ? <span className="flex flex-wrap items-center gap-2">Pedido #{o.id} <PlatformBadge order={o} /> <StatusBadge status={o.status} /></span> : 'Pedido'}
      footer={o && (
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <div className={cx('grid gap-2 sm:flex', [o.customer_phone, canCancel].filter(Boolean).length === 2 ? 'grid-cols-3' : [o.customer_phone, canCancel].some(Boolean) ? 'grid-cols-2' : 'grid-cols-1')}>
            <Action as={Link} to={`/admin/imprimir/${o.id}`} {...newTab} icon={Printer}>Imprimir</Action>
            {o.customer_phone && (
              <Action as="a" href={waLink(o.customer_phone, customerMessage(o, settings?.store?.name, segmentCopy(settings?.store)))} target="_blank" rel="noreferrer" icon={MessageCircle}>WhatsApp</Action>
            )}
            {canCancel && <Action icon={XCircle} className="bg-white text-red-600 ring-red-200 hover:bg-red-50" onClick={() => setCancelOpen(true)}>Cancelar</Action>}
          </div>
          {canAdvance && <Button size="lg" className="w-full sm:h-10 sm:w-auto sm:text-sm" loading={busy} onClick={() => change(next.status)}>{next.label}</Button>}
        </div>
      )}
    >
      {!o ? (error ? <ErrorBox>{error}</ErrorBox> : <p className="py-10 text-center text-stone-400">Carregando…</p>) : (
        <div className="space-y-4 text-sm">
          <ErrorBox>{err}</ErrorBox>
          {o.external_sync_error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-red-800 ring-1 ring-red-200">
              <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> {o.external_sync_error}</span>
              <Button size="sm" variant="secondary" loading={busy} onClick={resync}>Tentar de novo</Button>
            </div>
          )}
          {o.external_platform && o.external_delivered_by === 'platform' && o.type === 'entrega' && (
            <p className="rounded-xl bg-stone-50 px-3 py-2 text-stone-600">A entrega é feita pelo entregador do {CHANNEL[o.external_platform]}. Avise quando estiver pronto.</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <p className="text-base font-semibold">{o.customer_name || 'Cliente balcão'}</p>
              {o.customer_phone && <a href={`tel:${o.customer_phone}`} className="flex w-fit items-center gap-1.5 text-stone-600 hover:text-brand-700"><Phone className="size-4" /> {phone(o.customer_phone)}</a>}
              <p className="text-stone-500">{CHANNEL[o.channel]} · {TYPE[o.type]} · {dateTimeBR(o.created_at)}</p>
            </div>
            <div className="min-w-0 space-y-1">
              {o.scheduled_for && <p className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-2 py-1 font-medium text-brand-800"><CalendarClock className="size-4" /> Encomenda: {dateTimeBR(o.scheduled_for)}</p>}
              {o.type === 'entrega' && (
                <a className="flex items-start gap-1.5 text-stone-700 hover:text-brand-700" target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${encodeURIComponent([addressLine(o.address), city].filter(Boolean).join(', '))}`}>
                  <MapPin className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0 break-words">{addressLine(o.address) || 'Endereço não informado'}{o.address?.reference && <span className="block text-xs text-stone-500">Ref.: {o.address.reference}</span>}</span>
                </a>
              )}
              <p className="flex items-start gap-1.5 text-stone-700"><CreditCard className="mt-0.5 size-4 shrink-0" /> <span>{methodLabel(methods, o.payment_method)}{changeInfo}</span></p>
              {o.status === 'cancelado'
                ? <p className="font-medium text-stone-600">{refunded > 0 ? `Cancelado · ${brl(refunded)} estornado` : o.paid ? 'Cancelado · pago' : 'Cancelado · nada foi cobrado'}</p>
                : <p className={o.paid ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>{o.paid ? 'Pago' : paid > 0 ? `Pago parcial: ${brl(paid)} · falta ${brl(o.total_cents - paid)}` : 'A receber'}</p>}
            </div>
          </div>

          <div className="rounded-2xl ring-1 ring-stone-200">
            <ul className="divide-y divide-stone-100">
              {o.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 px-3 py-2">
                  <span className="min-w-0">
                    <b>{i.qty}x</b> {i.name}{i.variant_name && <span className="text-stone-500"> · {i.variant_name}</span>}
                    {i.options?.length > 0 && <span className="block text-xs text-stone-500">{optionsText(i.options)}</span>}
                    {i.notes && <span className="block text-xs font-medium text-brand-700">Obs.: {i.notes}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">{brl(i.total_cents)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-0.5 border-t border-stone-100 px-3 py-2">
              <div className="flex justify-between text-stone-600"><span>Subtotal</span><span className="tabular-nums">{brl(o.subtotal_cents)}</span></div>
              {o.delivery_fee_cents > 0 && <div className="flex justify-between text-stone-600"><span>Entrega</span><span className="tabular-nums">{brl(o.delivery_fee_cents)}</span></div>}
              {o.discount_cents > 0 && <div className="flex justify-between text-emerald-700"><span>Desconto{o.coupon_code ? ` (${o.coupon_code})` : ''}{o.points_redeemed > 0 ? ` · ${o.points_redeemed} pontos usados` : ''}</span><span className="tabular-nums">− {brl(o.discount_cents)}</span></div>}
              <div className="flex justify-between text-base font-semibold"><span>Total</span><span className="tabular-nums">{brl(o.total_cents)}</span></div>
              {canAccess(user, 'financeiro') && o.cost_cents > 0 && <div className="flex justify-between text-xs text-stone-400"><span>Custo estimado (CMV)</span><span className="tabular-nums">{brl(o.cost_cents)}</span></div>}
            </div>
          </div>

          {canFiscal && <FiscalBox orderId={o.id} />}

          {o.notes && <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900"><b>Obs. do pedido:</b> {o.notes}</p>}
          {o.cancel_reason && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-800"><b>Cancelado:</b> {o.cancel_reason}</p>}

          {canManage && o.status !== 'cancelado' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {o.type === 'entrega' && o.external_delivered_by !== 'platform' && (
                <Field label={<span className="flex items-center gap-1"><Bike className="size-4" /> Entregador</span>}>
                  <Select value={o.courier_id || ''} onChange={(e) => patch({ courier_id: e.target.value || null })}>
                    <option value="">— sem entregador —</option>
                    {(couriers.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.on_route ? ` (${c.on_route} em rota)` : ''}</option>)}
                  </Select>
                </Field>
              )}
              {!o.paid && (
                <div className="flex items-end">
                  <Button variant="secondary" className="w-full" icon={CreditCard} onClick={() => setPayOpen(true)}>Registrar pagamento</Button>
                </div>
              )}
            </div>
          )}

          {o.payments.length > 0 && (
            <div>
              <p className="mb-1 font-medium text-stone-700">Pagamentos</p>
              {o.payments.map((p) => (
                p.amount_cents < 0
                  ? <p key={p.id} className="flex justify-between gap-3 text-red-700"><span>Estorno · {methodLabel(methods, p.method)} · {dateTimeBR(p.created_at)}</span><span className="tabular-nums">− {brl(-p.amount_cents)}</span></p>
                  : <p key={p.id} className="flex justify-between gap-3 text-stone-600"><span>{methodLabel(methods, p.method)} · {dateTimeBR(p.created_at)}</span><span className="tabular-nums">{brl(p.amount_cents)}</span></p>
              ))}
            </div>
          )}

          <details className="text-stone-500">
            <summary className="cursor-pointer py-1 text-xs font-medium uppercase tracking-wide">Histórico</summary>
            <ul className="mt-2 space-y-1 text-xs">
              {o.events.map((e) => <li key={e.id}>{dateTimeBR(e.created_at)} — {STATUS[e.status]?.label}{e.user_name ? ` por ${e.user_name}` : ''}{e.note ? ` (${e.note})` : ''}</li>)}
            </ul>
          </details>
        </div>
      )}

      {cancelOpen && <CancelModal hasNote={o?.fiscal_docs?.some((d) => d.status === 'autorizado')} onClose={() => setCancelOpen(false)} onConfirm={async (reason) => { setCancelOpen(false); await change('cancelado', { reason }); }} />}
      {o && payOpen && <PaymentModal order={o} methods={methods} onClose={() => setPayOpen(false)} onDone={(r) => { setData(r); onChange?.(r); reload(); setPayOpen(false); toast(r.paid ? `Pedido #${r.id} pago` : 'Pagamento registrado'); }} />}
    </Modal>
  );
}

const REASONS = ['Cliente desistiu', 'Produto em falta', 'Fora da área de entrega', 'Não conseguimos contato com o cliente', 'Pedido duplicado'];

function CancelModal({ hasNote, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open onClose={onClose} size="sm" title="Cancelar pedido" footer={
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:justify-end">
        <Button variant="ghost" onClick={onClose}>Voltar</Button>
        <Button variant="danger" onClick={() => onConfirm(reason.trim())}>Cancelar pedido</Button>
      </div>
    }>
      <p className="mb-3 text-sm text-stone-600">O estoque usado volta automaticamente. Informe o motivo (o cliente verá na página do pedido).</p>
      {hasNote && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">A NFC-e deste pedido também será cancelada (a SEFAZ aceita até 30 minutos depois da emissão).</p>}
      <div className="mb-2 flex flex-wrap gap-1.5">
        {REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} className={cx('min-h-9 rounded-full px-3 py-1.5 text-left text-sm ring-1 cursor-pointer', reason === r ? 'bg-red-50 font-medium text-red-700 ring-red-300' : 'bg-white text-stone-700 ring-stone-200')}>{r}</button>
        ))}
      </div>
      <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ou escreva o motivo" maxLength={300} />
    </Modal>
  );
}

export function PaymentModal({ order, methods, onClose, onDone }) {
  const active = methods.filter((m) => m.active);
  const remaining = Math.max(0, order.total_cents - order.payments.reduce((s, p) => s + p.amount_cents, 0));
  const [method, setMethod] = useState(active.some((m) => m.id === order.payment_method) ? order.payment_method : active[0]?.id || '');
  const [amount, setAmount] = useState(remaining);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const cash = method === 'dinheiro';
  // em dinheiro o valor pode ser a nota recebida: registra só o que falta e mostra o troco
  const change = cash && amount > remaining ? amount - remaining : 0;
  const save = async () => {
    setErr('');
    if (!method) return setErr('Nenhuma forma de pagamento ativa. Ative em Configurações.');
    if (!(amount > 0)) return setErr('Informe o valor recebido');
    if (!cash && amount > remaining) return setErr(`O valor passa do que falta receber (${brl(remaining)})`);
    setLoading(true);
    try {
      onDone(await api.post(`/orders/${order.id}/payments`, { payments: [{ method, amount_cents: Math.min(amount, remaining) }] }));
    } catch (e) {
      setErr(e.message);
      setLoading(false);
    }
    return undefined;
  };
  return (
    <Modal open onClose={onClose} size="sm" title="Registrar pagamento" footer={<Button size="lg" className="w-full sm:w-auto" loading={loading} onClick={save}>Confirmar {brl(Math.min(amount, remaining))}</Button>}>
      <div className="space-y-3">
        <Field label="Forma"><Select value={method} onChange={(e) => { setErr(''); setMethod(e.target.value); }}>{active.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select></Field>
        <Field label={cash ? 'Valor recebido' : 'Valor'} hint={`Falta receber ${brl(remaining)}`}><MoneyInput value={amount} onChange={(v) => { setErr(''); setAmount(v); }} /></Field>
        {change > 0 && <p className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"><span>Troco</span><span className="text-lg tabular-nums">{brl(change)}</span></p>}
        <ErrorBox>{err}</ErrorBox>
      </div>
    </Modal>
  );
}
