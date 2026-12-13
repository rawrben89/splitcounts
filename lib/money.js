'use strict';
// Currencies, exact allocation and Canadian sales tax. Pure functions, no I/O.

const CURRENCIES = new Set(['USD','EUR','GBP','CAD','AUD','NZD','JPY','CNY','HKD','SGD','INR','KRW','CHF','SEK','NOK','DKK','PLN','CZK','HUF','MXN','BRL','ARS','CLP','COP','PEN','ZAR','TRY','AED','SAR','ILS','THB','VND','IDR','MYR','PHP','TWD','ISK','EGP','MAD','NGN','KES']);

// Canadian sales tax by province/territory (2026). Components are rounded separately, like on a receipt.
const TAX_REGIONS = {
  QC: [0.05, 0.09975], ON: [0.13], BC: [0.05, 0.07], AB: [0.05], MB: [0.05, 0.07], SK: [0.05, 0.06],
  NS: [0.14], NB: [0.15], NL: [0.15], PE: [0.15], YT: [0.05], NT: [0.05], NU: [0.05],
};
const taxOn = (subtotal, parts) => parts.reduce((t, r) => t + Math.round(subtotal * r), 0);

const CATEGORIES = new Set(['food','groceries','drinks','transport','fuel','lodging','housing','utilities','entertainment','shopping','travel','health','gifts','fees','other']);

const digitsCache = {};
function currencyDigits(code) {
  if (!(code in digitsCache)) {
    digitsCache[code] = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
  }
  return digitsCache[code];
}
const fmtCache = {};
function fmtMoney(minor, code, lang = 'en') {
  const k = `${lang}:${code}`;
  fmtCache[k] ||= new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en', { style: 'currency', currency: code });
  return fmtCache[k].format(minor / 10 ** currencyDigits(code));
}

// Largest-remainder allocation: split `total` minor units by `weights`, exactly.
// Returns null when the weights are all zero (the caller decides what that means).
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return null;
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => (abs * w) / sum);
  const out = raw.map(Math.floor);
  let rest = abs - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k][1]]++;
  return out.map((x) => x * sign);
}

module.exports = { CURRENCIES, TAX_REGIONS, CATEGORIES, taxOn, currencyDigits, fmtMoney, allocate };
