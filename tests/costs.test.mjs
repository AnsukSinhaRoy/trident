import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roundTrip, breakEvenMove, RATES} from '../dist/cost-model.mjs';

test('a round trip matches a hand calculation', () => {
  // Buy 1,000 at 100 and sell at 110: turnover 2,10,000, of which 1,10,000 is the sale.
  const {charges, total, gross, net} = roundTrip({buy: 100, sell: 110, units: 1000});
  assert.equal(charges.brokerage, 40);
  assert.equal(charges.stt, 165);
  assert.equal(charges.exchange.toFixed(3), '74.613');
  assert.equal(charges.sebi.toFixed(2), '0.21');
  assert.equal(charges.stamp.toFixed(2), '3.00');
  assert.equal(charges.gst.toFixed(4), '20.6681');
  assert.equal(gross, 10000);
  assert.equal(total.toFixed(2), '303.49');
  assert.equal(net.toFixed(2), '9696.51');
});

test('the break-even move is the first paisa that covers the charges', () => {
  for (const trade of [{buy: 100, units: 1000}, {buy: 12.5, units: 75}, {buy: 640, units: 300}]) {
    const move = breakEvenMove(trade);
    assert.ok(roundTrip({...trade, sell: trade.buy + move}).net >= 0);
    assert.ok(roundTrip({...trade, sell: trade.buy + move - .01}).net < 0);
  }
});

test('the calculator uses the rates the page publishes', () => {
  const page = readFileSync(new URL('../dist/execution.html', import.meta.url), 'utf8');
  const shown = term => page.match(new RegExp(`<dt>${term}</dt><dd>([^<]*)</dd>`))[1];
  const percent = term => Number(shown(term).match(/([\d.]+)%/)[1]) / 100;
  assert.equal(Number(shown('Brokerage').match(/₹(\d+)/)[1]), RATES.brokerage);
  assert.ok(Math.abs(percent('STT') - RATES.stt) < 1e-12);
  assert.ok(Math.abs(percent('Exchange transaction charge') - RATES.exchange) < 1e-12);
  assert.ok(Math.abs(percent('SEBI fee') - RATES.sebi) < 1e-12);
  assert.ok(Math.abs(percent('Stamp duty') - RATES.stamp) < 1e-12);
  assert.ok(Math.abs(percent('GST') - RATES.gst) < 1e-12);
});
