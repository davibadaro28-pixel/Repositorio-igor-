import { useState } from 'react';
import { Wallet, ArrowDownCircle, ArrowUpCircle, Lock, Unlock, Banknote } from 'lucide-react';
import { api, useApi } from '../lib/api.js';
import { brl, dateTimeBR, timeBR, methodLabel } from '../lib/format.js';
import { Button, Card, Field, Input, Modal, MoneyInput, PageHeader, Spinner, Stat, Table, Textarea, useToast, ErrorBox, Empty, cx } from '../components/ui.jsx';
import { useLive } from './AdminApp.jsx';

function SessionSummary({ s }) {
  const methods = s.methods || [];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Fundo de troco" value={brl(s.opening_cents)} icon={Wallet} />
        <Stat label="Vendas no caixa" value={brl(s.sales_cents)} sub={`${s.orders} pedidos${s.refunds_cents > 0 ? ` · estornos ${brl(s.refunds_cents)}` : ''}`} icon={Banknote} tone="green" />
        <Stat label="Sangrias" value={brl(s.sangrias_cents)} sub={s.suprimentos_cents ? `Suprimentos: ${brl(s.suprimentos_cents)}` : undefined} icon={ArrowUpCircle} tone="red" />
        <Stat label="Dinheiro esperado na gaveta" value={brl(s.expected.dinheiro)} icon={Wallet} tone="amber" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="border-b border-stone-100 px-4 py-3 font-semibold">Recebido por forma de pagamento</h3>
          {!s.by_method.length ? <p className="p-4 text-sm text-stone-500">Nenhum recebimento ainda.</p> : (
            <Table>
              <thead><tr><th>Forma</th><th className="text-right">Qtd</th><th className="text-right">Taxas</th><th className="text-right">Valor</th></tr></thead>
              <tbody>
                {s.by_method.map((m) => (
                  <tr key={m.method}><td>{methodLabel(methods, m.method)}</td><td className="text-right">{m.count}</td><td className="whitespace-nowrap text-right text-stone-500 tabular-nums">{brl(m.fee_cents)}</td><td className="whitespace-nowrap text-right font-medium tabular-nums">{brl(m.amount_cents)}{m.refunds_cents > 0 && <span className="block text-xs font-normal text-red-600">estorno −{brl(m.refunds_cents)}</span>}</td></tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card>
          <h3 className="border-b border-stone-100 px-4 py-3 font-semibold">Sangrias e suprimentos</h3>
          {!s.movements.length ? <p className="p-4 text-sm text-stone-500">Nenhuma movimentação.</p> : (
            <Table>
              <thead><tr><th>Hora</th><th>Tipo</th><th>Motivo</th><th className="text-right">Valor</th></tr></thead>
              <tbody>
                {s.movements.map((m) => (
                  <tr key={m.id}><td className="whitespace-nowrap">{timeBR(m.created_at)}</td><td className="capitalize">{m.type}</td><td>{m.note}<span className="block text-xs text-stone-400">{m.user_name}</span></td><td className={cx('whitespace-nowrap text-right font-medium tabular-nums', m.type === 'sangria' ? 'text-red-600' : 'text-emerald-600')}>{m.type === 'sangria' ? '−' : '+'} {brl(m.amount_cents)}</td></tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Diferença do dinheiro contado no fechamento (negativo = faltou na gaveta) */
const cashDiff = (c) => (c.counted && c.expected ? (c.counted.dinheiro || 0) - (c.expected.dinheiro || 0) : null);
const diffTone = (d) => (d < 0 ? 'text-red-600' : d > 0 ? 'text-amber-600' : 'text-emerald-600');
const diffText = (d) => (d === 0 ? 'sem diferença' : d < 0 ? `faltou ${brl(-d)}` : `sobrou ${brl(d)}`);

export default function Cash() {
  const { tick } = useLive();
  const current = useApi('/cash/current', [tick]);
  const sessions = useApi('/cash/sessions', [tick]);
  const toast = useToast();
  const [opening, setOpening] = useState(10000);
  const [mov, setMov] = useState(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [openBusy, setOpenBusy] = useState(false);

  const open = async () => {
    setOpenBusy(true);
    try {
      await api.post('/cash/open', { opening_cents: opening });
      toast('Caixa aberto');
      current.reload();
      sessions.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setOpenBusy(false);
    }
  };

  if (current.loading && !current.data) return <Spinner />;
  const s = current.data;

  return (
    <>
      <PageHeader title="Caixa" subtitle={s ? `Aberto por ${s.opened_by_name} em ${dateTimeBR(s.opened_at)}` : 'Abertura, sangria, suprimento e fechamento'}>
        {s && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Button variant="secondary" icon={ArrowUpCircle} onClick={() => setMov('sangria')}>Sangria</Button>
            <Button variant="secondary" icon={ArrowDownCircle} onClick={() => setMov('suprimento')}>Suprimento</Button>
            <Button variant="dark" icon={Lock} className="col-span-2" onClick={() => setCloseOpen(true)}>Fechar caixa</Button>
          </div>
        )}
      </PageHeader>

      {s ? <SessionSummary s={s} /> : (
        <Card className="mx-auto max-w-md p-6 text-center">
          <Unlock className="mx-auto size-10 text-brand-500" />
          <h2 className="mt-2 text-lg font-semibold">Caixa fechado</h2>
          <p className="mb-4 text-sm text-stone-500">Informe o valor em dinheiro que está na gaveta para começar o dia.</p>
          <Field label="Fundo de troco"><MoneyInput value={opening} onChange={setOpening} /></Field>
          <Button size="lg" className="mt-4 w-full" loading={openBusy} onClick={open}>Abrir caixa</Button>
        </Card>
      )}

      <h2 className="mb-3 mt-8 font-semibold text-stone-800">Histórico de caixas</h2>
      <Card>
        {!sessions.data?.length ? <Empty title="Nenhum caixa registrado" /> : (
          <>
            {/* celular: lista de toque */}
            <ul className="divide-y divide-stone-100 md:hidden">
              {sessions.data.map((c) => {
                const diff = cashDiff(c);
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => setDetail(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-stone-50 cursor-pointer">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-stone-900">Caixa #{c.id} {!c.closed_at && <span className="ml-1 text-xs font-medium text-emerald-700">aberto</span>}</p>
                        <p className="text-xs text-stone-500">{dateTimeBR(c.opened_at)}{c.closed_at ? ` → ${dateTimeBR(c.closed_at)}` : ''} · {c.opened_by_name}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">{brl(c.sales_cents)}</p>
                        {diff != null && <p className={cx('text-xs font-medium tabular-nums', diffTone(diff))}>{diffText(diff)}</p>}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Table className="hidden md:block">
              <thead><tr><th>#</th><th>Abertura</th><th>Fechamento</th><th>Responsável</th><th className="text-right">Vendas</th><th className="text-right">Diferença (dinheiro)</th></tr></thead>
              <tbody>
                {sessions.data.map((c) => {
                  const diff = cashDiff(c);
                  return (
                    <tr key={c.id} className="cursor-pointer hover:bg-stone-50" onClick={() => setDetail(c.id)}>
                      <td>{c.id}</td>
                      <td>{dateTimeBR(c.opened_at)}</td>
                      <td>{c.closed_at ? dateTimeBR(c.closed_at) : <span className="font-medium text-emerald-700">aberto</span>}</td>
                      <td>{c.opened_by_name}</td>
                      <td className="text-right tabular-nums">{brl(c.sales_cents)}</td>
                      <td className={cx('text-right font-medium tabular-nums', diff == null ? '' : diffTone(diff))}>{diff == null ? '—' : diffText(diff)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </>
        )}
      </Card>

      {mov && s && <MovementModal type={mov} drawer={s.expected.dinheiro} onClose={() => setMov(null)} onDone={() => { toast(mov === 'sangria' ? 'Sangria registrada' : 'Suprimento registrado'); setMov(null); current.reload(); }} />}
      {closeOpen && s && <CloseModal s={s} onClose={() => setCloseOpen(false)} onDone={() => { setCloseOpen(false); current.reload(); sessions.reload(); toast('Caixa fechado'); }} />}
      {detail && <DetailModal id={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

function MovementModal({ type, drawer, onClose, onDone }) {
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [warned, setWarned] = useState(false);
  const sangria = type === 'sangria';
  const save = async () => {
    setErr('');
    if (!(amount > 0)) return setErr('Informe o valor');
    if (sangria && amount > drawer && !warned) {
      setWarned(true);
      return setErr(`Pelo sistema, a gaveta deveria ter só ${brl(drawer)} em dinheiro. Confira o valor e toque em Confirmar de novo para registrar assim mesmo.`);
    }
    setLoading(true);
    try {
      await api.post('/cash/movement', { type, amount_cents: amount, note: note.trim() });
      onDone();
    } catch (e) {
      setErr(e.message);
      setLoading(false);
    }
    return undefined;
  };
  return (
    <Modal open onClose={onClose} size="sm" error={err} title={sangria ? 'Sangria (retirada de dinheiro)' : 'Suprimento (entrada de dinheiro)'} footer={<Button size="lg" className="w-full sm:w-auto" loading={loading} onClick={save}>Confirmar {brl(amount)}</Button>}>
      <div className="space-y-3">
        <Field label="Valor" hint={sangria ? `Dinheiro esperado na gaveta: ${brl(drawer)}` : undefined}><MoneyInput value={amount} onChange={(v) => { setErr(''); setWarned(false); setAmount(v); }} autoFocus /></Field>
        <Field label="Motivo"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={sangria ? 'Ex.: pagamento de fornecedor, depósito' : 'Ex.: troco extra'} maxLength={200} /></Field>
      </div>
    </Modal>
  );
}

function CloseModal({ s, onClose, onDone }) {
  const methods = Object.keys(s.expected);
  // cartão e Pix vêm preenchidos (conferir com os comprovantes); o dinheiro precisa ser contado
  const [counted, setCounted] = useState(() => Object.fromEntries(methods.map((m) => [m, m === 'dinheiro' ? null : s.expected[m]])));
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const cashDiffNow = counted.dinheiro == null ? null : counted.dinheiro - (s.expected.dinheiro || 0);
  const save = async () => {
    setErr('');
    if (counted.dinheiro == null) return setErr('Conte o dinheiro da gaveta e informe o valor (pode ser 0,00).');
    setLoading(true);
    try {
      await api.post('/cash/close', { counted, notes });
      onDone();
    } catch (e) {
      setErr(e.message);
      setLoading(false);
    }
    return undefined;
  };
  return (
    <Modal open onClose={onClose} title="Fechar caixa" error={err} footer={<Button variant="dark" size="lg" className="w-full sm:w-auto" icon={Lock} loading={loading} onClick={save}>Confirmar fechamento</Button>}>
      <p className="mb-3 text-sm text-stone-600">Conte o dinheiro da gaveta e confira os comprovantes de cartão e Pix. Ajuste o que for diferente.</p>
      <div className="divide-y divide-stone-100">
        {methods.map((m) => {
          const value = counted[m];
          const diff = value == null ? null : value - s.expected[m];
          return (
            <div key={m} className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-x-3 gap-y-1 py-2.5 text-sm">
              <span className="font-medium">{methodLabel(s.methods, m)}<span className="block text-xs font-normal text-stone-500">esperado {brl(s.expected[m])}</span></span>
              <MoneyInput value={value ?? 0} placeholder="0,00" onChange={(v) => { setErr(''); setCounted((c) => ({ ...c, [m]: v })); }} aria-label={`${methodLabel(s.methods, m)} contado`} />
              {m === 'dinheiro' && value == null ? (
                <span className="col-span-2 flex flex-wrap items-center gap-2 text-xs text-amber-700">
                  Conte a gaveta e digite o valor.
                  <button type="button" onClick={() => setCounted((c) => ({ ...c, dinheiro: s.expected.dinheiro }))} className="font-medium text-brand-700 underline cursor-pointer">Bateu certinho ({brl(s.expected.dinheiro)})</button>
                </span>
              ) : diff !== 0 && diff != null && (
                <span className={cx('col-span-2 text-xs font-medium', diffTone(diff))}>{diffText(diff)}</span>
              )}
            </div>
          );
        })}
      </div>
      {cashDiffNow != null && (
        <p className={cx('mt-3 flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold', cashDiffNow === 0 ? 'bg-emerald-50 text-emerald-800' : cashDiffNow < 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>
          <span>Dinheiro na gaveta</span><span>{diffText(cashDiffNow)}</span>
        </p>
      )}
      <Field label="Observações" className="mt-4"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={cashDiffNow ? 'Explique a diferença, se souber o motivo' : ''} /></Field>
    </Modal>
  );
}

function DetailModal({ id, onClose }) {
  const { data } = useApi(`/cash/sessions/${id}`);
  return (
    <Modal open onClose={onClose} size="xl" title={`Caixa #${id}`}>
      {!data ? <Spinner /> : (
        <>
          <p className="mb-3 text-sm text-stone-500">{dateTimeBR(data.opened_at)} → {data.closed_at ? dateTimeBR(data.closed_at) : 'aberto'}{data.notes ? ` · ${data.notes}` : ''}</p>
          <SessionSummary s={data} />
          {data.counted && (
            <div className="mt-4 rounded-xl bg-stone-50 p-3 text-sm">
              <p className="mb-1 font-medium">Conferência no fechamento</p>
              {Object.entries(data.counted).map(([m, v]) => (
                <p key={m} className="flex justify-between"><span>{methodLabel(data.methods, m)}</span><span>contado {brl(v)} · esperado {brl(data.expected_saved?.[m] || 0)}</span></p>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
