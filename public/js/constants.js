import { $, parseAmount } from './util.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Constants
// ════════════════════════════════════════════════════════════
export const COLORS = ['#5145E5', '#E5487D', '#0A9B6B', '#E08A00', '#2F7DE1', '#8B45E0', '#D9383E', '#0F9AA8', '#EA6A1F', '#5E9E12', '#0891B2', '#C2399E'];

export const CATS = {
    food:          { i: 'c_food',      l: tr('Restaurants'),   t: '#EA580C' },
    groceries:     { i: 'c_cart',      l: tr('Groceries'),     t: '#16A34A' },
    drinks:        { i: 'c_drinks',    l: tr('Drinks'),        t: '#D97706' },
    transport:     { i: 'c_car',       l: tr('Transport'),     t: '#2563EB' },
    fuel:          { i: 'c_fuel',      l: tr('Fuel'),          t: '#DC2626' },
    lodging:       { i: 'c_bed',       l: tr('Accommodation'), t: '#7C3AED' },
    housing:       { i: 'c_home',      l: tr('Rent'),          t: '#9333EA' },
    utilities:     { i: 'c_zap',       l: tr('Utilities'),     t: '#CA8A04' },
    entertainment: { i: 'c_ticket',    l: tr('Entertainment'), t: '#DB2777' },
    shopping:      { i: 'c_bag',       l: tr('Shopping'),      t: '#C026D3' },
    travel:        { i: 'c_plane',     l: tr('Flights'),       t: '#0284C7' },
    health:        { i: 'c_heart',     l: tr('Health'),        t: '#E11D48' },
    gifts:         { i: 'c_gift',      l: tr('Gifts'),         t: '#F43F5E' },
    fees:          { i: 'c_receipt',   l: tr('Fees & tips'),   t: '#64748B' },
    other:         { i: 'c_box',       l: tr('Other'),         t: '#78716C' },
    transfer:      { i: 'c_transfer',  l: tr('Payment'),       t: '#059669' },
};
export const CAT_KEYWORDS = {
    food: 'restaurant dinner lunch breakfast brunch pizza sushi burger cafe café coffee meal food takeout take-out bbq ramen tacos bakery brunch dessert souper dîner déjeuner resto restaurant café pizza poutine',
    groceries: 'grocery groceries supermarket market costco walmart aldi lidl safeway trader whole foods tesco loblaws épicerie marché',
    drinks: 'bar beer beers drinks wine pub cocktail cocktails club bière vin apéro',
    transport: 'uber lyft taxi cab bus train metro subway parking toll ferry tram transit ride car rental taxi autobus métro stationnement péage traversier location',
    fuel: 'gas fuel petrol diesel charging essence carburant recharge',
    lodging: 'hotel airbnb hostel motel accommodation cabin resort lodge vrbo booking hôtel chalet auberge hébergement',
    housing: 'rent mortgage deposit loyer hypothèque',
    utilities: 'electric electricity water internet wifi phone utilities hydro heating bill électricité eau internet téléphone chauffage facture',
    entertainment: 'movie movies cinema concert tickets ticket museum show game netflix spotify ski lift park bowling karaoke cinéma film spectacle billets billet musée jeu ski',
    shopping: 'shopping clothes amazon store mall magasinage vêtements',
    travel: 'flight flights airline plane airport visa vol vols avion aéroport',
    health: 'pharmacy doctor medicine hospital dentist pharmacie médecin médicaments hôpital dentiste',
    gifts: 'gift present birthday cadeau anniversaire',
    fees: 'fee fees tip tips insurance tax commission frais pourboire assurance taxe',
};
export const CAT_INDEX = Object.entries(CAT_KEYWORDS).flatMap(([k, words]) => words.split(' ').map((w) => [w, k]));

export const CURRENCIES = [
    ['USD', tr('US Dollar')], ['EUR', tr('Euro')], ['GBP', tr('British Pound')], ['CAD', tr('Canadian Dollar')], ['AUD', tr('Australian Dollar')],
    ['NZD', tr('New Zealand Dollar')], ['JPY', tr('Japanese Yen')], ['CNY', tr('Chinese Yuan')], ['HKD', tr('Hong Kong Dollar')], ['SGD', tr('Singapore Dollar')],
    ['INR', tr('Indian Rupee')], ['KRW', tr('South Korean Won')], ['CHF', tr('Swiss Franc')], ['SEK', tr('Swedish Krona')], ['NOK', tr('Norwegian Krone')],
    ['DKK', tr('Danish Krone')], ['PLN', tr('Polish Złoty')], ['CZK', tr('Czech Koruna')], ['HUF', tr('Hungarian Forint')], ['MXN', tr('Mexican Peso')],
    ['BRL', tr('Brazilian Real')], ['ARS', tr('Argentine Peso')], ['CLP', tr('Chilean Peso')], ['COP', tr('Colombian Peso')], ['PEN', tr('Peruvian Sol')],
    ['ZAR', tr('South African Rand')], ['TRY', tr('Turkish Lira')], ['AED', tr('UAE Dirham')], ['SAR', tr('Saudi Riyal')], ['ILS', tr('Israeli Shekel')],
    ['THB', tr('Thai Baht')], ['VND', tr('Vietnamese Dong')], ['IDR', tr('Indonesian Rupiah')], ['MYR', tr('Malaysian Ringgit')], ['PHP', tr('Philippine Peso')],
    ['TWD', tr('Taiwan Dollar')], ['ISK', tr('Icelandic Króna')], ['EGP', tr('Egyptian Pound')], ['MAD', tr('Moroccan Dirham')], ['NGN', tr('Nigerian Naira')], ['KES', tr('Kenyan Shilling')],
];
// Canadian sales tax (2026). Parts are rounded separately, like on a receipt.
export const TAXES = {
    QC: { l: tr('Québec'), d: tr('GST 5% + QST 9.975%'), p: [0.05, 0.09975] },
    ON: { l: tr('Ontario'), d: tr('HST 13%'), p: [0.13] },
    BC: { l: tr('British Columbia'), d: tr('GST 5% + PST 7%'), p: [0.05, 0.07] },
    AB: { l: tr('Alberta'), d: tr('GST 5%'), p: [0.05] },
    MB: { l: tr('Manitoba'), d: tr('GST 5% + RST 7%'), p: [0.05, 0.07] },
    SK: { l: tr('Saskatchewan'), d: tr('GST 5% + PST 6%'), p: [0.05, 0.06] },
    NS: { l: tr('Nova Scotia'), d: tr('HST 14%'), p: [0.14] },
    NB: { l: tr('New Brunswick'), d: tr('HST 15%'), p: [0.15] },
    NL: { l: tr('Newfoundland & Labrador'), d: tr('HST 15%'), p: [0.15] },
    PE: { l: tr('Prince Edward Island'), d: tr('HST 15%'), p: [0.15] },
    YT: { l: tr('Yukon'), d: tr('GST 5%'), p: [0.05] },
    NT: { l: tr('Northwest Territories'), d: tr('GST 5%'), p: [0.05] },
    NU: { l: tr('Nunavut'), d: tr('GST 5%'), p: [0.05] },
    custom: { l: tr('Custom rate'), d: '', p: null },
};
export const pctStr = (r) => `${(Math.round(r * 100000) / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 3 })}${LANG === 'fr' ? '\u00a0' : ''}%`;
export const taxParts = (region, customPct) => region === 'custom' ? (parseAmount(customPct) > 0 ? [Math.round(parseAmount(customPct) * 1000) / 100000] : null) : TAXES[region]?.p || null;
export const taxAmount = (subtotal, parts) => parts.reduce((t, r) => t + Math.round(subtotal * r), 0);
export const TIP_PRESETS = [10, 15, 18, 20];
export const tipLabel = (tip) => tip.kind === 'pct' ? tr(tip.afterTax ? 'Tip {pct} (after tax)' : 'Tip {pct}', { pct: pctStr(tip.value / 100) }) : tr('Tip');
export const taxLabel = (tax) => tax.region === 'custom' ? tr('Tax {pct}', { pct: pctStr(tax.rate) }) : `${tax.region} · ${TAXES[tax.region]?.d || pctStr(tax.rate)}`;

export const GROUP_EMOJI = ['✈️', '🏖️', '🏔️', '🏕️', '🏠', '🍕', '🍻', '🎉', '🚗', '⛷️', '🎮', '🎓', '💼', '❤️', '👨‍👩‍👧', '🛒', '🎁', '⚽', '🎵', '🌴', '🗽', '🍜', '🐶', '📦'];

export const I = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.2A8 8 0 1 1 21 12z"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V9M10 13h4"/>',
    database: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    cloud: '<path d="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>',
    shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M17 6l3 3M14.5 8.5l2 2"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    userPlus: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    camera: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.8l1.4-2h6.6l1.4 2h1.8A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
    receipt: '<path d="M6 2.5h12v19l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 7.5h6M9 11h6M9 14.5h4"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3.5 3.5 0 0 0 6 0L5 7zM19 7l-3 7a3.5 3.5 0 0 0 6 0l-3-7z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17V11M13 17V7M18 17v-4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M17.9 17.9A10 10 0 0 1 12 19c-6.5 0-10-7-10-7a18 18 0 0 1 4.1-5M9.9 5.2A9 9 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.2M14.1 14.2a3 3 0 1 1-4.2-4.2M2 2l20 20"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12A9 9 0 0 1 18.5 5.8L21 8M21 3v5h-5M3 21v-5h5"/>',
    share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>',
    minus: '<path d="M5 12h14"/>',
    door: '<path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M10 17l-5-5 5-5M5 12h11"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    wifiOff: '<path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4.2-2.7M10.7 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 5.2-2.8M17.4 12.4A10 10 0 0 1 19 12.9M12 20h.01"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
    userMinus: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 11h6"/>',
    up: '<path d="M7 17 17 7M8 7h9v9"/>',
    down: '<path d="M17 7 7 17M16 17H7V8"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    filter: '<path d="M3 5h18M6 12h12M10 19h4"/>',
    c_food: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7"/>',
    c_cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5.1"/>',
    c_drinks: '<path d="M17 11h1a3 3 0 0 1 0 6h-1M9 12v6M13 12v6M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8M5 8a2.5 2.5 0 0 1 .5-5c.8 0 1.5.5 2.5.5S9.5 2 11 2s2 1.5 3 1.5 1.7-.5 2.5-.5a2.5 2.5 0 0 1 .5 5z"/>',
    c_car: '<path d="M19 17h2a1 1 0 0 0 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3A2.5 2.5 0 0 0 12 7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4a1 1 0 0 0 1 1h2M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    c_fuel: '<path d="M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"/>',
    c_bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
    c_home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    c_zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    c_ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM13 5v2M13 17v2M13 11v2"/>',
    c_bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
    c_plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    c_heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/><path d="M3.2 12h4.3l1.5-3 3 6 1.5-3h7.3"/>',
    c_gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    c_receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    c_box: '<path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="M3.3 7 12 12l8.7-5M12 22V12M7.5 4.2l9 5.2"/>',
    c_transfer: '<path d="M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
};
export const catOf = (key) => CATS[key] || CATS.other;
export const catTile = (key, cls = 'x-ic') => { const c = catOf(key); return `<span class="${cls}" style="--tint:${c.t}">${icon(c.i)}</span>`; };
export const illo = (name, tone = '') => `<div class="art ${tone}"><span class="art-ring"></span>${icon(name)}</div>`;
// Soft colour for a group's emoji tile, stable per group.
export const G_TINTS = ['#6D5DF6', '#E5487D', '#0EA5E9', '#10B981', '#F59E0B', '#8B5CF6', '#EF4444', '#14B8A6', '#F97316', '#84CC16'];
export const gTint = (seed) => { let h = 0; for (const ch of String(seed)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return G_TINTS[h % G_TINTS.length]; };
export const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
