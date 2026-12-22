const initialAgent = {
  family: 'Trident',
  deployed: '2026-09-07',
  markets: ['NIFTY', 'BANKNIFTY'],
  status: 'First prototype',
  description: 'An automated options agent that uses live market data and simulates order fills.'
};

const publicKey = id => id === 'trident' ? 'trident-1' : id;

export function readAgents(text) {
  const snapshot = JSON.parse(text);
  if (snapshot.version !== 3 || !Array.isArray(snapshot.profiles)) throw new Error('Invalid research archive');
  return snapshot.profiles.map(raw => {
    const defaults = raw.id === 'trident' || raw.id === 'trident-1' ? initialAgent : {};
    const sessions = Array.isArray(raw.sessions) ? raw.sessions : [];
    const trades = Array.isArray(raw.trades) ? raw.trades : [];
    const startingCapital = raw.startingCapital ?? snapshot.startingCapital;
    const totals = { gross: 0, charges: 0, itemised: 0, chargeMix: {}, ...raw.totals };
    const profile = { ...defaults, ...raw, sessions, trades, startingCapital, totals };
    profile.key = publicKey(raw.id);
    // Trades in common are counted before contract details are withheld.
    profile.shared = Object.fromEntries((snapshot.sharedTrades ?? []).filter(s => s.a === raw.id || s.b === raw.id)
      .map(s => [publicKey(s.a === raw.id ? s.b : s.a), s.count]));
    profile.family ||= raw.name;
    profile.markets ||= [...new Set(trades.map(trade => trade.underlying).filter(Boolean))];
    profile.hasResults = sessions.length > 0 && Number.isFinite(startingCapital) && startingCapital > 0;
    return profile;
  });
}

export function selectAgent(agents, id) {
  if (id !== null) return agents.find(agent => id === agent.key || id === agent.id);
  return agents.find(agent => agent.key === 'trident-2')
    ?? agents.find(agent => agent.key === 'trident-1') ?? agents[0];
}

export function performanceURL(agent) {
  return `performance.html?${new URLSearchParams({ agent: agent.key })}`;
}

export function ledgerURL(agent, day) {
  const params = new URLSearchParams({ agent: agent.key });
  if (day) params.set('day', day);
  return `execution.html?${params}#ledger`;
}

export function setModelOptions(select, agents) {
  const groups = new Map();
  for (const agent of agents) {
    if (!groups.has(agent.family)) {
      const group = document.createElement('optgroup');
      group.label = agent.family;
      groups.set(agent.family, group);
    }
    groups.get(agent.family).append(new Option(agent.name, agent.key));
  }
  select.replaceChildren(...groups.values());
}

export function configureAgentPicker(form, agents, selected, destination) {
  const select = form.querySelector('select');
  setModelOptions(select, agents);
  if (!selected) {
    const placeholder = new Option('Choose a model', '', true, true);
    placeholder.disabled = true;
    select.prepend(placeholder);
  }
  if (selected) select.value = selected.key;
  form.hidden = agents.length === 0 || (agents.length === 1 && Boolean(selected));
  select.onchange = () => {
    const next = selectAgent(agents, select.value);
    if (next) location.assign(destination(next));
  };
}

export function latestSession(profile) {
  const session = profile.daily.at(-1);
  // The archive lists trades in closing order, without publishing the times.
  const trades = [...profile.trades].reverse().filter(trade => trade.day === session.day);
  return { ...session, trades };
}

export const netTotal = trades => trades.reduce((sum, t) => sum + Math.round(t.net * 100), 0) / 100;
