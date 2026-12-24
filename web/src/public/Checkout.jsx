import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, Clock, CalendarClock, Bike, Store, ChevronRight, ShoppingBag, Info, TicketPercent, X, CircleCheck } from 'lucide-react';
import { api } from '../lib/api.js';
import { brl, maskPhone, todayISO, addDaysISO, weekdayOf, parseSP, parseMoney, optionsText } from '../lib/format.js';
import { norm, displayName } from '../lib/menuText.js';
import { unitsOf } from '../lib/segment.js';
import { missingGroup } from '../components/OptionGroups.jsx';
import { Button, Field, Input, Select, Textarea, cx } from '../components/ui.jsx';
import { Sheet } from '../components/Sheet.jsx';

// ---------------- Sacola guardada no aparelho ----------------

export const CART_KEY = 'lacos_cart';
const ME_KEY = 'lacos_cliente';
export const load = (k, def) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? def;
  } catch {
    return def;
  }
};
export const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* sem armazenamento */
  }
};

export const sweetsIn = (cart) => cart.reduce((n, i) => n + (unitsOf(i.variant_name) || 1) * i.qty, 0);
export const cartCount = (cart) => cart.reduce((s, i) => s + i.qty, 0);
export const cartTotal = (cart) => cart.reduce((s, i) => s + i.unit_price_cents * i.qty, 0);

/**
 * Confere a sacola guardada com o cardápio atual: tira o que saiu do cardápio, esgotou ou mudou de opções
 * e atualiza os preços (o servidor sempre cobra o preço de agora).
 */
export function syncCart(cart, menu) {
  const products = new Map((menu?.categories || []).flatMap((c) => c.products).map((p) => [p.id, p]));
  const removed = [];
  let changed = false;
  const next = [];
  for (const line of Array.isArray(cart) ? cart : []) {
    const p = products.get(line?.product_id);
    const v = p?.variants.find((x) => x.id === line.variant_id);
    const opts = Array.isArray(line?.options) ? line.options : [];
    const priced = v && opts.map((o) => p.option_groups.find((g) => g.name === o.group)?.options.find((x) => x.name === o.name));
    if (!p || p.name !== line.name || !v || !p.available || p.price_on_request || priced.some((x) => !x) || missingGroup(p.option_groups, opts)) {
      if (line?.name) removed.push(line.name);
      changed = true;
      continue;
    }
    const unit = v.price_cents + priced.reduce((s, x) => s + (x.price_cents || 0), 0);
    const qty = Math.min(99, Math.max(1, Math.floor(Number(line.qty)) || 1));
    const fresh = {
      ...line, key: line.key || Math.random().toString(36).slice(2), qty, variant_name: v.name, image: p.image,
      options: opts.map((o, k) => ({ group: o.group, name: o.name, price_cents: priced[k].price_cents || 0 })),
      unit_price_cents: unit, lead_time_hours: p.lead_time_hours,
    };
    if (unit !== line.unit_price_cents || qty !== line.qty || !line.key || v.name !== line.variant_name || p.lead_time_hours !== line.lead_time_hours) changed = true;
    next.push(fresh);
  }
  return { cart: changed ? next : cart, removed, changed };
}

export function Stepper({ value, onChange, min = 1, max = 99, label = '' }) {
  return (
    <div className="inline-flex shrink-0 items-center rounded-xl bg-white ring-1 ring-stone-200">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} className="grid size-10 place-items-center text-brand-600 cursor-pointer disabled:text-stone-300 disabled:cursor-default" aria-label={value <= 1 && min === 0 ? `Tirar ${label} da sacola` : `Menos ${label}`.trim()}>
        {value <= 1 && min === 0 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
      </button>
      <span className="w-7 text-center font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} className="grid size-10 place-items-center text-brand-600 cursor-pointer disabled:text-stone-300 disabled:cursor-default" aria-label={`Mais ${label}`.trim()}><Plus className="size-4" /></button>
    </div>
  );
}

// ---------------- Datas e horários das encomendas ----------------

const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const toMin = (hhmm) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(hhmm || '')) ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) : null);
const pad = (n) => String(n).padStart(2, '0');

/**
 * Horários do expediente que começa no dia ymd, de 30 em 30 min: [{ at: 'YYYY-MM-DD HH:MM', label }].
 * Fechar às 00:00 ou depois da meia-noite (18:00 às 02:00) continua no dia seguinte, como no servidor.
 */
function slotsFor(store, ymd, minDate) {
  const day = store.hours?.[DAY_KEYS[weekdayOf(ymd)]];
  if (!day?.active) return [];
  const open = toMin(day.open);
  let close = toMin(day.close);
  if (open == null || close == null) return [];
  if (close <= open) close += 24 * 60;
  const next = addDaysISO(ymd, 1);
  const out = [];
  for (let m = open; m < close; m += 30) {
    const late = m >= 24 * 60;
    const hhmm = `${pad(Math.floor((m % 1440) / 60))}:${pad(m % 60)}`;
    const at = `${late ? next : ymd} ${hhmm}`;
    if (parseSP(`${at}:00`) >= minDate) out.push({ at, label: late ? `${hhmm} (madrugada)` : hhmm });
  }
  return out;
}

function dayLabel(ymd) {
  const today = todayISO();
  const date = `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
  if (ymd === today) return `Hoje, ${date}`;
  if (ymd === addDaysISO(today, 1)) return `Amanhã, ${date}`;
  return `${new Date(ymd + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'short' })} ${date}`;
}

const maskCpf = (v) => String(v || '').replace(/\D/g, '').slice(0, 11)
  .replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
const maskCep = (v) => String(v || '').replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
const OTHER_ZONE = 'outro';

// bairro do CEP → bairro atendido pela loja ("Jd. América" ~ "Jardim América")
function matchZone(zones, bairro) {
  const b = norm(bairro).replace(/^jd /, 'jardim ').replace(/^pq /, 'parque ').replace(/^vl /, 'vila ');
  if (!b) return null;
  return zones.find((z) => norm(z.name) === b) || zones.find((z) => norm(z.name).includes(b) || b.includes(norm(z.name))) || null;
}

// ---------------- Sacola / finalização ----------------

// erro do servidor → campo do formulário a mostrar
function fieldOf(msg) {
  if (/troco/i.test(msg)) return 'troco';
  if (/pagamento/i.test(msg)) return 'pagamento';
  if (/bairro/i.test(msg)) return 'bairro';
  if (/endereço/i.test(msg)) return 'rua';
  if (/seu nome/i.test(msg)) return 'nome';
  if (/whatsapp/i.test(msg)) return 'whatsapp';
  if (/encomenda|horário|data/i.test(msg)) return 'quando';
  if (/pedido mínimo|esgotad|opç|produto|item/i.test(msg)) return 'itens';
  return undefined;
}

export default function Checkout({ open, onClose, cart, setCart, store, party, guests, setGuests, notice, perGuest, onStale }) {
  const navigate = useNavigate();
  const [me] = useState(() => load(ME_KEY, {}));
  const methods = store.payment_methods || [];
  const [type, setType] = useState(store.delivery_enabled || !store.pickup_enabled ? 'entrega' : 'retirada');
  const [when, setWhen] = useState(store.status.open && !party ? 'agora' : 'agendar');
  const [day, setDay] = useState(todayISO());
  const [time, setTime] = useState('');
  const [name, setName] = useState(me.name || '');
  const [phoneTxt, setPhoneTxt] = useState(me.phone || '');
  const [zoneId, setZoneId] = useState(() => (store.zones.some((z) => String(z.id) === String(me.zone_id)) ? String(me.zone_id) : me.zone_id === OTHER_ZONE ? OTHER_ZONE : ''));
  const [addr, setAddr] = useState(() => ({ street: '', number: '', complement: '', reference: '', neighborhood: '', cep: '', ...(me.address || {}) }));
  const [cepMsg, setCepMsg] = useState('');
  const [payment, setPayment] = useState(() => (methods.some((m) => m.id === me.payment) ? me.payment : methods[0]?.id || ''));
  const [changeFor, setChangeFor] = useState('');
  const [notes, setNotes] = useState('');
  const [doc, setDoc] = useState(me.doc || '');
  const [couponTxt, setCouponTxt] = useState('');
  const [coupon, setCoupon] = useState(null);
  const [couponErr, setCouponErr] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [err, setErr] = useState(null); // { field, msg }
  const [sending, setSending] = useState(false);
  const body = useRef(null);
  const cepReq = useRef(null);

  const subtotal = cartTotal(cart);
  const zone = store.zones.find((z) => String(z.id) === String(zoneId));
  const outOfZone = type === 'entrega' && !zone && (zoneId === OTHER_ZONE || !store.zones.length) && store.allow_out_of_zone;
  const fee = type === 'entrega' ? zone?.fee_cents || 0 : 0;
  const rawDiscount = coupon ? (coupon.type === 'frete' ? fee : coupon.discount_cents) : 0;
  const discount = Math.min(rawDiscount, subtotal + fee);
  const total = Math.max(0, subtotal + fee - discount);
  const lead = Math.max(0, ...cart.map((i) => i.lead_time_hours || 0));
  const mustSchedule = !store.status.open || lead > 0 || party;
  const canSchedule = !!store.scheduling_enabled;
  const minDate = new Date(Date.now() + Math.max(lead * 60, store.prep_time_min || 30) * 60000);
  const days = canSchedule ? Array.from({ length: 14 }, (_, i) => addDaysISO(todayISO(), i)).filter((d) => slotsFor(store, d, minDate).length) : [];
  const slots = days.includes(day) ? slotsFor(store, day, minDate) : [];
  const minOrder = Math.max(store.min_order_cents || 0, type === 'entrega' ? zone?.min_order_cents || 0 : 0);
  const missingMin = Math.max(0, minOrder - subtotal);
  const changeCents = payment === 'dinheiro' ? parseMoney(changeFor) : 0;

  // quando não dá para receber o pedido de jeito nenhum, avisa logo no começo (e não só ao enviar)
  let blocked = '';
  if (!store.delivery_enabled && !store.pickup_enabled) blocked = 'A loja não está recebendo pedidos pelo cardápio agora.';
  else if (mustSchedule && !canSchedule) {
    blocked = lead > 0 && store.status.open
      ? 'Sua sacola tem item feito sob encomenda, mas a loja não está aceitando encomendas agendadas agora.'
      : `Estamos fechados agora (${store.status.reason || 'fora do horário'}). Volte no horário de funcionamento para pedir.`;
  } else if (mustSchedule && !days.length) blocked = 'Não há horários livres para encomenda nos próximos dias. Fale com a loja.';

  useEffect(() => {
    if (mustSchedule && canSchedule) setWhen('agendar');
    else if (!canSchedule) setWhen('agora');
  }, [mustSchedule, canSchedule]);
  useEffect(() => {
    if (when === 'agendar' && days.length && !days.includes(day)) setDay(days[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [when, days.join()]);
  useEffect(() => {
    if (!slots.some((x) => x.at === time)) setTime(slots[0]?.at || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots.map((x) => x.at).join()]);
  // a loja desligou uma forma de pagamento: escolhe outra
  useEffect(() => {
    if (!methods.some((m) => m.id === payment)) setPayment(methods[0]?.id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [methods.map((m) => m.id).join()]);
  useEffect(() => {
    if (type === 'entrega' && !store.delivery_enabled && store.pickup_enabled) setType('retirada');
    if (type === 'retirada' && !store.pickup_enabled && store.delivery_enabled) setType('entrega');
  }, [type, store.delivery_enabled, store.pickup_enabled]);
  // qualquer mudança tira o aviso de erro
  useEffect(() => setErr(null), [name, phoneTxt, zoneId, addr, payment, changeFor, day, time, type, when, subtotal]);

  // cupom: confere de novo quando a sacola ou a taxa mudam (o desconto depende delas)
  const checkCoupon = async (code) => {
    setCouponBusy(true);
    try {
      const r = await api.post('/public/coupon', { code: code.trim(), subtotal_cents: subtotal, delivery_fee_cents: fee, phone: phoneTxt });
      setCoupon(r);
      setCouponErr('');
    } catch (e) {
      setCoupon(null);
      setCouponErr(e.message);
    } finally {
      setCouponBusy(false);
    }
  };
  useEffect(() => {
    if (!coupon) return undefined;
    const t = setTimeout(() => checkCoupon(coupon.code), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, fee]);
  const applyCoupon = () => couponTxt.trim() && !couponBusy && checkCoupon(couponTxt);
  const removeCoupon = () => {
    setCoupon(null);
    setCouponTxt('');
    setCouponErr('');
  };

  // CEP: preenche a rua e, se a loja atende o bairro, já escolhe a taxa
  const onCep = (value) => {
    const masked = maskCep(value);
    setAddr((a) => ({ ...a, cep: masked }));
    const d = masked.replace(/\D/g, '');
    cepReq.current?.abort();
    if (d.length !== 8) return setCepMsg('');
    const c = new AbortController();
    cepReq.current = c;
    setCepMsg('Buscando o endereço…');
    fetch(`https://viacep.com.br/ws/${d}/json/`, { signal: c.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j.erro) return setCepMsg('CEP não encontrado. Preencha o endereço abaixo.');
        const z = matchZone(store.zones, j.bairro);
        setAddr((a) => ({ ...a, street: j.logradouro || a.street, neighborhood: j.bairro || a.neighborhood }));
        if (z) setZoneId(String(z.id));
        else if (j.bairro && store.allow_out_of_zone) setZoneId(OTHER_ZONE);
        setCepMsg([j.logradouro, j.bairro, j.localidade && `${j.localidade} - ${j.uf}`].filter(Boolean).join(', ')
          + (j.bairro && !z && store.zones.length ? (store.allow_out_of_zone ? ' · bairro fora da lista: taxa a combinar' : ' · confira se entregamos no seu bairro') : ''));
        return undefined;
      })
      .catch((e) => e.name !== 'AbortError' && setCepMsg(''));
    return undefined;
  };

  const update = (key, q) => setCart((c) => (q <= 0 ? c.filter((i) => i.key !== key) : c.map((i) => (i.key === key ? { ...i, qty: q } : i))));

  // primeiro problema do formulário, na ordem em que aparece na tela
  const problem = () => {
    if (blocked) return { msg: blocked };
    if (missingMin > 0) return { field: 'itens', msg: `Pedido mínimo de ${brl(minOrder)}${zone?.min_order_cents > (store.min_order_cents || 0) ? ` para ${zone.name}` : ''}. Faltam ${brl(missingMin)}.` };
    if (when === 'agendar' && !time) return { field: 'quando', msg: 'Escolha a data e o horário' };
    if (!name.trim()) return { field: 'nome', msg: 'Informe seu nome' };
    const tel = phoneTxt.replace(/\D/g, '');
    if (tel.length < 10 || tel.length > 11) return { field: 'whatsapp', msg: 'Informe seu WhatsApp com DDD' };
    if (type === 'entrega') {
      if (!zone && !outOfZone) return { field: 'bairro', msg: 'Escolha o bairro de entrega' };
      if (outOfZone && !addr.neighborhood.trim()) return { field: 'bairro-nome', msg: 'Informe o seu bairro' };
      if (!addr.street.trim()) return { field: 'rua', msg: 'Informe a rua' };
      if (!addr.number.trim()) return { field: 'numero', msg: 'Informe o número (ou toque em "Sem número")' };
    }
    if (!payment) return { field: 'pagamento', msg: 'Escolha a forma de pagamento' };
    if (changeCents > 0 && changeCents <= total) return { field: 'troco', msg: `O troco precisa ser para um valor maior que ${brl(total)}. Sem troco? Deixe em branco.` };
    return null;
  };

  const showProblem = (p) => {
    setErr(p);
    const el = p.field && body.current?.querySelector(`[data-campo="${p.field}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const input = el.querySelector('input:not([type=radio]), select, textarea');
    if (input) setTimeout(() => input.focus({ preventScroll: true }), 350);
  };

  const submit = async () => {
    const p = problem();
    if (p) return showProblem(p);
    setErr(null);
    setSending(true);
    try {
      const n = Number(guests);
      const order = {
        type,
        customer: { name: name.trim(), phone: phoneTxt },
        zone_id: type === 'entrega' && zone ? zone.id : null,
        address: type === 'entrega' ? { ...addr, neighborhood: zone?.name || addr.neighborhood.trim() } : null,
        scheduled_for: when === 'agendar' && time ? time : null,
        payment_method: payment,
        change_for_cents: changeCents > 0 ? changeCents : null,
        coupon_code: coupon?.code || null,
        notes: party && n > 0 ? [`Festa para ${n} convidados`, notes.trim()].filter(Boolean).join(' · ') : notes.trim(),
        customer_doc: store.cpf_na_nota ? doc : null,
        items: cart.map((i) => ({ variant_id: i.variant_id, qty: i.qty, options: i.options, notes: i.notes })),
      };
      const r = await api.post('/public/orders', order);
      save(ME_KEY, { name: name.trim(), phone: phoneTxt, zone_id: zoneId, address: addr, doc, payment });
      setCart([]);
      onClose();
      navigate(`/pedido/${r.code}?novo=1`, { replace: true });
    } catch (e) {
      const msg = e.message || 'Não foi possível enviar. Confira sua internet e tente de novo.';
      showProblem({ msg, field: e.status === 429 ? undefined : fieldOf(msg) });
      // item esgotou ou mudou enquanto a pessoa finalizava: atualiza a sacola
      if (/esgotad|inativo|não está disponível|preço a consultar|opç/i.test(msg)) onStale?.();
    } finally {
      setSending(false);
    }
    return undefined;
  };

  if (!open) return null;
  if (!cart.length) {
    return (
      <Sheet open onClose={onClose} title="Sua sacola" footer={<Button size="lg" className="w-full" onClick={onClose}>Ver o cardápio</Button>}>
        {notice && <Notice>{notice}</Notice>}
        <div className="flex flex-col items-center py-10 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-brand-50 text-brand-500"><ShoppingBag className="size-7" /></span>
          <p className="mt-3 font-medium text-stone-800">Sua sacola está vazia</p>
          <p className="mt-1 text-sm text-stone-500">Escolha seus itens no cardápio e eles aparecem aqui.</p>
        </div>
      </Sheet>
    );
  }

  const pill = (active) => cx('flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ring-1 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50', active ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-stone-700 ring-stone-200');
  const fieldErr = (f) => (err?.field === f ? err.msg : undefined);
  const eta = type === 'entrega' ? store.delivery_time_min : store.prep_time_min;
  const both = store.delivery_enabled && store.pickup_enabled;
  const showZones = store.zones.length > 0;

  return (
    <Sheet
      open
      onClose={onClose}
      title="Sua sacola"
      size="lg"
      bodyRef={body}
      footer={
        <>
          {err && <p role="alert" className="mb-2 flex items-start justify-center gap-1.5 text-center text-sm font-medium text-red-600"><Info className="mt-0.5 size-4 shrink-0" /> {err.msg}</p>}
          {!err && !blocked && missingMin > 0 && <p className="mb-2 text-center text-sm text-stone-600">Pedido mínimo {brl(minOrder)} · faltam <b>{brl(missingMin)}</b></p>}
          <Button size="lg" className="w-full" loading={sending} disabled={!!blocked} onClick={submit}>
            {blocked ? (store.status.open ? 'Não dá para pedir agora' : 'Loja fechada agora') : `Enviar pedido · ${brl(total)}`}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {notice && <Notice>{notice}</Notice>}
        {blocked && <p className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"><Clock className="mt-0.5 size-4 shrink-0" /> {blocked}</p>}

        <section data-campo="itens">
          <h3 className="mb-2 flex justify-between text-sm font-semibold text-stone-800">Itens{party && <span className="font-normal text-stone-500">{sweetsIn(cart)} doces</span>}</h3>
          <ul className="divide-y divide-stone-100 rounded-2xl ring-1 ring-stone-200">
            {cart.map((i) => (
              <li key={i.key} className="flex items-center gap-3 p-3">
                {i.image && <img src={i.image} alt="" className="size-12 shrink-0 rounded-lg object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium leading-tight">{displayName(i.name)}{i.variant_name && <span className="text-stone-500"> · {i.variant_name}</span>}</p>
                  {i.options?.length > 0 && <p className="mt-0.5 break-words text-xs text-stone-500">{optionsText(i.options)}</p>}
                  {i.notes && <p className="break-words text-xs italic text-stone-500">“{i.notes}”</p>}
                  <p className="mt-0.5 text-sm font-semibold text-brand-700">{brl(i.unit_price_cents * i.qty)}</p>
                </div>
                <Stepper value={i.qty} min={0} label={displayName(i.name)} onChange={(q) => update(i.key, q)} />
              </li>
            ))}
          </ul>
          <button type="button" onClick={onClose} className="mt-2 flex h-10 items-center gap-1 text-sm font-medium text-brand-700 cursor-pointer"><Plus className="size-4" /> Adicionar mais itens</button>
        </section>

        {(both || store.delivery_enabled || store.pickup_enabled) && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-stone-800">Como você quer receber?</h3>
            <div className="flex gap-2">
              {store.delivery_enabled && <button type="button" className={pill(type === 'entrega')} onClick={() => setType('entrega')}><Bike className="size-4" /> {party ? 'Entrega no local' : 'Entrega'}</button>}
              {store.pickup_enabled && <button type="button" className={pill(type === 'retirada')} onClick={() => setType('retirada')}><Store className="size-4" /> Retirar na loja</button>}
            </div>
            {type === 'retirada' && store.address && <p className="mt-2 text-xs text-stone-500">Retirada em: {store.address}</p>}
          </section>
        )}

        {!blocked && (
          <section data-campo="quando">
            <h3 className="mb-2 text-sm font-semibold text-stone-800">{party ? 'Data e horário da entrega ou retirada' : 'Quando?'}</h3>
            {party && (
              <Field label="Quantos convidados?" className="mb-3" hint={Number(guests) > 0 ? `Sugestão: ${Number(guests) * perGuest} doces (cerca de ${perGuest} por convidado). Na sacola: ${sweetsIn(cart)}.` : 'Ajuda a conferir se a quantidade de doces está boa.'}>
                <Input value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="Ex.: 100" />
              </Field>
            )}
            {!party && canSchedule && (
              <div className="flex gap-2">
                <button type="button" className={pill(when === 'agora')} disabled={mustSchedule} onClick={() => setWhen('agora')}>
                  <Clock className="size-4 shrink-0" />
                  {store.status.open ? <span className="leading-tight">Agora<span className="block text-xs font-normal opacity-80">cerca de {eta} min</span></span> : 'Fechado agora'}
                </button>
                <button type="button" className={pill(when === 'agendar')} onClick={() => setWhen('agendar')}><CalendarClock className="size-4 shrink-0" /> Agendar</button>
              </div>
            )}
            {!party && !canSchedule && (
              <p className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2.5 text-sm text-stone-700 ring-1 ring-stone-200"><Clock className="size-4 shrink-0 text-brand-600" /> {type === 'entrega' ? 'Chega' : 'Fica pronto'} em cerca de {eta} min</p>
            )}
            {lead > 0 && <p className="mt-2 text-xs text-brand-700">{party ? `Os doces são feitos para a sua festa: as datas abaixo já contam ${lead % 24 === 0 ? `${lead / 24} dias` : `${lead}h`} de preparo.` : `Sua sacola tem item feito sob encomenda (${lead}h de antecedência).`}</p>}
            {when === 'agendar' && (
              <div className={cx('mt-3 grid gap-2', slots.some((x) => x.label.length > 5) ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-[3fr_2fr]')}>
                <Field label="Data">
                  <Select value={day} onChange={(e) => setDay(e.target.value)}>
                    {days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
                  </Select>
                </Field>
                <Field label="Horário" error={fieldErr('quando')}>
                  <Select value={time} onChange={(e) => setTime(e.target.value)}>
                    {slots.map((x) => <option key={x.at} value={x.at}>{x.label}</option>)}
                  </Select>
                </Field>
              </div>
            )}
          </section>
        )}

        <section className="grid gap-3 sm:grid-cols-2">
          <h3 className="-mb-1 text-sm font-semibold text-stone-800 sm:col-span-2">Seus dados</h3>
          <div data-campo="nome"><Field label="Seu nome" error={fieldErr('nome')}><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoCapitalize="words" enterKeyHint="next" maxLength={80} /></Field></div>
          <div data-campo="whatsapp"><Field label="WhatsApp" error={fieldErr('whatsapp')} hint="Para a loja falar com você sobre o pedido"><Input type="tel" value={phoneTxt} onChange={(e) => setPhoneTxt(maskPhone(e.target.value))} inputMode="tel" placeholder="(00) 90000-0000" autoComplete="tel-national" enterKeyHint="next" /></Field></div>
        </section>

        {type === 'entrega' && (
          <section className="grid grid-cols-2 gap-3">
            <h3 className="col-span-2 -mb-1 text-sm font-semibold text-stone-800">Endereço de entrega</h3>
            <Field label="CEP (opcional)" className="col-span-2 sm:col-span-1" hint={cepMsg || 'Preenche a rua sozinho'}>
              <Input value={addr.cep} onChange={(e) => onCep(e.target.value)} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" enterKeyHint="next" />
            </Field>
            {showZones && (
              <div data-campo="bairro" className="col-span-2 sm:col-span-1">
                <Field label="Bairro" error={fieldErr('bairro')} hint={zone ? (zone.fee_cents ? `Taxa de entrega: ${brl(zone.fee_cents)}` : 'Entrega grátis') : outOfZone ? 'Taxa de entrega combinada com a loja' : ''}>
                  <Select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                    <option value="">Selecione o bairro…</option>
                    {store.zones.map((z) => <option key={z.id} value={z.id}>{z.name} — {z.fee_cents ? brl(z.fee_cents) : 'grátis'}</option>)}
                    {store.allow_out_of_zone && <option value={OTHER_ZONE}>Outro bairro (taxa a combinar)</option>}
                  </Select>
                </Field>
              </div>
            )}
            {outOfZone && (
              <div data-campo="bairro-nome" className="col-span-2">
                <Field label={showZones ? 'Qual o seu bairro?' : 'Bairro'} error={fieldErr('bairro-nome')} hint={showZones ? '' : 'A taxa de entrega é combinada com a loja'}>
                  <Input value={addr.neighborhood} onChange={(e) => setAddr({ ...addr, neighborhood: e.target.value })} autoComplete="address-level3" maxLength={100} />
                </Field>
              </div>
            )}
            {!showZones && !store.allow_out_of_zone && <p className="col-span-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">A loja ainda não cadastrou os bairros de entrega. Escolha retirar na loja ou fale com ela pelo WhatsApp.</p>}
            <div data-campo="rua" className="col-span-2"><Field label="Rua / Avenida" error={fieldErr('rua')}><Input value={addr.street} onChange={(e) => setAddr({ ...addr, street: e.target.value })} autoComplete="address-line1" enterKeyHint="next" maxLength={200} /></Field></div>
            <div data-campo="numero" className="relative">
              <Field label="Número" error={fieldErr('numero')}>
                <Input value={addr.number} onChange={(e) => setAddr({ ...addr, number: e.target.value })} inputMode={addr.number === 'S/N' ? 'text' : 'numeric'} enterKeyHint="next" maxLength={20} className="pr-14" />
              </Field>
              <button type="button" onClick={() => setAddr({ ...addr, number: addr.number === 'S/N' ? '' : 'S/N' })} aria-pressed={addr.number === 'S/N'} className={cx('absolute right-1 top-7 h-8 rounded-lg px-2 text-xs font-medium cursor-pointer', addr.number === 'S/N' ? 'bg-brand-600 text-white' : 'text-brand-700 hover:bg-brand-50')} title="Sem número">S/N</button>
            </div>
            <Field label="Complemento"><Input value={addr.complement} onChange={(e) => setAddr({ ...addr, complement: e.target.value })} placeholder="Apto, bloco…" autoComplete="address-line2" enterKeyHint="next" maxLength={100} /></Field>
            <Field label="Ponto de referência" className="col-span-2"><Input value={addr.reference} onChange={(e) => setAddr({ ...addr, reference: e.target.value })} placeholder="Ex.: perto da padaria" autoComplete="off" maxLength={200} /></Field>
          </section>
        )}

        <section data-campo="pagamento">
          <h3 className="mb-2 text-sm font-semibold text-stone-800">Pagamento {type === 'entrega' ? 'na entrega' : 'na retirada'}</h3>
          {methods.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {methods.map((m) => (
                <label key={m.id} className={cx('flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm ring-1', payment === m.id ? 'bg-brand-50 ring-brand-400' : 'ring-stone-200')}>
                  <input type="radio" name="pagamento" className="size-4 accent-brand-600" checked={payment === m.id} onChange={() => setPayment(m.id)} /> {m.label}
                </label>
              ))}
            </div>
          ) : <p className="text-sm text-stone-500">Combine o pagamento com a loja.</p>}
          {payment === 'pix' && store.pix_key && (
            <p className="mt-2 break-words rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Chave Pix: <b className="select-all">{store.pix_key}</b>{store.pix_name ? ` (${store.pix_name})` : ''}. Envie o comprovante no WhatsApp.</p>
          )}
          {payment === 'dinheiro' && (
            <div data-campo="troco">
              <Field label="Troco para quanto?" className="mt-3" error={fieldErr('troco')} hint={changeCents > total ? `Troco de ${brl(changeCents - total)}` : 'Deixe em branco se não precisar de troco'}>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-stone-400">R$</span>
                  <Input value={changeFor} onChange={(e) => setChangeFor(e.target.value.replace(/[^\d,]/g, '').replace(/,(?=.*,)/g, '').slice(0, 9))} inputMode="decimal" placeholder={`Ex.: ${Math.ceil((total + 1) / 5000) * 50}`} className="pl-9" />
                </div>
              </Field>
            </div>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-stone-800">Cupom de desconto</h3>
          {coupon ? (
            <div className="flex items-center gap-3 rounded-xl bg-emerald-50 py-2 pl-3 pr-1 ring-1 ring-emerald-200">
              <CircleCheck className="size-5 shrink-0 text-emerald-600" />
              <p className="min-w-0 flex-1 text-sm text-emerald-900"><b>{coupon.code}</b> {coupon.type === 'frete' ? (type !== 'entrega' ? '· vale só para entrega' : zone ? (fee ? '· entrega grátis' : '· a entrega já é grátis') : outOfZone ? '· não vale para bairro fora da lista' : '· entrega grátis (escolha o bairro)') : `· − ${brl(discount)}`}</p>
              <button type="button" onClick={removeCoupon} className="grid size-10 shrink-0 place-items-center rounded-full text-emerald-800 hover:bg-emerald-100 cursor-pointer" aria-label="Tirar cupom"><X className="size-4" /></button>
            </div>
          ) : (
            <>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); applyCoupon(); }}>
                <div className="relative flex-1">
                  <TicketPercent className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                  <Input value={couponTxt} onChange={(e) => { setCouponTxt(e.target.value.toUpperCase().replace(/\s/g, '')); setCouponErr(''); }} placeholder="Código do cupom" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={30} className="pl-9" />
                </div>
                <Button type="submit" variant="secondary" loading={couponBusy} disabled={!couponTxt.trim()}>Aplicar</Button>
              </form>
              {couponErr && <p className="mt-1 text-xs text-red-600">{couponErr}</p>}
            </>
          )}
        </section>

        <Field label="Observações do pedido"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder={type === 'entrega' ? 'Ex.: tocar o interfone 12' : 'Ex.: chego por volta das 19h'} /></Field>

        {store.cpf_na_nota && (
          <Field label="CPF na nota (opcional)">
            <Input value={doc} onChange={(e) => setDoc(maskCpf(e.target.value))} inputMode="numeric" placeholder="000.000.000-00" autoComplete="off" />
          </Field>
        )}

        <section className="space-y-1 rounded-2xl bg-brand-50/60 p-4 text-sm">
          <div className="flex justify-between gap-3"><span>Subtotal</span><span className="tabular-nums">{brl(subtotal)}</span></div>
          {type === 'entrega' && <div className="flex justify-between gap-3"><span>Entrega</span><span className="tabular-nums">{zone ? (fee ? brl(fee) : 'Grátis') : outOfZone ? 'a combinar' : 'escolha o bairro'}</span></div>}
          {discount > 0 && <div className="flex justify-between gap-3 text-emerald-700"><span>Desconto ({coupon.code})</span><span className="tabular-nums">− {brl(discount)}</span></div>}
          <div className="flex justify-between gap-3 border-t border-brand-100 pt-2 text-base font-semibold"><span>Total</span><span className="tabular-nums">{brl(total)}</span></div>
        </section>
        <p className="flex items-center gap-1 text-xs text-stone-500"><ChevronRight className="size-3 shrink-0" /> Você acompanha o status do pedido em tempo real na próxima tela.</p>
      </div>
    </Sheet>
  );
}

function Notice({ children }) {
  return <p className="mb-4 flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"><Info className="mt-0.5 size-4 shrink-0" /> {children}</p>;
}
