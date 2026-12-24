// Guarda o convite de instalação do Chrome/Android assim que a página abre
// (o evento chega antes do painel terminar de carregar).
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__lacosInstall = e;
    window.dispatchEvent(new Event('lacos:installable'));
  });
  window.addEventListener('appinstalled', () => {
    window.__lacosInstall = null;
    window.dispatchEvent(new Event('lacos:installable'));
  });
}
