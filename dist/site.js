import { calculatePerformance } from './metrics.mjs';

(() => {
  if (!location.pathname.endsWith('execution.html') && ['#trades', '#execution'].includes(location.hash)) {
    location.replace(location.hash === '#trades' ? 'execution.html#ledger' : 'execution.html');
    return;
  }

  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const units = new Intl.NumberFormat('en-IN');
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dated = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Kolkata' });
  const marketClock = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  const feeLabels = { brokerage: 'Brokerage', stt: 'STT', exchange_transaction: 'Exchange charges', sebi: 'SEBI fees', stamp_duty: 'Stamp duty', gst: 'GST' };
  const canvas = document.querySelector('#performance-chart');
  const latestCard = document.querySelector('#latest-trade');
  const tradeToggle = latestCard?.querySelector('.trade-toggle');
  let lastTrade;
  const tooltip = document.querySelector('#chart-tooltip');
  const reading = document.querySelector('#chart-reading');
  const tradeDialog = document.querySelector('#trade-dialog');
  const ledger = document.querySelector('#ledger-table');
  const loadingRegion = ledger || canvas?.closest('.plot');
  const ctx = canvas?.getContext('2d');
  const PAGE_SIZE = 8;
  let snapshotText = '';
  let profile;
  let startingCapital;
  let trades = [];
  let tradePage = 0;
  let focusedDay = null;
  let visualDay = null, hoverFrame = 0, hoverTime = 0;
  let dialogTrigger = null;
  const marketFilter = document.querySelector('#ledger-market');
  const outcomeFilter = document.querySelector('#ledger-outcome');
  let plotBounds;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let navAnimation = reducedMotion.matches ? 1 : 0, navStarted = false, navVisible = false;
  function animateNAV() {
    if (!canvas || !profile || !navVisible || navStarted) return;
    navStarted = true;
    if (reducedMotion.matches) { navAnimation = 1; draw(); return; }
    const start = performance.now();
    function tick(now) {
      const p = Math.min(1, (now-start)/780);
      navAnimation = reducedMotion.matches || focusedDay !== null ? 1 : 1-Math.pow(1-p,3);
      draw();
      if (navAnimation < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  const safe = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const fixed = (value, suffix = '') => value == null ? '—' : `${value.toFixed(2)}${suffix}`;
  const cash = value => value == null ? '—' : money.format(value);
  const clockLabel = epoch => clock.format(epoch * 1000);
  const marketName = index => index === 'BANKNIFTY' ? 'BANK NIFTY' : index;
  const range = days => `${date.format(new Date(days[0].day))} – ${dated.format(new Date(days.at(-1).day))}`;
  function fillStats(selector, values) {
    document.querySelectorAll(selector + ' dd').forEach((cell, i) => { cell.textContent = values[i]; });
  }

  function duration(sessions) {
    const days = (Date.parse(sessions.at(-1).day) - Date.parse(sessions[0].day)) / 86_400_000 + 1;
    const months = Math.round(days / 30.4375);
    return days >= 45 ? `over ${months} months` : `over ${days} calendar ${days === 1 ? 'day' : 'days'}`;
  }

  function elapsed(seconds) {
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    if (days) return days === 1 ? '1 day' : days + ' days';
    if (hours) return hours + 'h' + (minutes % 60 ? ' ' + minutes % 60 + 'm' : '');
    return minutes ? minutes + ' min' : '<1 min';
  }

  function updateTradeAge() {
    if (!lastTrade) return;
    const seconds = Date.now() / 1000 - lastTrade.exit;
    document.querySelector('#last-age').textContent = seconds < 0 ? date.format(new Date(lastTrade.day))
      : seconds < 60 ? 'Just closed' : elapsed(seconds) + ' ago';
  }

  function executionLeg(fills, time, fallback) {
    const sides = new Set(fills.map(fill => fill.side));
    const side = sides.size === 1 ? { BUY: 'Bought', SELL: 'Sold' }[fills[0].side] : null;
    const quantity = sumFillField(fills, 'units');
    const price = quantity > 0 && side
      ? fills.reduce((sum, f) => sum + f.units * f.price, 0) / quantity : null;
    return `<small>${side || fallback} <span>${clockLabel(time)}</span></small>
      <strong>${Number.isFinite(price) ? rupees.format(price) : '—'}</strong>`;
  }

  function renderLastTrade() {
    // Exit times can be out of order. For simultaneous exits use the later record.
    const previousId = lastTrade?.id;
    lastTrade = profile.trades.reduce((latest, t) =>
      Number.isFinite(t.exit) && Number.isFinite(t.entry) && t.exit >= t.entry &&
      (!latest || t.exit >= latest.exit) ? t : latest, null);
    latestCard.hidden = !lastTrade;
    if (!lastTrade) return;
    const t = lastTrade;
    const entries = t.fills.filter(f => f.stage === 'entry');
    const exits = t.fills.filter(f => f.stage === 'exit');
    const option = Number.isFinite(t.strike) && ['CE', 'PE'].includes(t.optionType)
      ? `${units.format(t.strike)} ${t.optionType}` : 'option';
    document.querySelector('#last-contract').textContent = `${marketName(t.underlying)} ${option}`;
    const age = document.querySelector('#last-age');
    age.dateTime = new Date(t.exit * 1000).toISOString();
    age.title = `Closed ${dated.format(new Date(t.day))} at ${clockLabel(t.exit)} IST`;
    updateTradeAge();
    const net = document.querySelector('#last-net');
    latestCard.dataset.outcome = t.net > 0 ? 'gain' : t.net < 0 ? 'loss' : 'flat';
    net.textContent = (t.net > 0 ? '+' : '') + rupees.format(t.net);
    document.querySelector('#last-date').textContent = dated.format(new Date(t.day)) + ' · IST';
    document.querySelector('#last-expiry').textContent = Number.isFinite(Date.parse(t.expiry))
      ? 'Expiry ' + dated.format(new Date(t.expiry)) : '';
    document.querySelector('#last-entry').innerHTML = executionLeg(entries, t.entry, 'Entry');
    document.querySelector('#last-exit').innerHTML = executionLeg(exits, t.exit, 'Exit');
    document.querySelector('#last-held').textContent = elapsed(t.exit - t.entry);
    document.querySelector('#last-size').textContent = formatSize(sumFillField(entries, 'lots'), sumFillField(entries, 'units'));
    document.querySelector('#last-fees').textContent = rupees.format(t.charges);
    tradeToggle.disabled = false;
    if (previousId && previousId !== t.id && !reducedMotion.matches) {
      tradeToggle.animate([{ transform: 'translateY(8px)', opacity: .4 }, { transform: 'none', opacity: 1 }],
        { duration: 400, easing: 'ease-out' });
    }
  }

  function setTradeOpen(open) {
    tradeToggle.setAttribute('aria-expanded', String(open));
    document.querySelector('#last-execution').inert = !open;
  }

  if (tradeToggle) {
    tradeToggle.addEventListener('click', () => setTradeOpen(tradeToggle.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('click', event => {
      if (tradeToggle.getAttribute('aria-expanded') === 'true' && !latestCard.contains(event.target)) setTradeOpen(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && tradeToggle.getAttribute('aria-expanded') === 'true') {
        setTradeOpen(false);
        tradeToggle.focus({ preventScroll: true });
      }
    });
    // The label may wrap on small screens or at larger font sizes.
    new ResizeObserver(() => {
      latestCard.parentElement.style.setProperty('--tab-height', (tradeToggle.offsetHeight + 2) + 'px');
    }).observe(tradeToggle);
  }

  function renderOverview() {
    document.querySelector('#update-status').hidden = true;
    document.querySelector('#chart-period').textContent = `Updated through ${dated.format(new Date(profile.daily.at(-1).day))} · ${profile.daily.length} sessions`;
    document.querySelector('#chart-value').textContent = rupees.format(startingCapital + profile.net);
    document.querySelector('#chart-caption').textContent = `Starting NAV ${cash(startingCapital)}`;
    fillStats('#outcome', [
      rupees.format(startingCapital), rupees.format(profile.gross), rupees.format(-profile.fees),
      rupees.format(profile.net), rupees.format(startingCapital + profile.net),
    ]);
    document.querySelector('#reference-return').textContent = `${fixed(100 * profile.net / startingCapital, '%')} reference return ${duration(profile.daily)}`;
    fillStats('#metrics', [
      profile.trades.length, fixed(profile.sharpe), fixed(profile.sortino), cash(profile.drawdown),
      fixed(profile.profitFactor, '×'), fixed(profile.winRate == null ? null : profile.winRate * 100, '%'),
    ]);
    const drawdownBasis = profile.markedSessions === profile.daily.length ? 'Maximum drawdown includes intraday marks.'
      : profile.markedSessions ? 'Maximum drawdown includes available intraday marks.' : 'Maximum drawdown uses closing NAV.';
    document.querySelector('#metrics-note').textContent = `Sharpe and Sortino use daily net P&L, annualized over 252 sessions. ${drawdownBasis}`;
    renderLastTrade();
    renderStatus();
    clearDay();
    animateNAV();
  }

  function renderStatus() {
    if (!canvas || !profile) return;
    const now = new Date();
    const parts = Object.fromEntries(marketClock.formatToParts(now).map(part => [part.type, part.value]));
    const minute = Number(parts.hour) * 60 + Number(parts.minute);
    const sessionHours = !['Sat', 'Sun'].includes(parts.weekday) && minute >= 555 && minute < 930;
    const age = now.getTime() - Date.parse(profile.liveStatus?.reportedAt);
    const active = sessionHours && age >= 0 && age < 5 * 60_000;
    const stamp = document.querySelector('#deployment-stamp');
    stamp.classList.toggle('is-active', active);
  }

  function resolution(context, target) {
    const bounds = target.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(bounds.width * ratio);
    const height = Math.round(bounds.height * ratio);
    if (target.width !== width) target.width = width;
    if (target.height !== height) target.height = height;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, bounds.width, bounds.height);
    return bounds;
  }

  function draw() {
    if (!ctx || !profile) return;
    const { width, height } = resolution(ctx, canvas);
    if (!width || !height) return;
    const left = width < 420 ? 46 : 54;
    const right = width - 12;
    const top = 14;
    const bottom = height - 26;
    const values = [startingCapital, ...profile.daily.map(day => startingCapital + day.equity)];
    const lowValue = Math.min(...values);
    const highValue = Math.max(...values);
    const rough = Math.max(25000, (highValue - lowValue) / 4);
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = ([1, 2, 2.5, 5, 10].find(value => value * power >= rough) ?? 10) * power;
    const low = Math.floor(lowValue / step) * step;
    const high = Math.max(low + step, Math.ceil(highValue / step) * step);
    const last = values.length - 1;
    const x = index => left + index / last * (right - left);
    const y = value => bottom - (value - low) / (high - low) * (bottom - top);
    plotBounds = { left, right, x };

    ctx.font = '12px Segoe UI, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    const palette = getComputedStyle(document.documentElement);
    const chartColor = name => palette.getPropertyValue(name).trim();
    ctx.fillStyle = chartColor('--muted');
    ctx.lineWidth = 1;
    for (let tick = low; tick <= high; tick += step) {
      ctx.strokeStyle = chartColor('--line');
      ctx.beginPath();
      ctx.moveTo(left, y(tick) + 0.5);
      ctx.lineTo(right, y(tick) + 0.5);
      ctx.stroke();
      ctx.fillText(`₹${Number((tick / 100000).toFixed(2))}L`, left - 7, y(tick));
    }
    const labelCount = width < 390 ? 4 : 5;
    const dates = new Set(Array.from({ length: labelCount }, (_, index) => Math.round(1 + index * (last - 1) / (labelCount - 1))));
    for (const index of dates) {
      ctx.textAlign = index === 1 ? 'left' : index === last ? 'right' : 'center';
      ctx.fillText(date.format(new Date(profile.daily[index - 1].day)), x(index), height - 9);
    }

    ctx.save();
    if (navAnimation < 1) { ctx.beginPath(); ctx.rect(left-4,0,(right-left+8)*navAnimation,height); ctx.clip(); }
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, chartColor('--chart-fill'));
    fill.addColorStop(1, '#557fa100');
    ctx.beginPath();
    ctx.moveTo(x(0), bottom);
    values.forEach((value, index) => ctx.lineTo(x(index), y(value)));
    ctx.lineTo(x(last), bottom);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.beginPath();
    values.forEach((value, index) => index ? ctx.lineTo(x(index), y(value)) : ctx.moveTo(x(index), y(value)));
    ctx.strokeStyle = chartColor('--chart-accent');
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    if (focusedDay !== null) {
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = chartColor('--muted');
      ctx.lineWidth = 1;
      ctx.moveTo(x(visualDay ?? focusedDay), top);
      ctx.lineTo(x(visualDay ?? focusedDay), bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const endpoint = visualDay ?? focusedDay ?? last;
    const a = Math.floor(endpoint), b = Math.min(last, a+1);
    const interpolated = values[a] + (values[b]-values[a])*(endpoint-a);
    const px = x(endpoint), py = y(interpolated);
    if (focusedDay !== null) {
      ctx.beginPath(); ctx.arc(px, py, 8, 0, 2*Math.PI); ctx.fillStyle = '#315f8920'; ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(px, py, focusedDay === null ? 3.5 : 4.5, 0, 2 * Math.PI);
    ctx.fillStyle = chartColor('--chart-accent'); ctx.fill();
    if (focusedDay !== null) {ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();}
    ctx.restore();
  }

  function positionTooltip() {
    if (!plotBounds || focusedDay === null) return;
    const width = tooltip.offsetWidth;
    const cursor = plotBounds.x(visualDay ?? focusedDay);
    // Clamp the tooltip continuously; no side-switch jump at the right edge.
    tooltip.style.left = `${Math.max(0, Math.min(plotBounds.right-width, cursor+12))}px`;
    tooltip.style.top = '13px';
  }

  function animateHover(now) {
    hoverFrame = 0;
    if (focusedDay === null) return;
    const dt = Math.min(48, Math.max(1, now-hoverTime)); hoverTime = now;
    const distance = focusedDay-visualDay;
    visualDay = reducedMotion.matches || Math.abs(distance)<.012 ? focusedDay : visualDay+distance*(1-Math.exp(-dt/48));
    draw(); positionTooltip();
    if (visualDay !== focusedDay) hoverFrame=requestAnimationFrame(animateHover);
  }

  function showDay(index, immediate = false) {
    navAnimation = 1;
    focusedDay = index;
    if (visualDay === null || immediate || reducedMotion.matches) visualDay = index;
    const row = profile.daily[index - 1];
    const day = date.format(new Date(row.day));
    const value = cash(startingCapital + row.equity);
    tooltip.innerHTML = `<strong>${day} · Recorded session</strong><div>Closing NAV · ${value}</div>`;
    tooltip.hidden = false;
    draw(); positionTooltip();
    if (visualDay !== focusedDay && !hoverFrame) {hoverTime=performance.now();hoverFrame=requestAnimationFrame(animateHover);}
    reading.textContent = `${day}. Closing NAV ${value}.`;
  }

  function clearDay() {
    if (hoverFrame) cancelAnimationFrame(hoverFrame);
    hoverFrame=0; focusedDay = null; visualDay=null;
    tooltip.hidden = true;
    draw();
  }

  function renderLedger(focusAction) {
    const filtered = trades.filter(t => (!marketFilter || marketFilter.value==='all' || t.underlying===marketFilter.value) && (!outcomeFilter || outcomeFilter.value==='all' || (outcomeFilter.value==='gain' ? t.net>0 : outcomeFilter.value==='loss' ? t.net<0 : t.net===0)));
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    tradePage = Math.min(tradePage, pages - 1);
    const start = tradePage * PAGE_SIZE;
    const rows = filtered.slice(start, start + PAGE_SIZE);
    ledger.innerHTML = `<div class="ledger-scroll"><table><thead><tr><th scope="col">Trade</th><th scope="col" class="number size-col">Entry size</th><th scope="col" class="number charge-col">Charges paid</th><th scope="col" class="number">Net P&amp;L</th><th scope="col"><span class="sr-only">Details</span></th></tr></thead><tbody>
      ${rows.map(trade => `<tr data-lookup="${trade.lookup}"><td><strong>${safe(marketName(trade.underlying))}</strong><small>${date.format(new Date(trade.day))} · ${clockLabel(trade.exit)} IST</small><small class="mobile-size">${trade.entrySize}</small></td>
      <td class="number size-col">${trade.entrySize}</td><td class="number charge-col">${rupees.format(trade.charges)}</td><td class="number ${trade.net > 0 ? 'gain' : trade.net < 0 ? 'loss' : ''}"><strong>${rupees.format(trade.net)}</strong></td>
      <td class="trade-action"><button type="button" class="row-button" aria-label="View ${safe(marketName(trade.underlying))} trade on ${date.format(new Date(trade.day))} at ${clockLabel(trade.exit)}">Details <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></td></tr>`).join('') || '<tr><td colspan="5" class="ledger-empty">No trades match these filters.</td></tr>'}
      </tbody></table></div><div class="pagination"><p role="status">${rows.length ? `${start + 1}–${start + rows.length} of ${filtered.length} trades` : '0 matching trades'}</p><div><button class="row-button" type="button" data-page="previous" ${tradePage === 0 ? 'disabled' : ''}>Previous</button><span class="page-indicator">${tradePage+1} / ${pages}</span><button class="row-button" type="button" data-page="next" ${tradePage + 1 >= pages ? 'disabled' : ''}>Next</button></div></div>`;
    if (focusAction) {
      const next = ledger.querySelector(`[data-page="${focusAction}"]:not(:disabled)`) ?? ledger.querySelector('[data-page]:not(:disabled)');
      next?.focus();
    }
  }

  function formatSize(lots, quantity) {
    const lotLabel = Number.isFinite(lots) ? `${units.format(lots)} ${lots === 1 ? 'lot' : 'lots'}` : '';
    if (!Number.isFinite(quantity)) return lotLabel || '—';
    const unitLabel = `${units.format(quantity)} ${quantity === 1 ? 'unit' : 'units'}`;
    return lotLabel ? `${lotLabel} (${unitLabel})` : unitLabel;
  }

  function sumFillField(fills, field) {
    return fills.length && fills.every(fill => Number.isFinite(fill[field]))
      ? fills.reduce((total, fill) => total + fill[field], 0) : null;
  }

  function fillTable(label, fills) {
    return `<section class="fill-detail"><h3>${label} <span class="fill-count">${fills.length} ${fills.length===1?'fill':'fills'}</span></h3><div class="ledger-scroll"><table role="table"><thead><tr><th scope="col">Time (IST)</th><th scope="col">Side</th><th scope="col" class="number">Size</th><th scope="col" class="number">Fill price</th><th scope="col" class="number">Charges</th></tr></thead><tbody>
      ${fills.map(fill => `<tr role="row"><td role="cell" data-label="Time (IST)">${clockLabel(fill.time)}</td><td role="cell" data-label="Side">${safe(fill.side)}</td><td role="cell" data-label="Size" class="number">${formatSize(fill.lots, fill.units)}</td><td role="cell" data-label="Fill price" class="number">${rupees.format(fill.price)}</td><td role="cell" data-label="Charges" class="number simulated-fee">${rupees.format(fill.charge)}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }

  function openTrade(lookup, trigger) {
    const trade = trades[Number(lookup)];
    if (!trade) return;
    dialogTrigger = trigger;
    document.querySelector('#trade-dialog-title').textContent = marketName(trade.underlying);
    document.querySelector('#trade-dialog-date').textContent = `${dated.format(new Date(trade.day))} · ${clockLabel(trade.entry)} to ${clockLabel(trade.exit)} IST`;
    document.querySelector('#trade-details').innerHTML = `<dl class="trade-totals"><div><dt>Gross P&amp;L</dt><dd>${rupees.format(trade.gross)}</dd></div><div class="simulated-fee"><dt>Simulated charges</dt><dd>${rupees.format(trade.charges)}</dd></div><div><dt>Net P&amp;L</dt><dd class="${trade.net > 0 ? 'gain' : trade.net < 0 ? 'loss' : ''}">${rupees.format(trade.net)}</dd></div></dl>
      ${fillTable('Entry fills', trade.fills.filter(fill => fill.stage === 'entry'))}
      ${fillTable('Exit fills', trade.fills.filter(fill => fill.stage === 'exit'))}
      ${Object.keys(trade.chargeBreakdown).length ? `<section class="fill-detail"><h3>Simulated charge breakdown</h3><dl class="charge-detail">${Object.entries(trade.chargeBreakdown).map(([key, value]) => `<div><dt>${safe(feeLabels[key] ?? key)}</dt><dd>${rupees.format(value)}</dd></div>`).join('')}</dl></section>` : ''}`;
    tradeDialog.showModal();
    document.querySelector('#trade-details').scrollTop=0;
  }

  async function loadSnapshot() {
    try {
      const response = await fetch('data/portfolio.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('Snapshot unavailable');
      const text = await response.text();
      if (text === snapshotText) return;
      const snapshot = JSON.parse(text);
      const trident = snapshot.profiles?.find(item => item.id === 'trident');
      if (snapshot.version !== 2 || !snapshot.startingCapital || !trident?.sessions?.length) throw new Error('Invalid Trident snapshot');
      profile = calculatePerformance(trident);
      snapshotText = text;
      startingCapital = snapshot.startingCapital;
      if (canvas) renderOverview();
      if (ledger) {
        trades = [...profile.trades].sort((a, b) => b.exit - a.exit).map((trade, lookup) => {
          const entries = trade.fills.filter(fill => fill.stage === 'entry');
          const entryLots = sumFillField(entries, 'lots');
          return { ...trade, lookup, entryLots, entrySize: formatSize(entryLots, sumFillField(entries, 'units')) };
        });
        const note = document.querySelector('#ledger-size-note');
        const sizes = new Set(trades.map(trade => trade.entryLots));
        const lots = sizes.values().next().value;
        note.hidden = sizes.size !== 1 || !Number.isFinite(lots);
        if (!note.hidden) note.textContent = `This run used ${formatSize(lots)} per entry. Position size can change in future versions.`;
        document.querySelector('#ledger-period').textContent = range(profile.daily);
        document.querySelector('#cost-total').textContent = rupees.format(profile.fees);
        renderLedger();
      }
    } catch {
      if (profile) return;
      if (latestCard) latestCard.hidden = true;
      const target = document.querySelector(canvas ? '#update-status' : '#ledger-period');
      if (target) {
        target.hidden = false;
        target.textContent = 'The performance archive is unavailable.';
      }
    } finally {
      loadingRegion.removeAttribute('aria-busy');
    }
  }

  ledger?.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (button) {
      tradePage += button.dataset.page === 'next' ? 1 : -1;
      renderLedger(button.dataset.page);
      return;
    }
    const row = event.target.closest('[data-lookup]');
    if (row) openTrade(row.dataset.lookup,row.querySelector('button'));
  });
  [marketFilter,outcomeFilter].forEach(filter=>filter?.addEventListener('change',()=>{tradePage=0;renderLedger();}));
  tradeDialog?.addEventListener('click',event=>{
    if(event.target!==tradeDialog)return;
    const bounds=tradeDialog.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)tradeDialog.close();
  });
  tradeDialog?.addEventListener('close',()=>{if(dialogTrigger?.isConnected)dialogTrigger.focus({preventScroll:true});dialogTrigger=null;});
  if (canvas) {
    canvas.addEventListener('pointermove', event => {
      if (!plotBounds) return;
      const { left, right } = plotBounds;
      const across = (event.clientX - canvas.getBoundingClientRect().left - left) / (right - left);
      const index = Math.max(1, Math.min(profile.daily.length, Math.round(across * profile.daily.length)));
      if (index !== focusedDay) showDay(index);
    });
    canvas.addEventListener('pointerleave', clearDay);
    canvas.addEventListener('blur', clearDay);
    canvas.addEventListener('keydown', event => {
      if (!profile) return;
      if (event.key === 'Escape') clearDay();
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const last = profile.daily.length;
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const index = focusedDay === null ? (direction < 0 ? last : 1) : focusedDay + direction;
      showDay(Math.max(1, Math.min(last, index)), true);
    });
    new ResizeObserver(()=>{draw();positionTooltip();}).observe(canvas);
  }

  if (canvas) new IntersectionObserver(([entry], observer) => {
    if (entry.isIntersecting) { navVisible = true; animateNAV(); observer.disconnect(); }
  }, {rootMargin:'240px 0px'}).observe(canvas);
  const ambient = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('is-in-view', entry.isIntersecting);
  }, {threshold: .08});
  document.querySelectorAll('.performance-analysis-cta,.analysis-hero,.analysis-next').forEach(el=>ambient.observe(el));
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      Array.from(entry.target.children).forEach((child,index)=>child.style.setProperty('--motion-index',Math.min(index,7)));
      entry.target.classList.add('revealed');
      reveal.unobserve(entry.target);
    }
  }, { rootMargin: '120px 0px' });
  document.querySelectorAll('[data-reveal]').forEach(element => reveal.observe(element));
  // Performance owns its archive request and refresh timer in analysis-page.mjs.
  if (!loadingRegion) return;
  if (latestCard) document.addEventListener('visibilitychange', updateTradeAge);
  void loadSnapshot();
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      void loadSnapshot();
      updateTradeAge();
      renderStatus();
    }
  }, 60_000);
})();
