import { useEffect, useState } from 'react';
import { Download, Share, SquarePlus } from 'lucide-react';
import { Modal, cx } from './ui.jsx';

const MANIFESTS = { cardapio: '/manifest.webmanifest', admin: '/admin.webmanifest', entregador: '/entregador.webmanifest' };

/** Troca o manifesto da página: instalado pelo painel, o app abre no painel; pelo app do entregador, nas entregas. */
export function useAppManifest(kind) {
  useEffect(() => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link || !MANIFESTS[kind]) return undefined; // prévia estática: sem manifesto
    const before = link.getAttribute('href');
    link.setAttribute('href', MANIFESTS[kind]);
    return () => link.setAttribute('href', before);
  }, [kind]);
}

const isStandalone = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
};
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Botão "Instalar como app": Android/Chrome abre o convite do sistema; iPhone mostra o passo a passo. */
export function InstallApp({ className, label = 'Instalar como app' }) {
  const [prompt, setPrompt] = useState(() => (typeof window !== 'undefined' ? window.__lacosInstall : null));
  const [iosTip, setIosTip] = useState(false);
  useEffect(() => {
    const on = () => setPrompt(window.__lacosInstall || null);
    window.addEventListener('lacos:installable', on);
    return () => window.removeEventListener('lacos:installable', on);
  }, []);
  if (typeof window === 'undefined' || isStandalone() || (!prompt && !isIos())) return null;

  const click = async () => {
    if (!prompt) return setIosTip(true);
    prompt.prompt();
    await prompt.userChoice.catch(() => null);
    window.__lacosInstall = null;
    setPrompt(null);
    return undefined;
  };
  return (
    <>
      <button type="button" onClick={click} className={cx('flex items-center justify-center gap-2 rounded-xl bg-white/15 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-white/25 cursor-pointer', className)}>
        <Download className="size-4" /> {label}
      </button>
      <Modal open={iosTip} onClose={() => setIosTip(false)} size="sm" title="Instalar no iPhone">
        <ol className="space-y-3 text-sm text-stone-700">
          <li className="flex items-start gap-3"><Share className="mt-0.5 size-5 shrink-0 text-brand-600" /> No Safari, toque em <b>Compartilhar</b> (o quadrado com a seta, na barra de baixo).</li>
          <li className="flex items-start gap-3"><SquarePlus className="mt-0.5 size-5 shrink-0 text-brand-600" /> Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</li>
          <li className="pl-8 text-stone-500">Pronto: o ícone aparece na tela do celular e abre em tela cheia, como um aplicativo.</li>
        </ol>
      </Modal>
    </>
  );
}
