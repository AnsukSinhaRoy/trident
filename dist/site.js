import {icon} from './menus.mjs';
import {drawEmblems} from './emblems.mjs';
import { withResearch, paperAccount, periodStats, inr, RESTATED } from './research.mjs';
import { calculatePerformance } from './metrics.mjs';
import { readAgents, selectAgent, latestSession, netTotal, performanceURL, ledgerURL, configureAgentPicker, setModelOptions } from './portfolio.mjs';

(() => {
  if (!location.pathname.endsWith('execution.html') && ['#trades', '#execution'].includes(location.hash)) {
    location.replace(location.hash === '#trades' ? 'execution.html#ledger' : 'execution.html');
    return;
  }
  const currency = digits => {
    const f = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: digits, maximumFractionDigits: digits });
    return { format: n => f.format(n).replace('-', '−') };
  };
  const money = currency(0), rupees = currency(2);
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dated = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const marketClock = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  const canvas = document.querySelector('#performance-chart');
  const latestCard = document.querySelector('#latest-session');
  const directory = document.querySelector('#agent-directory');
  const dateFilter = document.querySelector('#ledger-date');
  let requestedAgent = new URLSearchParams(location.search).get('agent');

  const tooltip = document.querySelector('#chart-tooltip');
  const reading = document.querySelector('#chart-reading');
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
  const marketFilter = document.querySelector('#ledger-market');
  const outcomeFilter = document.querySelector('#ledger-outcome');
  let plotBounds;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let navAnimation = reducedMotion.matches ? 1 : 0, navStarted = false, navVisible = false;
  // Heights on screen, so that switching models can move the line instead of replacing it.
  let shownHeights = null, oldHeights = null, blend = 1;
  function blendNAV() {
    if (reducedMotion.matches || navAnimation < 1 || !shownHeights) return;
    oldHeights = shownHeights; blend = 0;
    const from = oldHeights, start = performance.now();
    const tick = now => {
      if (oldHeights !== from) return;
      blend = 1 - (1 - Math.min(1, Math.max(0, now - start) / 520)) ** 3;
      draw();
      if (blend < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function animateNAV() {
    if (!canvas || !profile || !navVisible || navStarted) return;
    navStarted = true;
    if (reducedMotion.matches) { navAnimation = 1; draw(); return; }
    const start = performance.now();
    function tick(now) {
      const p = Math.min(1, Math.max(0, now-start)/1350);
      navAnimation = reducedMotion.matches || focusedDay !== null ? 1 : p < .5 ? 4*p**3 : 1-(2-2*p)**3/2;
      draw();
      if (navAnimation < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  const safe = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const fixed = (value, suffix = '') => value == null ? '—' : `${value.toFixed(2).replace('-', '−')}${suffix}`;
  const cash = value => value == null ? '—' : money.format(value);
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
    list.innerHTML = session.trades.slice(0, 4).map(trade =>
      `<li class="session-row"><strong>${safe(marketName(trade.underlying))}</strong><b class="${tone(trade.net)}">${signedRupees(trade.net)}</b></li>`).join('');
    list.hidden = !count;
    document.querySelector('#session-empty').hidden = count !== 0;
    const link = document.querySelector('#session-ledger');
    link.href = ledgerURL(profile, session.day);
    link.textContent = count > 4 ? `View all ${count} trades in ledger` : 'View session in ledger';
    latestCard.hidden = false;
  }

  const familyLines = {Trident: 'The first model and its revision', Kestrel: 'A second family on a larger account'};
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
        <span class="family-info"><strong>${safe(family)}</strong><span>${versions.length} ${versions.length === 1 ? 'model' : 'models'}</span>${familyLines[family] ? `<span class="family-line">${familyLines[family]}</span>` : ''}</span>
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
        const capital = agent.backtest?.start ?? agent.startingCapital;
        return `<article class="version">
          <h3>${safe(agent.name)}</h3><p>${inr(capital)} starting capital${agent.hasResults ? ` · ${agent.tickReplay ? 'Tick replay' : 'Paper trading'}` : ''}</p>
          <div>${agent.hasResults ? `<a href="${report}&amp;view=ticks" aria-label="${safe(agent.name)} since 7 September">${icon('clock')}Since 7 September</a>` : ''}
            ${agent.backtest ? `<a href="${report}" aria-label="${safe(agent.name)} five-year backtest">${icon('chart')}Five-year backtest</a>` : ''}
          </div></article>`;
      }).join('') + (comparable.length > 1 ?
        `<a class="compare-family" href="${safe(performanceURL(comparable[0]))}&amp;compare=family">${icon('compare')}Compare ${safe(family)} models</a>` : '');
      dialog.showModal();
      choices.scrollTop = 0;
    };
    drawEmblems(directory);
  }

  function bindFeatured(agents, selected) {
    const choices = agents.filter(a => a.hasResults);
    const select = document.getElementById('overview-picker');
    function activate(agent) {
      requestedAgent = agent.key;
      profile = calculatePerformance(agent);
      // The same closing-NAV statistics as the performance report, so both pages show one figure.
      const {sharpe, sortino, drawdown} = periodStats(paperAccount(profile));
      Object.assign(profile, {sharpe, sortino, drawdown, markedDrawdown: profile.markedSessions ? profile.drawdown : null});
      startingCapital = profile.startingCapital;
      select.value = agent.key;
      document.getElementById('report-label').textContent = agent.name;
      document.getElementById('overview-history').href = performanceURL(agent);
      document.getElementById('overview-history').hidden = !agent.backtest;
      document.querySelector('.nav-performance').href = performanceURL(agent) + '&view=ticks';
      document.getElementById('deployment-detail').textContent = 'Simulated fills after costs';
      document.querySelector('.deployment-label').textContent = agent.tickReplay ? 'Replay of recorded ticks from' : 'Tracking from';
      document.getElementById('overview-note').textContent = (agent.tickReplay
        ? `${agent.name} was run on recorded market ticks after the event, not live. `
        : `${agent.name} trades on paper, without real money. Its published sessions are scored from the recorded order books. `) +
        'Net results include modeled fees and slippage with 50 ms order latency. ' + RESTATED;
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
    document.querySelector('#proof-sessions').textContent = profile.daily.length;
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
      currentNAV, rupees.format(startingCapital), `≈ ${money.format(profile.gross)}`, `≈ ${money.format(-profile.fees)}`, rupees.format(profile.net)
    ]);
    fillStats('#metrics', [
      profile.trades.length, fixed(profile.sharpe), fixed(profile.sortino),
      fixed(profile.profitFactor, '×'), fixed(profile.winRate == null ? null : profile.winRate * 100, '%')
    ]);
    document.querySelector('#metrics-note').textContent = 'Sharpe and Sortino use daily returns above a 3.75% annual risk-free rate, annualized over 252 sessions. Maximum drawdown uses closing NAV.' +
      (profile.markedDrawdown < profile.drawdown - 1 ? ` Counting the intraday values that were recorded, the deepest fall was ${cash(profile.markedDrawdown)}.` : '');
    renderLatestSession();
    renderStatus();
    blendNAV();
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
    const heights = values.map((value, index) => {
      if (blend === 1 || !oldHeights) return y(value);
      const at = index / last * (oldHeights.length - 1), a = Math.floor(at), b = Math.min(oldHeights.length - 1, a + 1);
      const old = oldHeights[a] + (oldHeights[b] - oldHeights[a]) * (at - a);
      return old + (y(value) - old) * blend;
    });
    shownHeights = heights;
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
    const lineColor = chartColor(`--${profile.key}`) || chartColor('--chart-accent');
    fill.addColorStop(0, `${lineColor}2e`);
    fill.addColorStop(1, `${lineColor}00`);
    ctx.beginPath();
    ctx.moveTo(x(0), bottom);
    heights.forEach((height, index) => ctx.lineTo(x(index), height));
    ctx.lineTo(x(last), bottom);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.beginPath();
    heights.forEach((height, index) => index ? ctx.lineTo(x(index), height) : ctx.moveTo(x(index), height));
    ctx.strokeStyle = lineColor;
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
    const px = x(endpoint), py = heights[a] + (heights[b]-heights[a])*(endpoint-a);
    if (focusedDay !== null) {
      ctx.beginPath(); ctx.arc(px, py, 8, 0, 2*Math.PI); ctx.fillStyle = '#315f8920'; ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(px, py, focusedDay === null ? 3.5 : 4.5, 0, 2 * Math.PI);
    ctx.fillStyle = lineColor; ctx.fill();
    if (focusedDay !== null) {ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();}
    ctx.restore();
    // The same point of light that crosses the banner draws the line.
    if (navAnimation > 0 && navAnimation < 1) {
      const tip = Math.max(left, Math.min(right, left - 4 + (right - left + 8) * navAnimation)), at = (tip - left) / (right - left) * last;
      const i = Math.min(last - 1, Math.floor(at)), height = heights[i] + (heights[i + 1] - heights[i]) * (at - i);
      for (const [radius, alpha] of [[13, '1f'], [6.5, '4d']]) { ctx.beginPath(); ctx.arc(tip, height, radius, 0, 2 * Math.PI); ctx.fillStyle = lineColor + alpha; ctx.fill(); }
      ctx.beginPath(); ctx.arc(tip, height, 2.8, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = lineColor; ctx.lineWidth = 1.6; ctx.stroke();
    }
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
    const narrowed = marketFilter.value !== 'all' || outcome !== 'all';
    document.querySelector('#ledger-reset').disabled = !day && !narrowed;
    document.querySelector('#ledger-cost').hidden = !filtered.length;
    // Charges are published per model only, so they are shown with the unfiltered ledger.
    document.querySelector('#cost-total').textContent = `≈ ${money.format(profile.fees)}`;
    document.querySelector('#cost-item').hidden = Boolean(day) || narrowed;
    document.querySelector('#net-label').textContent = narrowed ? 'Filtered net P&L' : day ? 'Session net P&L' : 'Total net P&L';
    const net = netTotal(filtered);
    const result = document.querySelector('#ledger-net');
    result.textContent = signedRupees(net);
    result.className = tone(net);
    const emptyMessage = day && !session ? 'No recorded session on this date.'
      : day && !matchingDay.length ? 'No trades closed in this session.' : 'No trades match these filters.';
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    tradePage = Math.min(tradePage, pages - 1);
    const start = tradePage * PAGE_SIZE;
    const rows = filtered.slice(start, start + PAGE_SIZE);
    ledger.innerHTML = `<div class="ledger-scroll"><table><thead><tr><th scope="col">Session</th><th scope="col">Market</th><th scope="col" class="number">Net P&amp;L</th></tr></thead><tbody>
      ${rows.map(trade => `<tr><td><strong>${dated.format(new Date(trade.day))}</strong></td><td>${safe(marketName(trade.underlying))}</td>
      <td class="number ${tone(trade.net)}"><strong>${signedRupees(trade.net)}</strong></td></tr>`).join('') || `<tr><td colspan="3" class="ledger-empty">${emptyMessage}</td></tr>`}
      </tbody></table></div><div class="pagination"><p role="status">${rows.length ? `${start + 1}–${start + rows.length} of ${filtered.length} trades` : '0 matching trades'}</p><div><button class="row-button" type="button" data-page="previous" ${tradePage === 0 ? 'disabled' : ''}>${icon('previous')}Previous</button><span class="page-indicator">${tradePage+1} / ${pages}</span><button class="row-button" type="button" data-page="next" ${tradePage + 1 >= pages ? 'disabled' : ''}>Next${icon('next')}</button></div></div>`;
    if (focusAction) {
      const next = ledger.querySelector(`[data-page="${focusAction}"]:not(:disabled)`) ?? ledger.querySelector('[data-page]:not(:disabled)');
      next?.focus({preventScroll:true});
    }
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
      if (canvas && agent?.hasResults) {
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
        trades = [...profile.trades].reverse();
        document.querySelector('#ledger-filters').hidden = false;
        document.querySelector('#ledger-agent-name').textContent = profile.name;
        document.querySelector('#ledger-performance').href = performanceURL(profile) + '&view=ticks';
        document.querySelector('#ledger-performance').hidden = false;
        const selectedDay = new URLSearchParams(location.search).get('day');
        const days = profile.daily.map(d => d.day).reverse();
        if (selectedDay && /^\d{4}-\d{2}-\d{2}$/.test(selectedDay) &&
            Number.isFinite(Date.parse(selectedDay)) && !days.includes(selectedDay)) days.unshift(selectedDay);
        dateFilter.replaceChildren(new Option('All sessions', ''),
          ...days.map(day => new Option(dated.format(new Date(day)), day)));
        if (days.includes(selectedDay)) dateFilter.value = selectedDay;
        document.querySelector('.nav-performance').href = performanceURL(profile) + '&view=ticks';
        const chosenMarket = marketFilter.value;
        const markets = [...new Set([...profile.markets, ...trades.map(trade => trade.underlying)].filter(Boolean))];
        marketFilter.replaceChildren(new Option('All markets', 'all'),
          ...markets.map(market => new Option(marketName(market), market)));
        if (markets.includes(chosenMarket)) marketFilter.value = chosenMarket;
        renderLedger();
      }
      snapshotText = text;
    } catch (error) {
      console.error(error);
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
  }, {threshold: .35}).observe(canvas);
  const ambient = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('is-in-view', entry.isIntersecting);
  }, {threshold: .08});
  document.querySelectorAll('.performance-analysis-cta,.analysis-hero,.analysis-next').forEach(el=>ambient.observe(el));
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
