import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { cx } from './ui.jsx';

// Folha que sobe de baixo no celular (janela no meio da tela no computador), com jeito de app:
// o "voltar" do celular fecha a folha, dá para arrastar para baixo para fechar e o botão de ação
// fica sempre à vista, acima do teclado e da barra de gestos do iPhone.

const desktop = () => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 640px)').matches;
const calm = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** "Voltar" do Android (ou gesto do iPhone) fecha a folha em vez de sair do cardápio */
export function useBackClose(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const id = Math.random().toString(36).slice(2);
    let pushed = false;
    let popped = false;
    // espera um instante: no modo de desenvolvimento o efeito roda duas vezes
    const t = setTimeout(() => {
      try {
        window.history.pushState({ ...(window.history.state || {}), folha: id }, '');
        pushed = true;
      } catch {
        /* navegador sem histórico */
      }
    }, 0);
    const onPop = () => {
      if (!pushed || window.history.state?.folha === id) return;
      popped = true;
      close.current?.();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      clearTimeout(t);
      window.removeEventListener('popstate', onPop);
      // fechou pelo X, pelo fundo ou ao adicionar: tira a entrada que a folha pôs no histórico
      if (pushed && !popped && window.history.state?.folha === id) window.history.back();
    };
  }, [open]);
}

/** Área visível quando o teclado do celular está aberto (null quando fechado) */
function useKeyboardViewport(active) {
  const [box, setBox] = useState(null);
  useEffect(() => {
    const v = typeof window !== 'undefined' && window.visualViewport;
    if (!active || !v) return undefined;
    const update = () => {
      const full = Math.max(window.innerHeight, document.documentElement.clientHeight);
      // zoom com os dedos também diminui a área visível: só conta como teclado sem zoom
      setBox(full - v.height > 120 && Math.abs((v.scale || 1) - 1) < 0.05 ? { top: v.offsetTop, height: v.height } : null);
    };
    update();
    v.addEventListener('resize', update);
    v.addEventListener('scroll', update);
    return () => {
      v.removeEventListener('resize', update);
      v.removeEventListener('scroll', update);
    };
  }, [active]);
  return box;
}

/**
 * Mesma ideia do Modal do painel, feita para o celular do cliente e do entregador.
 * footer: botões fixos embaixo (sempre visíveis); hero: conteúdo colado nas bordas no topo (ex.: foto do produto)
 */
export function Sheet({ open, onClose, title, children, footer, size = 'md', hero, bodyRef, className }) {
  const panel = useRef(null);
  const drag = useRef(null);
  const [dy, setDy] = useState(0);
  const keyboard = useKeyboardViewport(open);
  const close = useRef(onClose);
  close.current = onClose;
  useBackClose(open, onClose);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && close.current?.();
    window.addEventListener('keydown', onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = panel.current;
    if (el && !calm()) {
      el.animate(
        desktop() ? [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }] : [{ transform: 'translateY(100%)' }, { transform: 'none' }],
        { duration: desktop() ? 160 : 260, easing: 'cubic-bezier(.2,.8,.2,1)' },
      );
    }
    el?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = before;
    };
  }, [open]);

  // teclado aberto: mantém à vista o campo em que a pessoa está digitando
  useEffect(() => {
    if (!keyboard) return;
    const el = document.activeElement;
    if (el && panel.current?.contains(el) && el.matches('input, textarea, select')) {
      requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
    }
  }, [keyboard]);

  if (!open) return null;
  const widths = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' };

  // arrastar o topo da folha para baixo fecha (só no celular)
  const start = (e) => {
    if (desktop()) return;
    drag.current = { y: e.touches[0].clientY, dy: 0 };
  };
  const move = (e) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, e.touches[0].clientY - drag.current.y);
    setDy(drag.current.dy);
  };
  const end = () => {
    if (!drag.current) return;
    const far = drag.current.dy > 90;
    drag.current = null;
    setDy(0);
    if (far) onClose?.();
  };

  return (
    <div
      className="fixed inset-x-0 z-50 flex items-end justify-center bg-stone-900/45 sm:items-center sm:p-4 [@media(max-height:480px)]:p-2"
      style={keyboard ? { top: keyboard.top, height: keyboard.height } : { top: 0, bottom: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        className={cx(
          'flex w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl outline-none sm:rounded-3xl',
          keyboard ? 'max-h-full' : 'max-h-[calc(100%-1.5rem)] sm:max-h-[calc(100%-2rem)] [@media(max-height:480px)]:max-h-full',
          widths[size], className,
        )}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : { transition: 'transform .2s' }}
      >
        <div className="relative shrink-0 touch-none border-b border-stone-100 sm:touch-auto" onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}>
          <span aria-hidden="true" className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-stone-200 sm:hidden" />
          <div className="flex items-center justify-between gap-3 py-3 pl-5 pr-3 sm:py-4 [@media(max-height:480px)]:py-1">
            <h2 className="min-w-0 text-lg font-semibold leading-snug text-stone-900">{title}</h2>
            <button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-800 cursor-pointer" aria-label="Fechar"><X className="size-5" /></button>
          </div>
        </div>
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {hero}
          <div className="px-5 py-4">{children}</div>
        </div>
        {footer && (
          <div className={cx('shrink-0 border-t border-stone-100 bg-white px-5 pt-3 [@media(max-height:480px)]:pt-2', keyboard ? 'pb-3' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))] [@media(max-height:480px)]:pb-[max(0.5rem,env(safe-area-inset-bottom))]')}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
