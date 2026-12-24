// Page choreography shared by every page: sections arrive as they are read, the selected segment
// slides, and the chapter bar follows the reader. Without scripts everything is simply in place.
import {moving} from './motion.mjs';

// Lists arrive item by item. Everything else arrives whole.
const PARTS = '.methods-grid, .evolution, .principles, .validation-grid, .minute ol, .analysis-stats, .notes-glance, .built-list, .bridge-list, .career-timeline, .workflow-timeline, .cost-rules, .research-facts';

function arrive(el) {
  el.classList.remove('waiting');
  const parts = el.matches(PARTS) ? [...el.children] : [el];
  parts.forEach((part, i) => part.animate(
    [{opacity: 0, transform: 'translateY(18px)'}, {opacity: 1, transform: 'none'}],
    {duration: 620, delay: Math.min(i, 8) * 75, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards'}));
}

if (moving() && window.IntersectionObserver) {
  const reveal = new IntersectionObserver(entries => {
    for (const {isIntersecting, target, boundingClientRect} of entries) {
      if (!isIntersecting) continue;
      reveal.unobserve(target);
      // Reached from below, it has already been passed. Show it without ceremony.
      if (boundingClientRect.top < 0) target.classList.remove('waiting');
      else arrive(target);
    }
  }, {rootMargin: '0px 0px -12% 0px'});
  for (const el of document.querySelectorAll('[data-reveal]')) {
    // What is already on the first screen stays still.
    if (el.getClientRects().length && el.getBoundingClientRect().top < innerHeight * .94) continue;
    el.classList.add('waiting');
    reveal.observe(el);
  }
  addEventListener('beforeprint', () => document.querySelectorAll('.waiting').forEach(el => el.classList.remove('waiting')));
}

// The highlight behind the chosen option moves to the next one instead of jumping.
export function slide(group, chosen) {
  let shown = false;
  const place = () => {
    const on = group.querySelector(chosen);
    if (!on?.offsetWidth) { shown = false; group.classList.remove('slides'); return; }
    for (const [key, value] of Object.entries({x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight}))
      group.style.setProperty(`--thumb-${key}`, `${value}px`);
    if (!shown) { shown = true; group.classList.add('slides'); }
  };
  new MutationObserver(place).observe(group, {subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current']});
  new ResizeObserver(place).observe(group);
  place();
}
for (const group of document.querySelectorAll('.view-switch')) slide(group, '[aria-pressed=true]');

const contents = document.querySelector('.notes-contents');
if (contents) {
  const links = [...contents.querySelectorAll('a')], chapters = links.map(a => document.getElementById(a.hash.slice(1)));
  let current, queued = false;
  const follow = () => {
    queued = false;
    const line = contents.getBoundingClientRect().bottom + innerHeight * .22;
    const passed = chapters.findLastIndex(el => el.getBoundingClientRect().top < line);
    const first = chapters[0].getBoundingClientRect().top, last = chapters.at(-1).getBoundingClientRect().bottom;
    contents.style.setProperty('--read', Math.max(0, Math.min(1, (line - first) / (last - first))).toFixed(4));
    if (passed === current) return;
    links[current]?.removeAttribute('aria-current');
    links[passed]?.setAttribute('aria-current', 'location');
    current = passed;
    const on = links[passed];
    if (on) contents.scrollTo({left: on.offsetLeft - (contents.clientWidth - on.offsetWidth) / 2, behavior: moving() ? 'smooth' : 'instant'});
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(follow); } };
  addEventListener('scroll', queue, {passive: true});
  addEventListener('resize', queue);
  current = -1;
  follow();
  slide(contents, '[aria-current]');
}
