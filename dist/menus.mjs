// Keep native selects as the form state and as the fallback for older browsers.
const icons = {
  angle: 'M6 9l6 6 6-6',
  check: 'M4 12l5 5L20 6',
  market: 'M3 20h18M6 15v-5m6 5V4m6 11V7',
  calendar: 'M7 3v4m10-4v4M4 10h16M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 14h2m4 0h2m-8 3h2',
  outcome: 'M3 6h18M6 12h12M9 18h6',
  model: 'M3 8l9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5',
  compare: 'M4 6h15m-4-4 4 4-4 4M20 18H5m4 4-4-4 4-4',
  next: 'M5 12h14m-6-6 6 6-6 6',
  previous: 'M19 12H5m6 6-6-6 6-6',
  reset: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
  close: 'M6 6l12 12M6 18 18 6',
  chart: 'M3 19h18M4 15l6-6 5 4 6-8',
  decline: 'M3 19h18M4 6l6 6 5-4 6 8',
  ledger: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
  play: 'M7 4.5v15l12-7.5z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2'
};

export function icon(key) {
  return `<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
}

function picker(select) {
  const label = select.labels[0];
  const name = select.getAttribute('aria-label') || label.textContent;
  const kind = {'ledger-market':'market','ledger-outcome':'outcome','ledger-date':'calendar'}[select.id] || 'model';
  const trigger = document.createElement('button');
  const list = document.createElement('div');
  const current = document.createElement('span');
  const id = select.id;
  trigger.id = `${id}-trigger`;
  trigger.type = 'button';
  trigger.className = 'menu-trigger';
  trigger.setAttribute('role','combobox');
  trigger.setAttribute('aria-label',name);
  trigger.setAttribute('aria-controls',`${id}-options`);
  trigger.setAttribute('aria-expanded','false');
  trigger.innerHTML = icon(kind);
  trigger.append(current);
  trigger.insertAdjacentHTML('beforeend', icon('angle'));
  list.id = `${id}-options`;
  list.className = 'choice-list';
  list.popover = 'manual';
  list.setAttribute('role','listbox');
  list.setAttribute('aria-label',name);
  if (label) label.htmlFor = trigger.id;
  select.after(trigger, list);
  select.hidden = true;

  let entries = [], active, prefix = '', lastKey = 0;
  const isOpen = () => list.matches(':popover-open');
  function sync() {
    current.textContent = select.selectedOptions[0]?.text ?? 'Choose a model';
    trigger.disabled = select.disabled || !select.options.length;
    if (isOpen()) close();
  }
  function close() {
    if (!isOpen()) return;
    list.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    prefix = '';
    window.removeEventListener('resize', place);
    document.removeEventListener('scroll', place, true);
  }

  function place(event) {
    if (event?.target === list) return;
    const rect = trigger.getBoundingClientRect();
    const dock = document.querySelector('.mobile-dock');
    const top = (document.querySelector('.masthead')?.getBoundingClientRect().bottom ?? 0) + 8;
    const bottom = (dock?.offsetHeight ? dock.getBoundingClientRect().top : innerHeight) - 8;
    if (rect.bottom <= top || rect.top >= bottom) return close();
    const below = bottom - rect.bottom - 6, above = rect.top - top - 6;
    const width = Math.min(document.documentElement.clientWidth - 24, Math.max(rect.width, kind === 'model' ? 242 : 208));
    list.style.width = `${width}px`;
    list.style.left = `${Math.max(12, Math.min(rect.left, document.documentElement.clientWidth - 12 - width))}px`;
    const up = below < Math.min(328, list.scrollHeight + 2) && above > below;
    list.style.maxHeight = `${Math.min(328, Math.max(84, up ? above : below))}px`;
    list.style.top = `${up ? rect.top - list.offsetHeight - 6 : rect.bottom + 6}px`;
  }

  function highlight(index, scroll = true) {
    if (!entries.length) return;
    entries[active]?.classList.remove('highlight');
    active = Math.max(0, Math.min(entries.length-1, index));
    const item = entries[active];
    item.classList.add('highlight');
    trigger.setAttribute('aria-activedescendant',item.id);
    if (!scroll) return;
    const top = item.offsetTop, end = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top - 6;
    if (end > list.scrollTop + list.clientHeight) list.scrollTop = end - list.clientHeight + 6;
  }

  function open() {
    // Rebuild from the current options, including asynchronously loaded families and dates.
    const items = document.createDocumentFragment();
    let parent;
    entries = [];
    for (const option of select.options) {
      if (option.disabled) continue;
      if (option.parentElement !== parent && option.parentElement.tagName === 'OPTGROUP') {
        parent = option.parentElement;
        const heading = document.createElement('div');
        heading.className = 'choice-group';
        heading.textContent = parent.label;
        heading.setAttribute('role','presentation');
        items.append(heading);
      }
      const item = document.createElement('div');
      item.setAttribute('role','option');
      item.setAttribute('aria-selected',String(option.selected));
      item.id = `${id}-choice-${option.index}`;
      item.dataset.index = option.index;
      item.textContent = option.text;
      item.insertAdjacentHTML('beforeend',icon('check'));
      items.append(item);
      entries.push(item);
    }
    if (!entries.length) return;
    list.replaceChildren(items);
    list.showPopover();
    trigger.setAttribute('aria-expanded','true');
    list.scrollTop = 0;
    place();
    if (!isOpen()) return;
    highlight(entries.findIndex(el => el.getAttribute('aria-selected') === 'true'));
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
  }
  function choose(item) {
    const index = Number(item.dataset.index);
    const changed = select.selectedIndex !== index;
    close();
    trigger.focus({preventScroll:true});
    if (!changed) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  trigger.addEventListener('click', () => isOpen() ? close() : open());
  list.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const item = event.target.closest('[role=option]');
    if (item && item !== entries[active]) highlight(entries.indexOf(item), false);
  });
  list.addEventListener('click', event => {
    const item = event.target.closest('[role=option]');
    if (item) choose(item);
  });
  trigger.addEventListener('keydown', event => {
    if (event.key === 'Tab') return close();
    if (event.key === 'Escape' && isOpen()) { event.preventDefault(); close(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (!event.repeat) isOpen() ? choose(entries[active]) : open();
      return;
    }
    if (!['Home','End','ArrowDown','ArrowUp'].includes(key) && key.length !== 1) return;
    event.preventDefault();
    const wasOpen = isOpen();
    if (!wasOpen) open();
    if (key === 'Home') highlight(0);
    else if (key === 'End') highlight(entries.length-1);
    else if (key.startsWith('Arrow')) {
      if (wasOpen) highlight(active + (key === 'ArrowDown' ? 1 : -1));
    } else {
      const now = performance.now();
      prefix = (now-lastKey < 750 ? prefix : '') + key.toLowerCase();
      lastKey = now;
      const match = entries.findIndex(el => el.textContent.toLowerCase().startsWith(prefix));
      if (match >= 0) highlight(match);
    }
  });
  const dismiss = event => {
    if (isOpen() && !trigger.contains(event.target) && !list.contains(event.target)) close();
  };
  document.addEventListener('pointerdown', dismiss);
  document.addEventListener('focusin', dismiss);
  window.addEventListener('pagehide', close);
  new MutationObserver(sync).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected']});
  select.addEventListener('change',sync);
  select.addEventListener('sync',sync);
  window.addEventListener('pageshow', sync);
  sync();
}

export function installMenus() {
  if ('showPopover' in HTMLElement.prototype) document.querySelectorAll('select').forEach(picker);
}
