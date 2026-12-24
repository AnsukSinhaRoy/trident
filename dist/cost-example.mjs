// Worked example on the methodology page. The numbers are the reader's own, not a model's.
import {roundTrip, breakEvenMove} from './cost-model.mjs';

const $ = id => document.getElementById(id);
const rupees = new Intl.NumberFormat('en-IN', {style: 'currency', currency: 'INR'});
const money = n => rupees.format(n).replace('-', '−');
const names = {brokerage: 'Brokerage', stt: 'STT', exchange: 'Exchange charge', sebi: 'SEBI fee', stamp: 'Stamp duty', gst: 'GST'};
const form = $('cost-example-form');

function update() {
  const [buy, sell, units] = ['example-buy', 'example-sell', 'example-units'].map(id => $(id).valueAsNumber);
  const valid = buy > 0 && sell >= 0 && Number.isInteger(units) && units > 0 && form.checkValidity();
  $('example-error').hidden = valid;
  if (!valid) {
    for (const dd of $('example-charges').querySelectorAll('dd')) dd.textContent = '—';
    $('example-summary').textContent = '';
    return;
  }
  const {charges, total, gross, net} = roundTrip({buy, sell, units}), move = breakEvenMove({buy, units});
  $('example-charges').innerHTML = Object.entries(charges).map(([key, value]) =>
    `<div><dt>${names[key]}</dt><dd>${money(value)}</dd></div>`).join('') +
    `<div class="total"><dt>Total charges</dt><dd>${money(total)}</dd></div>`;
  $('example-summary').innerHTML = `Gross ${money(gross)}, less ${money(total)} in charges, leaves <strong>${money(net)}</strong>. ` +
    `The price has to rise by ${money(move)} per unit, or ${(move / buy * 100).toFixed(2)}%, before this trade covers its charges.`;
}
form.addEventListener('input', update);
form.addEventListener('submit', event => event.preventDefault());
update();
