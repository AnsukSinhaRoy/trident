// The published charge schedule applied to one round trip: buy a long option, then sell it.
// Rates match the table on the methodology page.
export const RATES = {brokerage: 20, stt: .0015, exchange: .0003553, sebi: .000001, stamp: .00003, gst: .18};

export function roundTrip({buy, sell, units}) {
  const bought = buy * units, sold = sell * units, turnover = bought + sold;
  const brokerage = 2 * RATES.brokerage, exchange = turnover * RATES.exchange, sebi = turnover * RATES.sebi;
  const charges = {brokerage, stt: Math.round(sold * RATES.stt), exchange, sebi, stamp: bought * RATES.stamp,
    gst: (brokerage + exchange + sebi) * RATES.gst};
  const total = Object.values(charges).reduce((a, b) => a + b, 0), gross = sold - bought;
  return {charges, total, gross, net: gross - total};
}

// Smallest price rise per unit, to the paisa, that leaves the round trip no worse than flat.
export function breakEvenMove({buy, units}) {
  let lo = 0, hi = 1;
  while (roundTrip({buy, sell: buy + hi / 100, units}).net < 0) hi *= 2;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (roundTrip({buy, sell: buy + mid / 100, units}).net < 0) lo = mid + 1; else hi = mid;
  }
  return lo / 100;
}
