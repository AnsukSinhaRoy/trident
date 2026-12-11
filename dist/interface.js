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
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8;
      const active = (rect.top <= masthead.offsetHeight + 80 || (atEnd && rect.top < innerHeight * .65)) && rect.bottom > masthead.offsetHeight;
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
    wrapper.classList.toggle('opens-up', trigger.getBoundingClientRect().bottom + menu.offsetHeight + 12 > innerHeight - (document.querySelector('.mobile-dock')?.offsetHeight || 0) && trigger.getBoundingClientRect().top > menu.offsetHeight + (masthead?.offsetHeight || 0) + 12);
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

/* Midnight edition: shared theme, mobile wayfinding, and quiet discoveries. */
const root = document.documentElement;
const glyph = (paths) => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const icons = {
 home:glyph('<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>'),
 agents:glyph('<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="4" ry="8"/><path d="M4 12h16"/>'),
 performance:glyph('<path d="M3 19h18M5 15l5-5 4 3 6-8"/><path d="M16 5h4v4"/>'),
 methodology:glyph('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
 sun:glyph('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'),
 moon:glyph('<path d="M20.5 14.1A8.8 8.8 0 0 1 9.9 3.5 9 9 0 1 0 20.5 14.1z"/>')
};
if (masthead) {
  const inner=masthead.querySelector('.masthead-inner'), nav=masthead.querySelector('nav');
  const tools=document.createElement('div');tools.className='header-tools';
  const creator=nav.querySelector('.nav-outlined').cloneNode(true);creator.className='mobile-creator';creator.textContent='Creator';tools.append(creator);
  const toggle=document.createElement('button');toggle.className='theme-toggle';toggle.type='button';tools.append(toggle);inner.append(tools);
  const applyTheme=(theme)=>{root.dataset.theme=theme;toggle.innerHTML=theme==='dark'?icons.sun:icons.moon;toggle.setAttribute('aria-label',`Switch to ${theme==='dark'?'light':'dark'} theme`);toggle.title=toggle.getAttribute('aria-label');document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#080d15':(document.body.classList.contains('observatory-home')?'#04070c':'#f7f9fb'));};
  applyTheme(root.dataset.theme||'dark');
  toggle.addEventListener('click',()=>{const theme=root.dataset.theme==='dark'?'light':'dark';applyTheme(theme);try{localStorage.setItem('trident-theme',theme);}catch{}dispatchEvent(new Event('trident:theme'));});
  const dock=document.createElement('nav');dock.className='mobile-dock';dock.setAttribute('aria-label','Mobile main navigation');
  [...nav.querySelectorAll('a:not(.nav-outlined)')].forEach((source,i)=>{const link=document.createElement('a');link.href=source.getAttribute('href');link.innerHTML=icons[['home','agents','performance','methodology'][i]]+`<span>${['Home','Agents','Performance','Methodology'][i]}</span>`;const sync=()=>{const active=source.getAttribute('aria-current');if(active)link.setAttribute('aria-current',active);else link.removeAttribute('aria-current');};sync();new MutationObserver(sync).observe(source,{attributes:true,attributeFilter:['aria-current']});dock.append(link);});
  document.body.append(dock);root.classList.add('midnight-ready');
}
const note = (title, copy) => {
  let box=document.querySelector('.discovery-note');if(!box){box=document.createElement('div');box.className='discovery-note';box.setAttribute('role','status');document.body.append(box);}
  box.replaceChildren();const strong=document.createElement('strong');strong.textContent=title;const text=document.createElement('span');text.textContent=copy;box.append(strong,text);box.classList.add('shown');clearTimeout(box._timer);box._timer=setTimeout(()=>box.classList.remove('shown'),5200);
};
const engine=document.querySelector('button.engine-label');engine?.addEventListener('click',()=>{engine.closest('.hero').dispatchEvent(new Event('trident:signal'));note('Signal, not noise.','A decision engine is only as useful as the evidence behind it.');});
const footer=document.querySelector('.footer-inner');if(footer){const secret=document.createElement('button');secret.className='footer-discovery';secret.type='button';secret.setAttribute('aria-label','Discover a hidden research note');secret.title='A small research note';secret.innerHTML=glyph('<path d="M12 2v20M5 8l7 5 7-5M5 3v5m14-5v5"/>');secret.addEventListener('click',()=>note('A quiet reminder.','Measure twice. Trade once. Every result here is a research observation, not a promise.'));footer.append(secret);}
