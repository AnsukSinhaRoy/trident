import { calculatePerformance } from './metrics.mjs?v=session-net';

const initialAgent = {
  family: 'Trident',
  deployed: '2026-09-07',
  markets: ['NIFTY', 'BANKNIFTY'],
  status: 'First prototype',
  description: 'An automated options agent that uses live market data and simulates order fills.'
};

export function readAgents(text) {
  const snapshot = JSON.parse(text);
  if (snapshot.version !== 2 || !Array.isArray(snapshot.profiles)) throw new Error('Invalid research archive');
  return snapshot.profiles.map(raw => {
    const defaults = raw.id === 'trident' || raw.id === 'trident-1' ? initialAgent : {};
    const sessions = Array.isArray(raw.sessions) ? raw.sessions : [];
    const trades = Array.isArray(raw.trades) ? raw.trades : [];
    const startingCapital = raw.startingCapital ?? snapshot.startingCapital;
    const profile = { ...defaults, ...raw, sessions, trades, startingCapital };
    profile.key = raw.id === 'trident' ? 'trident-1' : raw.id;
    profile.family ||= raw.name;
    profile.markets ||= [...new Set(trades.map(trade => trade.underlying).filter(Boolean))];
    profile.hasResults = sessions.length > 0 && Number.isFinite(startingCapital) && startingCapital > 0;
    return profile;
  });
}

export function selectAgent(agents, id) {
  if (id !== null) return agents.find(agent => id === agent.key || id === agent.id);
  return agents.find(agent => agent.key === 'trident-1') ?? agents[0];
}

export function performanceURL(agent) {
  return `performance.html?${new URLSearchParams({ agent: agent.key })}`;
}

export function ledgerURL(agent, day) {
  const params = new URLSearchParams({ agent: agent.key });
  if (day) params.set('day', day);
  return `execution.html?${params}#ledger`;
}

export function configureAgentPicker(form, agents, selected, destination) {
  const select = form.querySelector('select');
  const options = agents.map(agent => new Option(agent.name, agent.key));
  if (!selected) {
    const placeholder = new Option('Choose an agent', '', true, true);
    placeholder.disabled = true;
    options.unshift(placeholder);
  }
  select.replaceChildren(...options);
  if (selected) select.value = selected.key;
  form.hidden = agents.length === 0 || (agents.length === 1 && Boolean(selected));
  select.onchange = () => {
    const next = selectAgent(agents, select.value);
    if (next) location.assign(destination(next));
  };
}

export function latestSession(profile) {
  const session = profile.daily.at(-1);
  const trades = [...profile.trades].reverse()
    .filter(trade => trade.day === session.day)
    .sort((a, b) => (b.exit ?? -Infinity) - (a.exit ?? -Infinity));
  return { ...session, trades };
}

export function compareAgents(primary, other) {
  const second = calculatePerformance(other);
  const secondDates = new Map(second.daily.map(({ day }, index) => [day, index]));
  const common = primary.daily.flatMap(({ day }, i) => {
    const j = secondDates.get(day);
    return j === undefined ? [] : [{ day, i, j }];
  });
  if (!common.length) return null;

  const first = common[0];
  const firstStart = primary.startingCapital + (primary.daily[first.i - 1]?.equity ?? 0);
  const secondStart = second.startingCapital + (second.daily[first.j - 1]?.equity ?? 0);
  if (firstStart <= 0 || secondStart <= 0) return null;

  const values = common.map(({ i, j }) => [
    100 * (primary.startingCapital + primary.daily[i].equity) / firstStart,
    100 * (second.startingCapital + second.daily[j].equity) / secondStart
  ]);
  const stats = [0, 1].map(index => {
    let peak = 100;
    let drawdown = 0;
    for (const row of values) {
      peak = Math.max(peak, row[index]);
      drawdown = Math.min(drawdown, row[index] / peak - 1);
    }
    return { netReturn: values.at(-1)[index] / 100 - 1, drawdown };
  });
  return { days: common.map(({ day }) => day), values: [[100, 100], ...values], stats };
}
