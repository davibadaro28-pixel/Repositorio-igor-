import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { newTab } from '../lib/env.js';
import { Search, Minus, Plus, Trash2, User, X, Printer, CheckCircle2, AlertTriangle, Gift, Cake, ArrowLeft, ChefHat, ShoppingBag, TicketPercent, Pencil } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { brl, maskPhone, phone, optionsText } from '../lib/format.js';
import { segmentCopy } from '../lib/segment.js';
import OptionGroups, { missingGroup, scrollToGroup, sortPicks } from '../components/OptionGroups.jsx';
import { Button, Field, Input, Modal, MoneyInput, Select, Spinner, Textarea, cx, useToast, ErrorBox } from '../components/ui.jsx';
import FiscalBox, { maskDoc } from './FiscalBox.jsx';
import { useSettings } from './AdminApp.jsx';

const emptySale = () => ({
  items: [], type: 'balcao', channel: 'pdv', customer: { name: '', phone: '' }, customerInfo: null,
  zone_id: '', address: { street: '', number: '', complement: '', reference: '' }, delivery_fee_cents: null,
  scheduled: false, day: '', time: '', notes: '', discount_cents: 0, coupon_code: '', redeem: false,
});

const itemsLabel = (n) => `${n} ${n === 1 ? 'item' : 'itens'}`;
const itemKey = (variantId, options, notes) => `${variantId}|${options.map((o) => o.name).join(',')}|${notes}`;
// lojas que preparam na hora: a venda de balcão vai para a cozinha mesmo já paga
const MADE_TO_ORDER = ['hamburgueria', 'acaiteria', 'outro'];

/** O PDV ocupa a altura que sobra da tela: abaixo do cabeçalho e acima das abas do celular */
function useFillHeight() {
  return useCallback((el) => {
    if (!el) return undefined;
    const fit = () => {
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
      el.style.height = `calc(100dvh - ${top}px - var(--nav-h, 0px))`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
}

/** Área visível da tela no celular (encolhe quando o teclado abre): a venda em tela cheia acompanha */
function useVisibleArea(active) {
  const [area, setArea] = useState(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return undefined;
    const update = () => setArea({ top: vv.offsetTop, height: vv.height });
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [active]);
  return area;
}

/** Botões − quantidade + (com lixeira quando chega a 1) */
function Qty({ value, onChange, min = 0, size = 'md' }) {
  const btn = size === 'lg' ? 'size-11' : 'size-9';
  return (
    <div className="flex shrink-0 items-center rounded-xl bg-white ring-1 ring-stone-200">
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} className={cx('grid place-items-center text-brand-600 disabled:text-stone-300 cursor-pointer disabled:cursor-default', btn)} aria-label={value === 1 && min === 0 ? 'Remover' : 'Menos'}>
        {value === 1 && min === 0 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
      </button>
      <span className={cx('text-center font-semibold tabular-nums', size === 'lg' ? 'w-8 text-base' : 'w-6 text-sm')}>{value}</span>
      <button type="button" onClick={() => onChange(value + 1)} className={cx('grid place-items-center text-brand-600 cursor-pointer', btn)} aria-label="Mais"><Plus className="size-4" /></button>
    </div>
  );
}

export default function PDV() {
  const products = useApi('/products');
  const categories = useApi('/categories');
  const zones = useApi('/zones');
  const cash = useApi('/cash/current');
  const { settings } = useSettings();
  const toast = useToast();
  const fillRef = useFillHeight();
  const [cat, setCat] = useState('fav');
  const [q, setQ] = useState('');
  const [sale, setSale] = useState(emptySale);
  const [picking, setPicking] = useState(null); // { product, item? } — item quando edita um item da venda
  const [payOpen, setPayOpen] = useState(false);
  const [done, setDone] = useState(null);
  const [mobileCart, setMobileCart] = useState(false);
  const [couponCheck, setCouponCheck] = useState(null); // { sig, discount_cents } ou { sig, error }
  const [checking, setChecking] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const sheetArea = useVisibleArea(mobileCart);

  useEffect(() => {
    if (!confirmClear) return undefined;
    const t = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  const list = useMemo(() => {
    const all = (products.data || []).filter((p) => p.variants.length);
    const s = q.trim().toLowerCase();
    if (s) return all.filter((p) => p.name.toLowerCase().includes(s));
    if (cat === 'fav') return all.filter((p) => p.featured).concat(all.filter((p) => !p.featured)).slice(0, 24);
    return all.filter((p) => p.category_id === Number(cat));
  }, [products.data, q, cat]);

  const inCart = useMemo(() => {
    const m = {};
    for (const i of sale.items) m[i.product_id] = (m[i.product_id] || 0) + i.qty;
    return m;
  }, [sale.items]);

  const subtotal = sale.items.reduce((s, i) => s + i.unit_price_cents * i.qty, 0);
  const zone = zones.data?.find((z) => String(z.id) === String(sale.zone_id));
  const fee = sale.type === 'entrega' ? (sale.delivery_fee_cents ?? zone?.fee_cents ?? 0) : 0;
  const loyalty = settings?.loyalty;
  const redeemBlocks = sale.redeem && loyalty?.enabled && sale.customerInfo ? Math.floor(sale.customerInfo.points / loyalty.redeem_points) : 0;
  const redeemValue = redeemBlocks * (loyalty?.redeem_value_cents || 0);
  // o cupom é conferido no servidor (mesma regra do pedido); vale enquanto o carrinho não muda
  const couponCode = sale.coupon_code.trim();
  const couponSig = `${couponCode}|${subtotal}|${fee}|${sale.customer.phone.replace(/\D/g, '')}`;
  const couponOk = !!couponCode && couponCheck?.sig === couponSig && !couponCheck.error;
  const couponDiscount = couponOk ? couponCheck.discount_cents : 0;
  const couponError = couponCode && couponCheck?.sig === couponSig ? couponCheck.error : '';
  const discounts = sale.discount_cents + redeemValue + couponDiscount;
  const total = Math.max(0, subtotal + fee - discounts);
  const count = sale.items.reduce((s, i) => s + i.qty, 0);
  const madeToOrder = MADE_TO_ORDER.includes(settings?.store?.segment);

  /** Põe o item na venda (ou troca o item que está sendo editado); itens iguais somam a quantidade */
  const put = (p, variant, options = [], notes = '', qty = 1, replaceKey = null) => {
    const extra = options.reduce((s, o) => s + o.price_cents, 0);
    const item = {
      key: itemKey(variant.id, options, notes), product_id: p.id, variant_id: variant.id, name: p.name, variant_name: variant.name,
      options, notes, qty, unit_price_cents: variant.price_cents + extra,
    };
    setSale((s) => {
      const at = replaceKey ? s.items.findIndex((i) => i.key === replaceKey) : -1;
      let items = replaceKey ? s.items.filter((i) => i.key !== replaceKey) : s.items;
      if (items.some((i) => i.key === item.key)) items = items.map((i) => (i.key === item.key ? { ...i, qty: i.qty + qty } : i));
      else if (at >= 0) items = [...items.slice(0, at), item, ...items.slice(at)];
      else items = [...items, item];
      return { ...s, items };
    });
  };

  const tap = (p) => {
    if (!p.available) return toast(`${p.name} está marcado como esgotado`, 'error');
    if (p.price_on_request) return toast(`${p.name} está com preço a consultar. Defina o preço em Cardápio e produtos para vender no balcão`, 'error');
    if (p.variants.length === 1 && !p.option_groups.length) put(p, p.variants[0]);
    else setPicking({ product: p });
    return undefined;
  };

  const edit = (item) => {
    const p = products.data?.find((x) => x.id === item.product_id);
    if (!p) return toast('Este produto não está mais no cardápio', 'error');
    setPicking({ product: p, item });
    return undefined;
  };

  const qtyChange = (key, qty) => setSale((s) => ({ ...s, items: s.items.map((i) => (i.key === key ? { ...i, qty } : i)).filter((i) => i.qty > 0) }));
  const setCustomer = (patch) => setSale((s) => ({ ...s, customer: { ...s.customer, ...patch } }));

  const lookup = async () => {
    const digits = sale.customer.phone.replace(/\D/g, '');
    if (digits.length < 10) return;
    const c = await api.get(`/customers/by-phone/${digits}`).catch(() => null);
    if (c) {
      setSale((s) => ({
        ...s,
        customerInfo: c,
        customer: { ...s.customer, name: s.customer.name || c.name },
        address: s.address.street ? s.address : { street: c.address || '', number: c.number || '', complement: c.complement || '', reference: c.reference || '' },
        zone_id: s.zone_id || zones.data?.find((z) => z.name === c.neighborhood)?.id || '',
      }));
    } else setSale((s) => ({ ...s, customerInfo: null, redeem: false }));
  };

  /** Confere o cupom no servidor; devolve o desconto ou null se não vale */
  const checkCoupon = async () => {
    if (!couponCode) return 0;
    if (couponCheck?.sig === couponSig) return couponCheck.error ? null : couponCheck.discount_cents;
    try {
      const r = await api.post('/coupons/check', { code: couponCode, subtotal_cents: subtotal, delivery_fee_cents: fee, phone: sale.customer.phone });
      setCouponCheck({ sig: couponSig, discount_cents: r.discount_cents });
      return r.discount_cents;
    } catch (e) {
      setCouponCheck({ sig: couponSig, error: e.message });
      return null;
    }
  };

  const openPay = async () => {
    if (couponCode) {
      setChecking(true);
      const d = await checkCoupon();
      setChecking(false);
      if (d == null) return toast('Cupom não aplicado: confira o código ou apague o campo', 'error');
    }
    setPayOpen(true);
    return undefined;
  };

  const finish = async (payments, method, customerDoc, { kitchen, changeFor } = {}) => {
    const scheduled = sale.scheduled && sale.day && sale.time ? `${sale.day} ${sale.time}` : null;
    const paidAll = payments.reduce((s, p) => s + p.amount_cents, 0) >= total;
    // balcão já pago sem preparo (ex.: bebida, doce da vitrine) já sai concluído; o resto vai para a cozinha
    const status = scheduled ? 'confirmado' : sale.type === 'balcao' && paidAll && !kitchen ? 'concluido' : 'preparo';
    const body = {
      type: sale.type,
      channel: sale.channel,
      status,
      customer: sale.customer.phone || sale.customer.name ? sale.customer : {},
      zone_id: sale.type === 'entrega' ? sale.zone_id || null : null,
      address: sale.type === 'entrega' ? { ...sale.address, neighborhood: zone?.name || '' } : null,
      delivery_fee_cents: sale.type === 'entrega' ? fee : 0,
      scheduled_for: scheduled,
      notes: sale.notes,
      discount_cents: sale.discount_cents,
      coupon_code: couponCode || null,
      redeem_points: redeemBlocks ? redeemBlocks * loyalty.redeem_points : 0,
      payment_method: method || payments[0]?.method || null,
      change_for_cents: changeFor || null,
      payments,
      customer_doc: customerDoc || null,
      items: sale.items.map((i) => ({ variant_id: i.variant_id, qty: i.qty, options: i.options, notes: i.notes })),
    };
    const order = await api.post('/orders', body);
    setDone(order);
    setSale(emptySale());
    setCouponCheck(null);
    setPayOpen(false);
    setMobileCart(false);
    cash.reload();
  };

  const clearSale = () => {
    if (!confirmClear) return setConfirmClear(true);
    setSale(emptySale());
    setCouponCheck(null);
    setConfirmClear(false);
    return undefined;
  };

  if (products.error || categories.error) return <ErrorBox>{products.error || categories.error}</ErrorBox>;
  if (!products.data || !categories.data) return <Spinner />;

  const itemsBlock = (
    <section className="p-2 max-md:order-first">
      {!sale.items.length ? (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-stone-400">
          <ShoppingBag className="size-8 text-stone-300" strokeWidth={1.5} />
          Toque nos produtos para adicionar
        </div>
      ) : (
        <ul className="divide-y divide-stone-100">
          {sale.items.map((i) => (
            <li key={i.key} className="flex items-start gap-2 px-2 py-2.5">
              <button type="button" onClick={() => edit(i)} className="group min-w-0 flex-1 text-left text-sm cursor-pointer" title="Editar item">
                <p className="font-medium leading-snug text-stone-900">{i.name}{i.variant_name && <span className="font-normal text-stone-500"> · {i.variant_name}</span>}</p>
                {i.options.length > 0 && <p className="mt-0.5 text-xs leading-snug text-stone-600">{optionsText(i.options)}</p>}
                {i.notes && <p className="mt-0.5 text-xs font-medium leading-snug text-brand-700">Obs.: {i.notes}</p>}
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-stone-400">{brl(i.unit_price_cents)} cada <Pencil className="size-3 opacity-60 group-hover:opacity-100" /></p>
              </button>
              <Qty value={i.qty} onChange={(n) => qtyChange(i.key, n)} />
              <span className="w-[4.5rem] shrink-0 pt-2 text-right text-sm font-semibold tabular-nums">{brl(i.unit_price_cents * i.qty)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const customerBlock = (
    <section className="space-y-3 border-stone-100 p-4 max-md:border-t md:border-b">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-100 p-1 text-sm">
        {[['balcao', 'Balcão'], ['retirada', 'Retirada'], ['entrega', 'Entrega']].map(([v, l]) => (
          <button key={v} type="button" onClick={() => setSale((s) => ({ ...s, type: v }))} className={cx('rounded-lg py-2 font-medium cursor-pointer', sale.type === v ? 'bg-white text-brand-700 shadow-sm' : 'text-stone-600')}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input
          placeholder="Telefone"
          inputMode="tel"
          autoComplete="off"
          value={sale.customer.phone}
          onChange={(e) => setSale((s) => ({ ...s, customer: { ...s.customer, phone: maskPhone(e.target.value) }, customerInfo: null, redeem: false }))}
          onBlur={lookup}
          onKeyDown={(e) => e.key === 'Enter' && lookup()}
        />
        <Input placeholder="Nome do cliente" autoComplete="off" value={sale.customer.name} onChange={(e) => setCustomer({ name: e.target.value })} />
      </div>
      {sale.customerInfo && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-800">
          <span><User className="mr-1 inline size-3.5" />{sale.customerInfo.orders} pedidos · {brl(sale.customerInfo.spent_cents)} gastos</span>
          {loyalty?.enabled && <span className="font-medium"><Gift className="mr-1 inline size-3.5" />{sale.customerInfo.points} pts</span>}
        </div>
      )}
      <div className="flex items-center gap-3 text-sm">
        <Select value={sale.channel} onChange={(e) => setSale((s) => ({ ...s, channel: e.target.value }))} className="min-w-0 flex-1" aria-label="Canal da venda">
          <option value="pdv">Pedido na loja (PDV)</option>
          <option value="whatsapp">Pedido por WhatsApp</option>
          <option value="telefone">Pedido por telefone</option>
          <option value="ifood">iFood (lançado à mão)</option>
          <option value="99food">99Food (lançado à mão)</option>
          <option value="outro">Outro canal</option>
        </Select>
        {settings?.store?.scheduling_enabled !== false && <label className="flex shrink-0 items-center gap-1.5 py-2"><input type="checkbox" className="size-4 accent-brand-600" checked={sale.scheduled} onChange={(e) => setSale((s) => ({ ...s, scheduled: e.target.checked }))} /> Encomenda</label>}
      </div>
      {sale.scheduled && (
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" aria-label="Data da encomenda" value={sale.day} onChange={(e) => setSale((s) => ({ ...s, day: e.target.value }))} />
          <Input type="time" aria-label="Hora da encomenda" value={sale.time} onChange={(e) => setSale((s) => ({ ...s, time: e.target.value }))} />
        </div>
      )}
      {sale.type === 'entrega' && (
        <div className="grid grid-cols-6 gap-2">
          <Select className="col-span-4" aria-label="Bairro" value={sale.zone_id} onChange={(e) => setSale((s) => ({ ...s, zone_id: e.target.value, delivery_fee_cents: null }))}>
            <option value="">Bairro…</option>
            {(zones.data || []).filter((z) => z.active).map((z) => <option key={z.id} value={z.id}>{z.name} ({brl(z.fee_cents)})</option>)}
          </Select>
          <MoneyInput className="col-span-2" value={fee} onChange={(v) => setSale((s) => ({ ...s, delivery_fee_cents: v }))} title="Taxa de entrega" aria-label="Taxa de entrega" />
          <Input className="col-span-4" placeholder="Rua" value={sale.address.street} onChange={(e) => setSale((s) => ({ ...s, address: { ...s.address, street: e.target.value } }))} />
          <Input className="col-span-2" placeholder="Nº" value={sale.address.number} onChange={(e) => setSale((s) => ({ ...s, address: { ...s.address, number: e.target.value } }))} />
          <Input className="col-span-3" placeholder="Complemento" value={sale.address.complement} onChange={(e) => setSale((s) => ({ ...s, address: { ...s.address, complement: e.target.value } }))} />
          <Input className="col-span-3" placeholder="Referência" value={sale.address.reference} onChange={(e) => setSale((s) => ({ ...s, address: { ...s.address, reference: e.target.value } }))} />
        </div>
      )}
    </section>
  );

  const extrasBlock = (
    <section className="space-y-3 border-t border-stone-100 p-4 text-sm">
      <Input placeholder="Observação do pedido" value={sale.notes} onChange={(e) => setSale((s) => ({ ...s, notes: e.target.value }))} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Desconto"><MoneyInput value={sale.discount_cents} onChange={(v) => setSale((s) => ({ ...s, discount_cents: v }))} /></Field>
        <Field label="Cupom">
          <Input
            value={sale.coupon_code}
            autoCapitalize="characters"
            autoComplete="off"
            onChange={(e) => setSale((s) => ({ ...s, coupon_code: e.target.value.toUpperCase() }))}
            onBlur={() => couponCode && checkCoupon()}
            onKeyDown={(e) => e.key === 'Enter' && couponCode && checkCoupon()}
          />
        </Field>
      </div>
      {couponCode && (couponOk || couponError) && (
        <p className={cx('flex items-center gap-1.5 text-xs font-medium', couponOk ? 'text-emerald-700' : 'text-red-600')}>
          <TicketPercent className="size-3.5" /> {couponOk ? `Cupom ${couponCode}: − ${brl(couponDiscount)}` : couponError}
        </p>
      )}
      {loyalty?.enabled && sale.customerInfo?.points >= loyalty.redeem_points && (
        <label className="flex items-center gap-2 text-brand-800"><input type="checkbox" className="size-4 accent-brand-600" checked={sale.redeem} onChange={(e) => setSale((s) => ({ ...s, redeem: e.target.checked }))} /> Usar pontos de fidelidade (− {brl(Math.floor(sale.customerInfo.points / loyalty.redeem_points) * loyalty.redeem_value_cents)})</label>
      )}
    </section>
  );

  const cartPanel = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        {customerBlock}
        {itemsBlock}
        {extrasBlock}
      </div>
      <div className="shrink-0 space-y-1 border-t border-stone-200 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-sm shadow-[0_-4px_12px_-8px_rgb(0_0_0/0.15)]">
        <div className="flex justify-between text-stone-600"><span>Subtotal ({itemsLabel(count)})</span><span className="tabular-nums">{brl(subtotal)}</span></div>
        {fee > 0 && <div className="flex justify-between text-stone-600"><span>Entrega</span><span className="tabular-nums">{brl(fee)}</span></div>}
        {discounts > 0 && <div className="flex justify-between text-emerald-700"><span>Descontos</span><span className="tabular-nums">− {brl(Math.min(discounts, subtotal + fee))}</span></div>}
        <div className="flex justify-between text-lg font-semibold"><span>Total</span><span className="tabular-nums">{brl(total)}</span></div>
        <div className="grid grid-cols-3 gap-2 pt-2">
          <Button variant={confirmClear ? 'danger' : 'secondary'} onClick={clearSale} disabled={!sale.items.length} className="px-2">{confirmClear ? 'Limpar tudo?' : 'Limpar'}</Button>
          <Button className="col-span-2" size="lg" disabled={!sale.items.length} loading={checking} onClick={openPay}>Finalizar</Button>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={fillRef} className="-m-4 flex h-[calc(100dvh-57px-var(--nav-h,0px))] min-h-[24rem] sm:-m-6">
      <div className="flex min-w-0 flex-1 flex-col">
        {!cash.loading && !cash.data && (
          <div className="flex items-center gap-2 bg-amber-50 px-3 py-1.5 text-sm text-amber-800">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">Caixa fechado<span className="hidden sm:inline">: o dinheiro das vendas não entra na conferência de nenhum caixa</span></span>
            <Link to="/admin/caixa" className="shrink-0 rounded-lg bg-amber-100 px-2.5 py-1 font-medium hover:bg-amber-200">Abrir caixa</Link>
          </div>
        )}
        <div className="space-y-2 border-b border-stone-200/70 bg-white p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto…" className="pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden" aria-label="Buscar produto" />
            {q && <button type="button" onClick={() => setQ('')} className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer" aria-label="Limpar busca"><X className="size-4" /></button>}
          </div>
          <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
            {[{ id: 'fav', name: '⭐ Mais vendidos' }, ...categories.data.filter((c) => c.active && c.products)].map((c) => (
              <button key={c.id} type="button" onClick={() => { setCat(String(c.id)); setQ(''); }} className={cx('h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-medium cursor-pointer', !q && String(cat) === String(c.id) ? 'bg-brand-600 text-white' : 'bg-stone-100 text-stone-700 hover:bg-brand-50')}>{c.name}</button>
            ))}
          </div>
        </div>
        <div className="grid flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2 md:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] overflow-y-auto overscroll-contain p-3 pb-24 md:pb-3">
          {list.map((p) => (
            <button key={p.id} type="button" onClick={() => tap(p)} className={cx('relative flex flex-col overflow-hidden rounded-xl bg-white text-left shadow-sm ring-1 transition hover:ring-brand-300 active:scale-[0.97] cursor-pointer', inCart[p.id] ? 'ring-2 ring-brand-500' : 'ring-stone-200', !p.available && 'opacity-50')}>
              {inCart[p.id] > 0 && <span className="absolute right-1.5 top-1.5 z-10 grid h-7 min-w-7 place-items-center rounded-full bg-brand-600 px-1.5 text-sm font-bold text-white shadow ring-2 ring-white">{inCart[p.id]}</span>}
              {!p.available && <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-stone-900/80 px-2 py-0.5 text-[11px] font-medium text-white">Esgotado</span>}
              <div className="aspect-[4/3] w-full bg-brand-50">{p.image ? <img src={p.image} alt="" loading="lazy" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-brand-200"><Cake className="size-1/3" strokeWidth={1.25} /></span>}</div>
              <div className="p-2">
                <p className="line-clamp-2 text-sm font-medium leading-tight">{p.name}</p>
                <p className="mt-1 text-sm font-semibold text-brand-700">{p.price_on_request ? 'A consultar' : p.variants.length > 1 ? `${brl(Math.min(...p.variants.map((v) => v.price_cents)))}+` : brl(p.variants[0].price_cents)}</p>
              </div>
            </button>
          ))}
          {!list.length && <p className="col-span-full py-12 text-center text-sm text-stone-400">{q ? `Nenhum produto com “${q}”` : 'Nenhum produto nesta categoria'}</p>}
        </div>
      </div>
      <aside className="hidden w-80 shrink-0 border-l border-stone-200 bg-white md:block lg:w-[360px] xl:w-[400px]">{cartPanel}</aside>

      {/* celular: botão da venda e a venda em tela cheia */}
      <button type="button" onClick={() => setMobileCart(true)} className={cx('fixed inset-x-3 bottom-[calc(var(--nav-h,0px)+0.75rem)] z-30 flex items-center justify-between gap-3 rounded-2xl px-5 py-3.5 shadow-xl md:hidden cursor-pointer', count ? 'bg-brand-600 text-white' : 'bg-stone-800 text-white/90')}>
        <span className="flex items-center gap-2"><ShoppingBag className="size-5" /> {count ? `Ver venda · ${itemsLabel(count)}` : 'Venda vazia'}</span>
        <span className="font-semibold tabular-nums">{brl(total)}</span>
      </button>
      {mobileCart && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white md:hidden" style={sheetArea ? { top: sheetArea.top, height: sheetArea.height, bottom: 'auto' } : undefined} role="dialog" aria-modal="true" aria-label="Venda atual">
          <div className="flex shrink-0 items-center gap-3 border-b border-stone-200 px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
            <button type="button" onClick={() => setMobileCart(false)} className="grid size-10 place-items-center rounded-full bg-stone-100 text-stone-700 cursor-pointer" aria-label="Voltar aos produtos"><ArrowLeft className="size-5" /></button>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight text-stone-900">Venda atual</p>
              <p className="text-xs text-stone-500">{itemsLabel(count)} · {brl(total)}</p>
            </div>
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setMobileCart(false)}>Itens</Button>
          </div>
          <div className="min-h-0 flex-1">{cartPanel}</div>
        </div>
      )}

      <PickModal
        product={picking?.product}
        initial={picking?.item}
        notePlaceholder={segmentCopy(settings?.store).pdvNote}
        onClose={() => setPicking(null)}
        onAdd={(v, o, n, qty) => { put(picking.product, v, o, n, qty, picking.item?.key); setPicking(null); }}
      />
      {payOpen && (
        <PayModal
          total={total}
          type={sale.type}
          scheduled={sale.scheduled}
          fiscal={settings?.fiscal?.enabled}
          cashOpen={!!cash.data}
          kitchenDefault={madeToOrder}
          methods={(settings?.payment_methods || []).filter((m) => m.active)}
          onClose={() => setPayOpen(false)}
          onFinish={finish}
        />
      )}
      <Modal open={!!done} onClose={() => setDone(null)} size="sm" title="Venda registrada" footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:justify-end">
          {done && <Link to={`/admin/imprimir/${done.id}`} {...newTab}><Button variant="secondary" icon={Printer} className="w-full">Imprimir</Button></Link>}
          <Button onClick={() => setDone(null)} className={cx(!done && 'col-span-2')}>Nova venda</Button>
        </div>
      }>
        {done && (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
            <p className="mt-2 text-lg font-semibold">Pedido #{done.id}</p>
            <p className="text-stone-600">{brl(done.total_cents)} {done.paid ? '· pago' : '· a receber'}</p>
            {done.change_for_cents > done.total_cents && <p className="text-sm text-stone-600">Levar troco: {brl(done.change_for_cents - done.total_cents)}</p>}
            {done.customer_name && <p className="text-sm text-stone-500">{done.customer_name} {phone(done.customer_phone)}</p>}
            {done.status === 'preparo' && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-sm font-medium text-violet-800"><ChefHat className="size-4" /> Enviado para a cozinha</p>}
            <div className="mt-4 text-left"><FiscalBox orderId={done.id} compact /></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function PickModal({ product: p, initial, onClose, onAdd, notePlaceholder }) {
  const [vid, setVid] = useState(null);
  const [opts, setOpts] = useState([]);
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);
  const [missing, setMissing] = useState(null);
  useEffect(() => {
    if (!p) return;
    setVid(initial?.variant_id ?? p.variants[0].id);
    setOpts(initial?.options || []);
    setNotes(initial?.notes || '');
    setQty(initial?.qty || 1);
    setMissing(null);
  }, [p, initial]);
  if (!p) return null;
  const v = p.variants.find((x) => x.id === vid) || p.variants[0];
  const unit = v.price_cents + opts.reduce((s, o) => s + o.price_cents, 0);
  const confirm = () => {
    const m = missingGroup(p.option_groups, opts);
    if (m) {
      setMissing(m);
      scrollToGroup(m.name);
      return;
    }
    onAdd(v, sortPicks(p.option_groups, opts), notes.trim(), qty);
  };
  return (
    <Modal open onClose={onClose} title={p.name} error={missing && `Falta escolher: ${missing.name}${missing.min > 1 ? ` (pelo menos ${missing.min})` : ''}`} footer={
      <div className="flex w-full items-center gap-3">
        <Qty value={qty} onChange={setQty} min={1} size="lg" />
        <Button className="flex-1" size="lg" onClick={confirm}>{initial ? 'Salvar' : 'Adicionar'} · {brl(unit * qty)}</Button>
      </div>
    }>
      <div className="space-y-4">
        {p.variants.length > 1 && (
          <div className="grid grid-cols-2 gap-2">
            {p.variants.map((x) => (
              <button key={x.id} type="button" onClick={() => setVid(x.id)} className={cx('rounded-xl p-3 text-left ring-1 cursor-pointer', x.id === v.id ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-stone-200')}>
                <p className="text-sm font-medium">{x.name || 'Único'}</p>
                <p className="text-sm font-semibold text-brand-700">{brl(x.price_cents)}</p>
              </button>
            ))}
          </div>
        )}
        {p.option_groups.length > 0 && <div><OptionGroups compact groups={p.option_groups} value={opts} highlight={missing?.name} onChange={(x) => { setOpts(x); setMissing(null); }} /></div>}
        <Field label="Observação do item"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={notePlaceholder} maxLength={300} /></Field>
      </div>
    </Modal>
  );
}

/** Sugestões de nota recebida em dinheiro: valor exato e os próximos valores redondos */
function cashSuggestions(amount) {
  const up = (step) => Math.ceil(amount / step) * step;
  return [...new Set([up(500), up(1000), up(5000), up(10000)])].filter((v) => v > amount).slice(0, 3);
}

function PayModal({ total, type, scheduled, fiscal, cashOpen, kitchenDefault, methods, onClose, onFinish }) {
  const startLater = type !== 'balcao' || scheduled;
  const firstMethod = methods[0]?.id || 'dinheiro';
  const [lines, setLines] = useState([{ method: firstMethod, amount_cents: startLater ? 0 : total }]);
  const [received, setReceived] = useState(0);
  const [changeFor, setChangeFor] = useState(0);
  const [later, setLater] = useState(startLater);
  const [kitchen, setKitchen] = useState(kitchenDefault);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [doc, setDoc] = useState('');
  const sum = lines.reduce((s, l) => s + l.amount_cents, 0);
  const cashLine = lines.find((l) => l.method === 'dinheiro');
  const change = cashLine && received > cashLine.amount_cents ? received - cashLine.amount_cents : 0;
  const shortCash = cashLine && received > 0 && received < cashLine.amount_cents ? cashLine.amount_cents - received : 0;
  const askChange = later && lines[0].method === 'dinheiro' && !lines[0].amount_cents;
  const setLine = (i, patch) => { setErr(''); setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l))); };
  const canKitchen = type === 'balcao' && !scheduled;

  const submit = async () => {
    setErr('');
    if (!methods.length) return setErr('Nenhuma forma de pagamento ativa. Ative em Configurações → Formas de pagamento.');
    if (!later && sum < total) return setErr(`Faltam ${brl(total - sum)} para fechar a venda`);
    if (sum > total) return setErr(`O valor informado passa do total em ${brl(sum - total)}.${cashLine ? ' Para dar troco, informe a nota no campo “Dinheiro recebido”.' : ''}`);
    if (!later && shortCash) return setErr(`O dinheiro recebido não cobre ${brl(cashLine.amount_cents)}: faltam ${brl(shortCash)}`);
    if (askChange && changeFor && changeFor < total) return setErr(`O troco precisa ser para um valor maior que ${brl(total)}`);
    setLoading(true);
    try {
      await onFinish(lines.filter((l) => l.amount_cents > 0), lines[0].method, doc, { kitchen: canKitchen && kitchen, changeFor: askChange && changeFor > total ? changeFor : 0 });
    } catch (e) {
      setErr(e.message);
      setLoading(false);
    }
    return undefined;
  };

  return (
    <Modal open onClose={onClose} title={`Pagamento · ${brl(total)}`} error={err} footer={
      <Button size="lg" className="w-full sm:w-auto" loading={loading} onClick={submit}>{later ? 'Registrar pedido' : 'Concluir venda'}</Button>
    }>
      <div className="space-y-4">
        {type !== 'balcao' || scheduled ? (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1 text-sm">
            <button type="button" onClick={() => { setErr(''); setLater(false); setLines([{ method: lines[0].method, amount_cents: total }]); }} className={cx('rounded-lg py-2 font-medium cursor-pointer', !later ? 'bg-white text-brand-700 shadow-sm' : 'text-stone-600')}>Receber agora</button>
            <button type="button" onClick={() => { setErr(''); setLater(true); setLines([{ method: lines[0].method, amount_cents: 0 }]); }} className={cx('rounded-lg py-2 font-medium cursor-pointer', later ? 'bg-white text-brand-700 shadow-sm' : 'text-stone-600')}>Na entrega / sinal</button>
          </div>
        ) : null}
        {later && <p className="text-sm text-stone-500">Informe a forma de pagamento combinada. Se o cliente deu um sinal, coloque o valor recebido agora.</p>}
        {lines.map((l, i) => (
          <div key={i} className="flex items-end gap-2">
            <Field label={i === 0 ? 'Forma' : undefined} className="min-w-0 flex-1">
              <Select value={l.method} onChange={(e) => setLine(i, { method: e.target.value })}>{methods.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
            </Field>
            <Field label={i === 0 ? (later ? 'Recebido agora' : 'Valor') : undefined} className="w-32 shrink-0 sm:w-36"><MoneyInput value={l.amount_cents} onChange={(v) => setLine(i, { amount_cents: v })} /></Field>
            {lines.length > 1 && <button type="button" onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))} className="grid size-10 shrink-0 place-items-center rounded-xl text-stone-400 hover:bg-red-50 hover:text-red-600 cursor-pointer" aria-label="Remover forma de pagamento"><Trash2 className="size-4" /></button>}
          </div>
        ))}
        {!later && methods.length > 1 && <Button variant="ghost" size="sm" icon={Plus} onClick={() => setLines((ls) => [...ls, { method: methods.find((m) => !ls.some((l) => l.method === m.id))?.id || methods[0].id, amount_cents: Math.max(0, total - sum) }])}>Dividir pagamento</Button>}
        {cashLine && !later && (
          <div className="space-y-2 rounded-xl bg-stone-50 p-3">
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label="Dinheiro recebido"><MoneyInput value={received} onChange={(v) => { setErr(''); setReceived(v); }} /></Field>
              <div className="pb-1 text-right">
                <p className="text-xs text-stone-500">{shortCash ? 'Falta' : 'Troco'}</p>
                <p className={cx('text-2xl font-semibold tabular-nums', shortCash ? 'text-red-600' : 'text-emerald-700')}>{brl(shortCash || change)}</p>
              </div>
            </div>
            {cashLine.amount_cents > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {[cashLine.amount_cents, ...cashSuggestions(cashLine.amount_cents)].map((v, k) => (
                  <button key={v} type="button" onClick={() => { setErr(''); setReceived(v); }} className={cx('h-9 rounded-full px-3 text-sm font-medium ring-1 cursor-pointer', received === v ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-stone-700 ring-stone-200 hover:ring-brand-300')}>{k === 0 ? 'Valor exato' : brl(v)}</button>
                ))}
              </div>
            )}
          </div>
        )}
        {askChange && (
          <Field label="Troco para quanto?" hint="Deixe 0,00 se o cliente não precisa de troco. O entregador vê quanto levar.">
            <MoneyInput value={changeFor} onChange={(v) => { setErr(''); setChangeFor(v); }} />
          </Field>
        )}
        {askChange && changeFor > total && <p className="-mt-2 text-sm font-medium text-emerald-700">Levar troco de {brl(changeFor - total)}</p>}
        {!later && <div className={cx('flex justify-between rounded-xl px-3 py-2 text-sm font-medium', sum === total ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800')}><span>Total informado</span><span className="tabular-nums">{brl(sum)}</span></div>}
        {canKitchen && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 ring-1 ring-stone-200">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand-600" checked={kitchen} onChange={(e) => setKitchen(e.target.checked)} />
            <span className="text-sm">
              <span className="flex items-center gap-1.5 font-medium text-stone-800"><ChefHat className="size-4" /> Mandar para a cozinha</span>
              <span className="block text-xs text-stone-500">{kitchen ? 'O pedido aparece na cozinha e em Pedidos até ficar pronto.' : 'Para itens já prontos (bebida, vitrine): a venda já fica concluída.'}</span>
            </span>
          </label>
        )}
        {!cashOpen && lines.some((l) => l.method === 'dinheiro' && l.amount_cents > 0) && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800"><AlertTriangle className="mt-px size-4 shrink-0" /> O caixa está fechado: este dinheiro não vai entrar na conferência de nenhum caixa.</p>
        )}
        {fiscal && <Field label="CPF ou CNPJ na nota (opcional)"><Input value={doc} inputMode="numeric" placeholder="000.000.000-00" onChange={(e) => setDoc(maskDoc(e.target.value))} /></Field>}
      </div>
    </Modal>
  );
}
