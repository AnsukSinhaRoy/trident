// Decorative animation only. No access to portfolio data or trading calculations.
const banner = document.querySelector('.research-banner');
if (banner) {
  const control = banner.querySelector('.banner-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = !('IntersectionObserver' in window), paused = false;
  function update() {
    const active = !reduced.matches && !paused;
    banner.dataset.motion = active && visible && !document.hidden ? 'running' : 'paused';
    control.hidden = reduced.matches;
    control.querySelector('.motion-text').textContent = paused ? 'Play' : 'Pause';
    control.querySelector('.motion-icon').textContent = paused ? '▷' : 'Ⅱ';
    control.setAttribute('aria-label', paused ? 'Play banner animation' : 'Pause banner animation');
  }
  control.addEventListener('click', () => { paused = !paused; update(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(entries => { visible = entries[0].isIntersecting; update(); }, {threshold: 0.12}).observe(banner);
  document.addEventListener('visibilitychange', update);
  if (reduced.addEventListener) reduced.addEventListener('change', update);
  else reduced.addListener(update);
  update();
}
