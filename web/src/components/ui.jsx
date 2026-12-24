import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, Loader2, Inbox, Trash2 } from 'lucide-react';
import { STATUS, moneyInput, parseMoney } from '../lib/format.js';

export const cx = (...c) => c.filter(Boolean).join(' ');

const VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
  secondary: 'bg-white text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50',
  ghost: 'text-stone-600 hover:bg-stone-100',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  dark: 'bg-stone-800 text-white hover:bg-stone-900',
};
// no celular o botão pequeno ganha altura para o dedo (36 px)
const SIZES = { sm: 'h-9 px-3 text-sm sm:h-8', md: 'h-10 px-4 text-sm', lg: 'h-12 px-5 text-base' };

export function Button({ variant = 'primary', size = 'md', className, loading, children, icon: Icon, ...props }) {
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer whitespace-nowrap',
        VARIANTS[variant], SIZES[size], className,
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon ? <Icon className="size-4" /> : null}
      {children}
    </button>
  );
}

/**
 * Botão de excluir em dois toques: o 1º pede confirmação (volta sozinho em 4 s), o 2º executa.
 * onConfirm cuida dos próprios erros.
 */
export function ConfirmButton({ onConfirm, children = 'Excluir', confirmLabel = 'Confirmar exclusão', icon = Trash2, className, size, ...props }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const click = async () => {
    if (!armed) return setArmed(true);
    setBusy(true);
    try {
      await onConfirm();
    } catch {
      /* a tela mostra o erro */
    } finally {
      setBusy(false);
      setArmed(false);
    }
  };
  return (
    <Button type="button" size={size} variant={armed ? 'danger' : 'ghost'} className={cx(!armed && 'text-red-600 hover:bg-red-50', className)} icon={icon} loading={busy} onClick={click} {...props}>
      {armed ? confirmLabel : children}
    </Button>
  );
}

export function Field({ label, hint, error, children, className }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

const inputCls = 'w-full rounded-xl border border-stone-200 bg-white px-3 h-10 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:bg-stone-50';

// largura passada em className (ex.: w-28) vale no lugar da largura total
const fieldCls = (className) => (/(^|\s)w-/.test(className || '') ? inputCls.replace('w-full ', '') : inputCls);
export const Input = ({ className, ...props }) => <input className={cx(fieldCls(className), className)} {...props} />;
export const Textarea = ({ className, ...props }) => <textarea className={cx(fieldCls(className), 'h-auto py-2 min-h-20', className)} {...props} />;
export function Select({ className, children, ...props }) {
  return <select className={cx(fieldCls(className), 'pr-8', className)} {...props}>{children}</select>;
}

/** Campo de dinheiro: o valor é sempre em centavos */
export function MoneyInput({ value, onChange, className, ...props }) {
  const [text, setText] = useState(moneyInput(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(moneyInput(value));
  }, [value, focused]);
  return (
    <div className={cx('relative', className)}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-stone-400">R$</span>
      <input
        inputMode="decimal"
        className={cx(inputCls, 'pl-8 pr-2 tabular-nums')}
        value={text}
        onFocus={(e) => { setFocused(true); e.target.select(); }}
        onBlur={() => { setFocused(false); setText(moneyInput(parseMoney(text))); }}
        onChange={(e) => { setText(e.target.value); onChange(parseMoney(e.target.value)); }}
        {...props}
      />
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={cx('inline-flex items-center gap-2 select-none', disabled ? 'opacity-50' : 'cursor-pointer')}>
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        // a área de toque passa um pouco da chave (fica confortável no celular)
        className={cx("relative h-6 w-11 shrink-0 rounded-full transition before:absolute before:-inset-2 before:content-['']", checked ? 'bg-brand-600' : 'bg-stone-300')}
      >
        <span className={cx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
      {label && <span className="text-sm text-stone-700">{label}</span>}
    </label>
  );
}

export function Badge({ className, children }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', className)}>{children}</span>;
}
export const StatusBadge = ({ status }) => <Badge className={STATUS[status]?.color}>{STATUS[status]?.label || status}</Badge>;

export function Card({ className, children, ...props }) {
  return <div className={cx('rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/70', className)} {...props}>{children}</div>;
}

/** Número de destaque. Compacto no celular (cabe 2 por linha), ícone no canto. */
export function Stat({ label, value, sub, icon: Icon, tone = 'brand' }) {
  const tones = { brand: 'bg-brand-50 text-brand-600', green: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600', blue: 'bg-sky-50 text-sky-600', red: 'bg-red-50 text-red-600' };
  return (
    <Card className="relative h-full min-w-0 p-3 sm:p-4">
      {Icon && <span className={cx('absolute right-3 top-3 rounded-lg p-1.5 sm:right-4 sm:top-4 sm:rounded-xl sm:p-2', tones[tone])}><Icon className="size-4 sm:size-5" /></span>}
      <p className={cx('text-[11px] font-medium uppercase tracking-wide text-stone-500 sm:text-xs', Icon && 'pr-9 sm:pr-12')}>{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-stone-900 sm:text-2xl">{value}</p>
      {sub && <div className="mt-0.5 text-xs text-stone-500">{sub}</div>}
    </Card>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {/* max-w-full: abas largas rolam de lado em vez de empurrar a página */}
      {children && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Spinner({ className }) {
  return (
    <div className={cx('flex items-center justify-center py-16 text-brand-600', className)}>
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <span className="mb-3 rounded-2xl bg-brand-50 p-3 text-brand-500"><Icon className="size-6" /></span>
      <p className="font-medium text-stone-800">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-stone-500">{children}</div>}
    </div>
  );
}

export function ErrorBox({ children }) {
  if (!children) return null;
  return <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{children}</div>;
}

// modais abertos, do mais antigo ao de cima: o fundo só volta a rolar quando fecha o último
// e o Esc fecha só o de cima (ex.: pedido aberto por cima da ficha do cliente)
const modalStack = [];

/** Área visível de verdade da tela: no celular encolhe quando o teclado abre */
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

/**
 * Janela por cima da tela. No celular abre como folha de baixo para cima,
 * ocupa só a área visível (o rodapé com os botões fica acima do teclado) e o conteúdo rola por dentro.
 */
export function Modal({ open, onClose, title, children, footer, error, size = 'md' }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const me = {};
    modalStack.push(me);
    const onKey = (e) => e.key === 'Escape' && modalStack[modalStack.length - 1] === me && closeRef.current?.();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      modalStack.splice(modalStack.indexOf(me), 1);
      if (!modalStack.length) document.body.style.overflow = '';
    };
  }, [open]);
  const area = useVisibleArea(open);
  if (!open) return null;
  const widths = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
      style={area ? { top: area.top, height: area.height, bottom: 'auto' } : undefined}
      onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} className={cx('flex max-h-[94%] w-full min-w-0 flex-col rounded-t-3xl bg-white shadow-xl sm:max-h-full sm:rounded-3xl', widths[size])}>
        {/* alça de folha (só no celular) */}
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-stone-200 sm:hidden" />
        <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 pb-3 pt-2 sm:py-4">
          <h2 className="min-w-0 text-lg font-semibold text-stone-900">{title}</h2>
          <button onClick={onClose} className="-mr-1.5 shrink-0 rounded-full p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer" aria-label="Fechar"><X className="size-5" /></button>
        </div>
        <div className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4', !footer && !error && 'pb-[max(1rem,env(safe-area-inset-bottom))]')}>{children}</div>
        {/* erro sempre à vista, logo acima dos botões (não fica perdido no fim de um formulário longo) */}
        {error && <div role="alert" className="border-t border-red-100 bg-red-50 px-5 py-2.5 text-sm text-red-700">{error}</div>}
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-stone-100 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cx('no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-xl bg-stone-100 p-1', className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          className={cx('shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition cursor-pointer sm:py-1.5', value === t.value ? 'bg-white text-brand-700 shadow-sm' : 'text-stone-600 hover:text-stone-900')}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 rounded-full bg-brand-100 px-1.5 text-xs text-brand-700">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// Tabela que vira lista de cartões no celular (< 640 px): cada linha é um cartão,
// a 1ª coluna é o título, as outras aparecem com o nome da coluna em cima do valor
// e a coluna sem título (ações) fica no canto do cartão.
// Para as ações irem para baixo do cartão (vários botões), use className={ACTIONS_ROW} na célula.
const CARDS = [
  'max-sm:block max-sm:[&_tbody]:block max-sm:[&_thead]:hidden',
  'max-sm:[&_tbody_tr]:relative max-sm:[&_tbody_tr]:grid max-sm:[&_tbody_tr]:gap-x-4 max-sm:[&_tbody_tr]:gap-y-2 max-sm:[&_tbody_tr]:px-4 max-sm:[&_tbody_tr]:py-3',
  'max-sm:[&_td]:min-w-0 max-sm:[&_td]:p-0 max-sm:[&_td]:text-left max-sm:[&_td]:break-words max-sm:[&_td:empty]:hidden',
  'max-sm:[&_td:first-child]:col-span-full max-sm:[&_td:first-child]:pr-12',
  'max-sm:[&_td[data-label]]:before:mb-0.5 max-sm:[&_td[data-label]]:before:block max-sm:[&_td[data-label]]:before:text-[11px] max-sm:[&_td[data-label]]:before:font-medium max-sm:[&_td[data-label]]:before:uppercase max-sm:[&_td[data-label]]:before:tracking-wide max-sm:[&_td[data-label]]:before:text-stone-500 max-sm:[&_td[data-label]]:before:content-[attr(data-label)]',
  'max-sm:[&_td:not([data-label]):not(:first-child)]:absolute max-sm:[&_td:not([data-label]):not(:first-child)]:right-2 max-sm:[&_td:not([data-label]):not(:first-child)]:top-2',
].join(' ');
const COLS = { 1: 'max-sm:[&_tbody_tr]:grid-cols-1', 2: 'max-sm:[&_tbody_tr]:grid-cols-2', 3: 'max-sm:[&_tbody_tr]:grid-cols-3' };
/** Célula de ações que, no celular, ocupa a linha de baixo do cartão (em vez do canto) */
export const ACTIONS_ROW = 'max-sm:!static max-sm:col-span-full';

/** Copia o título de cada coluna para as células (data-label), usado nos cartões do celular */
function useColumnLabels(ref, on) {
  useLayoutEffect(() => {
    const table = ref.current;
    if (!on || !table) return undefined;
    const label = () => {
      const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      for (const tr of table.querySelectorAll('tbody tr')) {
        let col = 0;
        for (const td of tr.children) {
          const l = col > 0 ? heads[col] : '';
          if (l && td.getAttribute('data-label') !== l) td.setAttribute('data-label', l);
          else if (!l && td.hasAttribute('data-label')) td.removeAttribute('data-label');
          col += td.colSpan || 1;
        }
      }
    };
    label();
    const mo = new MutationObserver(label);
    mo.observe(table, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [ref, on]);
}

/**
 * Tabela. cards: no celular vira lista de cartões (2 ou 3 colunas de dados por cartão);
 * sem cards, a tabela rola de lado dentro do próprio quadro.
 */
export function Table({ children, className, cards }) {
  const ref = useRef(null);
  useColumnLabels(ref, !!cards);
  return (
    <div className={cx('overflow-x-auto', className)}>
      <table ref={ref} className={cx('w-full text-left text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2 [&_th]:text-xs [&_th]:font-medium [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-stone-500 [&_tbody_tr]:border-t [&_tbody_tr]:border-stone-100', cards && CARDS, cards && (COLS[cards] || COLS[2]))}>
        {children}
      </table>
    </div>
  );
}

/**
 * Período De/Até com atalhos (presets: [[rótulo, de, até], …]). O atalho em uso fica marcado.
 * No celular as datas ficam lado a lado e os atalhos numa fila que rola de lado.
 */
export function DateRange({ from, to, onChange, presets = [], className }) {
  const set = (f, t) => onChange(f, f && t && f > t ? f : t); // "até" nunca antes de "de"
  return (
    <div className={cx('flex flex-wrap items-end gap-2', className)}>
      <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
        <label className="min-w-0 text-xs text-stone-500">De<Input type="date" className="min-w-0" value={from} onChange={(e) => set(e.target.value, to)} /></label>
        <label className="min-w-0 text-xs text-stone-500">Até<Input type="date" className="min-w-0" value={to} min={from} onChange={(e) => onChange(from && e.target.value && e.target.value < from ? e.target.value : from, e.target.value)} /></label>
      </div>
      {presets.length > 0 && (
        <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto">
          {presets.map(([label, f, t]) => (
            <Button key={label} size="sm" variant={from === f && to === t ? 'secondary' : 'ghost'} className="shrink-0" onClick={() => onChange(f, t)}>{label}</Button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Avisos (toast) ----------

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, tone = 'success') => {
    const id = Math.random();
    setItems((l) => [...l, { id, message, tone }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] lg:top-auto lg:bottom-4 flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div key={t.id} className={cx('pointer-events-auto rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg', t.tone === 'error' ? 'bg-red-600' : 'bg-stone-800')}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
