import { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, ImagePlus, Star, Globe, FlaskConical, FolderPlus } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { brl, pct } from '../lib/format.js';
import { Button, Card, ConfirmButton, Field, Input, Modal, MoneyInput, PageHeader, Select, Spinner, Textarea, Toggle, cx, useToast, ErrorBox, Badge } from '../components/ui.jsx';
import { RecipeModal } from './Stock.jsx';
import { useSettings } from './AdminApp.jsx';
import { segmentCopy } from '../lib/segment.js';

/** Reduz a foto no navegador antes de enviar (máx. 900px, JPEG) */
export async function uploadImage(file) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = URL.createObjectURL(file);
  });
  const scale = Math.min(1, 900 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  const r = await api.post('/upload', { data_url: dataUrl });
  return r.url;
}

const CHIP = 'shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium ring-1 transition cursor-pointer';
const CHIP_ON = 'bg-brand-600 text-white ring-brand-600';
const CHIP_OFF = 'bg-white text-stone-700 ring-stone-200';
const ICON_BTN = 'grid size-9 shrink-0 place-items-center rounded-lg hover:bg-stone-100 cursor-pointer';

/** Grupos prontos (um toque) por tipo de loja: ponto da carne, tirar ingredientes, caldas, complementos e adicionais */
const opts = (names, price = 0) => names.map((name) => ({ name, price_cents: price }));
const GROUP_TEMPLATES = {
  hamburgueria: [
    { name: 'Ponto da carne', min: 1, max: 1, options: opts(['Mal passado', 'Ao ponto', 'Bem passado']) },
    { name: 'Tirar algum ingrediente?', min: 0, max: 4, options: opts(['Sem cebola', 'Sem tomate', 'Sem alface', 'Sem molho']) },
    { name: 'Adicionais', min: 0, max: 5, repeat: true, options: [{ name: 'Bacon', price_cents: 400 }, { name: 'Cheddar', price_cents: 300 }, { name: 'Hambúrguer extra', price_cents: 600 }] },
  ],
  acaiteria: [
    { name: 'Escolha até 2 caldas', min: 1, max: 2, options: opts(['Calda de chocolate', 'Calda de leite condensado', 'Calda de morango']) },
    { name: 'Escolha até 3 complementos', min: 1, max: 3, options: opts(['Granola', 'Leite em pó', 'Banana', 'Granulado', 'Paçoca']) },
    { name: 'Deseja adicionais?', min: 0, max: 9, repeat: true, options: [{ name: 'Bombom', price_cents: 250 }, { name: 'Nutella', price_cents: 400 }, { name: 'Morango', price_cents: 300 }] },
    { name: 'Tirar algum item?', min: 0, max: 3, options: opts(['Sem granola', 'Sem leite em pó', 'Sem banana']) },
  ],
};

/** Regra do grupo em palavras (o que o cliente vê) */
function groupRule(g) {
  const min = Number(g.min) || 0;
  const max = Number(g.max) || 0;
  if (min > 0 && min === max) return max > 1 ? `cliente escolhe ${max}` : 'obrigatório, escolhe 1';
  const req = min > 0 ? `obrigatório (mín. ${min})` : 'opcional';
  return max > 1 ? `${req}, até ${max}` : `${req}, escolhe 1`;
}

const blank = (categoryId) => ({
  name: '', description: '', category_id: categoryId, image: '', active: 1, available: 1, featured: 0, online: 1,
  lead_time_hours: 0, price_on_request: 0, option_groups: [], stock_control: 0, variants: [{ name: '', price_cents: 0 }],
});

export default function Products() {
  const products = useApi('/products?all=1');
  const categories = useApi('/categories');
  const toast = useToast();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [editing, setEditing] = useState(null);
  const [recipe, setRecipe] = useState(null);
  const [catModal, setCatModal] = useState(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (products.data || []).filter((p) => (!cat || p.category_id === Number(cat)) && (!s || p.name.toLowerCase().includes(s)));
  }, [products.data, q, cat]);

  const quick = async (p, field) => {
    try {
      const r = await api.patch(`/products/${p.id}`, { [field]: p[field] ? 0 : 1 });
      products.setData((l) => l.map((x) => (x.id === p.id ? r : x)));
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const moveCat = async (idx, d) => {
    const ids = categories.data.map((c) => c.id);
    const j = idx + d;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    try {
      await api.post('/categories/reorder', { ids });
      categories.reload();
      products.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (products.error && !products.data) return <ErrorBox>{products.error}</ErrorBox>;
  if (!products.data || !categories.data) return <Spinner />;
  const catIdx = categories.data.findIndex((c) => String(c.id) === String(cat));
  const selectedCat = categories.data[catIdx];

  return (
    <>
      <PageHeader title="Cardápio e produtos" subtitle={`${products.data.filter((p) => p.active).length} produtos ativos em ${categories.data.length} categorias`}>
        <Button variant="secondary" icon={FolderPlus} onClick={() => setCatModal({ name: '' })}>Categoria</Button>
        <Button icon={Plus} onClick={() => setEditing(blank(Number(cat) || categories.data[0]?.id))}>Novo produto</Button>
      </PageHeader>

      {/* celular e tablet: categorias em fila de chips que rola de lado */}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden">
        <button onClick={() => setCat('')} className={cx(CHIP, !cat ? CHIP_ON : CHIP_OFF)}>Todas <span className="text-xs opacity-70">{products.data.length}</span></button>
        {categories.data.map((c) => (
          <button key={c.id} onClick={() => setCat(String(c.id))} className={cx(CHIP, String(cat) === String(c.id) ? CHIP_ON : CHIP_OFF, !c.active && 'line-through opacity-60')}>
            {c.name} <span className="text-xs opacity-70">{c.products}</span>
          </button>
        ))}
      </div>
      {catIdx >= 0 && (
        <div className="mb-3 flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-sm ring-1 ring-stone-200/70 lg:hidden">
          <span className="min-w-0 flex-1 truncate text-xs uppercase tracking-wide text-stone-500" title="Seção no cardápio">{selectedCat.section || 'Sem seção'}{!selectedCat.active && ' · oculta'}</span>
          <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => moveCat(catIdx, -1)} disabled={catIdx === 0} aria-label="Mover categoria para antes" title="Mover para antes" />
          <Button size="sm" variant="ghost" icon={ArrowRight} onClick={() => moveCat(catIdx, 1)} disabled={catIdx === categories.data.length - 1} aria-label="Mover categoria para depois" title="Mover para depois" />
          <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setCatModal(selectedCat)}>Categoria</Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="hidden h-fit p-2 lg:block">
          <button onClick={() => setCat('')} className={cx('w-full rounded-lg px-3 py-2 text-left text-sm font-medium cursor-pointer', !cat ? 'bg-brand-50 text-brand-700' : 'hover:bg-stone-50')}>Todas</button>
          {categories.data.map((c, i) => (
            <div key={c.id} className={cx('group flex items-center rounded-lg', String(cat) === String(c.id) ? 'bg-brand-50 text-brand-700' : 'hover:bg-stone-50')}>
              <button onClick={() => setCat(String(c.id))} className={cx('min-w-0 flex-1 px-3 py-2 text-left text-sm cursor-pointer', !c.active && 'text-stone-400 line-through')}>
                {c.name} <span className="text-xs text-stone-400">{c.products}</span>
                {c.section && <span className="block truncate text-[11px] uppercase tracking-wide text-stone-400">{c.section}</span>}
              </button>
              {/* aparecem ao passar o mouse; em tela de toque ficam sempre visíveis */}
              <div className="flex opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                <button onClick={() => moveCat(i, -1)} disabled={i === 0} className="rounded p-1 text-stone-400 hover:text-stone-700 disabled:opacity-30 cursor-pointer" aria-label="Subir"><ArrowUp className="size-3.5" /></button>
                <button onClick={() => moveCat(i, 1)} disabled={i === categories.data.length - 1} className="rounded p-1 text-stone-400 hover:text-stone-700 disabled:opacity-30 cursor-pointer" aria-label="Descer"><ArrowDown className="size-3.5" /></button>
                <button onClick={() => setCatModal(c)} className="rounded p-1 text-stone-400 hover:text-stone-700 cursor-pointer" aria-label="Editar"><Pencil className="size-3.5" /></button>
              </div>
            </div>
          ))}
        </Card>

        <div className="min-w-0">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto" className="pl-9" />
          </div>
          <Card className="divide-y divide-stone-100">
            {list.map((p) => (
              <div key={p.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-2 p-3', !p.active && 'opacity-50')}>
                <button type="button" onClick={() => setEditing(p)} className="size-14 shrink-0 overflow-hidden rounded-xl bg-brand-50 cursor-pointer" aria-label={`Editar ${p.name}`}>{p.image && <img src={p.image} alt="" className="size-full object-cover" loading="lazy" />}</button>
                <div className="min-w-0 flex-1 basis-40 cursor-pointer" onClick={() => setEditing(p)}>
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    <span className="min-w-0 break-words">{p.name}</span>
                    {p.featured ? <Star className="size-3.5 fill-gold text-gold" /> : null}
                    {!p.online && <Badge className="bg-stone-100 text-stone-600 ring-stone-200">só no balcão</Badge>}
                    {p.lead_time_hours > 0 && <Badge className="bg-brand-50 text-brand-700 ring-brand-100">encomenda {p.lead_time_hours}h</Badge>}
                    {p.price_on_request ? <Badge className="bg-amber-50 text-amber-800 ring-amber-200">preço a consultar</Badge> : null}
                    {!p.active && <Badge className="bg-stone-100 text-stone-600 ring-stone-200">arquivado</Badge>}
                  </p>
                  <p className="text-xs text-stone-500">{p.category_name}{p.option_groups?.length > 0 && ` · ${p.option_groups.length} grupo${p.option_groups.length > 1 ? 's' : ''} de opções`}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
                    {p.price_on_request ? <span className="text-stone-500">Preço a consultar</span> : p.variants.map((v) => (
                      <span key={v.id}>
                        {v.name && <span className="text-stone-500">{v.name}: </span>}<b className="whitespace-nowrap">{brl(v.price_cents)}</b>
                        <span className="ml-1 font-mono text-[11px] text-stone-400" title="Código para o iFood e a 99Food (Código PDV)">V{v.id}</span>
                        {v.cost_cents > 0 && <span className={cx('ml-1 whitespace-nowrap text-xs', v.margin_pct < 0 ? 'font-medium text-red-600' : v.margin_pct < 60 ? 'text-amber-600' : 'text-emerald-600')}>margem {pct(v.margin_pct)}</span>}
                      </span>
                    ))}
                  </p>
                </div>
                {/* no celular as ações ficam numa linha embaixo do produto */}
                <div className="flex w-full items-center gap-1 sm:w-auto sm:gap-2">
                  <Toggle checked={!!p.available} onChange={() => quick(p, 'available')} label={p.available ? 'Disponível' : 'Esgotado'} />
                  <div className="flex-1 sm:hidden" />
                  <button title="Aparece no cardápio online" aria-label="Aparece no cardápio online" aria-pressed={!!p.online} onClick={() => quick(p, 'online')} className={cx(ICON_BTN, p.online ? 'text-sky-600' : 'text-stone-300')}><Globe className="size-4" /></button>
                  <button title="Destaque (mais vendidos)" aria-label="Destaque (mais vendidos)" aria-pressed={!!p.featured} onClick={() => quick(p, 'featured')} className={cx(ICON_BTN, p.featured ? 'text-gold' : 'text-stone-300')}><Star className="size-4" /></button>
                  <button title="Ficha técnica (custo)" aria-label="Ficha técnica (custo)" onClick={() => setRecipe(p)} className={cx(ICON_BTN, 'text-stone-500')}><FlaskConical className="size-4" /></button>
                  <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(p)} aria-label="Editar"><span className="max-[400px]:hidden">Editar</span></Button>
                </div>
              </div>
            ))}
            {!list.length && <p className="p-8 text-center text-sm text-stone-400">Nenhum produto encontrado.</p>}
          </Card>
        </div>
      </div>

      {editing && <ProductModal product={editing} categories={categories.data} all={products.data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); products.reload(); categories.reload(); toast('Produto salvo'); }} />}
      {recipe && <RecipeModal product={recipe} onClose={() => { setRecipe(null); products.reload(); }} />}
      {catModal && <CategoryModal cat={catModal} sections={[...new Set(categories.data.map((c) => c.section).filter(Boolean))]} onClose={() => setCatModal(null)} onSaved={() => { setCatModal(null); categories.reload(); }} />}
    </>
  );
}

function CategoryModal({ cat, sections, onClose, onSaved }) {
  const { settings } = useSettings();
  const [name, setName] = useState(cat.name);
  const [section, setSection] = useState(cat.section || '');
  const [active, setActive] = useState(cat.active ?? 1);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim()) return setErr('Dê um nome para a categoria.');
    setErr('');
    setSaving(true);
    try {
      if (cat.id) await api.put(`/categories/${cat.id}`, { name: name.trim(), section, active });
      else await api.post('/categories', { name: name.trim(), section });
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };
  const del = async () => {
    try {
      await api.del(`/categories/${cat.id}`);
      onSaved();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <Modal open onClose={onClose} error={err} size="sm" title={cat.id ? 'Editar categoria' : 'Nova categoria'} footer={
      <>
        {cat.id && <ConfirmButton className="mr-auto" onConfirm={del} confirmLabel="Excluir mesmo?" />}
        <Button loading={saving} onClick={save}>Salvar</Button>
      </>
    }>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus enterKeyHint="done" /></Field>
        <Field label="Seção no cardápio" hint={segmentCopy(settings?.store).sectionHint}>
          <Input value={section} onChange={(e) => setSection(e.target.value)} list="menu-sections" />
          <datalist id="menu-sections">{sections.map((x) => <option key={x} value={x} />)}</datalist>
        </Field>
        {cat.id && <Toggle checked={!!active} onChange={(v) => setActive(v ? 1 : 0)} label="Categoria visível" />}
      </form>
    </Modal>
  );
}

function ProductModal({ product, categories, all, onClose, onSaved }) {
  const { settings } = useSettings();
  const [p, setP] = useState(() => ({ ...product, variants: product.variants.map((v) => ({ ...v })), option_groups: JSON.parse(JSON.stringify(product.option_groups || [])) }));
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (patch) => setP((x) => ({ ...x, ...patch }));
  const setVariant = (i, patch) => set({ variants: p.variants.map((v, k) => (k === i ? { ...v, ...patch } : v)) });
  const setGroup = (i, patch) => set({ option_groups: p.option_groups.map((g, k) => (k === i ? { ...g, ...patch } : g)) });

  // confere antes de enviar: o servidor descarta grupos sem nome ou sem opções sem avisar
  const problem = () => {
    if (!p.name.trim()) return 'Dê um nome para o produto.';
    const names = new Set();
    for (const g of p.option_groups) {
      const filled = g.options.filter((o) => o.name.trim());
      if (!g.name.trim()) return filled.length ? 'Dê um nome para cada grupo de adicionais (ex.: Ponto da carne, Adicionais).' : null;
      const key = g.name.trim().toLowerCase();
      if (names.has(key)) return `Há dois grupos chamados “${g.name.trim()}”. Use nomes diferentes.`;
      names.add(key);
      if (!filled.length) return `O grupo “${g.name.trim()}” não tem nenhuma opção.`;
      if (new Set(filled.map((o) => o.name.trim().toLowerCase())).size < filled.length) return `O grupo “${g.name.trim()}” tem opções repetidas.`;
      if ((Number(g.max) || 0) < 1) return `No grupo “${g.name.trim()}”, o máximo precisa ser pelo menos 1.`;
      if ((Number(g.min) || 0) > Number(g.max)) return `No grupo “${g.name.trim()}”, o mínimo é maior que o máximo.`;
      if (!g.repeat && (Number(g.min) || 0) > filled.length) return `No grupo “${g.name.trim()}”, o mínimo é maior que o número de opções.`;
    }
    return null;
  };
  const save = async () => {
    const why = problem();
    if (why) return setErr(why);
    setErr('');
    setSaving(true);
    try {
      if (p.id) await api.put(`/products/${p.id}`, p);
      else await api.post('/products', p);
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    try {
      await api.del(`/products/${p.id}`);
      onSaved();
    } catch (e) {
      setErr(e.message);
      throw e;
    }
  };
  const copyFrom = (all || []).filter((x) => x.id !== p.id && x.active && x.option_groups?.length);
  const templates = GROUP_TEMPLATES[settings?.store?.segment] || [];
  const moveGroup = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= p.option_groups.length) return;
    const gs = [...p.option_groups];
    [gs[i], gs[j]] = [gs[j], gs[i]];
    set({ option_groups: gs });
  };
  const onFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      set({ image: await uploadImage(f) });
    } catch (e2) {
      setErr(e2.message || 'Não foi possível enviar a imagem');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal open onClose={onClose} error={err} size="xl" title={p.id ? 'Editar produto' : 'Novo produto'} footer={
      <>
        {p.id && <ConfirmButton className="mr-auto" onConfirm={remove} title="Produto que já teve vendas é arquivado (some do cardápio, mas fica nos relatórios)" />}
        <Button variant="secondary" className="max-sm:hidden" onClick={onClose}>Cancelar</Button>
        <Button loading={saving} onClick={save}>Salvar</Button>
      </>
    }>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
        {/* celular: foto pequena ao lado das chaves; computador: foto grande em cima */}
        <div className="flex items-start gap-4 md:block">
          <div className="w-28 shrink-0 md:w-auto">
          <label className="relative block aspect-square cursor-pointer overflow-hidden rounded-2xl bg-brand-50 ring-1 ring-brand-100">
            {p.image ? <img src={p.image} alt="" className="size-full object-cover" /> : <span className="flex size-full flex-col items-center justify-center text-center text-xs text-brand-500 md:text-sm"><ImagePlus className="mb-1 size-7 md:size-8" /> Adicionar foto</span>}
            {uploading && <span className="absolute inset-0 grid place-items-center bg-white/70 text-sm">Enviando…</span>}
            <input type="file" accept="image/*" className="hidden" onChange={onFile} />
          </label>
          {p.image && <button type="button" className="mt-1 py-1.5 text-xs text-stone-500 hover:text-red-600 cursor-pointer" onClick={() => set({ image: '' })}>Remover foto</button>}
          </div>
          <div className="min-w-0 space-y-2.5 md:mt-4">
            <Toggle checked={!!p.available} onChange={(v) => set({ available: v ? 1 : 0 })} label="Disponível hoje" />
            <Toggle checked={!!p.online} onChange={(v) => set({ online: v ? 1 : 0 })} label="No cardápio online" />
            <Toggle checked={!!p.featured} onChange={(v) => set({ featured: v ? 1 : 0 })} label="Destaque" />
            <Toggle checked={!!p.price_on_request} onChange={(v) => set({ price_on_request: v ? 1 : 0 })} label="Preço a consultar" />
            <Toggle checked={!!p.active} onChange={(v) => set({ active: v ? 1 : 0 })} label="Ativo" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome"><Input value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Categoria">
              <Select value={p.category_id} onChange={(e) => set({ category_id: Number(e.target.value) })}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Descrição"><Textarea value={p.description} onChange={(e) => set({ description: e.target.value })} rows={3} /></Field>

          <div>
            <p className="mb-2 text-sm font-medium text-stone-700">Tamanhos e preços</p>
            {p.price_on_request ? <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">Preço a consultar: no cardápio aparece um botão para o cliente perguntar o valor no WhatsApp, e o produto não entra na sacola nem no PDV. Coloque o preço e desligue a opção para vender.</p> : null}
            <div className="space-y-2">
              {p.variants.map((v, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input className="min-w-0 flex-1" placeholder={p.variants.length > 1 ? 'Ex.: Médio, 1 kg' : 'Tamanho (opcional)'} value={v.name || ''} onChange={(e) => setVariant(i, { name: e.target.value })} aria-label="Tamanho" />
                  <MoneyInput className="w-28 shrink-0 sm:w-40" value={v.price_cents} onChange={(val) => setVariant(i, { price_cents: val })} aria-label="Preço" />
                  {p.variants.length > 1 && <button type="button" className={cx(ICON_BTN, 'text-stone-400 hover:text-red-600')} onClick={() => set({ variants: p.variants.filter((_, k) => k !== i) })} aria-label="Remover tamanho"><Trash2 className="size-4" /></button>}
                </div>
              ))}
            </div>
            <Button variant="ghost" size="sm" icon={Plus} className="mt-1" onClick={() => set({ variants: [...p.variants, { name: '', price_cents: 0 }] })}>Adicionar tamanho</Button>
          </div>

          <div>
            <p className="mb-1 text-sm font-medium text-stone-700">Adicionais e escolhas</p>
            <p className="mb-2 text-xs text-stone-500">{segmentCopy(settings?.store).groupsHint}</p>
            {p.option_groups.map((g, i) => (
              <div key={i} className="mb-3 rounded-xl p-3 ring-1 ring-stone-200">
                <div className="flex items-center gap-1">
                  <Input className="min-w-0 flex-1" placeholder="Nome do grupo (ex.: Ponto da carne)" value={g.name} onChange={(e) => setGroup(i, { name: e.target.value })} aria-label="Nome do grupo" />
                  <button type="button" className={cx(ICON_BTN, 'text-stone-400 disabled:opacity-30')} disabled={i === 0} onClick={() => moveGroup(i, -1)} aria-label="Subir grupo" title="Subir (ordem no cardápio)"><ArrowUp className="size-4" /></button>
                  <button type="button" className={cx(ICON_BTN, 'text-stone-400 disabled:opacity-30')} disabled={i === p.option_groups.length - 1} onClick={() => moveGroup(i, 1)} aria-label="Descer grupo" title="Descer (ordem no cardápio)"><ArrowDown className="size-4" /></button>
                  <button type="button" className={cx(ICON_BTN, 'text-stone-400 hover:text-red-600')} onClick={() => set({ option_groups: p.option_groups.filter((_, k) => k !== i) })} aria-label="Remover grupo"><Trash2 className="size-4" /></button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <label className="flex items-center gap-1.5 text-xs text-stone-600">mín <Input type="number" min="0" inputMode="numeric" className="w-16" value={g.min} onChange={(e) => setGroup(i, { min: Number(e.target.value) })} /></label>
                  <label className="flex items-center gap-1.5 text-xs text-stone-600">máx <Input type="number" min="1" inputMode="numeric" className="w-16" value={g.max} onChange={(e) => setGroup(i, { max: Number(e.target.value) })} /></label>
                  <label className="flex min-h-9 items-center gap-1.5 text-xs text-stone-600" title="O cliente pode escolher a mesma opção mais de uma vez (2x bacon, 4 lanches no combo)"><input type="checkbox" className="size-4 accent-brand-600" checked={!!g.repeat} onChange={(e) => setGroup(i, { repeat: e.target.checked })} /> pode repetir</label>
                  <span className="text-xs text-stone-400">{groupRule(g)}</span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {g.options.map((o, k) => (
                    <div key={k} className="flex items-center gap-2">
                      <Input className="min-w-0 flex-1" placeholder="Opção" value={o.name} onChange={(e) => setGroup(i, { options: g.options.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)) })} aria-label="Opção" />
                      <MoneyInput className="w-24 shrink-0 sm:w-36" value={o.price_cents} onChange={(val) => setGroup(i, { options: g.options.map((x, j) => (j === k ? { ...x, price_cents: val } : x)) })} aria-label="Preço da opção" />
                      <button type="button" className={cx(ICON_BTN, 'text-stone-400 hover:text-red-600')} onClick={() => setGroup(i, { options: g.options.filter((_, j) => j !== k) })} aria-label="Remover opção"><Trash2 className="size-4" /></button>
                    </div>
                  ))}
                  <Button variant="ghost" size="sm" icon={Plus} onClick={() => setGroup(i, { options: [...g.options, { name: '', price_cents: 0 }] })}>Opção</Button>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" icon={Plus} onClick={() => set({ option_groups: [...p.option_groups, { name: '', min: 0, max: 1, options: [{ name: '', price_cents: 0 }] }] })}>Grupo de adicionais</Button>
              {templates.filter((t) => !p.option_groups.some((g) => g.name.trim().toLowerCase() === t.name.toLowerCase())).map((t) => (
                <Button key={t.name} variant="ghost" size="sm" icon={Plus} onClick={() => set({ option_groups: [...p.option_groups, JSON.parse(JSON.stringify(t))] })}>{t.name}</Button>
              ))}
            </div>
            {copyFrom.length > 0 && (
              <Select className="mt-2" value="" onChange={(e) => {
                const src = copyFrom.find((x) => x.id === Number(e.target.value));
                if (!src) return;
                const have = new Set(p.option_groups.map((g) => g.name.trim().toLowerCase()));
                set({ option_groups: [...p.option_groups, ...JSON.parse(JSON.stringify(src.option_groups)).filter((g) => !have.has(g.name.trim().toLowerCase()))] });
              }} aria-label="Copiar grupos de outro produto">
                <option value="">Copiar grupos de outro produto…</option>
                {copyFrom.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.option_groups.map((g) => g.name).join(', ')})</option>)}
              </Select>
            )}
          </div>

          <Field label="Só por encomenda com antecedência de (horas)" hint={segmentCopy(settings?.store).leadHint}>
            <Input type="number" min="0" className="w-32" value={p.lead_time_hours} onChange={(e) => set({ lead_time_hours: Number(e.target.value) })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
