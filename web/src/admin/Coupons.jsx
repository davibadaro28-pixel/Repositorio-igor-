import { useState } from 'react';
import { Plus, Pencil, TicketPercent, Copy } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { brl, dateBR } from '../lib/format.js';
import { Button, Card, ConfirmButton, Field, Input, Modal, MoneyInput, PageHeader, Select, Spinner, Table, Toggle, cx, useToast, ErrorBox, Empty, Badge } from '../components/ui.jsx';
import { segmentCopy } from '../lib/segment.js';
import { useSettings } from './AdminApp.jsx';

const describe = (c) => (c.type === 'percent' ? `${c.value}% de desconto` : c.type === 'fixed' ? `${brl(c.value)} de desconto` : 'Entrega grátis');

export default function Coupons() {
  const list = useApi('/coupons');
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  // copiar o código (o navegador pode recusar fora de https)
  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      toast('Código copiado');
    } catch {
      toast(`Código: ${code}`);
    }
  };
  return (
    <>
      <PageHeader title="Cupons de desconto" subtitle="Divulgue no Instagram e no WhatsApp; o cliente digita no cardápio">
        <Button icon={Plus} onClick={() => setEdit({ code: '', type: 'percent', value: 10, min_order_cents: 0, active: 1, first_order_only: 0 })}>Novo cupom</Button>
      </PageHeader>
      <Card>
        {list.error && !list.data ? <div className="p-4"><ErrorBox>{list.error}</ErrorBox></div> : !list.data ? <Spinner /> : !list.data.length ? (
          <Empty icon={TicketPercent} title="Nenhum cupom criado">Ex.: <b>PRIMEIRACOMPRA</b> com 10% só no primeiro pedido, ou <b>FRETEGRATIS</b> acima de R$ 80.</Empty>
        ) : (
          <Table cards={2}>
            <thead><tr><th>Código</th><th>Benefício</th><th>Pedido mínimo</th><th>Validade</th><th className="text-right">Usos</th><th /></tr></thead>
            <tbody>
              {list.data.map((c) => (
                <tr key={c.id} className={cx('cursor-pointer hover:bg-stone-50', !c.active && 'opacity-50')} onClick={() => setEdit(c)}>
                  <td>
                    <button className="-my-1 inline-flex items-center gap-1.5 rounded-lg py-1 font-mono font-semibold text-brand-700 cursor-pointer" onClick={(e) => { e.stopPropagation(); copy(c.code); }} title="Copiar código"><Copy className="size-3.5" />{c.code}</button>
                    {c.first_order_only ? <Badge className="ml-2 bg-sky-50 text-sky-700 ring-sky-100">1ª compra</Badge> : null}
                    {!c.active && <span className="ml-2 text-xs text-stone-500">inativo</span>}
                  </td>
                  <td>{describe(c)}</td>
                  <td>{c.min_order_cents ? brl(c.min_order_cents) : '—'}</td>
                  <td>{c.starts_at || c.ends_at ? `${c.starts_at ? dateBR(c.starts_at) : '…'} até ${c.ends_at ? dateBR(c.ends_at) : '…'}` : 'sem prazo'}</td>
                  <td className="text-right">{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ''}</td>
                  <td className="text-right"><Button size="sm" variant="ghost" icon={Pencil} onClick={(e) => { e.stopPropagation(); setEdit(c); }} aria-label={`Editar ${c.code}`} title="Editar" /></td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {edit && <CouponModal coupon={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); list.reload(); }} />}
    </>
  );
}

function CouponModal({ coupon, onClose, onSaved }) {
  const { settings } = useSettings();
  const [f, setF] = useState({ ...coupon, starts_at: coupon.starts_at || '', ends_at: coupon.ends_at || '', max_uses: coupon.max_uses || '' });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const problem = () => {
    if (!f.code.trim()) return 'Escolha um código para o cupom.';
    if (f.type === 'percent' && !(f.value >= 1 && f.value <= 100)) return 'O desconto em % precisa ser de 1 a 100.';
    if (f.type === 'fixed' && !(f.value > 0)) return 'Informe o valor do desconto.';
    if (f.starts_at && f.ends_at && f.ends_at < f.starts_at) return 'A data final é antes da data de início.';
    if (f.max_uses !== '' && f.max_uses != null && !(Number(f.max_uses) >= 1)) return 'Limite de usos inválido (deixe vazio para ilimitado).';
    return null;
  };
  const save = async () => {
    const why = problem();
    if (why) return setErr(why);
    setErr('');
    setSaving(true);
    try {
      if (f.id) await api.put(`/coupons/${f.id}`, f);
      else await api.post('/coupons', f);
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };
  const del = async () => {
    try {
      await api.del(`/coupons/${f.id}`);
      onSaved();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <Modal open onClose={onClose} error={err} title={f.id ? 'Editar cupom' : 'Novo cupom'} footer={
      <>
        {f.id && <ConfirmButton className="mr-auto" onConfirm={del} confirmLabel="Excluir mesmo?" />}
        <Button loading={saving} onClick={save}>Salvar</Button>
      </>
    }>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Código"><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/\s/g, '') })} placeholder={segmentCopy(settings?.store).couponEx} autoCapitalize="characters" autoCorrect="off" spellCheck={false} /></Field>
        <Field label="Tipo">
          <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, value: e.target.value === 'percent' ? 10 : 0 })}>
            <option value="percent">Porcentagem</option>
            <option value="fixed">Valor fixo (R$)</option>
            <option value="frete">Entrega grátis</option>
          </Select>
        </Field>
        {f.type === 'percent' && <Field label="Desconto (%)"><Input type="number" min="1" max="100" inputMode="numeric" value={f.value} onChange={(e) => setF({ ...f, value: Number(e.target.value) })} /></Field>}
        {f.type === 'fixed' && <Field label="Desconto (R$)"><MoneyInput value={f.value} onChange={(v) => setF({ ...f, value: v })} /></Field>}
        <Field label="Pedido mínimo"><MoneyInput value={f.min_order_cents} onChange={(v) => setF({ ...f, min_order_cents: v })} /></Field>
        <Field label="Válido de"><Input type="date" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></Field>
        <Field label="Válido até"><Input type="date" min={f.starts_at || undefined} value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></Field>
        <Field label="Limite de usos" hint="Em branco = ilimitado"><Input type="number" min="1" value={f.max_uses} onChange={(e) => setF({ ...f, max_uses: e.target.value })} /></Field>
        <div className="flex flex-col justify-end gap-2">
          <Toggle checked={!!f.first_order_only} onChange={(v) => setF({ ...f, first_order_only: v ? 1 : 0 })} label="Só na primeira compra" />
          <Toggle checked={!!f.active} onChange={(v) => setF({ ...f, active: v ? 1 : 0 })} label="Ativo" />
        </div>
      </div>
    </Modal>
  );
}
