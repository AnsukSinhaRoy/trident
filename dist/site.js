import {icon} from './menus.mjs';
import {drawEmblems} from './emblems.mjs';
import { withResearch, periodStats, inr } from './research.mjs';
import { calculatePerformance } from './metrics.mjs?v=session-net';
import { readAgents, selectAgent, latestSession, performanceURL, ledgerURL, configureAgentPicker, setModelOptions } from './portfolio.mjs?v=ceryn';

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
  const latestCard = document.querySelector('#latest-session');
  const directory = document.querySelector('#agent-directory');
  const dateFilter = document.querySelector('#ledger-date');
  let requestedAgent = new URLSearchParams(location.search).get('agent');
  const shortClock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  const tooltip = document.querySelector('#chart-tooltip');
  const reading = document.querySelector('#chart-reading');
  const tradeDialog = document.querySelector('#trade-dialog');
  const ledger = document.querySelector('#ledger-table');
  const loadingRegion = ledger || canvas?.closest('.plot');
  const ctx = canvas?.getContext('2d');
  const PAGE_SIZE = 8;
  let snapshotText = '';
  let requestPending = false;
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
  const clockLabel = epoch => Number.isFinite(epoch) ? clock.format(epoch * 1000) : '—';
  const marketName = index => index === 'BANKNIFTY' ? 'BANK NIFTY' : index;
  function range(days) {
    const first = new Date(days[0].day);
    const last = new Date(days.at(-1).day);
    if (days.length === 1) return dated.format(last);
    const start = first.getUTCFullYear() === last.getUTCFullYear() ? date : dated;
    return `${start.format(first)} – ${dated.format(last)}`;
  }
  function fillStats(selector, values) {
    document.querySelectorAll(selector + ' dd').forEach((cell, i) => { cell.textContent = values[i]; });
  }

  const tone = net => net > 0 ? 'gain' : net < 0 ? 'loss' : '';
  const signedRupees = net => (net > 0 ? '+' : '') + rupees.format(net);
  const contractName = trade => [
    marketName(trade.underlying),
    Number.isFinite(trade.strike) && ['CE', 'PE'].includes(trade.optionType)
      ? `${units.format(trade.strike)} ${trade.optionType}` : ''
  ].filter(Boolean).join(' ');

  function renderLatestSession() {
    const session = latestSession(profile);
    const time = document.querySelector('#session-date');
    time.dateTime = session.day;
    time.textContent = dated.format(new Date(session.day));
    const count = session.trades.length;
    document.querySelector('#session-count').textContent = ` · ${count} closed ${count === 1 ? 'trade' : 'trades'}`;
    const net = document.querySelector('#session-net');
    net.textContent = signedRupees(session.net);
    net.className = tone(session.net);
    const list = document.querySelector('#session-trades');
    const opened = new Set([...list.querySelectorAll('details[open]')].map(item => item.dataset.tradeId));
    list.innerHTML = session.trades.slice(0, 4).map(trade => {
      const fill = trade.fills ?? [];
      const key = `${session.day}/${trade.id}`;
      const exit = Number.isFinite(trade.exit) ? shortClock.format(trade.exit * 1000) + ' IST' : 'Exit time unavailable';
      return `<li><details data-trade-id="${safe(key)}"${opened.has(key) ? ' open' : ''}>
        <summary><strong>${safe(contractName(trade))}</strong><span>${exit}</span><b class="${tone(trade.net)}">${signedRupees(trade.net)}</b><span class="session-chevron" aria-hidden="true"></span></summary>
        <div class="session-trade-detail">
          <dl class="session-trade-cost"><div><dt>Gross P&amp;L</dt><dd>${rupees.format(trade.gross)}</dd></div><div><dt>Charges paid</dt><dd>${rupees.format(trade.charges)}</dd></div></dl>
          ${fillTable('Entry fills', fill.filter(item => item.stage === 'entry'))}
          ${fillTable('Exit fills', fill.filter(item => item.stage === 'exit'))}
        </div></details></li>`;
    }).join('');
    list.hidden = !count;
    document.querySelector('#session-empty').hidden = count !== 0;
    const link = document.querySelector('#session-ledger');
    link.href = ledgerURL(profile, session.day);
    link.textContent = count > 4 ? `View all ${count} trades in ledger` : 'View session in ledger';
    latestCard.hidden = false;
  }

  function renderDirectory(agents) {
    const families = new Map();
    for (const agent of agents) {
      if (!families.has(agent.family)) families.set(agent.family, []);
      families.get(agent.family).push(agent);
    }
    const dialog = document.getElementById('family-dialog');
    const choices = document.getElementById('family-choices');
    directory.innerHTML = [...families].map(([family, versions]) => `
      <button type="button" class="family-card" data-family="${safe(family)}" aria-haspopup="dialog" aria-controls="family-dialog">
        <span class="family-info"><strong>${safe(family)}</strong><span>${versions.length} ${versions.length === 1 ? 'model' : 'models'}</span></span>
        <canvas class="family-glyph" aria-hidden="true"></canvas>
        <span class="family-open">${icon('next')}</span>
      </button>`).join('');
    directory.setAttribute('aria-busy','false');
    directory.onclick = event => {
      const button = event.target.closest('.family-card');
      if (!button) return;
      const family = button.dataset.family;
      const versions = families.get(family).slice().reverse();
      const comparable = versions.filter(v => v.backtest);
      dialog.dataset.family = family;
      document.getElementById('family-title').textContent = family;
      choices.innerHTML = versions.map(agent => {
        const report = safe(performanceURL(agent));
        const capital = agent.backtest?.start ?? agent.replay?.start ?? agent.startingCapital;
        return `<article class="version">
          <h3>${safe(agent.name)}</h3><p>${inr(capital)} starting capital</p>
          <div>${agent.replay || agent.hasResults ? `<a href="${report}&amp;view=ticks" aria-label="${safe(agent.name)} since 7 September">${icon('clock')}Since 7 September</a>` : ''}
            ${agent.backtest ? `<a href="${report}" aria-label="${safe(agent.name)} five-year backtest">${icon('chart')}Five-year backtest</a>` : ''}
          </div></article>`;
      }).join('') + (comparable.length > 1 ?
        `<a class="compare-family" href="${safe(performanceURL(comparable[0]))}&amp;compare=family">${icon('compare')}Compare ${safe(family)} models</a>` : '');
      dialog.showModal();
      choices.scrollTop = 0;
    };
    drawEmblems(directory);
  }

  // Replays have account-level figures only. Do not infer trades from changes in NAV.
  function replayProfile(agent) {
    const account = agent.replay;
    const stats = periodStats(account);
    const loss = account.gains - stats.net;
    return {
      ...agent, ...stats, startingCapital: account.start, fees: account.fees,
      gross: stats.net + account.fees, tradeCount: account.trades,
      profitFactor: loss > .01 ? account.gains / loss : null,
      winRate: account.trades ? account.wins / account.trades : null,
      daily: account.closes.map(([day, value]) => ({day, equity: value - account.start}))
    };
  }

  function bindFeatured(agents, selected) {
    const choices = agents.filter(a => a.hasResults || a.replay);
    const select = document.getElementById('overview-picker');
    function activate(agent) {
      requestedAgent = agent.key;
      profile = agent.replay ? replayProfile(agent) : calculatePerformance(agent);
      startingCapital = profile.startingCapital;
      select.value = agent.key;
      document.getElementById('report-label').textContent = agent.name;
      document.getElementById('overview-history').href = performanceURL(agent);
      document.getElementById('overview-history').hidden = !agent.backtest;
      document.querySelector('.nav-performance').href = performanceURL(agent) + '&view=ticks';
      document.getElementById('deployment-detail').textContent = agent.replay ? 'Tick replay · Simulated fills' : 'Paper trading · Simulated fills';
      document.getElementById('overview-note').textContent = 'Net results include modeled fees and slippage on recorded market ticks with 50 ms order latency.' +
        (agent.replay?.provisional?.length ? ` Provisional data for ${agent.replay.provisional.map(day => dated.format(new Date(day))).join(', ')}.` : '');
      renderOverview();
    }
    setModelOptions(select, choices);
    select.onchange = () => {
      const url = new URL(location.href);
      url.searchParams.set('agent', select.value);
      history.replaceState(null, '', url);
      activate(selectAgent(choices, select.value));
    };
    activate(selected);
  }

  function renderOverview() {
    document.querySelector('#update-status').hidden = true;
    document.querySelector('#overview-content').hidden = false;
    document.querySelector('#deployment-stamp').hidden = false;
    document.querySelector('#overview-report').href = performanceURL(profile) + '&view=ticks';
    canvas.setAttribute('aria-label', `${profile.name} closing NAV`);
    document.querySelector('#chart-period').textContent = `${profile.daily.length} recorded ${profile.daily.length === 1 ? 'session' : 'sessions'}`;
    const currentNAV = rupees.format(startingCapital + profile.net);
    document.querySelector('#chart-value').textContent = currentNAV;
    document.querySelector('#chart-caption').textContent = `Starting NAV ${cash(startingCapital)}`;
    const deployed = document.querySelector('#deployment-stamp time');
    deployed.dateTime = profile.deployed ?? profile.daily[0].day;
    deployed.textContent = dated.format(new Date(deployed.dateTime));
    fillStats('#overview-stats', [
      fixed(100 * profile.net / startingCapital, '%'), cash(profile.drawdown),
      range(profile.daily)
    ]);
    fillStats('#outcome', [
      currentNAV, rupees.format(startingCapital), rupees.format(profile.gross), rupees.format(-profile.fees), rupees.format(profile.net)
    ]);
    fillStats('#metrics', [
      profile.tradeCount ?? profile.trades.length, fixed(profile.sharpe), fixed(profile.sortino),
      fixed(profile.profitFactor, '×'), fixed(profile.winRate == null ? null : profile.winRate * 100, '%')
    ]);
    const drawdownBasis = profile.markedSessions === profile.daily.length ? 'Maximum drawdown includes intraday marks.'
      : profile.markedSessions ? 'Maximum drawdown includes available intraday marks.' : 'Maximum drawdown uses closing NAV.';
    document.querySelector('#metrics-note').textContent = `Sharpe and Sortino use daily net P&L, annualized over 252 sessions. ${drawdownBasis}`;
    latestCard.hidden = Boolean(profile.replay);
    if (profile.replay) {
      document.querySelector('#metrics-note').textContent = 'Sharpe and Sortino use daily returns above a 3.75% annual risk-free rate, annualized over 252 sessions. Maximum drawdown uses closing NAV.';
    } else {
      renderLatestSession();
    }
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
    if (!profile) return;
    const day = dateFilter.value;
    const session = profile.daily.find(item => item.day === day);
    const matchingDay = day ? trades.filter(trade => trade.day === day) : trades;
    const outcome = outcomeFilter.value;
    const filtered = matchingDay.filter(trade =>
      (marketFilter.value === 'all' || marketFilter.value === trade.underlying) &&
      (outcome === 'all' || (outcome === 'gain' ? trade.net > 0 : outcome === 'loss' ? trade.net < 0 : trade.net === 0)));
    const period = document.querySelector('#ledger-period');
    period.textContent = day ? dated.format(new Date(day)) : range(profile.daily);
    document.querySelector('#ledger-reset').disabled = !day && marketFilter.value === 'all' && outcome === 'all';
    const emptyMessage = day && !session ? 'No recorded session on this date.'
      : day && !matchingDay.length ? 'No trades closed in this session.' : 'No trades match these filters.';
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    tradePage = Math.min(tradePage, pages - 1);
    const start = tradePage * PAGE_SIZE;
    const rows = filtered.slice(start, start + PAGE_SIZE);
    ledger.innerHTML = `<div class="ledger-scroll"><table><thead><tr><th scope="col">Trade</th><th scope="col" class="number size-col">Entry size</th><th scope="col" class="number charge-col">Charges paid</th><th scope="col" class="number">Net P&amp;L</th><th scope="col"><span class="sr-only">Details</span></th></tr></thead><tbody>
      ${rows.map(trade => `<tr data-lookup="${trade.lookup}"><td><strong>${safe(contractName(trade))}</strong><small>${date.format(new Date(trade.day))} · ${clockLabel(trade.exit)} IST</small><small class="mobile-size">${trade.entrySize}</small></td>
      <td class="number size-col">${trade.entrySize}</td><td class="number charge-col">${rupees.format(trade.charges)}</td><td class="number ${trade.net > 0 ? 'gain' : trade.net < 0 ? 'loss' : ''}"><strong>${rupees.format(trade.net)}</strong></td>
      <td class="trade-action"><button type="button" class="row-button" aria-label="View ${safe(contractName(trade))} trade on ${date.format(new Date(trade.day))} at ${clockLabel(trade.exit)}">Details <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></td></tr>`).join('') || `<tr><td colspan="5" class="ledger-empty">${emptyMessage}</td></tr>`}
      </tbody></table></div><div class="pagination"><p role="status">${rows.length ? `${start + 1}–${start + rows.length} of ${filtered.length} trades` : '0 matching trades'}</p><div><button class="row-button" type="button" data-page="previous" ${tradePage === 0 ? 'disabled' : ''}>${icon('previous')}Previous</button><span class="page-indicator">${tradePage+1} / ${pages}</span><button class="row-button" type="button" data-page="next" ${tradePage + 1 >= pages ? 'disabled' : ''}>Next${icon('next')}</button></div></div>`;
    if (focusAction) {
      const next = ledger.querySelector(`[data-page="${focusAction}"]:not(:disabled)`) ?? ledger.querySelector('[data-page]:not(:disabled)');
      next?.focus({preventScroll:true});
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
    if (!fills.length) return '';
    return `<section class="fill-detail"><h3>${label} <span class="fill-count">${fills.length} ${fills.length===1?'fill':'fills'}</span></h3><div class="ledger-scroll"><table role="table"><thead><tr><th scope="col">Time (IST)</th><th scope="col">Side</th><th scope="col" class="number">Size</th><th scope="col" class="number">Fill price</th><th scope="col" class="number">Charges</th></tr></thead><tbody>
      ${fills.map(fill => `<tr role="row"><td role="cell" data-label="Time (IST)">${clockLabel(fill.time)}</td><td role="cell" data-label="Side">${safe(fill.side)}</td><td role="cell" data-label="Size" class="number">${formatSize(fill.lots, fill.units)}</td><td role="cell" data-label="Fill price" class="number">${rupees.format(fill.price)}</td><td role="cell" data-label="Charges" class="number simulated-fee">${rupees.format(fill.charge)}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }

  function openTrade(lookup, trigger) {
    const trade = trades[Number(lookup)];
    if (!trade) return;
    dialogTrigger = trigger;
    document.querySelector('#trade-dialog-title').textContent = contractName(trade);
    document.querySelector('#trade-dialog-date').textContent = `${dated.format(new Date(trade.day))} · ${clockLabel(trade.entry)} to ${clockLabel(trade.exit)} IST`;
    document.querySelector('#trade-details').innerHTML = `<dl class="trade-totals"><div><dt>Gross P&amp;L</dt><dd>${rupees.format(trade.gross)}</dd></div><div class="simulated-fee"><dt>Simulated charges</dt><dd>${rupees.format(trade.charges)}</dd></div><div><dt>Net P&amp;L</dt><dd class="${trade.net > 0 ? 'gain' : trade.net < 0 ? 'loss' : ''}">${rupees.format(trade.net)}</dd></div></dl>
      ${fillTable('Entry fills', (trade.fills ?? []).filter(fill => fill.stage === 'entry'))}
      ${fillTable('Exit fills', (trade.fills ?? []).filter(fill => fill.stage === 'exit'))}
      ${Object.keys(trade.chargeBreakdown ?? {}).length ? `<section class="fill-detail"><h3>Simulated charge breakdown</h3><dl class="charge-detail">${Object.entries(trade.chargeBreakdown).map(([key, value]) => `<div><dt>${safe(feeLabels[key] ?? key)}</dt><dd>${rupees.format(value)}</dd></div>`).join('')}</dl></section>` : ''}`;
    tradeDialog.showModal();
    tradeDialog.querySelector('.dialog-close').focus({ preventScroll: true });
    document.querySelector('#trade-details').scrollTop = 0;
  }

  async function loadSnapshot() {
    if (requestPending) return;
    requestPending = true;
    try {
      const response = await fetch('data/portfolio.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('Snapshot unavailable');
      const text = await response.text();
      if (text === snapshotText) return;
      let agents = readAgents(text);
      if (directory) {
        agents = await withResearch(agents);
        renderDirectory(agents);
      }
      const agent = selectAgent(agents, requestedAgent);
      if (canvas && (agent?.replay || agent?.hasResults)) {
        bindFeatured(agents, agent);
        snapshotText = text;
        return;
      }
      if (ledger) configureAgentPicker(document.querySelector('#ledger-agent-picker'), agents, agent,
        next => ledgerURL(next, dateFilter.value));
      if (!agent?.hasResults) {
        const message = agent ? `No recorded sessions for ${agent.name} yet.`
          : agents.length ? 'This model is not in the research archive.' : 'No model records are available yet.';
        if (ledger) {
          document.querySelector('#ledger-agent-name').textContent = agent?.name ?? 'Agent records';
          document.querySelector('#ledger-period').textContent = '';
          document.querySelector('#ledger-filters').hidden = true;
          document.querySelector('#ledger-cost').hidden = true;
          document.querySelector('#ledger-size-note').hidden = true;
          document.querySelector('#ledger-performance').hidden = true;
          ledger.textContent = message;
        } else {
          const notice = document.querySelector('#update-status');
          notice.textContent = message;
          notice.hidden = false;
          document.querySelector('#deployment-stamp').hidden = true;
          document.querySelector('#overview-content').hidden = true;
        }
        profile = null;
        plotBounds = null;
        snapshotText = text;
        return;
      }
      profile = calculatePerformance(agent);
      startingCapital = agent.startingCapital;

      if (ledger) {
        trades = [...profile.trades].sort((a, b) => b.exit - a.exit).map((trade, lookup) => {
          const entries = (trade.fills ?? []).filter(fill => fill.stage === 'entry');
          const entryLots = sumFillField(entries, 'lots');
          return { ...trade, lookup, entryLots, entrySize: formatSize(entryLots, sumFillField(entries, 'units')) };
        });
        const note = document.querySelector('#ledger-size-note');
        const sizes = new Set(trades.map(trade => trade.entryLots));
        const lots = sizes.values().next().value;
        note.hidden = sizes.size !== 1 || !Number.isFinite(lots);
        if (!note.hidden) note.textContent = `This run used ${formatSize(lots)} per entry. Position size can change in future versions.`;
        document.querySelector('#ledger-filters').hidden = false;
        document.querySelector('#ledger-agent-name').textContent = profile.name;
        document.querySelector('#trade-agent-name').textContent = `${profile.name} · Trade record`;
        document.querySelector('#ledger-performance').href = performanceURL(profile) + '&view=ticks';
        document.querySelector('#ledger-performance').hidden = false;
        document.querySelector('#cost-total').textContent = rupees.format(profile.fees);
        document.querySelector('#ledger-cost').hidden = false;
        const selectedDay = new URLSearchParams(location.search).get('day');
        const days = profile.daily.map(d => d.day).reverse();
        if (selectedDay && /^\d{4}-\d{2}-\d{2}$/.test(selectedDay) &&
            Number.isFinite(Date.parse(selectedDay)) && !days.includes(selectedDay)) days.unshift(selectedDay);
        dateFilter.replaceChildren(new Option('All sessions', ''),
          ...days.map(day => new Option(dated.format(new Date(day)), day)));
        if (days.includes(selectedDay)) dateFilter.value = selectedDay;
        const chosenMarket = marketFilter.value;
        const markets = [...new Set([...profile.markets, ...trades.map(trade => trade.underlying)].filter(Boolean))];
        marketFilter.replaceChildren(new Option('All markets', 'all'),
          ...markets.map(market => new Option(marketName(market), market)));
        if (markets.includes(chosenMarket)) marketFilter.value = chosenMarket;
        renderLedger();
      }
      snapshotText = text;
    } catch {
      if (profile) return;
      if (canvas) {
        directory.setAttribute('aria-busy','false');
        directory.textContent = 'The model directory is unavailable. Please reload to try again.';
        document.querySelector('#deployment-stamp').hidden = true;
        document.querySelector('#overview-content').hidden = true;
      }
      const target = document.querySelector(canvas ? '#update-status' : '#ledger-table');
      if (target) {
        target.hidden = false;
        target.textContent = 'The performance archive is unavailable.';
      }
    } finally {
      requestPending = false;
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
  if (dateFilter) {
    const changeDay = () => {
      tradePage = 0;
      const url = new URL(location.href);
      if (dateFilter.value) url.searchParams.set('day', dateFilter.value);
      else url.searchParams.delete('day');
      history.replaceState(null, '', url);
      renderLedger();
    };
    dateFilter.addEventListener('change', changeDay);
    document.querySelector('#ledger-reset').addEventListener('click', () => {
      for (const filter of [marketFilter, outcomeFilter, dateFilter]) {
        filter.selectedIndex = 0;
        filter.dispatchEvent(new Event('sync'));
      }
      changeDay();
      (document.getElementById('ledger-market-trigger') ?? marketFilter).focus({preventScroll:true});
    });
  }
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
  void loadSnapshot();
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      void loadSnapshot();
      renderStatus();
    }
  }, 60_000);
})();
