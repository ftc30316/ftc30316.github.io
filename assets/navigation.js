(() => {
  const opener = document.querySelector('.menu-toggle');
  const menu = document.getElementById('site-menu');
  if (!opener || !menu || typeof menu.showModal !== 'function') return;

  document.documentElement.classList.add('navigation-ready');
  opener.hidden = false;
  let previousOverflow = '';

  opener.addEventListener('click', () => {
    if (menu.open) return;
    previousOverflow = document.body.style.overflow;
    menu.showModal();
    document.body.style.overflow = 'hidden';
    opener.setAttribute('aria-expanded', 'true');
  });
  menu.querySelector('.menu-close').addEventListener('click', () => menu.close());
  menu.addEventListener('click', event => {
    if (event.target.closest('a')) menu.close();
  });
  menu.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = [...menu.querySelectorAll('button, a[href]')]
      .filter(control => control.getClientRects().length && !control.disabled);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  menu.addEventListener('close', () => {
    document.body.style.overflow = previousOverflow;
    opener.setAttribute('aria-expanded', 'false');
    if (opener.getClientRects().length) opener.focus();
  });
  window.matchMedia('(max-width: 1000px)').addEventListener('change', event => {
    if (!event.matches && menu.open) menu.close();
  });
})();
