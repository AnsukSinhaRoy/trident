// Runs before first paint, so the hero can fade in instead of flashing.
if (!location.hash && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const root = document.documentElement;
  const showHero = () => root.classList.remove('observatory-intro-pending');
  root.classList.add('observatory-intro-pending');
  addEventListener('load', showHero, { once: true });
  setTimeout(showHero, 1500);
}
