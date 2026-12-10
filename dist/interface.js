/* Shared navigation and progressively enhanced ledger controls. */
const masthead = document.querySelector('.masthead');
if (masthead) {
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
      const active = rect.top <= masthead.offsetHeight + 80 && rect.bottom > masthead.offsetHeight;
      if (active) { agentsLink.setAttribute('aria-current','location'); home.removeAttribute('aria-current'); }
      else { agentsLink.removeAttribute('aria-current'); home.setAttribute('aria-current','page'); }
    };
    const queue = () => { if (!pending) { pending = true; requestAnimationFrame(update); } };
    addEventListener('scroll',queue,{passive:true}); addEventListener('resize',queue); addEventListener('hashchange',queue); update();
  }
}

for (const select of document.querySelectorAll('.ledger-filter select')) {
  const label = select.parentElement.querySelector('label');
  const wrapper = document.createElement('div');
  wrapper.className = 'filter-picker';
  const trigger = document.createElement('button');
  trigger.type = 'button'; trigger.className = 'filter-trigger'; trigger.id = `${select.id}-trigger`;
  trigger.setAttribute('aria-haspopup','listbox'); trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-controls',`${select.id}-choices`);
  label.id = `${select.id}-label`;
  trigger.setAttribute('aria-labelledby',`${label.id} ${select.id}-value`);
  trigger.innerHTML = `<span id="${select.id}-value" class="filter-value"></span><svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 7.5 5 5 5-5"/></svg>`;
  const valueLabel = trigger.querySelector('.filter-value');
  const menu = document.createElement('div');
  menu.className = 'filter-options'; menu.id = `${select.id}-choices`; menu.hidden = true;
  menu.setAttribute('role','listbox'); menu.setAttribute('aria-labelledby',label.id);
  const options = [...select.options].map((option,index) => {
    const item = document.createElement('div'); item.className = 'filter-option';
    item.setAttribute('role','option'); item.tabIndex = -1;
    item.dataset.index = index; item.id = `${select.id}-option-${index}`;
    const text = document.createElement('span'); text.textContent = option.text;
    item.append(text);
    item.insertAdjacentHTML('beforeend','<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 10 3.5 3.5 7.5-7.5"/></svg>');
    menu.append(item); return item;
  });
  wrapper.append(trigger,menu); select.after(wrapper);
  // The original select remains the source of truth for filtering and fallback.
  select.hidden = true; label.htmlFor = trigger.id;
  const sync = () => {
    valueLabel.textContent = select.selectedOptions[0]?.text || '';
    options.forEach((item,index) => item.setAttribute('aria-selected',String(index === select.selectedIndex)));
  };
  const close = (restore = false) => {
    menu.hidden = true; trigger.setAttribute('aria-expanded','false');
    if (restore) trigger.focus({preventScroll:true});
  };
  const open = () => {
    menu.hidden = false; trigger.setAttribute('aria-expanded','true');
    wrapper.classList.toggle('opens-up', trigger.getBoundingClientRect().bottom + menu.offsetHeight + 12 > innerHeight && trigger.getBoundingClientRect().top > menu.offsetHeight + (masthead?.offsetHeight || 0) + 12);
    options[Math.max(0,select.selectedIndex)]?.focus({preventScroll:true});
  };
  const choose = index => {
    const changed = select.selectedIndex !== index; select.selectedIndex = index; sync(); close(true);
    if (changed) select.dispatchEvent(new Event('change',{bubbles:true}));
  };
  sync(); select.addEventListener('change',sync);
  trigger.addEventListener('click',()=>menu.hidden ? open() : close(true));
  trigger.addEventListener('keydown',event=>{
    if (['ArrowDown','ArrowUp'].includes(event.key)) { event.preventDefault(); open(); }
  });
  menu.addEventListener('click',event=>{const item=event.target.closest('[role=option]');if(item) choose(Number(item.dataset.index));});
  let search = '', lastKey = 0;
  menu.addEventListener('keydown',event=>{
    const index = options.indexOf(document.activeElement);
    let next = index;
    if (event.key === 'Escape') { event.preventDefault(); close(true); return; }
    if (event.key === 'Tab') { close(true); return; }
    if (event.key === 'ArrowDown') next = Math.min(options.length-1,index+1);
    else if (event.key === 'ArrowUp') next = Math.max(0,index-1);
    else if (event.key === 'Home') next=0;
    else if (event.key === 'End') next=options.length-1;
    else if (['Enter',' '].includes(event.key)) {event.preventDefault();if(index>=0) choose(index);return;}
    else if (event.key.length===1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now=performance.now(); search=(now-lastKey>700?'':search)+event.key.toLowerCase();lastKey=now;
      const match=options.findIndex(item=>item.textContent.trim().toLowerCase().startsWith(search)); if(match>=0)next=match;
    } else return;
    event.preventDefault();options[next]?.focus({preventScroll:true});
  });
  document.addEventListener('pointerdown',event=>{if(!wrapper.contains(event.target))close();});
  wrapper.addEventListener('focusout',event=>{if(!wrapper.contains(event.relatedTarget))close();});
}
