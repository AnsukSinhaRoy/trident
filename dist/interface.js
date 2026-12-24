import {icon, installMenus} from './menus.mjs';
import './page-motion.mjs';

/* Shared navigation and progressively enhanced menus. */
const masthead = document.querySelector('.masthead');
if (masthead) {
  // Leave links, history and scroll restoration to the browser.
  const stopProgress = () => masthead.classList.remove('is-navigating');
  window.navigation?.addEventListener('navigate', event => {
    if (event.destination.sameDocument || new URL(event.destination.url).origin !== location.origin) return;
    masthead.classList.add('is-navigating');
    event.signal.addEventListener('abort', stopProgress, { once: true });
  });
  addEventListener('pageshow', () => {
    stopProgress();
    requestAnimationFrame(() => document.documentElement.classList.add('page-ready'));
  });

  const setHeaderSize = () => document.documentElement.style.setProperty('--header-height', `${masthead.offsetHeight}px`);
  setHeaderSize();
  new ResizeObserver(setHeaderSize).observe(masthead);
  const agents = document.querySelector('#agents');
  const agentsLink = masthead.querySelector('.nav-agents');
  const home = masthead.querySelector('.nav-home');
  if (agents && agentsLink && home) {
    let pending = false;
    const update = () => {
      pending = false;
      const rect = agents.getBoundingClientRect();
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8;
      const active = rect.bottom > masthead.offsetHeight &&
        (rect.top < innerHeight * .35 || (atEnd && rect.top < innerHeight * .75));
      if (active) { agentsLink.setAttribute('aria-current','location'); home.removeAttribute('aria-current'); }
      else { agentsLink.removeAttribute('aria-current'); home.setAttribute('aria-current','page'); }
    };
    const queue = () => { if (!pending) { pending = true; requestAnimationFrame(() => update()); } };
    addEventListener('scroll',queue,{passive:true}); addEventListener('resize',queue); addEventListener('hashchange',queue); addEventListener('pageshow',queue); update();
    new ResizeObserver(queue).observe(agents);
  }
}


installMenus();
for (const control of document.querySelectorAll('[data-icon]')) {
  control.insertAdjacentHTML('afterbegin', icon(control.dataset.icon));
}

// A single deterministic action. The artwork also responds to a direct click.
document.querySelector('.engine-label')?.addEventListener('click', event => {
  const detail = event.detail ? {clientX:event.clientX, clientY:event.clientY} : {};
  event.currentTarget.closest('.hero').dispatchEvent(new CustomEvent('trident:signal', {detail}));
});

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right ||
        event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
}
