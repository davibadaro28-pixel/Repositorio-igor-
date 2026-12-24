import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ShoppingBag, Plus, MapPin, Clock, Instagram, MessageCircle, Star, X, CalendarClock, Bike, Store, Info, Cake, Hamburger, IceCreamBowl, UtensilsCrossed, Users, Heart, RotateCw } from 'lucide-react';
import { useApi } from '../lib/api.js';
import { BrandLogo } from '../components/Brand.jsx';
import OptionGroups, { missingGroup, sortPicks } from '../components/OptionGroups.jsx';
import { brl, todayISO, weekdayOf, waLink, waPhone, instagram } from '../lib/format.js';
import { applyTheme } from '../lib/theme.js';
import { segmentCopy, isParty, unitsOf } from '../lib/segment.js';
import { asset } from '../lib/env.js';
import { Button, Field, Input, Spinner, Textarea, cx } from '../components/ui.jsx';
import { Sheet } from '../components/Sheet.jsx';
import { InstallApp } from '../components/InstallApp.jsx';
import { cleanDesc, displayName, norm, shortName, splitTitle } from '../lib/menuText.js';
import Checkout, { CART_KEY, Stepper, cartCount, cartTotal, load, save, sweetsIn, syncCart } from './Checkout.jsx';

const GUESTS_KEY = 'lacos_convidados';

const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

// margem das laterais que respeita o recorte da câmera do iPhone deitado
const SIDES = 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]';

const minPrice = (p) => Math.min(...p.variants.map((v) => v.price_cents));
// festas: preço da unidade a partir do pacote ("25 unidades" de R$ 60,00 → R$ 2,40)
const unitPrice = (p) => {
  const v = p.variants.find((x) => unitsOf(x.name));
  return v ? Math.round(v.price_cents / unitsOf(v.name)) : 0;
};

const Logo = ({ store, className }) => <BrandLogo store={store} className={className} />;
// foto que falta: ícone do tipo de loja
const PLACEHOLDER = { hamburgueria: Hamburger, acaiteria: IceCreamBowl, outro: UtensilsCrossed };

// borda no fim do topo: renda (lembra o papel rendado das confeitarias), onda ou reta
const EDGES = {
  renda: { backgroundImage: 'radial-gradient(circle at 10px 12px, var(--color-cream) 8.5px, transparent 9px)', backgroundSize: '20px 12px', backgroundRepeat: 'repeat-x' },
  onda: { backgroundImage: 'radial-gradient(ellipse 22px 9px at 22px 12px, var(--color-cream) 98%, transparent 100%)', backgroundSize: '44px 12px', backgroundRepeat: 'repeat-x' },
  reto: null,
};
// nome da loja na fonte escolhida, com o tamanho ajustado para cada fonte
const nameSize = (rem) => ({ fontSize: `calc(${rem}rem * var(--font-script-scale, 1))` });
// nome comprido diminui para caber sem quebrar no meio da palavra
const nameFit = (name) => {
  const longest = Math.max(...String(name || '').split(/\s+/).map((w) => w.length));
  return String(name || '').length > 26 || longest > 11 ? 0.66 : String(name || '').length > 16 || longest > 9 ? 0.82 : 1;
};

export default function Menu() {
  const store = useApi('/public/store');
  const menu = useApi('/public/menu');
  const [cart, setCart] = useState(() => {
    const saved = load(CART_KEY, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [cartNotice, setCartNotice] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [product, setProduct] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [active, setActive] = useState('destaques');
  const [guests, setGuests] = useState(() => load(GUESTS_KEY, ''));
  const tabsRef = useRef(null);
  const tabRefs = useRef({});
  const mainRef = useRef(null);

  useEffect(() => save(CART_KEY, cart), [cart]);
  useEffect(() => save(GUESTS_KEY, guests), [guests]);
  useEffect(() => applyTheme(store.data), [store.data]);
  useEffect(() => {
    if (store.data?.name) document.title = `${store.data.name}${store.data.tagline ? ` – ${store.data.tagline}` : ''}`;
  }, [store.data?.name, store.data?.tagline]);

  // sacola guardada de outra visita: confere com o cardápio de agora (preço, esgotado, item que saiu)
  useEffect(() => {
    if (!menu.data) return;
    setCart((c) => {
      const r = syncCart(c, menu.data);
      if (r.removed.length) {
        const names = [...new Set(r.removed)].map((n) => `“${displayName(n)}”`).join(', ');
        setCartNotice(`${names} ${r.removed.length > 1 ? 'saíram' : 'saiu'} da sacola: não ${r.removed.length > 1 ? 'estão' : 'está'} mais disponível no cardápio.`);
      }
      return r.cart;
    });
  }, [menu.data]);

  // categorias agrupadas em seções (Bolos, Docinhos…), na ordem definida no painel.
  // Na doceria o nome encurta dentro da categoria ("Bolo Premium - Ninho" → "Ninho"); nas outras lojas fica o nome da casa.
  const shorten = (store.data?.segment || 'doceria') === 'doceria';
  const sections = useMemo(() => {
    const list = [];
    for (const c of menu.data?.categories || []) {
      const key = c.section || c.name;
      let sec = list.find((x) => x.key === key);
      if (!sec) list.push((sec = { key, id: `sec-${norm(key).replace(/ /g, '-')}`, categories: [] }));
      const t = splitTitle(c.name);
      sec.categories.push({ ...c, ...t, products: c.products.map((p) => ({ ...p, short: shorten ? shortName(p.name, t.title) : p.name })) });
    }
    return list;
  }, [menu.data, shorten]);
  const featured = useMemo(() => sections.flatMap((s) => s.categories.flatMap((c) => c.products)).filter((p) => p.featured), [sections]);
  const results = useMemo(() => {
    const q = norm(query);
    if (!q) return [];
    const words = q.split(' ');
    return sections.flatMap((s) => s.categories.flatMap((c) => c.products.map((p) => ({ p, text: norm(`${p.name} ${c.name} ${s.key} ${p.description}`) }))))
      .filter(({ text }) => words.every((w) => text.includes(w)))
      .map(({ p }) => p);
  }, [sections, query]);

  // marca na barra a seção que está na tela
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.dataset.sec)),
      { rootMargin: '-90px 0px -65% 0px' },
    );
    document.querySelectorAll('[data-sec]').forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [sections, searching]);
  useEffect(() => {
    const tab = tabRefs.current[active];
    const bar = tabsRef.current;
    if (tab && bar) bar.scrollTo({ left: tab.offsetLeft - bar.clientWidth / 2 + tab.clientWidth / 2, behavior: 'smooth' });
  }, [active]);
  // na busca, os resultados aparecem logo abaixo da barra (mesmo se a pessoa estava no fim do cardápio)
  useEffect(() => {
    const top = (mainRef.current?.offsetTop || 0) - 57;
    if (searching && window.scrollY > top) window.scrollTo({ top });
  }, [searching, query]);

  const count = cartCount(cart);
  const subtotal = cartTotal(cart);
  const openCart = () => {
    setCartOpen(true);
    // confere se a loja abriu/fechou ou se algo esgotou desde que a página abriu
    store.reload();
    menu.reload();
  };

  if (!store.data || !menu.data) {
    if (store.error || menu.error) {
      return (
        <div className="grid min-h-dvh place-items-center bg-cream p-8 text-center">
          <div>
            <p className="text-stone-700">Não foi possível carregar o cardápio.</p>
            <p className="mt-1 text-sm text-stone-500">Confira sua internet e tente de novo.</p>
            <Button className="mt-4" icon={RotateCw} onClick={() => { store.reload(); menu.reload(); }}>Tentar de novo</Button>
          </div>
        </div>
      );
    }
    return <Spinner className="min-h-dvh" />;
  }
  const s = store.data;
  const party = isParty(s);
  const sweets = sweetsIn(cart);
  const ig = instagram(s.instagram);
  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const tabs = [...(featured.length ? [{ id: 'destaques', label: party ? 'Destaques' : 'Mais pedidos' }] : []), ...sections.map((x) => ({ id: x.id, label: x.key }))];
  const modes = [s.delivery_enabled && 'Entrega', s.pickup_enabled && 'Retirada', s.scheduling_enabled && 'Encomendas'].filter(Boolean);
  const closeSearch = () => { setSearching(false); setQuery(''); };
  const Placeholder = party || s.segment === 'doceria' || !s.segment ? Cake : PLACEHOLDER[s.segment] || UtensilsCrossed;

  return (
    <div className="min-h-dvh bg-cream pb-[calc(7rem+env(safe-area-inset-bottom))]">
      {/* Topo compacto: marca, status e acesso às informações */}
      <header className="relative bg-brand-700 text-white">
        <div className={cx('mx-auto flex max-w-5xl items-center gap-4 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-7', SIDES)}>
          <Logo store={s} className="size-16 shrink-0 text-2xl ring-2 ring-white/80 sm:size-20 sm:text-3xl" />
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-script text-[length:calc(2.15rem*var(--font-script-scale,1)*var(--fit))] leading-none [text-wrap:balance] sm:text-[length:calc(3rem*var(--font-script-scale,1)*var(--fit))]" style={{ '--fit': nameFit(s.name) }}>{s.name}</h1>
            {s.tagline && <p className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.25em] text-brand-200">{s.tagline}</p>}
            {s.slogan && <p className="mt-1 hidden text-sm text-white/85 sm:block">{s.slogan}</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            {ig && <a href={ig.url} target="_blank" rel="noreferrer" aria-label="Instagram" className="grid size-11 place-items-center rounded-full bg-white/12 hover:bg-white/20"><Instagram className="size-5" /></a>}
            {s.whatsapp && <a href={waLink(s.whatsapp, `Olá! Vim pelo cardápio digital da ${s.name}.`)} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="grid size-11 place-items-center rounded-full bg-white/12 hover:bg-white/20"><MessageCircle className="size-5" /></a>}
          </div>
        </div>
        <div className={cx('mx-auto flex max-w-5xl flex-wrap items-center gap-2 pb-7 text-xs', SIDES)}>
          <span className={cx('inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold', party ? 'bg-gold text-brand-900' : s.status.open ? 'bg-emerald-400 text-emerald-950' : 'bg-white/15 text-white')}>
            <span className={cx('size-1.5 shrink-0 rounded-full', party ? 'bg-brand-900' : s.status.open ? 'bg-emerald-900' : 'bg-white')} />
            {party ? 'Encomendas para festas e eventos' : s.status.open ? `Aberto até ${s.status.closes_at}` : s.status.reason}
          </span>
          {modes.length > 0 && <span className="hidden rounded-full bg-white/12 px-3 py-1.5 sm:inline">{modes.join(' · ')}</span>}
          <button type="button" onClick={() => setInfoOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-medium text-brand-700 hover:bg-brand-50 cursor-pointer">
            <Info className="size-3.5" /> Horários e entrega
          </button>
        </div>
        {EDGES[s.theme?.style || 'renda'] && <div aria-hidden="true" className="absolute inset-x-0 -bottom-px h-3" style={EDGES[s.theme?.style || 'renda']} />}
      </header>

      {s.notice && <div className={cx('mx-auto mt-3 max-w-5xl', SIDES)}><p className="rounded-2xl bg-gold/15 px-4 py-2.5 text-center text-sm font-medium text-brand-900">{s.notice}</p></div>}
      {party && s.gallery?.length > 0 && <Gallery photos={s.gallery} />}
      {party && <PartyPlanner guests={guests} setGuests={setGuests} sweets={sweets} perGuest={s.per_guest || 5} />}
      {!party && !s.status.open && (
        <div className={cx('mx-auto mt-3 max-w-5xl', SIDES)}>
          <p className="flex items-center justify-center gap-2 rounded-2xl bg-brand-50 px-4 py-2.5 text-center text-sm text-brand-800">
            {s.scheduling_enabled
              ? <><CalendarClock className="size-4 shrink-0" /> Estamos fechados agora, mas você já pode agendar sua encomenda.</>
              : <><Clock className="size-4 shrink-0" /> Estamos fechados agora. Dá para ver o cardápio e pedir quando abrirmos.</>}
          </p>
        </div>
      )}

      {/* Navegação por seções */}
      <nav className="sticky top-0 z-30 mt-2 border-b border-brand-100/80 bg-cream/95 backdrop-blur">
        <div className={cx('mx-auto flex h-14 max-w-5xl items-center gap-2', SIDES)}>
          {searching ? (
            <form role="search" className="relative flex-1" onSubmit={(e) => { e.preventDefault(); document.activeElement?.blur(); }}>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
              <Input type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && closeSearch()} placeholder={segmentCopy(s).search} aria-label="Buscar no cardápio" enterKeyHint="search" autoComplete="off" className="h-11 rounded-full pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden" />
              <button type="button" onClick={closeSearch} className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-stone-500 hover:bg-stone-100 cursor-pointer" aria-label="Fechar busca"><X className="size-4" /></button>
            </form>
          ) : (
            <>
              <button type="button" onClick={() => setSearching(true)} className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-stone-600 ring-1 ring-stone-200 hover:text-brand-700 cursor-pointer" aria-label="Buscar no cardápio"><Search className="size-4" /></button>
              <div ref={tabsRef} className="no-scrollbar flex flex-1 gap-1 overflow-x-auto">
                {tabs.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    ref={(el) => (tabRefs.current[t.id] = el)}
                    onClick={() => go(t.id)}
                    aria-current={active === t.id ? 'true' : undefined}
                    className={cx('h-10 shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition cursor-pointer', active === t.id ? 'bg-brand-700 text-white' : 'text-stone-600 hover:bg-white hover:text-brand-700')}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </nav>

      <main ref={mainRef} className={cx('mx-auto max-w-5xl', SIDES)}>
        {searching && query.trim() ? (
          <section className="min-h-[60dvh] pt-5">
            <p className="mb-4 text-sm text-stone-500">{results.length ? `${results.length} resultado${results.length > 1 ? 's' : ''} para “${query.trim()}”` : `Nada encontrado para “${query.trim()}”. Tente outra palavra.`}</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
              {results.map((p) => <ProductTile key={p.id} p={p} title={p.name} party={party} placeholder={Placeholder} onOpen={() => setProduct(p)} />)}
            </div>
          </section>
        ) : (
          <>
            {!sections.length && (
              <div className="py-16 text-center text-stone-500">
                <Placeholder className="mx-auto size-10 text-brand-300" strokeWidth={1.5} />
                <p className="mt-3">O cardápio está sendo atualizado. Volte daqui a pouco!</p>
              </div>
            )}
            {featured.length > 0 && (
              <section id="destaques" data-sec="destaques" className="scroll-mt-16 pt-6">
                <h2 className="flex items-center gap-2 text-xl font-semibold text-brand-900"><Star className="size-5 fill-gold text-gold" /> {party ? 'Destaques da casa' : 'Os mais pedidos'}</h2>
                <div className="no-scrollbar -mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
                  {featured.map((p) => (
                    <div key={p.id} className="w-40 shrink-0 snap-start sm:w-48">
                      <ProductTile p={p} title={p.name} party={party} placeholder={Placeholder} onOpen={() => setProduct(p)} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {sections.map((sec) => {
              const single = sec.categories.length === 1 ? sec.categories[0] : null;
              const total = sec.categories.reduce((n, c) => n + c.products.length, 0);
              return (
                <section key={sec.id} id={sec.id} data-sec={sec.id} className="scroll-mt-16 pt-9">
                  <div className="flex items-baseline justify-between gap-3 border-b border-brand-100 pb-2">
                    <h2 className="flex min-w-0 flex-wrap items-center gap-2 text-xl font-semibold text-brand-900">
                      {sec.key}
                      {single?.badge && <NewBadge>{single.badge}</NewBadge>}
                    </h2>
                    <span className="shrink-0 text-xs text-stone-500">{total} {total === 1 ? 'opção' : 'opções'}</span>
                  </div>
                  {sec.categories.map((c) => (
                    <div key={c.id} className="pt-5">
                      {!single && (
                        <h3 className="mb-3 flex flex-wrap items-center gap-2 text-[15px] font-semibold text-stone-800">
                          {c.title}
                          {c.note && <span className="text-sm font-normal text-stone-500">{c.note}</span>}
                          {c.badge && <NewBadge>{c.badge}</NewBadge>}
                        </h3>
                      )}
                      <div className={cx('grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4', single && 'pt-1')}>
                        {c.products.map((p) => <ProductTile key={p.id} p={p} title={single ? p.name : p.short} party={party} placeholder={Placeholder} onOpen={() => setProduct(p)} />)}
                      </div>
                    </div>
                  ))}
                </section>
              );
            })}
          </>
        )}

        <footer className="mt-14 flex flex-col items-center gap-2 border-t border-brand-100 py-8 text-center text-sm text-stone-500">
          <Logo store={s} className="size-12 text-lg ring-1 ring-brand-100" />
          <p className="font-script text-brand-700" style={nameSize(1.5)}>{s.name}</p>
          {s.slogan && <p>{s.slogan}</p>}
          {s.address && <p className="text-xs">{s.address}</p>}
          <button type="button" onClick={() => setInfoOpen(true)} className="mt-1 min-h-10 text-sm font-medium text-brand-700 underline-offset-4 hover:underline cursor-pointer">Horários, bairros atendidos e pagamento</button>
          <div className="mt-2 rounded-xl bg-brand-700 empty:hidden"><InstallApp label="Instalar o cardápio no celular" /></div>
        </footer>
      </main>

      {count > 0 && (
        <div className={cx('fixed inset-x-0 bottom-0 z-40 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]', SIDES)}>
          <button type="button" onClick={openCart} className="mx-auto flex min-h-14 w-full max-w-lg items-center justify-between gap-3 rounded-2xl bg-brand-700 px-5 py-3 text-white shadow-xl shadow-brand-900/20 cursor-pointer">
            <span className="flex min-w-0 items-center gap-3">
              <span className="relative shrink-0"><ShoppingBag className="size-5" /><span className="absolute -right-2.5 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-brand-900">{count}</span></span>
              <span className="min-w-0 text-left leading-tight">
                <span className="block font-medium">Ver sacola{party && sweets > 0 && <span className="font-normal text-white/80"> · {sweets} doces</span>}</span>
                {!party && !s.status.open && <span className="block text-xs text-white/75">{s.scheduling_enabled ? 'Fechado agora · agende sua encomenda' : 'Loja fechada agora'}</span>}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{brl(subtotal)}</span>
          </button>
        </div>
      )}

      <ProductModal
        product={product}
        whatsapp={s.whatsapp}
        party={party}
        notePlaceholder={segmentCopy(s).itemNote}
        placeholder={Placeholder}
        onClose={() => setProduct(null)}
        onAdd={(line) => {
          setCart((c) => [...c, { ...line, key: Math.random().toString(36).slice(2) }]);
          setCartNotice('');
          setProduct(null);
        }}
      />
      <StoreInfo open={infoOpen} onClose={() => setInfoOpen(false)} store={s} />
      <Checkout open={cartOpen} onClose={() => setCartOpen(false)} cart={cart} setCart={setCart} store={s} party={party} guests={guests} setGuests={setGuests} notice={cartNotice} perGuest={s.per_guest || 5} onStale={() => { store.reload(); menu.reload(); }} />
    </div>
  );
}

// fotos das mesas montadas (festas e eventos)
function Gallery({ photos }) {
  return (
    <section className="mx-auto mt-4 max-w-5xl" aria-label="Nossas mesas">
      <div className={cx('no-scrollbar flex snap-x scroll-px-4 gap-2 overflow-x-auto', SIDES)}>
        {photos.map((src) => <img key={src} src={asset(src)} alt="" loading="lazy" className="h-44 w-36 shrink-0 snap-start rounded-2xl object-cover shadow-sm sm:h-56 sm:w-44" />)}
      </div>
    </section>
  );
}

// quantos doces a festa precisa, pelo número de convidados
function PartyPlanner({ guests, setGuests, sweets, perGuest }) {
  const n = Number(guests) || 0;
  const target = n * perGuest;
  const pct = target ? Math.min(100, Math.round((sweets / target) * 100)) : 0;
  return (
    <section className={cx('mx-auto mt-4 max-w-5xl', SIDES)}>
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700"><Users className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight text-stone-900">Quantos convidados na sua festa?</p>
            <p className="mt-0.5 text-xs text-stone-500">A gente calcula os doces: cerca de {perGuest} por convidado.</p>
          </div>
          <Input value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="Ex.: 100" aria-label="Número de convidados" className="w-24 text-center" />
        </div>
        {n > 0 && (
          <div className="mt-3">
            <div className="flex justify-between gap-2 text-sm">
              <span className="text-stone-700">Sugestão: <b className="text-brand-800">{target} doces</b></span>
              <span className={sweets >= target ? 'font-semibold text-emerald-700' : 'text-stone-600'}>{sweets} na sacola</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-brand-50"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} /></div>
            <p className="mt-1.5 text-xs text-stone-500">{sweets >= target ? 'Pronto: a quantidade sugerida já está na sacola.' : `Faltam ${target - sweets} doces. Cada sabor sai em pacotes de 25, 50 ou 100.`}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function NewBadge({ children }) {
  return <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-800">{children}</span>;
}

function ProductTile({ p, title, onOpen, party, placeholder: Placeholder = Cake }) {
  const [broken, setBroken] = useState(false);
  const multi = p.variants.length > 1;
  const perUnit = party ? unitPrice(p) : 0;
  return (
    <button type="button" onClick={onOpen} disabled={!p.available} className="group flex w-full min-w-0 flex-col text-left cursor-pointer disabled:cursor-default" aria-label={`${displayName(title)}${p.available ? '' : ' (esgotado)'}`}>
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-brand-50 ring-1 ring-brand-900/5">
        {p.image && !broken
          ? <img src={p.image} alt="" loading="lazy" onError={() => setBroken(true)} className={cx('size-full object-cover transition duration-300 group-hover:scale-[1.03]', !p.available && 'grayscale')} />
          : <span className="grid size-full place-items-center text-brand-200"><Placeholder className="size-1/3" strokeWidth={1.25} /></span>}
        {p.lead_time_hours > 0 && !party && <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-medium text-brand-800 shadow-sm">Encomenda {p.lead_time_hours}h</span>}
        {p.available ? (
          <span className="absolute bottom-2 right-2 grid size-9 place-items-center rounded-full bg-white text-brand-700 shadow-md transition group-hover:bg-brand-700 group-hover:text-white">{p.price_on_request ? <MessageCircle className="size-[18px]" /> : <Plus className="size-5" />}</span>
        ) : (
          <span className="absolute inset-x-2 bottom-2 rounded-full bg-stone-900/75 py-1 text-center text-xs font-medium text-white">Esgotado hoje</span>
        )}
      </div>
      <p className={cx('mt-2 line-clamp-2 break-words text-[15px] font-medium leading-snug', p.available ? 'text-stone-900' : 'text-stone-500')}>{displayName(title)}</p>
      <p className="mt-0.5 text-sm">
        {p.price_on_request ? <span className="font-medium text-brand-700">Preço a consultar</span> : perUnit ? <>
          <span className="font-semibold text-brand-700">{brl(perUnit)}</span><span className="text-xs text-stone-500"> a unidade</span>
        </> : <>
          {multi && <span className="text-xs text-stone-500">a partir de </span>}
          <span className="font-semibold text-brand-700">{brl(minPrice(p))}</span>
        </>}
      </p>
    </button>
  );
}

function StoreInfo({ open, onClose, store: s }) {
  if (!open) return null;
  const todayIdx = weekdayOf(todayISO());
  const order = [1, 2, 3, 4, 5, 6, 0];
  const ig = instagram(s.instagram);
  const how = [s.delivery_enabled && 'Entrega em casa', s.pickup_enabled && 'retirada na loja', s.scheduling_enabled && 'encomendas com data marcada'].filter(Boolean).join(', ');
  return (
    <Sheet open onClose={onClose} title="Informações da loja">
      <div className="space-y-6 text-sm">
        {s.about && (
          <section>
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900"><Heart className="size-4 text-brand-600" /> Quem somos</h3>
            <p className="leading-relaxed text-stone-700">{s.about}</p>
          </section>
        )}
        <section>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900"><ShoppingBag className="size-4 text-brand-600" /> Como pedir</h3>
          {isParty(s)
            ? <p className="text-stone-700">Tudo é feito por encomenda para a data da sua festa. Escolha os sabores em pacotes de 25, 50 ou 100 unidades{[s.delivery_enabled && ', com entrega no local do evento', s.pickup_enabled && ' ou retirada'].filter(Boolean).join('')}.{s.delivery_enabled && !s.zones.length ? ' A taxa de entrega é combinada pelo WhatsApp.' : ''}</p>
            : <p className="text-stone-700">{how ? `${how.charAt(0).toUpperCase()}${how.slice(1)}.` : 'Fale com a loja para pedir.'}{!s.status.open && ` Agora: ${s.status.reason?.toLowerCase() || 'fechado'}.`}</p>}
          {s.min_order_cents > 0 && <p className="mt-1 text-stone-500">Pedido mínimo de {brl(s.min_order_cents)}.</p>}
          {s.delivery_enabled && (s.delivery_time_min > 0) && <p className="mt-1 text-stone-500">Entrega em cerca de {s.delivery_time_min} min{s.pickup_enabled && s.prep_time_min ? ` · retirada em cerca de ${s.prep_time_min} min` : ''}.</p>}
        </section>
        {s.address && (
          <section>
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900"><MapPin className="size-4 text-brand-600" /> Endereço</h3>
            <p className="text-stone-700">{s.address}</p>
            <a href={`https://maps.google.com/?q=${encodeURIComponent(s.address)}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-10 items-center font-medium text-brand-700 hover:underline">Ver no mapa</a>
          </section>
        )}
        <section>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900"><Clock className="size-4 text-brand-600" /> Horário de funcionamento</h3>
          <dl className="divide-y divide-stone-100 rounded-2xl ring-1 ring-stone-200">
            {order.map((d) => {
              const h = s.hours?.[DAY_KEYS[d]];
              return (
                <div key={d} className={cx('flex justify-between gap-3 px-3 py-2', d === todayIdx && 'bg-brand-50 font-medium text-brand-800')}>
                  <dt>{DAY_NAMES[d]}{d === todayIdx && ' (hoje)'}</dt>
                  <dd className="tabular-nums">{h?.active ? `${h.open} às ${h.close}` : 'Fechado'}</dd>
                </div>
              );
            })}
          </dl>
        </section>
        {s.delivery_enabled && s.zones.length > 0 && (
          <section>
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900"><Bike className="size-4 text-brand-600" /> Bairros atendidos</h3>
            <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              {s.zones.map((z) => (
                <li key={z.id} className="flex justify-between gap-3 border-b border-stone-100 py-1.5">
                  <span className="min-w-0">{z.name}</span><span className="shrink-0 tabular-nums text-stone-600">{z.fee_cents ? brl(z.fee_cents) : 'Grátis'}</span>
                </li>
              ))}
            </ul>
            {s.allow_out_of_zone && <p className="mt-2 text-xs text-stone-500">Seu bairro não está na lista? Peça mesmo assim: a taxa é combinada com a loja.</p>}
            {s.pickup_enabled && <p className="mt-2 text-xs text-stone-500">Prefere buscar? A retirada na loja não tem taxa.</p>}
          </section>
        )}
        {s.payment_methods.length > 0 && (
          <section>
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900"><Store className="size-4 text-brand-600" /> Pagamento</h3>
            <p className="text-stone-700">{s.payment_methods.map((m) => m.label).join(' · ')}</p>
          </section>
        )}
        {(s.whatsapp || ig) && (
          <section>
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900"><MessageCircle className="size-4 text-brand-600" /> Contato</h3>
            <div className="flex flex-wrap gap-2">
              {s.whatsapp && <a href={waLink(s.whatsapp, `Olá! Vim pelo cardápio digital da ${s.name}.`)} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-3.5 font-medium text-white hover:bg-emerald-700"><MessageCircle className="size-4" /> WhatsApp {s.phone || waPhone(s.whatsapp)}</a>}
              {ig && <a href={ig.url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"><Instagram className="size-4" /> @{ig.handle}</a>}
            </div>
          </section>
        )}
      </div>
    </Sheet>
  );
}

// Preço a consultar: em vez de ir para a sacola, o cliente pergunta o valor no WhatsApp da loja
function ConsultModal({ product: p, whatsapp, onClose }) {
  const link = whatsapp && waLink(whatsapp, `Olá! Vi no cardápio e quero saber o preço de: ${displayName(p.name)}`);
  return (
    <Sheet open onClose={onClose} title={displayName(p.name)} hero={p.image && <img src={p.image} alt="" className="aspect-[4/3] max-h-[45dvh] w-full object-cover" />} footer={link
      ? <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-center text-base font-medium leading-tight text-white shadow-sm transition hover:bg-emerald-700"><MessageCircle className="size-5 shrink-0" /> Consultar preço no WhatsApp</a>
      : <Button className="w-full" size="lg" variant="secondary" onClick={onClose}>Fechar</Button>}>
      {cleanDesc(p.description, p.name) && <p className="text-sm leading-relaxed text-stone-600">{cleanDesc(p.description, p.name)}</p>}
      <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">
        <Info className="mr-1 inline size-4" /> Preço a consultar. {link ? 'Chame a loja no WhatsApp para saber o valor e se tem hoje.' : 'Pergunte o valor para a loja.'}
      </p>
    </Sheet>
  );
}

function ProductModal({ product: p, onClose, onAdd, notePlaceholder, whatsapp, party, placeholder: Placeholder = Cake }) {
  const [variantId, setVariantId] = useState(null);
  const [opts, setOpts] = useState([]);
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');
  const groupsRef = useRef(null);

  useEffect(() => {
    if (p) {
      setVariantId(p.variants[0]?.id);
      setOpts([]);
      setQty(1);
      setNotes('');
      setErr('');
    }
  }, [p]);
  if (!p) return null;
  if (p.price_on_request) return <ConsultModal product={p} whatsapp={whatsapp} onClose={onClose} />;
  const variant = p.variants.find((v) => v.id === variantId) || p.variants[0];
  const extra = opts.reduce((s, o) => s + (o.price_cents || 0), 0);
  const unit = variant.price_cents + extra;
  const missing = missingGroup(p.option_groups, opts);

  const add = () => {
    if (missing) {
      // leva até o grupo que falta e destaca, em vez de só avisar lá embaixo
      const what = /^escolh/i.test(missing.name) ? missing.name : `Escolha: ${missing.name}`;
      setErr(`${what}${missing.min > 1 ? ` (pelo menos ${missing.min})` : ''}`);
      const el = groupsRef.current?.querySelector(`[data-grupo="${CSS.escape(missing.name)}"]`) || groupsRef.current?.children[p.option_groups.indexOf(missing)];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('rounded-xl', 'bg-red-50', 'ring-2', 'ring-red-300', 'ring-offset-4');
        setTimeout(() => el.classList.remove('bg-red-50', 'ring-2', 'ring-red-300', 'ring-offset-4'), 1800);
      }
      return;
    }
    onAdd({
      product_id: p.id, variant_id: variant.id, name: p.name, variant_name: variant.name, image: p.image,
      options: sortPicks(p.option_groups, opts), qty, notes: notes.trim(), unit_price_cents: unit, lead_time_hours: p.lead_time_hours,
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={displayName(p.name)}
      hero={p.image
        ? <img src={p.image} alt="" className={cx('w-full bg-brand-50 object-cover', party ? 'mx-auto aspect-square max-h-[45dvh] max-w-md' : 'aspect-[4/3] max-h-[42dvh]')} />
        : null}
      footer={
        <>
          {err && <p role="alert" className="mb-2 text-center text-sm font-medium text-red-600">{err}</p>}
          <div className="flex w-full items-center gap-3">
            <Stepper value={qty} onChange={setQty} label={displayName(p.name)} />
            <Button className="min-w-0 flex-1" size="lg" onClick={add}>
              Adicionar · {brl(unit * qty)}
            </Button>
          </div>
        </>
      }
    >
      {!p.image && <span className="mb-3 grid h-24 place-items-center rounded-2xl bg-brand-50 text-brand-200"><Placeholder className="size-10" strokeWidth={1.25} /></span>}
      {cleanDesc(p.description, p.name) && <p className="text-sm leading-relaxed text-stone-600">{cleanDesc(p.description, p.name)}</p>}
      {p.lead_time_hours > 0 && <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800"><CalendarClock className="mr-1 inline size-4" /> {party ? `Feito para a sua festa: peça com pelo menos ${p.lead_time_hours % 24 === 0 ? `${p.lead_time_hours / 24} dias` : `${p.lead_time_hours}h`} de antecedência.` : `Somente por encomenda com ${p.lead_time_hours}h de antecedência.`}</p>}

      {p.variants.length > 1 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold text-stone-800">{party ? 'Quantidade' : 'Tamanho'}</p>
          <div className="grid gap-2">
            {p.variants.map((v) => (
              <label key={v.id} className={cx('flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 ring-1 transition', v.id === variant.id ? 'bg-brand-50 ring-brand-400' : 'ring-stone-200')}>
                <span className="flex min-w-0 items-center gap-2.5 text-sm"><input type="radio" name="tamanho" className="size-4 shrink-0 accent-brand-600" checked={v.id === variant.id} onChange={() => setVariantId(v.id)} /> {v.name}</span>
                <span className="shrink-0 text-right text-sm font-semibold text-brand-700">{brl(v.price_cents)}{party && unitsOf(v.name) > 0 && <span className="block text-[11px] font-normal text-stone-500">{brl(Math.round(v.price_cents / unitsOf(v.name)))} a unidade</span>}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {p.option_groups.length > 0 && <div ref={groupsRef} className="mt-5 [&>div]:transition [&>div]:duration-300"><OptionGroups groups={p.option_groups} value={opts} onChange={(v) => { setOpts(v); setErr(''); }} /></div>}

      <Field label="Alguma observação?" className="mt-5">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={notePlaceholder} maxLength={300} enterKeyHint="done" />
      </Field>
    </Sheet>
  );
}
