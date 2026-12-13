'use strict';
/* SplitCount client: vanilla JS single-page app (no build step, CSP-friendly: no inline handlers). */

// ════════════════════════════════════════════════════════════
//  Constants
// ════════════════════════════════════════════════════════════
const COLORS = ['#5145E5', '#E5487D', '#0A9B6B', '#E08A00', '#2F7DE1', '#8B45E0', '#D9383E', '#0F9AA8', '#EA6A1F', '#5E9E12', '#0891B2', '#C2399E'];

const CATS = {
    food:          { i: 'c_food',      l: 'Restaurants',   t: '#EA580C' },
    groceries:     { i: 'c_cart',      l: 'Groceries',     t: '#16A34A' },
    drinks:        { i: 'c_drinks',    l: 'Drinks',        t: '#D97706' },
    transport:     { i: 'c_car',       l: 'Transport',     t: '#2563EB' },
    fuel:          { i: 'c_fuel',      l: 'Fuel',          t: '#DC2626' },
    lodging:       { i: 'c_bed',       l: 'Accommodation', t: '#7C3AED' },
    housing:       { i: 'c_home',      l: 'Rent',          t: '#9333EA' },
    utilities:     { i: 'c_zap',       l: 'Utilities',     t: '#CA8A04' },
    entertainment: { i: 'c_ticket',    l: 'Entertainment', t: '#DB2777' },
    shopping:      { i: 'c_bag',       l: 'Shopping',      t: '#C026D3' },
    travel:        { i: 'c_plane',     l: 'Flights',       t: '#0284C7' },
    health:        { i: 'c_heart',     l: 'Health',        t: '#E11D48' },
    gifts:         { i: 'c_gift',      l: 'Gifts',         t: '#F43F5E' },
    fees:          { i: 'c_receipt',   l: 'Fees & tips',   t: '#64748B' },
    other:         { i: 'c_box',       l: 'Other',         t: '#78716C' },
    transfer:      { i: 'c_transfer',  l: 'Payment',       t: '#059669' },
};
const CAT_KEYWORDS = {
    food: 'restaurant dinner lunch breakfast brunch pizza sushi burger cafe café coffee meal food takeout take-out bbq ramen tacos bakery brunch dessert',
    groceries: 'grocery groceries supermarket market costco walmart aldi lidl safeway trader whole foods tesco loblaws',
    drinks: 'bar beer beers drinks wine pub cocktail cocktails club',
    transport: 'uber lyft taxi cab bus train metro subway parking toll ferry tram transit ride car rental',
    fuel: 'gas fuel petrol diesel charging',
    lodging: 'hotel airbnb hostel motel accommodation cabin resort lodge vrbo booking',
    housing: 'rent mortgage deposit',
    utilities: 'electric electricity water internet wifi phone utilities hydro heating bill',
    entertainment: 'movie movies cinema concert tickets ticket museum show game netflix spotify ski lift park bowling karaoke',
    shopping: 'shopping clothes amazon store mall',
    travel: 'flight flights airline plane airport visa',
    health: 'pharmacy doctor medicine hospital dentist',
    gifts: 'gift present birthday',
    fees: 'fee fees tip tips insurance tax commission',
};
const CAT_INDEX = Object.entries(CAT_KEYWORDS).flatMap(([k, words]) => words.split(' ').map((w) => [w, k]));

const CURRENCIES = [
    ['USD', 'US Dollar'], ['EUR', 'Euro'], ['GBP', 'British Pound'], ['CAD', 'Canadian Dollar'], ['AUD', 'Australian Dollar'],
    ['NZD', 'New Zealand Dollar'], ['JPY', 'Japanese Yen'], ['CNY', 'Chinese Yuan'], ['HKD', 'Hong Kong Dollar'], ['SGD', 'Singapore Dollar'],
    ['INR', 'Indian Rupee'], ['KRW', 'South Korean Won'], ['CHF', 'Swiss Franc'], ['SEK', 'Swedish Krona'], ['NOK', 'Norwegian Krone'],
    ['DKK', 'Danish Krone'], ['PLN', 'Polish Złoty'], ['CZK', 'Czech Koruna'], ['HUF', 'Hungarian Forint'], ['MXN', 'Mexican Peso'],
    ['BRL', 'Brazilian Real'], ['ARS', 'Argentine Peso'], ['CLP', 'Chilean Peso'], ['COP', 'Colombian Peso'], ['PEN', 'Peruvian Sol'],
    ['ZAR', 'South African Rand'], ['TRY', 'Turkish Lira'], ['AED', 'UAE Dirham'], ['SAR', 'Saudi Riyal'], ['ILS', 'Israeli Shekel'],
    ['THB', 'Thai Baht'], ['VND', 'Vietnamese Dong'], ['IDR', 'Indonesian Rupiah'], ['MYR', 'Malaysian Ringgit'], ['PHP', 'Philippine Peso'],
    ['TWD', 'Taiwan Dollar'], ['ISK', 'Icelandic Króna'], ['EGP', 'Egyptian Pound'], ['MAD', 'Moroccan Dirham'], ['NGN', 'Nigerian Naira'], ['KES', 'Kenyan Shilling'],
];
// Canadian sales tax (2026). Parts are rounded separately, like on a receipt.
const TAXES = {
    QC: { l: 'Québec', d: 'GST 5% + QST 9.975%', p: [0.05, 0.09975] },
    ON: { l: 'Ontario', d: 'HST 13%', p: [0.13] },
    BC: { l: 'British Columbia', d: 'GST 5% + PST 7%', p: [0.05, 0.07] },
    AB: { l: 'Alberta', d: 'GST 5%', p: [0.05] },
    MB: { l: 'Manitoba', d: 'GST 5% + RST 7%', p: [0.05, 0.07] },
    SK: { l: 'Saskatchewan', d: 'GST 5% + PST 6%', p: [0.05, 0.06] },
    NS: { l: 'Nova Scotia', d: 'HST 14%', p: [0.14] },
    NB: { l: 'New Brunswick', d: 'HST 15%', p: [0.15] },
    NL: { l: 'Newfoundland & Labrador', d: 'HST 15%', p: [0.15] },
    PE: { l: 'Prince Edward Island', d: 'HST 15%', p: [0.15] },
    YT: { l: 'Yukon', d: 'GST 5%', p: [0.05] },
    NT: { l: 'Northwest Territories', d: 'GST 5%', p: [0.05] },
    NU: { l: 'Nunavut', d: 'GST 5%', p: [0.05] },
    custom: { l: 'Custom rate', d: '', p: null },
};
const pctStr = (r) => `${Math.round(r * 100000) / 1000}%`;
const taxParts = (region, customPct) => region === 'custom' ? (parseAmount(customPct) > 0 ? [Math.round(parseAmount(customPct) * 1000) / 100000] : null) : TAXES[region]?.p || null;
const taxAmount = (subtotal, parts) => parts.reduce((t, r) => t + Math.round(subtotal * r), 0);
const TIP_PRESETS = [10, 15, 18, 20];
const tipLabel = (tip) => tip.kind === 'pct' ? `Tip ${Math.round(tip.value * 100) / 100}%${tip.afterTax ? ' (after tax)' : ''}` : 'Tip';
const taxLabel = (tax) => tax.region === 'custom' ? `Tax ${pctStr(tax.rate)}` : `${tax.region} · ${TAXES[tax.region]?.d || pctStr(tax.rate)}`;

const GROUP_EMOJI = ['✈️', '🏖️', '🏔️', '🏕️', '🏠', '🍕', '🍻', '🎉', '🚗', '⛷️', '🎮', '🎓', '💼', '❤️', '👨‍👩‍👧', '🛒', '🎁', '⚽', '🎵', '🌴', '🗽', '🍜', '🐶', '📦'];

const I = {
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
const catOf = (key) => CATS[key] || CATS.other;
const catTile = (key, cls = 'x-ic') => { const c = catOf(key); return `<span class="${cls}" style="--tint:${c.t}">${icon(c.i)}</span>`; };
const illo = (name, tone = '') => `<div class="art ${tone}"><span class="art-ring"></span>${icon(name)}</div>`;
// Soft colour for a group's emoji tile, stable per group.
const G_TINTS = ['#6D5DF6', '#E5487D', '#0EA5E9', '#10B981', '#F59E0B', '#8B5CF6', '#EF4444', '#14B8A6', '#F97316', '#84CC16'];
const gTint = (seed) => { let h = 0; for (const ch of String(seed)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return G_TINTS[h % G_TINTS.length]; };
const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

// ════════════════════════════════════════════════════════════
//  Utilities
// ════════════════════════════════════════════════════════════
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const digitsCache = {};
function digits(cur) {
    if (!(cur in digitsCache)) {
        try { digitsCache[cur] = new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits; }
        catch { digitsCache[cur] = 2; }
    }
    return digitsCache[cur];
}
const fmtCache = {};
function money(minor, cur, { abs = false, sign = false } = {}) {
    const key = cur;
    if (!fmtCache[key]) fmtCache[key] = new Intl.NumberFormat(undefined, { style: 'currency', currency: cur });
    let v = minor / 10 ** digits(cur);
    if (abs) v = Math.abs(v);
    const s = fmtCache[key].format(v);
    return sign && minor > 0 ? '+' + s : s;
}
function parseAmount(v) {
    if (typeof v === 'number') return v;
    const s = String(v ?? '').trim().replace(/\s/g, '').replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '');
    if (!s) return NaN;
    return /^-?\d*\.?\d*$/.test(s) ? parseFloat(s) : NaN;
}
const toMinor = (v, cur) => Math.round(parseAmount(v) * 10 ** digits(cur));
const majorStr = (minor, cur) => (minor / 10 ** digits(cur)).toFixed(digits(cur));

function isoDaysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayLabel(iso) {
    const today = todayISO();
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yIso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    if (iso === today) return 'Today';
    if (iso === yIso) return 'Yesterday';
    const d = new Date(iso + 'T12:00:00');
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}
function fullDate(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
function ago(ts) {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 45) return 'Just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 172800) return 'yesterday';
    if (s < 604800) return `${Math.round(s / 86400)} days ago`;
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
const initials = (name) => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    const a = [...(parts[0] || '?')][0] || '?';
    const b = parts.length > 1 ? [...parts[parts.length - 1]][0] : '';
    return (a + b).toUpperCase();
};
function av(m, size = 36, extra = '') {
    if (!m) return `<span class="av ghost" style="--s:${size}px">?</span>`;
    return `<span class="av ${extra}" style="--s:${size}px;--c:${COLORS[(m.color || 0) % COLORS.length]}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
}
function avStack(members, max = 4, size = 30) {
    const shown = members.slice(0, max).map((m) => av(m, size)).join('');
    const more = members.length > max ? `<span class="av av-more" style="--s:${size}px">+${members.length - max}</span>` : '';
    return `<div class="av-stack">${shown}${more}</div>`;
}
// Common Canadian stores, checked before generic keywords ("Metro" is a grocer, not the subway).
const STORE_CATS = [
    ['groceries', ['metro', 'iga', 'maxi', 'provigo', 'super c', 'loblaws', 'sobeys', 'costco', 'walmart', 'adonis', 'avril', 'no frills', 'food basics', 'freshco', 'save-on-foods', 'safeway', 'real canadian superstore', 'superstore', 'marche', 'marché', 'epicerie', 'épicerie', 'fruiterie', 't&t']],
    ['drinks', ['saq', 'lcbo', 'bc liquor', 'beer store', 'nyx', 'depanneur', 'dépanneur']],
    ['health', ['jean coutu', 'pharmaprix', 'shoppers drug mart', 'shoppers', 'uniprix', 'familiprix', 'proxim', 'rexall', 'london drugs', 'pharmacie', 'pharmacy']],
    ['fuel', ['petro-canada', 'petro canada', 'shell', 'esso', 'ultramar', 'irving', 'husky', 'chevron', 'couche-tard', 'couche tard', 'circle k']],
    ['shopping', ['canadian tire', 'home depot', 'rona', 'reno-depot', 'ikea', 'dollarama', 'winners', 'simons', 'best buy', 'staples', 'bureau en gros', 'amazon']],
    ['food', ['tim hortons', 'mcdonald', "mcdonald's", 'starbucks', 'a&w', 'subway', 'st-hubert', 'st hubert', 'harvey', 'poulet rouge', 'second cup', 'boulangerie', 'restaurant', 'resto', 'bistro', 'cafe', 'café', 'pizzeria']],
    ['transport', ['stm', 'exo', 'ttc', 'translink', 'presto', 'opus', 'uber', 'lyft', 'via rail', 'communauto', 'bixi']],
];
function suggestCategory(title) {
    const low = ` ${String(title).toLowerCase().replace(/\s+/g, ' ')} `;
    for (const [cat, names] of STORE_CATS) if (names.some((n) => low.startsWith(` ${n} `) || low.startsWith(` ${n}`) && /\W/.test(low[n.length + 1] || ' ')) && CATS[cat]) return cat;
    const t = low;
    for (const [w, k] of CAT_INDEX) {
        if (t.includes(` ${w} `) || t.includes(` ${w}s `) || t.startsWith(` ${w}`)) return k;
    }
    return null;
}

// Largest-remainder allocation (mirrors the server).
function allocate(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum <= 0) return null;
    const raw = weights.map((w) => (total * w) / sum);
    const out = raw.map(Math.floor);
    let rest = total - out.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k][1]]++;
    return out;
}

async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch {}
        ta.remove();
        return ok;
    }
}

// ════════════════════════════════════════════════════════════
//  API
// ════════════════════════════════════════════════════════════
class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function api(method, path, body) {
    let res;
    try {
        res = await fetch(path, {
            method,
            credentials: 'same-origin',
            headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(method !== 'GET' ? { 'X-SplitCount': '1' } : {}) },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw new ApiError(0, "Can't reach SplitCount. Check your connection and try again.");
    }
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) {
        if (res.status === 401 && !path.startsWith('/api/auth/') && S.user) {
            S.user = null;
            closeAllSheets();
            route();
        }
        throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
    }
    return data;
}

// ════════════════════════════════════════════════════════════
//  State
// ════════════════════════════════════════════════════════════
const S = {
    user: null,
    groups: null,
    data: null,          // current group payload
    groupId: null,
    tab: 'expenses',
    q: '',
    cat: '',
    mineOnly: false,
    simplify: localStorage.getItem('splitcount-simplify') !== '0',
    combine: localStorage.getItem('splitcount-combine-couples') !== '0',
    myView: localStorage.getItem('splitcount-my-view') === 'me' ? 'me' : 'unit', // top Balances card: couple or just me
    activity: null,
    activityMore: false,
    es: null,
    live: false,
};

// ════════════════════════════════════════════════════════════
//  Toasts
// ════════════════════════════════════════════════════════════
function toast(msg, { error = false, action, onAction, ms = 3600, ic } = {}) {
    for (const t of $$('#toasts .toast')) if (t.dataset.msg === msg) t.remove();
    const el = document.createElement('div');
    el.dataset.msg = msg;
    el.className = 'toast' + (error ? ' err' : '');
    el.innerHTML = `<span class="t-ic">${icon(ic || (error ? 'alert' : 'check'))}</span><span class="t-msg">${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
    const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 200); };
    if (action) el.querySelector('button').addEventListener('click', () => { kill(); onAction && onAction(); });
    $('#toasts').appendChild(el);
    while ($('#toasts').children.length > 3) $('#toasts').firstElementChild.remove();
    setTimeout(kill, action ? Math.max(ms, 6000) : ms);
}
const toastError = (e) => toast(e.message || String(e), { error: true });

// ════════════════════════════════════════════════════════════
//  Sheets / dialogs
// ════════════════════════════════════════════════════════════
const sheets = [];
function openSheet({ title = '', body = '', foot = '', cls = '', onMount, onClose, dismissable = true, raw = false }) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-grip"></div>
        ${raw ? body : `
        <div class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
        <div class="sheet-body">${body}</div>
        ${foot ? `<div class="sheet-foot">${foot}</div>` : ''}`}
    </div>`;
    const entry = { scrim, onClose, dismissable, lastFocus: document.activeElement };
    sheets.push(entry);
    $('#layers').appendChild(scrim);
    document.body.style.overflow = 'hidden';
    scrim.addEventListener('mousedown', (e) => { entry.downOnScrim = e.target === scrim; });
    scrim.addEventListener('click', (e) => {
        if (e.target === scrim && entry.downOnScrim && dismissable) closeSheet(entry);
        if (e.target.closest('[data-close]')) closeSheet(entry);
    });
    const sheet = scrim.firstElementChild;
    if (onMount) onMount(sheet, () => closeSheet(entry));
    if (!sheet.contains(document.activeElement) && window.matchMedia('(hover: hover)').matches) {
        const f = sheet.querySelector('[autofocus]') || sheet.querySelector('input:not([type=checkbox]):not([disabled]), textarea');
        if (f) setTimeout(() => f.focus(), 50);
    }
    return { el: sheet, close: () => closeSheet(entry) };
}
function closeSheet(entry) {
    const i = sheets.indexOf(entry);
    if (i < 0) return;
    sheets.splice(i, 1);
    entry.scrim.classList.add('closing');
    setTimeout(() => entry.scrim.remove(), 190);
    if (!sheets.length) document.body.style.overflow = '';
    if (entry.onClose) entry.onClose();
    if (entry.lastFocus && document.contains(entry.lastFocus)) entry.lastFocus.focus({ preventScroll: true });
}
function closeAllSheets() { while (sheets.length) closeSheet(sheets[sheets.length - 1]); }

function confirmDialog({ title, message = '', confirm = 'Confirm', danger = false, ic = 'alert' }) {
    return new Promise((resolve) => {
        let result = false;
        openSheet({
            cls: 'small dialog', raw: true, title,
            body: `<div class="dialog-body"><div class="d-ic ${danger ? 'danger' : ''}">${icon(ic)}</div><h2>${esc(title)}</h2>${message ? `<p>${esc(message)}</p>` : ''}</div>
                   <div class="dialog-foot"><button type="button" class="btn btn-secondary btn-lg" data-close>Cancel</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-lg" data-ok>${esc(confirm)}</button></div>`,
            onMount(el, close) {
                const ok = $('[data-ok]', el);
                ok.addEventListener('click', () => { result = true; close(); });
                setTimeout(() => ok.focus(), 50);
            },
            onClose: () => resolve(result),
        });
    });
}

function promptDialog({ title, label, value = '', confirm = 'Save', max = 40, placeholder = '' }) {
    return new Promise((resolve) => {
        let result = null;
        openSheet({
            cls: 'small', title,
            body: `<form id="pf"><div class="field"><label for="pf-in">${esc(label)}</label><input id="pf-in" class="input" maxlength="${max}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" autofocus></div></form>`,
            foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Cancel</button><button type="submit" form="pf" class="btn btn-primary">${esc(confirm)}</button>`,
            onMount(el, close) {
                const inp = $('#pf-in', el);
                setTimeout(() => { inp.focus(); inp.select(); }, 60);
                $('#pf', el).addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value.trim(); if (!v) return inp.focus(); result = v; close(); });
            },
            onClose: () => resolve(result),
        });
    });
}

// ── Receipt photos: shrink on the device (max 1600 px, JPEG), which also drops location metadata.
async function compressImage(file, { max = 1600, quality = 0.82, gray = false } = {}) {
    if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Please choose a photo');
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch {
        src = await new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file); const img = new Image();
            img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This photo format is not supported. Please use JPEG or PNG.')); };
            img.src = url;
        });
    }
    const w0 = src.width, h0 = src.height; const k = Math.min(1, max / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    src.close?.();
    if (gray) { // grayscale + contrast stretch helps text recognition
        const img = g.getImageData(0, 0, c.width, c.height); const px = img.data;
        let lo = 255, hi = 0; const lum = new Uint8ClampedArray(px.length / 4);
        for (let i = 0, j = 0; i < px.length; i += 4, j++) { const y = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; lum[j] = y; if (y < lo) lo = y; if (y > hi) hi = y; }
        const span = Math.max(1, hi - lo);
        for (let i = 0, j = 0; i < px.length; i += 4, j++) { const v = ((lum[j] - lo) * 255) / span; px[i] = px[i + 1] = px[i + 2] = v; }
        g.putImageData(img, 0, 0);
    }
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
    if (!blob) throw new Error('The photo could not be processed');
    return blob;
}
async function uploadReceipt(expenseId, blob) {
    let res;
    try {
        res = await fetch(`/api/groups/${encodeURIComponent(S.groupId)}/expenses/${encodeURIComponent(expenseId)}/receipt`, {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'image/jpeg', 'X-SplitCount': '1' }, body: blob,
        });
    } catch { throw new ApiError(0, 'The photo could not be uploaded. Check your connection and try again.'); }
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new ApiError(res.status, data.error || 'The photo could not be uploaded');
    return data;
}
async function scanReceipt(file) {
    const blob = await compressImage(file, { max: 2000, quality: 0.9, gray: true });
    let res;
    try { res = await fetch('/api/scan-receipt', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'image/jpeg', 'X-SplitCount': '1' }, body: blob }); }
    catch { throw new ApiError(0, 'The receipt could not be read. Check your connection and try again.'); }
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new ApiError(res.status, data.error || 'The receipt could not be read');
    return data;
}
const receiptUrl = (e) => `/api/groups/${encodeURIComponent(S.groupId)}/receipts/${encodeURIComponent(e.receipt)}`;
function openReceiptViewer(src, title = 'Receipt') {
    openSheet({
        title, cls: 'receipt-viewer',
        body: `<div class="rv-wrap"><img src="${esc(src)}" alt="${esc(title)}"></div>`,
        foot: `<a class="btn btn-secondary" href="${esc(src)}" target="_blank" rel="noopener">${icon('external')}Open full size</a><span class="spacer"></span><button type="button" class="btn btn-primary" data-close>Close</button>`,
    });
}

async function withBusy(btn, fn) {
    if (btn && btn.disabled) return;
    const html = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spinner"></span>${html.includes('<svg') ? '' : `<span>${btn.textContent.trim()}</span>`}`; }
    try { return await fn(); }
    finally { if (btn && document.contains(btn)) { btn.disabled = false; btn.innerHTML = html; } }
}

// ════════════════════════════════════════════════════════════
//  Router
// ════════════════════════════════════════════════════════════
function navigate(path, { replace = false } = {}) {
    if (path === location.pathname + location.search) return route();
    history[replace ? 'replaceState' : 'pushState'](null, '', path);
    route();
}
window.addEventListener('popstate', () => { closeAllSheets(); route(); });

function route() {
    const p = location.pathname.replace(/\/+$/, '') || '/';
    let m;
    if ((m = p.match(/^\/join\/([\w-]+)$/))) return viewJoin(m[1]);
    if (p === '/import') return captureImport();
    if (!S.user) {
        stopLive();
        if (p === '/signup') return viewAuth('signup');
        if (p !== '/login') history.replaceState(null, '', '/login' + (p !== '/' ? `?next=${encodeURIComponent(p)}` : ''));
        return viewAuth('login');
    }
    if (p === '/login' || p === '/signup') {
        const next = new URLSearchParams(location.search).get('next');
        return navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true });
    }
    if ((m = p.match(/^\/g\/([\w-]+)(?:\/(expenses|balances|stats|activity))?$/))) return viewGroup(m[1], m[2] || 'expenses');
    if (p === '/admin') { stopLive(); return S.user.isAdmin ? viewAdmin() : navigate('/', { replace: true }); }
    stopLive();
    return viewHome();
}

// Intercept internal links
document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/"]');
    if (!a || a.target || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(a.getAttribute('href'));
});

// Topbar border on scroll; extended FAB shrinks to a round button while scrolling down.
let lastY = 0;
window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const t = $('.topbar'); if (t) t.classList.toggle('scrolled', y > 4);
    const f = $('.fab'); if (f) f.classList.toggle('mini', y > 120 && y > lastY);
    lastY = y;
}, { passive: true });

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheets.length) {
        const top = sheets[sheets.length - 1];
        if (top.dismissable) { e.preventDefault(); closeSheet(top); }
        return;
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (!typing && !sheets.length && S.data && location.pathname.startsWith('/g/')) {
        if (e.key === 'n' || e.key === 'a') { e.preventDefault(); openExpenseEditor(); }
        if (e.key === '/') { const s = $('#q'); if (s) { e.preventDefault(); s.focus(); } }
    }
});

// ════════════════════════════════════════════════════════════
//  Theme
// ════════════════════════════════════════════════════════════
function getThemePref() { try { return localStorage.getItem('splitcount-theme') || 'system'; } catch { return 'system'; } }
function applyTheme(pref = getThemePref()) {
    const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    for (const m of $$('meta[name="theme-color"]')) m.setAttribute('content', dark ? '#0E0E13' : '#F6F5F2');
}
function setTheme(pref) { try { localStorage.setItem('splitcount-theme', pref); } catch {} applyTheme(pref); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());

// ════════════════════════════════════════════════════════════
//  Shared chrome
// ════════════════════════════════════════════════════════════
function topbar({ left, actions = '', cls = '' }) {
    return `<header class="topbar${cls ? ' ' + cls : ''}${window.scrollY > 4 ? ' scrolled' : ''}"><div class="topbar-inner">
        <div class="topbar-title">${left}</div>
        <div class="topbar-actions">${actions}<button type="button" class="me-btn" data-act="me-menu" aria-label="Account menu">${av({ name: S.user.name, color: 0 }, 36)}</button></div>
    </div></header>`;
}

function openMeMenu(btn) {
    const r = btn.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.style.top = `${r.bottom + 8}px`;
    menu.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    const pref = getThemePref();
    menu.innerHTML = `
        <div class="menu-head"><strong>${esc(S.user.name)}</strong><span>${esc(S.user.email)}</span></div>
        <a class="menu-item" href="/">${icon('users')} Your groups</a>
        <button type="button" class="menu-item" data-m="account">${icon('user')} Account settings</button>
        ${S.user.isAdmin ? `<a class="menu-item" href="/admin">${icon('shield')} Manage users</a>` : ''}
        <div class="menu-sep"></div>
        <div class="eyebrow" style="padding:4px 12px 0">Appearance</div>
        <div class="menu-theme">${['system', 'light', 'dark'].map((t) => `<button type="button" data-theme-set="${t}" aria-pressed="${pref === t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
        <div class="menu-sep"></div>
        <button type="button" class="menu-item danger" data-m="logout">${icon('logout')} Log out</button>`;
    document.body.appendChild(menu);
    const close = () => { menu.remove(); document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', close); };
    const outside = (e) => { if (!menu.contains(e.target) && !btn.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener('mousedown', outside, true));
    window.addEventListener('resize', close);
    menu.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-theme-set]');
        if (t) { setTheme(t.dataset.themeSet); $$('[data-theme-set]', menu).forEach((b) => b.setAttribute('aria-pressed', b === t)); return; }
        const m = e.target.closest('[data-m], a');
        if (!m) return;
        close();
        if (m.dataset.m === 'account') openAccount();
        if (m.dataset.m === 'logout') {
            await api('POST', '/api/auth/logout').catch(() => {});
            if (window.caches) caches.delete('sc-data-v1').catch(() => {});
            S.user = null; S.groups = null; S.data = null;
            navigate('/login');
        }
    });
}

// Global click delegation for data-act buttons
const ACTIONS = {};
document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.closest('.menu')) return;
    const fn = ACTIONS[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
});
ACTIONS['me-menu'] = (el) => { if ($('.menu')) $('.menu').remove(); else openMeMenu(el); };

// ════════════════════════════════════════════════════════════
//  Auth view
// ════════════════════════════════════════════════════════════
function viewAuth(mode, invite = null) {
    document.title = mode === 'signup' ? 'Create account · SplitCount' : 'Log in · SplitCount';
    const signup = mode === 'signup';
    const inviteHtml = invite ? `<div class="auth-invite"><span class="g-emoji" style="--tint:${gTint(invite.name)}">${esc(invite.emoji)}</span><div><span>You've been invited to join</span><strong>${esc(invite.name)}</strong><span>${signup ? 'Create a free account' : 'Log in'} to join the group.</span></div></div>` : '';
    const pendingImport = !invite && sessionStorage.getItem('sc-import');
    $('#app').innerHTML = `
    <div class="auth">
        <section class="auth-hero">
            <a class="brand" href="/login"><span class="brand-mark"></span>SplitCount</a>
            <div class="auth-pitch">
                <h1>Shared expenses,<br>clearly accounted for.</h1>
                <p>Track costs for trips, households and events. Every member sees the same figures in real time.</p>
                <ul class="auth-points">
                    <li><span class="dot">${icon('scale')}</span>Split equally, by amount, percentage or shares</li>
                    <li><span class="dot">${icon('link')}</span>Invite members with a secure link</li>
                    <li><span class="dot">${icon('check')}</span>Settle balances in the fewest payments</li>
                </ul>
            </div>
            <div class="auth-receipt" aria-hidden="true">
                <div class="r-row">${catTile('lodging', 'r-ic')}<span class="r-t">Cabin weekend<div class="r-sub">Paid by Maya</div></span><span class="r-a">$640.00</span></div>
                <div class="r-row">${catTile('food', 'r-ic')}<span class="r-t">Pizza night<div class="r-sub">Paid by you</div></span><span class="r-a">$58.20</span></div>
                <div class="r-row">${catTile('fuel', 'r-ic')}<span class="r-t">Gas<div class="r-sub">Paid by Leo</div></span><span class="r-a">$72.45</span></div>
            </div>
        </section>
        <section class="auth-panel">
            <div class="auth-box fade-in">
                <a class="brand" href="/login"><span class="brand-mark"></span>SplitCount</a>
                ${inviteHtml}
                ${pendingImport ? `<div class="banner"><span class="b-ic">${icon('upload')}</span><div class="b-tx"><strong>Your saved groups are ready to import</strong>Log in or create an account to keep them.</div></div>` : ''}
                <h2>${signup ? 'Create your account' : 'Welcome back'}</h2>
                <p class="lede">${signup ? 'Free to use. Setup takes less than a minute.' : 'Log in to view your groups and balances.'}</p>
                <form id="authForm" novalidate>
                    <div class="form-error" id="authErr"></div>
                    ${signup ? `<div class="field"><label for="a-name">Your name</label><input class="input" id="a-name" name="name" autocomplete="name" maxlength="40" placeholder="How friends know you" required></div>` : ''}
                    <div class="field"><label for="a-email">Email</label><input class="input" id="a-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="200" placeholder="you@example.com" required></div>
                    <div class="field"><label for="a-pw">Password</label>
                        <div class="pw-wrap"><input class="input" id="a-pw" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="${signup ? 8 : 1}" placeholder="${signup ? 'At least 8 characters' : 'Your password'}" required>
                        <button type="button" class="icon-btn sm" data-pw-toggle aria-label="Show password">${icon('eye')}</button></div>
                    </div>
                    <button class="btn btn-primary btn-lg btn-block" type="submit">${signup ? 'Create account' : 'Log in'}</button>
                </form>
                <p class="auth-switch">${signup ? 'Already have an account?' : 'New to SplitCount?'} <button type="button" data-switch>${signup ? 'Log in' : 'Create an account'}</button></p>
            </div>
        </section>
    </div>`;
    const form = $('#authForm');
    $('[data-pw-toggle]').addEventListener('click', (e) => {
        const pw = $('#a-pw'); const show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        e.currentTarget.innerHTML = icon(show ? 'eyeOff' : 'eye');
        e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
    $('[data-switch]').addEventListener('click', () => {
        if (invite) return viewAuth(signup ? 'login' : 'signup', invite);
        const qs = location.search;
        history.replaceState(null, '', (signup ? '/login' : '/signup') + qs);
        viewAuth(signup ? 'login' : 'signup');
    });
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = $('#authErr'); err.textContent = '';
        const body = Object.fromEntries(new FormData(form));
        if (signup && !body.name.trim()) { err.textContent = 'Enter your name'; return $('#a-name').focus(); }
        if (!body.email.trim()) { err.textContent = 'Enter your email'; return $('#a-email').focus(); }
        if (signup && body.password.length < 8) { err.textContent = 'Password must be at least 8 characters'; return $('#a-pw').focus(); }
        await withBusy(form.querySelector('[type=submit]'), async () => {
            try {
                const r = await api('POST', signup ? '/api/auth/signup' : '/api/auth/login', body);
                S.user = r.user;
                if (signup) toast(`Welcome to SplitCount, ${r.user.name.split(' ')[0]}.`, { ic: 'sparkles' });
                route();
            } catch (ex) { err.textContent = ex.message; }
        });
    });
    setTimeout(() => (signup ? $('#a-name') : $('#a-email')).focus(), 30);
}

// ════════════════════════════════════════════════════════════
//  Account settings
// ════════════════════════════════════════════════════════════
function openAccount() {
    openSheet({
        title: 'Account', cls: 'wide gs-sheet acc-sheet',
        body: `
        <div class="acc-hero">${av({ name: S.user.name, color: 0 }, 64)}<div><h3>${esc(S.user.name)}</h3><p>${esc(S.user.email)}</p>${S.user.isAdmin ? '<span class="badge primary">Administrator</span>' : ''}</div></div>
        <form id="accForm">
            <div class="form-error" id="accErr"></div>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('user')}</span><h3>Profile</h3></div>
                <div class="field"><label for="acc-name">Name</label><input class="input" id="acc-name" maxlength="40" value="${esc(S.user.name)}"></div>
                <div class="field" style="margin-bottom:0"><label>Email</label><input class="input" value="${esc(S.user.email)}" disabled><span class="hint">Your email is used to log in and cannot be changed here.</span></div>
            </section>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('lock')}</span><h3>Change password</h3></div>
                <div class="field"><label for="acc-cur">Current password</label><input class="input" id="acc-cur" type="password" autocomplete="current-password"></div>
                <div class="field" style="margin-bottom:0"><label for="acc-new">New password</label><input class="input" id="acc-new" type="password" autocomplete="new-password" placeholder="At least 8 characters"><span class="hint">Other devices are signed out when you change it.</span></div>
            </section>
        </form>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('eye')}</span><h3>Appearance</h3></div>
            <div class="segmented acc-theme" role="group" aria-label="Theme">${['system', 'light', 'dark'].map((t) => `<button type="button" data-theme-set="${t}" aria-pressed="${getThemePref() === t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
        </section>
        <section class="gs-card gs-danger">
            <button type="button" class="gs-row" data-acc-logout style="border:0;margin:0;padding-top:2px;padding-bottom:2px"><span class="gs-row-ic red">${icon('logout')}</span><span><strong>Log out</strong><small>Sign out of SplitCount on this device</small></span>${icon('right')}</button>
        </section>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Cancel</button><button type="submit" form="accForm" class="btn btn-primary">Save</button>`,
        onMount(el, close) {
            $('.acc-theme', el).addEventListener('click', (e) => { const t = e.target.closest('[data-theme-set]'); if (!t) return; setTheme(t.dataset.themeSet); $$('[data-theme-set]', el).forEach((b) => b.setAttribute('aria-pressed', b === t)); });
            $('[data-acc-logout]', el).addEventListener('click', async () => {
                close();
                await api('POST', '/api/auth/logout').catch(() => {});
                if (window.caches) caches.delete('sc-data-v1').catch(() => {});
                S.user = null; S.groups = null; S.data = null;
                navigate('/login');
            });
            $('#accForm', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const err = $('#accErr', el); err.textContent = '';
                const body = {};
                const name = $('#acc-name', el).value.trim();
                if (name && name !== S.user.name) body.name = name;
                const np = $('#acc-new', el).value;
                if (np) { body.newPassword = np; body.currentPassword = $('#acc-cur', el).value; }
                if (!Object.keys(body).length) return close();
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try {
                        const r = await api('PATCH', '/api/me', body);
                        S.user = r.user;
                        toast(body.newPassword ? 'Password changed. Other devices were signed out.' : 'Account updated');
                        close(); route();
                    } catch (ex) { err.textContent = ex.message; }
                });
            });
        },
    });
}

// ════════════════════════════════════════════════════════════
//  Admin: user management
// ════════════════════════════════════════════════════════════
const AD = { q: '', users: [], stats: null, filter: 'all' };
async function viewAdmin() {
    document.title = 'Manage users · SplitCount';
    document.body.classList.add('no-tabbar');
    S.data = null; S.groupId = null;
    $('#app').innerHTML = topbar({ left: `<a class="icon-btn" href="/" aria-label="Back to your groups">${icon('back')}</a><div class="topbar-group" style="cursor:default"><span class="g-emoji adm-emoji">${icon('shield')}</span><span style="min-width:0"><h1>Manage users</h1><div class="sub">Administrator</div></span></div>` })
        + `<main class="page no-tabbar fade-in adm">
            <div class="adm-stats" id="admStats">${'<div class="card adm-stat sk"></div>'.repeat(4)}</div>
            <div class="adm-toolbar">
                <label class="adm-search">${icon('search')}<input id="admQ" type="search" placeholder="Search by name or email" value="${esc(AD.q)}" autocomplete="off" aria-label="Search users"></label>
                <div class="segmented adm-filter" role="group" aria-label="Filter">
                    ${[['all', 'All'], ['active', 'Active'], ['disabled', 'Disabled']].map(([k, l]) => `<button type="button" data-af="${k}" aria-pressed="${AD.filter === k}">${l}</button>`).join('')}
                </div>
                <button type="button" class="btn btn-primary" id="admAdd">${icon('userPlus')}<span>Add<span class="hide-sm"> user</span></span></button>
            </div>
            <div class="card adm-list" id="admList"><div class="adm-empty">Loading…</div></div>
            <div class="section-head" style="margin-top:26px"><h2>Backups</h2><button type="button" class="btn btn-secondary btn-sm" id="bkNow">${icon('database')}Back up now</button></div>
            <div class="card bk-card" id="bkCard"><div class="adm-empty">Loading…</div></div>
        </main>`;
    const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
    const renderBk = (r) => {
        const last = r.backups[0];
        $('#bkCard').innerHTML = `<div class="bk-head"><span class="bk-ic ${last && Date.now() - last.createdAt < 26 * 3600e3 ? 'ok' : 'warn'}">${icon(last ? 'check' : 'alert')}</span>
            <div><strong>${last ? `Last backup ${esc(ago(last.createdAt).replace(/^Just now$/, 'just now'))}` : 'No backup yet'}</strong>
            <small>Automatic every 24 hours · newest ${r.keep} kept · ${r.backups.length} stored${r.external ? ' in the backups folder on the server' : ''}</small></div></div>
            ${r.backups.length ? `<div class="bk-list">${r.backups.slice(0, 5).map((b) => `<a class="bk-row" href="/api/admin/backups/${encodeURIComponent(b.name)}" download>${icon('download')}<span>${esc(new Date(b.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}</span><small>${fmtSize(b.size)}</small></a>`).join('')}</div>` : ''}`;
    };
    const loadBk = () => api('GET', '/api/admin/backups').then(renderBk).catch((ex) => { $('#bkCard').innerHTML = `<div class="adm-empty">${esc(ex.message)}</div>`; });
    $('#bkNow').addEventListener('click', (ev) => withBusy(ev.currentTarget, async () => {
        try { renderBk(await api('POST', '/api/admin/backups')); toast('Backup created', { ic: 'database' }); } catch (ex) { toastError(ex); }
    }));
    loadBk();
    const load = debounce(async () => {
        try {
            const r = await api('GET', `/api/admin/users${AD.q ? `?q=${encodeURIComponent(AD.q)}` : ''}`);
            AD.users = r.users; AD.stats = r.stats; renderAdmin();
        } catch (e) { toastError(e); }
    }, 200);
    $('#admQ').addEventListener('input', (e) => { AD.q = e.target.value.trim(); load(); });
    $('.adm-filter').addEventListener('click', (e) => { const b = e.target.closest('[data-af]'); if (!b) return; AD.filter = b.dataset.af; $$('[data-af]').forEach((x) => x.setAttribute('aria-pressed', x === b)); renderAdmin(); });
    $('#admAdd').addEventListener('click', () => openAdminAdd(load));
    $('#admList').addEventListener('click', (e) => { const r = e.target.closest('[data-uid]'); if (r) openAdminUser(r.dataset.uid, load); });
    load();
}
function renderAdmin() {
    const st = AD.stats;
    if (!$('#admStats')) return;
    if (st) $('#admStats').innerHTML = [['users', 'Users', st.users], ['clock', 'Active this week', st.active], ['list', 'Groups', st.groups], ['receipt', 'Expenses', st.expenses]]
        .map(([ic, l, v]) => `<div class="card adm-stat"><span class="adm-stat-ic">${icon(ic)}</span><div><div class="adm-stat-v num">${v.toLocaleString()}</div><div class="adm-stat-l">${l}</div></div></div>`).join('');
    const week = Date.now() - 7 * 864e5;
    const list = AD.users.filter((u) => AD.filter === 'all' || (AD.filter === 'disabled' ? u.disabled : !u.disabled && u.lastSeen > week));
    $('#admList').innerHTML = list.length ? list.map((u) => `<button type="button" class="adm-row" data-uid="${esc(u.id)}">
            ${av({ name: u.name, color: 0 }, 40)}
            <span class="adm-main"><span class="adm-name">${esc(u.name)}${u.isAdmin ? ' <span class="badge primary">Admin</span>' : ''}${u.disabled ? ' <span class="badge neg">Disabled</span>' : ''}${u.id === S.user.id ? ' <span class="badge">You</span>' : ''}</span>
                <span class="adm-email">${esc(u.email)}</span>
                <span class="adm-sub">${u.groups} group${u.groups === 1 ? '' : 's'} · ${u.lastSeen ? `Active ${esc(ago(u.lastSeen).replace(/^Just now$/, 'just now'))}` : 'Never active'}</span></span>
            <span class="adm-meta"><span>${u.groups} group${u.groups === 1 ? '' : 's'}</span><span class="muted">${u.lastSeen ? `Active · ${esc(ago(u.lastSeen))}` : 'Never active'}</span></span>
            <span class="adm-chev">${icon('right')}</span>
        </button>`).join('') : `<div class="adm-empty">${AD.q ? 'No users match your search.' : 'No users in this view.'}</div>`;
}
function showTempPassword(u, password, title) {
    openSheet({
        title, cls: 'small',
        body: `<p class="muted" style="margin:0 0 12px">Share this temporary password with <strong>${esc(u.name)}</strong> (${esc(u.email)}) through a private channel. They can change it in Account settings after logging in. It will not be shown again.</p>
            <div class="link-box"><input class="lb-input num" id="tmpPw" readonly value="${esc(password)}" aria-label="Temporary password"></div>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Done</button><button type="button" class="btn btn-primary" id="cpPw">${icon('copy')}Copy password</button>`,
        onMount(el) { const i = $('#tmpPw', el); $('#cpPw', el).addEventListener('click', (e) => copyWithFeedback(e.currentTarget, password, i, 'Password copied')); setTimeout(() => i.select(), 60); },
    });
}
function openAdminAdd(reload) {
    openSheet({
        title: 'Add user', cls: 'small',
        body: `<form id="auf"><div class="form-error" id="aufErr"></div>
            <div class="field"><label for="au-name">Name</label><input class="input" id="au-name" maxlength="40" autocomplete="off"></div>
            <div class="field"><label for="au-email">Email</label><input class="input" id="au-email" type="email" maxlength="200" autocomplete="off"></div>
            <p class="muted" style="margin:0;font-size:13.5px">A temporary password will be created for them to log in with.</p></form>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Cancel</button><button type="submit" form="auf" class="btn btn-primary">Create user</button>`,
        onMount(el, close) {
            setTimeout(() => $('#au-name', el).focus(), 60);
            $('#auf', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try {
                        const r = await api('POST', '/api/admin/users', { name: $('#au-name', el).value.trim(), email: $('#au-email', el).value.trim() });
                        close(); reload(); showTempPassword(r.user, r.password, 'User created');
                    } catch (ex) { $('#aufErr', el).textContent = ex.message; }
                });
            });
        },
    });
}
function openAdminUser(uid, reload) {
    const u = AD.users.find((x) => x.id === uid); if (!u) return;
    const self = u.id === S.user.id;
    const date = (ts) => new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    openSheet({
        title: 'User details', cls: 'small',
        body: `<div class="adm-head">${av({ name: u.name, color: 0 }, 56)}<div><h3>${esc(u.name)}</h3><p>${esc(u.email)}</p>
                <div class="adm-badges">${u.isAdmin ? '<span class="badge primary">Admin</span>' : ''}${u.disabled ? '<span class="badge neg">Disabled</span>' : '<span class="badge pos">Active</span>'}</div></div></div>
            <dl class="kv"><dt>Joined</dt><dd>${esc(date(u.createdAt))}</dd><dt>Last active</dt><dd>${u.lastSeen ? esc(ago(u.lastSeen)) : 'Never'}</dd>
                <dt>Groups</dt><dd>${u.groups}${u.owned ? ` (owner of ${u.owned})` : ''}</dd><dt>Signed-in devices</dt><dd>${u.sessions}</dd></dl>
            <form id="aef" class="adm-edit"><div class="form-error" id="aefErr"></div>
                <div class="field"><label for="ae-name">Name</label><input class="input" id="ae-name" maxlength="40" value="${esc(u.name)}"></div>
                <div class="field"><label for="ae-email">Email</label><input class="input" id="ae-email" type="email" maxlength="200" value="${esc(u.email)}"></div>
                <button type="submit" class="btn btn-secondary btn-block">Save changes</button></form>
            ${self ? '<p class="muted" style="font-size:13.5px;margin-top:14px">This is your account. Use Account settings to change your password.</p>' : `
            <div class="adm-actions">
                <button type="button" class="adm-act" data-aa="reset">${icon('key')}<span><strong>Reset password</strong><small>Create a temporary password and sign them out</small></span></button>
                <button type="button" class="adm-act" data-aa="signout" ${u.sessions ? '' : 'disabled'}>${icon('logout')}<span><strong>Sign out of all devices</strong><small>${u.sessions ? `${u.sessions} active session${u.sessions === 1 ? '' : 's'}` : 'No active sessions'}</small></span></button>
                ${u.isAdmin ? '' : `<button type="button" class="adm-act" data-aa="toggle">${icon(u.disabled ? 'check' : 'ban')}<span><strong>${u.disabled ? 'Enable account' : 'Disable account'}</strong><small>${u.disabled ? 'Allow them to log in again' : 'Block login and sign them out'}</small></span></button>
                <button type="button" class="adm-act danger" data-aa="delete">${icon('trash')}<span><strong>Delete account</strong><small>Their names and expenses stay in shared groups</small></span></button>`}
            </div>`}`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Close</button>`,
        onMount(el, close) {
            const base = `/api/admin/users/${encodeURIComponent(u.id)}`;
            $('#aef', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const body = {}; const n = $('#ae-name', el).value.trim(); const em = $('#ae-email', el).value.trim();
                if (n !== u.name) body.name = n; if (em.toLowerCase() !== u.email.toLowerCase()) body.email = em;
                if (!Object.keys(body).length) return;
                try { await api('PATCH', base, body); close(); toast('User updated'); reload(); } catch (ex) { $('#aefErr', el).textContent = ex.message; }
            });
            el.addEventListener('click', async (e) => {
                const b = e.target.closest('[data-aa]'); if (!b) return;
                const a = b.dataset.aa;
                try {
                    if (a === 'reset') {
                        if (!await confirmDialog({ title: `Reset ${u.name}'s password?`, message: 'They will be signed out of all devices and need the temporary password to log in.', confirm: 'Reset password', ic: 'key' })) return;
                        const r = await api('POST', `${base}/reset-password`); close(); reload(); showTempPassword(r.user, r.password, 'Password reset');
                    } else if (a === 'signout') {
                        await api('POST', `${base}/sign-out`); close(); toast(`${u.name} was signed out of all devices`); reload();
                    } else if (a === 'toggle') {
                        if (!u.disabled && !await confirmDialog({ title: `Disable ${u.name}'s account?`, message: 'They will be signed out and unable to log in until the account is enabled again. Their data is kept.', confirm: 'Disable account', danger: true, ic: 'ban' })) return;
                        await api('PATCH', base, { disabled: !u.disabled }); close(); toast(u.disabled ? 'Account enabled' : 'Account disabled'); reload();
                    } else if (a === 'delete') {
                        if (!await confirmDialog({ title: `Delete ${u.name}'s account?`, message: 'This permanently deletes the account. Their names and expenses remain in shared groups as unclaimed members. Groups where they are the only member are deleted. This cannot be undone.', confirm: 'Delete account', danger: true, ic: 'trash' })) return;
                        await api('DELETE', base); close(); toast('Account deleted'); reload();
                    }
                } catch (ex) { toastError(ex); }
            });
        },
    });
}

// ════════════════════════════════════════════════════════════
//  Home
// ════════════════════════════════════════════════════════════
async function loadGroups() {
    const r = await api('GET', '/api/groups');
    S.groups = r.groups;
    return r.groups;
}

async function viewHome() {
    document.title = 'SplitCount';
    document.body.classList.add('no-tabbar');
    S.data = null; S.groupId = null;
    if (!S.groups) $('#app').innerHTML = topbar({ left: `<a class="brand" href="/"><span class="brand-mark"></span>SplitCount</a>` }) + `<main class="page no-tabbar"><div class="hello"><span class="sk sk-line lg" style="width:220px"></span></div><div class="overview"><div class="card ov-card sk sk-card"></div><div class="card ov-card sk sk-card"></div><div class="card ov-card sk sk-card"></div></div><div class="group-grid" style="margin-top:28px">${'<div class="card sk sk-card tall"></div>'.repeat(3)}</div></main>`;
    try { await loadGroups(); } catch (e) { if (e.status !== 401) toastError(e); return; }
    if (location.pathname !== '/') return;
    renderHome();
}

function renderHome() {
    const groups = S.groups || [];
    const byCur = {};
    for (const g of groups) {
        const c = (byCur[g.currency] ||= { owed: 0, owe: 0 });
        if (g.myBalance > 0) c.owed += g.myBalance; else c.owe -= g.myBalance;
    }
    const curs = Object.keys(byCur);
    const mainCur = curs.sort((a, b) => (byCur[b].owed + byCur[b].owe) - (byCur[a].owed + byCur[a].owe))[0] || 'USD';
    const totals = byCur[mainCur] || { owed: 0, owe: 0 };
    const net = totals.owed - totals.owe;
    const multi = curs.length > 1;
    const first = S.user.name.split(' ')[0];
    const active = groups.filter((g) => !g.archived);
    const archived = groups.filter((g) => g.archived);
    const pending = sessionStorage.getItem('sc-import');
    let pendingCount = 0;
    try { pendingCount = pending ? JSON.parse(pending).length : 0; } catch {}

    $('#app').innerHTML = topbar({
        left: `<a class="brand" href="/"><span class="brand-mark"></span>SplitCount</a>`,
        actions: `<button type="button" class="btn btn-primary btn-sm hide-sm" data-act="new-group">${icon('plus')}New group</button>`,
    }) + `
    <main class="page no-tabbar fade-in">
        ${pendingCount ? `<div class="banner"><span class="b-ic">${icon('upload')}</span><div class="b-tx"><strong>${pendingCount} group${pendingCount > 1 ? 's' : ''} from the old SplitCounts app</strong>Import them into your account so you can share them.</div><button type="button" class="btn btn-sm btn-secondary" data-act="import-dismiss">Dismiss</button><button type="button" class="btn btn-sm btn-primary" data-act="import-run">Import</button></div>` : ''}
        <div class="hello"><h1>Welcome back, ${esc(first)}</h1><p>${groups.length ? `You are a member of ${groups.length} group${groups.length > 1 ? 's' : ''}.` : 'Create your first group to get started.'}</p></div>
        ${groups.length ? `
        <section class="ov-hero ${net > 0 ? 'is-pos' : net < 0 ? 'is-neg' : 'is-zero'}">
            <div class="hero-pattern" aria-hidden="true"></div>
            <div class="ov-top">
                <div style="min-width:0">
                    <div class="eyebrow">Overall balance${multi ? ` · ${mainCur}` : ''}</div>
                    <div class="big num">${net === 0 ? 'All settled up' : money(net, mainCur, { abs: true })}</div>
                    <div class="sub">${net > 0 ? 'In total, you are owed' : net < 0 ? 'In total, you owe' : 'You have no outstanding balances'}</div>
                </div>
                <span class="ov-badge">${icon(net > 0 ? 'up' : net < 0 ? 'down' : 'check')}</span>
            </div>
            <div class="ov-split">
                <div><span class="l"><i class="dot pos"></i>Owed to you</span><strong class="num">${money(totals.owed, mainCur)}</strong></div>
                <div><span class="l"><i class="dot neg"></i>You owe</span><strong class="num">${money(totals.owe, mainCur)}</strong></div>
            </div>
        </section>
        <div class="section-head"><h2>Your groups <span class="count">${active.length}</span></h2><button type="button" class="btn btn-ghost btn-sm" data-act="join-link">${icon('link')}Join with a link</button></div>
        <div class="group-grid">
            ${active.map(groupCard).join('')}
            <button type="button" class="g-card new" data-act="new-group"><span class="plus">${icon('plus')}</span><span><strong>Create a new group</strong><small>For a trip, a household or an event</small></span></button>
        </div>
        ${archived.length ? `<details class="archived" ${S.showArchived ? 'open' : ''}>
            <summary>${icon('archive')}<span>Archived groups</span><span class="count">${archived.length}</span>${icon('right')}</summary>
            <div class="group-grid">${archived.map(groupCard).join('')}</div>
        </details>` : ''}` : `
        <div class="card"><div class="empty">
            ${illo('users')}
            <h3>No groups yet</h3>
            <p>Create a group for a trip, a shared household or an event, then invite members with a link.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
                <button type="button" class="btn btn-primary btn-lg" data-act="new-group">${icon('plus')}Create a group</button>
                <button type="button" class="btn btn-secondary btn-lg" data-act="join-link">${icon('link')}I have an invite link</button>
            </div>
        </div></div>`}
    </main>
    <button type="button" class="fab" data-act="new-group" aria-label="New group" style="bottom:calc(20px + var(--safe-b))">${icon('plus')}<span>New group</span></button>`;
}

function skeletonRows(n = 4) {
    return Array.from({ length: n }, () => `<div class="x-row sk-row"><span class="sk sk-tile"></span><span class="x-main"><span class="sk sk-line" style="width:${45 + Math.random() * 30}%"></span><span class="sk sk-line sm" style="width:${25 + Math.random() * 20}%"></span></span><span class="sk sk-line" style="width:64px"></span></div>`).join('');
}

function groupCard(g) {
    const b = g.myBalance;
    const state = b > 0 ? 'pos' : b < 0 ? 'neg' : 'zero';
    return `<a class="g-card" href="/g/${esc(g.id)}">
        <span class="g-emoji" style="--tint:${gTint(g.id)}">${esc(g.emoji)}</span>
        <span class="g-main">
            <h3>${esc(g.name)}</h3>
            <span class="meta">${g.members.length} ${g.members.length === 1 ? 'person' : 'people'} · ${g.expenseCount} expense${g.expenseCount === 1 ? '' : 's'}</span>
            <span class="g-avs">${avStack(g.members, 5, 24)}</span>
        </span>
        <span class="g-bal ${state}">
            ${b === 0 ? `<span class="l">${icon('check')}Settled</span>` : `<span class="l">${b > 0 ? 'You are owed' : 'You owe'}</span><span class="v num">${money(b, g.currency, { abs: true })}</span>`}
        </span>
    </a>`;
}

ACTIONS['new-group'] = () => openCreateGroup();
document.addEventListener('toggle', (e) => { if (e.target.matches?.('details.archived')) S.showArchived = e.target.open; }, true);
async function setArchived(gid, archived) {
    try {
        await api('POST', `/api/groups/${encodeURIComponent(gid)}/archive`, { archived });
        if (S.data && S.data.group.id === gid) S.data.group.archived = archived;
        S.groups = null;
        toast(archived ? 'Group archived. It is still available under “Archived groups”.' : 'Group restored to your groups', { ic: 'archive' });
        return true;
    } catch (ex) { toastError(ex); return false; }
}
ACTIONS['unarchive'] = async () => { if (await setArchived(S.groupId, false)) renderGroup(); };
ACTIONS['join-link'] = async () => {
    const v = await promptDialog({ title: 'Join a group', label: 'Paste the invite link', placeholder: `${location.origin}/join/…`, confirm: 'Continue', max: 300 });
    if (!v) return;
    const m = v.match(/join\/([\w-]+)/) || v.match(/^([\w-]{8,})$/);
    if (!m) return toast("That doesn't look like a SplitCount invite link", { error: true });
    navigate(`/join/${m[1]}`);
};
ACTIONS['import-dismiss'] = () => { sessionStorage.removeItem('sc-import'); renderHome(); };
ACTIONS['import-run'] = (btn) => withBusy(btn, async () => {
    try {
        const groups = JSON.parse(sessionStorage.getItem('sc-import') || '[]');
        const r = await api('POST', '/api/import', { groups });
        sessionStorage.removeItem('sc-import');
        toast(`Imported ${r.ids.length} group${r.ids.length === 1 ? '' : 's'}`, { ic: 'sparkles' });
        await loadGroups(); renderHome();
    } catch (e) { toastError(e); }
});

function captureImport() {
    const m = location.hash.match(/data=([^&]+)/);
    if (m) {
        try {
            const json = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
            const groups = JSON.parse(json);
            if (Array.isArray(groups) && groups.length) sessionStorage.setItem('sc-import', JSON.stringify(groups));
        } catch { toast("Couldn't read the saved groups", { error: true }); }
    }
    history.replaceState(null, '', '/');
    route();
}

// Create group
function openCreateGroup() {
    let emoji = '✈️';
    const people = [];
    const curGuess = (() => {
        try {
            const region = (navigator.language.split('-')[1] || '').toUpperCase();
            const map = { US: 'USD', CA: 'CAD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', JP: 'JPY', IN: 'INR', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', MX: 'MXN', BR: 'BRL', SG: 'SGD', HK: 'HKD', KR: 'KRW', CN: 'CNY', ZA: 'ZAR', PL: 'PLN' };
            if (map[region]) return map[region];
            if (['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'PT', 'IE', 'FI', 'GR'].includes(region)) return 'EUR';
        } catch {}
        return 'USD';
    })();
    openSheet({
        title: 'New group', cls: 'wide gs-sheet',
        body: `
        <form id="cgForm">
            <div class="form-error" id="cgErr"></div>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('sparkles')}</span><h3>Group</h3></div>
                <div class="gs-ident">
                    <button type="button" class="g-emoji gs-emoji" id="cg-emoji-btn" aria-label="Choose icon">${emoji}<span class="gs-emoji-edit">${icon('edit')}</span></button>
                    <div class="field" style="flex:1;margin:0"><label for="cg-name">Group name</label><input class="input" id="cg-name" maxlength="60" placeholder="e.g. Chalet 2027, Roommates"></div>
                </div>
                <div class="field hidden" id="cg-emoji-wrap"><div class="emoji-grid">${GROUP_EMOJI.map((e) => `<button type="button" data-e="${e}" aria-pressed="${e === emoji}">${e}</button>`).join('')}</div></div>
                <div class="field" style="margin-bottom:0"><label for="cg-cur">Currency</label><select class="select" id="cg-cur">${CURRENCIES.map(([c, n]) => `<option value="${c}"${c === curGuess ? ' selected' : ''}>${c} · ${esc(n)}</option>`).join('')}</select></div>
            </section>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('users')}</span><h3>People</h3></div>
                <div class="field"><label for="cg-me">Your name in this group</label><input class="input" id="cg-me" maxlength="40" value="${esc(S.user.name)}"></div>
                <div class="field" style="margin-bottom:0"><label for="cg-people">Who else is in?</label>
                    <div class="chip-input" id="cg-chips"><input id="cg-people" placeholder="Type a name, then press Enter" maxlength="40" autocomplete="off"></div>
                    <span class="hint">Add everyone now, even people without an account. When they open the invite link, they pick their name.</span>
                </div>
            </section>
        </form>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Cancel</button><button type="submit" form="cgForm" class="btn btn-primary">Create group</button>`,
        onMount(el, close) {
            const chips = $('#cg-chips', el); const pin = $('#cg-people', el);
            const renderChips = () => {
                $$('.chip', chips).forEach((c) => c.remove());
                pin.insertAdjacentHTML('beforebegin', people.map((p, i) => `<span class="chip">${av({ name: p, color: i + 1 }, 22)}${esc(p)}<button type="button" class="x" data-rm="${i}" aria-label="Remove ${esc(p)}">${icon('x')}</button></span>`).join(''));
            };
            const addPerson = () => {
                const v = pin.value.replace(/,/g, ' ').trim().replace(/\s+/g, ' ');
                if (!v) return false;
                const me = $('#cg-me', el).value.trim().toLowerCase();
                if (people.some((p) => p.toLowerCase() === v.toLowerCase()) || v.toLowerCase() === me) { toast(`${v} is already added`); pin.value = ''; return true; }
                people.push(v); pin.value = ''; renderChips(); return true;
            };
            pin.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addPerson(); }
                if (e.key === 'Backspace' && !pin.value && people.length) { people.pop(); renderChips(); }
            });
            pin.addEventListener('blur', addPerson);
            chips.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { people.splice(+b.dataset.rm, 1); renderChips(); } else pin.focus(); });
            $('#cg-emoji-btn', el).addEventListener('click', () => $('#cg-emoji-wrap', el).classList.toggle('hidden'));
            $('#cg-emoji-wrap', el).addEventListener('click', (e) => {
                const b = e.target.closest('[data-e]'); if (!b) return;
                emoji = b.dataset.e; $('#cg-emoji-btn', el).firstChild.textContent = emoji;
                $$('[data-e]', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
                $('#cg-emoji-wrap', el).classList.add('hidden');
            });
            $('#cg-name', el).addEventListener('input', (e) => {
                if (emoji !== '✈️' && !$('#cg-emoji-wrap', el).dataset.auto) return;
                const t = e.target.value.toLowerCase();
                const guess = /flat|apartment|house|home|rent|roommate/.test(t) ? '🏠' : /dinner|lunch|food|pizza|brunch/.test(t) ? '🍕' : /ski|snow/.test(t) ? '⛷️' : /beach|island/.test(t) ? '🏖️' : /camp/.test(t) ? '🏕️' : /party|birthday|bachelor/.test(t) ? '🎉' : /road|car/.test(t) ? '🚗' : /family/.test(t) ? '👨‍👩‍👧' : /work|office/.test(t) ? '💼' : '✈️';
                emoji = guess; $('#cg-emoji-btn', el).firstChild.textContent = guess; $('#cg-emoji-wrap', el).dataset.auto = '1';
            });
            $('#cg-emoji-wrap', el).addEventListener('click', () => delete $('#cg-emoji-wrap', el).dataset.auto, true);
            $('#cgForm', el).addEventListener('submit', async (e) => {
                e.preventDefault(); addPerson();
                const err = $('#cgErr', el); err.textContent = '';
                const name = $('#cg-name', el).value.trim();
                if (!name) { err.textContent = 'Give your group a name'; return $('#cg-name', el).focus(); }
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try {
                        const r = await api('POST', '/api/groups', { name, emoji, currency: $('#cg-cur', el).value, myName: $('#cg-me', el).value.trim(), members: people });
                        close();
                        S.groups = null;
                        await navigate(`/g/${r.id}`);
                        setTimeout(() => openShare(true), 350);
                    } catch (ex) { err.textContent = ex.message; }
                });
            });
        },
    });
}

// ════════════════════════════════════════════════════════════
//  Join via invite
// ════════════════════════════════════════════════════════════
async function viewJoin(code) {
    stopLive();
    document.body.classList.add('no-tabbar');
    let info;
    try { info = await api('GET', `/api/invite/${encodeURIComponent(code)}`); }
    catch (e) {
        document.title = 'Invite not found · SplitCount';
        $('#app').innerHTML = `<main class="page page-narrow no-tabbar"><div class="card join-card fade-in"><div class="empty">${illo('link', 'warn')}<h3>This invitation is no longer valid</h3><p>${esc(e.message)}</p><a class="btn btn-primary" href="/">Go to SplitCount</a></div></div></main>`;
        return;
    }
    document.title = `Join ${info.group.name} · SplitCount`;
    if (!S.user) return viewAuth('signup', info.group);
    if (info.alreadyMember) { toast(`You're already in ${info.group.name}`); return navigate(`/g/${info.groupId}`, { replace: true }); }

    const free = info.members.filter((m) => !m.claimed);
    const match = free.find((m) => m.name.toLowerCase() === S.user.name.toLowerCase()) || free.find((m) => m.name.toLowerCase().split(' ')[0] === S.user.name.toLowerCase().split(' ')[0]);
    let pick = match ? match.id : (free.length ? null : 'new');

    $('#app').innerHTML = topbar({ left: `<a class="brand" href="/"><span class="brand-mark"></span>SplitCount</a>` }) + `
    <main class="page page-narrow no-tabbar">
        <div class="card join-card fade-in">
            <div class="share-art"><span class="g-emoji" style="--tint:${gTint(info.groupId)}">${esc(info.group.emoji)}</span>
                <h1>Join ${esc(info.group.name)}</h1>
                <p>${info.members.length} ${info.members.length === 1 ? 'person' : 'people'} in this group</p>
            </div>
            <form id="joinForm">
                <div class="form-error" id="joinErr"></div>
                ${free.length ? `<div class="label">Select your name</div><p class="muted" style="font-size:13.5px;margin-top:2px">Select your name to link existing expenses to your account.</p>` : ''}
                <div class="pick-list">
                    ${info.members.map((m) => `<button type="button" class="pick" data-pick="${esc(m.id)}" aria-pressed="${pick === m.id}" ${m.claimed ? 'disabled' : ''}>${av(m, 34)}<span class="nm">${esc(m.name)}</span>${m.claimed ? '<span class="badge pos">Joined</span>' : '<span class="radio"></span>'}</button>`).join('')}
                    <button type="button" class="pick" data-pick="new" aria-pressed="${pick === 'new'}"><span class="av ghost" style="--s:34px">${icon('plus')}</span><span class="nm">My name is not listed</span><span class="radio"></span></button>
                </div>
                <div class="field ${pick === 'new' ? '' : 'hidden'}" id="joinNameF"><label for="joinName">Your name in this group</label><input class="input" id="joinName" maxlength="40" value="${esc(S.user.name)}"></div>
                <button class="btn btn-primary btn-lg btn-block" type="submit" ${pick ? '' : 'disabled'}>Join group</button>
            </form>
        </div>
    </main>`;
    const form = $('#joinForm');
    form.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pick]'); if (!b || b.disabled) return;
        pick = b.dataset.pick;
        $$('[data-pick]', form).forEach((x) => x.setAttribute('aria-pressed', x === b));
        $('#joinNameF').classList.toggle('hidden', pick !== 'new');
        form.querySelector('[type=submit]').disabled = false;
        if (pick === 'new') $('#joinName').focus();
    });
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!pick) return;
        await withBusy(form.querySelector('[type=submit]'), async () => {
            try {
                const r = await api('POST', `/api/invite/${encodeURIComponent(code)}/join`, pick === 'new' ? { name: $('#joinName').value.trim() } : { memberId: pick });
                S.groups = null;
                toast(`You joined ${info.group.name}`, { ic: 'sparkles' });
                navigate(`/g/${r.id}`, { replace: true });
            } catch (ex) { $('#joinErr').textContent = ex.message; }
        });
    });
}

// ════════════════════════════════════════════════════════════
//  Group: calculations
// ════════════════════════════════════════════════════════════
function memberMap() { return Object.fromEntries(S.data.members.map((m) => [m.id, m])); }
function nameOf(id, { you = true, cap = true } = {}) {
    const m = S.data.members.find((x) => x.id === id);
    if (!m) return 'Removed person';
    if (you && m.id === S.data.meId) return cap ? 'You' : 'you';
    return m.name;
}

function computeBalances(data = S.data) {
    const bal = Object.fromEntries(data.members.map((m) => [m.id, 0]));
    for (const e of data.expenses) {
        const sign = e.kind === 'income' ? -1 : 1;
        bal[e.payerId] = (bal[e.payerId] || 0) + sign * e.amount;
        for (const s of e.shares) bal[s.m] = (bal[s.m] || 0) - sign * s.c;
    }
    return bal;
}

// Minimal-ish set of transfers (greedy largest creditor/debtor).
function simplifyDebts(bal) {
    const cred = [], debt = [];
    for (const [id, b] of Object.entries(bal)) { if (b > 0) cred.push([id, b]); else if (b < 0) debt.push([id, -b]); }
    cred.sort((a, b) => b[1] - a[1]); debt.sort((a, b) => b[1] - a[1]);
    const out = []; let i = 0, j = 0;
    while (i < cred.length && j < debt.length) {
        const x = Math.min(cred[i][1], debt[j][1]);
        if (x > 0) out.push({ from: debt[j][0], to: cred[i][0], amount: x });
        cred[i][1] -= x; debt[j][1] -= x;
        if (!cred[i][1]) i++;
        if (!debt[j][1]) j++;
    }
    return out;
}

// Pairwise debts without simplification: who owes whom directly from each expense.
function pairwiseDebts(data = S.data) {
    const pair = {};
    const add = (from, to, c) => {
        if (from === to || !c) return;
        const [a, b] = from < to ? [from, to] : [to, from];
        const k = a + '|' + b;
        pair[k] = (pair[k] || 0) + (from === a ? c : -c); // positive: a owes b
    };
    for (const e of data.expenses) {
        for (const s of e.shares) {
            if (e.kind === 'income') add(e.payerId, s.m, s.c);
            else add(s.m, e.payerId, s.c);
        }
    }
    return Object.entries(pair).filter(([, v]) => v).map(([k, v]) => {
        const [a, b] = k.split('|');
        return v > 0 ? { from: a, to: b, amount: v } : { from: b, to: a, amount: -v };
    }).sort((x, y) => y.amount - x.amount);
}

// Couples: two paired people act as one unit for balances and settling up.
function hasCouples(d = S.data) { return d.members.some((m) => m.partnerId); }
function unitOf(id, d = S.data) {
    const m = d.members.find((x) => x.id === id);
    if (!m || !m.partnerId || !S.combine || !d.members.some((x) => x.id === m.partnerId)) return id;
    return [id, m.partnerId].sort().join('+');
}
function unitMembers(u, d = S.data) {
    const ids = u.split('+');
    return d.members.filter((m) => ids.includes(m.id)).sort((a, b) => (b.id === d.meId) - (a.id === d.meId));
}
function unitName(u, opts) {
    const ids = u.split('+');
    if (ids.length === 1) return nameOf(ids[0], opts);
    const ms = unitMembers(u);
    const meIn = ms.find((m) => m.id === S.data.meId);
    if (meIn && opts?.you !== false) { const other = ms.find((m) => m !== meIn); return `${opts?.cap === false ? 'you' : 'You'} & ${other.name}`; }
    return ms.map((m) => m.name).join(' & ');
}
function unitAv(u, size = 36) {
    const ms = unitMembers(u);
    return ms.length === 1 ? av(ms[0], size) : `<span class="av-couple" style="--s:${size}px">${av(ms[0], Math.round(size * 0.78))}${av(ms[1], Math.round(size * 0.78))}</span>`;
}
// Which real person records the payment for a unit: you if you're in it, else someone who joined.
function unitRep(u) { const ms = unitMembers(u); return (ms.find((m) => m.id === S.data.meId) || ms.find((m) => m.claimed) || ms[0]).id; }
function unitBalances(bal) {
    const out = {};
    for (const [id, b] of Object.entries(bal)) { const u = unitOf(id); out[u] = (out[u] || 0) + b; }
    return out;
}
function unitPairwise(data = S.data) {
    const agg = {};
    for (const t of pairwiseDebts(data)) {
        const f = unitOf(t.from), to = unitOf(t.to);
        if (f === to) continue;
        const [a, b] = f < to ? [f, to] : [to, f];
        const k = a + '|' + b;
        agg[k] = (agg[k] || 0) + (f === a ? t.amount : -t.amount);
    }
    return Object.entries(agg).filter(([, v]) => v).map(([k, v]) => { const [a, b] = k.split('|'); return v > 0 ? { from: a, to: b, amount: v } : { from: b, to: a, amount: -v }; }).sort((x, y) => y.amount - x.amount);
}
function settlePlan() {
    const bal = computeBalances();
    return S.simplify ? simplifyDebts(unitBalances(bal)) : unitPairwise();
}

function myShareOf(e) { const s = e.shares.find((x) => x.m === S.data.meId); return s ? s.c : 0; }

function groupTotals() {
    let spent = 0, myShare = 0, myPaid = 0;
    for (const e of S.data.expenses) {
        if (e.kind !== 'expense') continue;
        spent += e.amount; myShare += myShareOf(e);
        if (e.payerId === S.data.meId) myPaid += e.amount;
    }
    return { spent, myShare, myPaid };
}

// ════════════════════════════════════════════════════════════
//  Group: live updates
// ════════════════════════════════════════════════════════════
function startLive(groupId) {
    if (S.es && S.es.groupId === groupId) return;
    stopLive();
    const es = new EventSource(`/api/groups/${encodeURIComponent(groupId)}/events`);
    es.groupId = groupId;
    S.es = es;
    const refresh = debounce(() => refreshGroup(true), 250);
    es.addEventListener('hello', (ev) => { setLive(true); const v = JSON.parse(ev.data).version; if (S.data && v > S.data.group.version) refresh(); });
    es.addEventListener('change', (ev) => {
        const d = JSON.parse(ev.data);
        if (d.deleted) { stopLive(); toast('This group was deleted or you no longer have access'); S.groups = null; return navigate('/', { replace: true }); }
        if (S.data && d.version > S.data.group.version) refresh();
    });
    es.onerror = () => setLive(false);
}
function stopLive() { if (S.es) { S.es.close(); S.es = null; } S.live = false; }
function setLive(on) { S.live = on; const d = $('#liveDot'); if (d) { d.classList.toggle('off', !on); d.title = on ? 'Live: changes appear instantly' : 'Reconnecting…'; } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && location.pathname.startsWith('/g/')) refreshGroup(true); });

async function refreshGroup(silent = false) {
    if (!S.groupId) return;
    try {
        const d = await api('GET', `/api/groups/${encodeURIComponent(S.groupId)}`);
        if (d.group.id !== S.groupId) return;
        const changed = !S.data || d.group.version !== S.data.group.version;
        S.data = d;
        if (changed) {
            renderGroup();
            if (S.tab === 'activity') loadActivity();
        }
    } catch (e) {
        if (e.status === 403 || e.status === 404) { stopLive(); toast(e.message, { error: true }); S.groups = null; navigate('/', { replace: true }); }
        else if (!silent) toastError(e);
    }
}

function setData(d) {
    S.data = d;
    renderGroup();
    if (S.tab === 'activity') loadActivity();
}

// ════════════════════════════════════════════════════════════
//  Group: view
// ════════════════════════════════════════════════════════════
async function viewGroup(id, tab) {
    document.body.classList.remove('no-tabbar');
    const switching = S.groupId !== id;
    S.tab = tab;
    if (switching) {
        S.groupId = id; S.data = null; S.q = ''; S.cat = ''; S.mineOnly = false; S.activity = null;
        $('#app').innerHTML = topbar({ left: `<a class="icon-btn" href="/" aria-label="Back to groups">${icon('back')}</a><span class="sk sk-line lg" style="width:180px"></span>` }) + `<main class="page"><div class="g-layout"><div class="g-main"><div class="tabs desktop"><span class="sk sk-line" style="width:280px;margin:14px 0"></span></div><div class="x-list">${skeletonRows(5)}</div></div><aside class="g-side"><div class="hero sk-hero"></div></aside></div></main>`;
        try { S.data = await api('GET', `/api/groups/${encodeURIComponent(id)}`); }
        catch (e) {
            if (e.status === 401) return;
            $('#app').innerHTML = topbar({ left: `<a class="icon-btn" href="/" aria-label="Back">${icon('back')}</a>` }) + `<main class="page page-narrow"><div class="card"><div class="empty">${illo('lock', 'warn')}<h3>This group is unavailable</h3><p>${esc(e.message)}</p><a class="btn btn-primary" href="/">Back to your groups</a></div></div></main>`;
            return;
        }
        if (S.groupId !== id) return;
        startLive(id);
    }
    renderGroup();
    if (tab === 'activity') loadActivity();
    if (!switching) window.scrollTo({ top: 0 });
}

function renderGroup() {
    if (!S.data) return;
    const d = S.data; const g = d.group;
    document.title = `${g.name} · SplitCount`;
    const focused = document.activeElement && document.activeElement.id === 'q' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const base = `/g/${esc(g.id)}`;
    const tabs = [['expenses', 'Expenses', 'list'], ['balances', 'Balances', 'scale'], ['stats', 'Stats', 'chart'], ['activity', 'Activity', 'clock']];
    const joined = d.members.filter((m) => m.claimed).length;

    $('#app').innerHTML = topbar({
        left: `<a class="icon-btn" href="/" aria-label="Back to groups">${icon('back')}</a>
               <button type="button" class="topbar-group" data-act="group-settings" style="text-align:left">
                   <span class="g-emoji" style="--tint:${gTint(g.id)}">${esc(g.emoji)}</span>
                   <span style="min-width:0"><h1>${esc(g.name)}</h1><div class="sub"><span id="liveDot" class="live-dot${S.live ? '' : ' off'}"></span>${d.members.length} people · ${joined} joined</div></span>
               </button>`,
        actions: `<button type="button" class="btn btn-soft btn-sm" data-act="share">${icon('link')}<span class="hide-sm">Invite</span></button>
                  <button type="button" class="icon-btn" data-act="group-settings" aria-label="Group settings">${icon('gear')}</button>`,
        cls: 'tb-group',
    }) + `
    <main class="page">
        <div class="g-layout">
            <div class="g-main">
                <nav class="tabs desktop" aria-label="Group sections">${tabs.map(([k, l, ic]) => `<a class="tab" href="${base}${k === 'expenses' ? '' : '/' + k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(ic)}${l}</a>`).join('')}</nav>
                ${g.archived ? `<div class="arch-banner">${icon('archive')}<span><strong>This group is archived</strong><small>It is hidden from your home screen. Everything still works.</small></span><button type="button" class="btn btn-secondary btn-sm" data-act="unarchive">Unarchive</button></div>` : ''}
                <div id="tabBody" class="fade-in">${renderTab()}</div>
            </div>
            <aside class="g-side">${renderHero()}${renderSideMembers()}</aside>
        </div>
    </main>
    <nav class="tabbar" aria-label="Group sections">${tabs.map(([k, l, ic]) => `<a href="${base}${k === 'expenses' ? '' : '/' + k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(ic)}${l}</a>`).join('')}</nav>
    <button type="button" class="fab" data-act="add-expense" aria-label="Add expense">${icon('plus')}<span>Add expense</span></button>`;

    // mobile: hero above content on expenses & balances
    if (window.matchMedia('(max-width: 960px)').matches) {
        const side = $('.g-side'); const main = $('.g-main');
        if (S.tab === 'expenses') main.prepend(side); else side.remove();
        side.style.marginBottom = '18px';
    }
    bindTab();
    animateHero();
    if (focused) { const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(...focused); } }
}

function renderHero() {
    const d = S.data; const cur = d.group.currency;
    const bal = computeBalances();
    const mine = bal[d.meId] || 0;
    const t = groupTotals();
    const status = mine > 0 ? 'You are owed' : mine < 0 ? 'You owe' : d.expenses.length ? 'All balances are settled' : 'No expenses yet';
    const chip = mine > 0 ? `<span class="hero-chip up">${icon('up')}</span>` : mine < 0 ? `<span class="hero-chip down">${icon('down')}</span>` : `<span class="hero-chip">${icon('check')}</span>`;
    return `<section class="hero">
        <div class="hero-pattern" aria-hidden="true"></div>
        <div class="eyebrow">Your balance</div>
        <div class="amount num" id="heroAmt" data-v="${Math.abs(mine)}">${money(Math.abs(mine), cur)}</div>
        <div class="status">${chip}${status}</div>
        <div class="hero-stats">
            <div><div class="l">Group spending</div><div class="v num">${money(t.spent, cur)}</div></div>
            <div><div class="l">Your share</div><div class="v num">${money(t.myShare, cur)}</div></div>
        </div>
        <div class="hero-actions">
            <button type="button" class="btn solid hide-sm-fab" data-act="add-expense">${icon('plus')}Expense</button>
            <button type="button" class="btn" data-act="settle-up">${icon('check')}Settle up</button>
        </div>
    </section>`;
}

// Count the hero balance up/down from its previous value.
const heroLast = {};
function animateHero() {
    const el = $('#heroAmt'); if (!el || !S.data) return;
    const to = +el.dataset.v; const key = S.data.group.id; const from = heroLast[key];
    heroLast[key] = to;
    if (from === undefined || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cur = S.data.group.currency; const t0 = performance.now(); const dur = 650;
    const step = (t) => {
        const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3);
        el.textContent = money(Math.round(from + (to - from) * e), cur);
        if (k < 1 && document.contains(el)) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

function renderSideMembers() {
    const d = S.data; const bal = computeBalances(); const cur = d.group.currency;
    return `<section class="card side-card side-members">
        <div class="section-head"><h2>People</h2><button type="button" class="btn btn-ghost btn-sm" data-act="share">${icon('plus')}Invite</button></div>
        ${d.members.map((m) => {
            const b = bal[m.id] || 0;
            return `<div class="m-row">${av(m, 34)}<span class="nm">${esc(m.name)}${m.isMe ? ' <span class="badge primary">You</span>' : ''}<small>${m.claimed ? (m.isOwner ? 'Owner' : 'Joined') : 'Not joined yet'}</small></span><span class="bv num ${b > 0 ? 'pos' : b < 0 ? 'neg' : 'muted'}">${b === 0 ? 'Settled' : money(b, cur, { sign: true })}</span></div>`;
        }).join('')}
    </section>`;
}

function renderTab() {
    switch (S.tab) {
        case 'balances': return renderBalancesTab();
        case 'stats': return renderStatsTab();
        case 'activity': return renderActivityTab();
        default: return renderExpensesTab();
    }
}

function bindTab() {
    const q = $('#q');
    if (q) q.addEventListener('input', () => { S.q = q.value; $('#xlist').innerHTML = renderExpenseList(); });
    const cat = $('#catFilter');
    if (cat) cat.addEventListener('change', () => { S.cat = cat.value; $('#xlist').innerHTML = renderExpenseList(); });
    const simp = $('#simplify');
    if (simp) simp.addEventListener('change', () => { S.simplify = simp.checked; localStorage.setItem('splitcount-simplify', simp.checked ? '1' : '0'); $('#tabBody').innerHTML = renderBalancesTab(); bindTab(); });
    document.querySelectorAll('[data-my-view]').forEach((b) => b.addEventListener('click', () => {
        S.myView = b.dataset.myView; localStorage.setItem('splitcount-my-view', S.myView);
        $('#tabBody').innerHTML = renderBalancesTab(); bindTab();
    }));
    const comb = $('#combine');
    if (comb) comb.addEventListener('change', () => { S.combine = comb.checked; localStorage.setItem('splitcount-combine-couples', comb.checked ? '1' : '0'); $('#tabBody').innerHTML = renderBalancesTab(); bindTab(); });
}

// ── Expenses tab
function renderExpensesTab() {
    const d = S.data;
    if (!d.expenses.length && outboxFor(S.groupId).length) return `<div id="xlist">${renderExpenseList()}</div>`;
    if (!d.expenses.length) {
        const solo = d.members.length < 2;
        return `<div class="card"><div class="empty">
            ${illo('c_receipt')}
            <h3>No expenses yet</h3>
            <p>${solo ? 'Invite the other participants, then record the first expense.' : 'Record the first expense and SplitCount will calculate who owes whom.'}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
                ${solo ? `<button type="button" class="btn btn-primary btn-lg" data-act="share">${icon('link')}Invite friends</button><button type="button" class="btn btn-secondary btn-lg" data-act="add-member">${icon('plus')}Add someone</button>` : `<button type="button" class="btn btn-primary btn-lg" data-act="add-expense">${icon('plus')}Add an expense</button>`}
            </div>
        </div></div>`;
    }
    const usedCats = [...new Set(d.expenses.map((e) => e.category))];
    return `
    <div class="toolbar">
        <label class="search"><span class="sr-only">Search expenses</span>${icon('search')}<input id="q" class="input" type="search" placeholder="Search expenses" value="${esc(S.q)}" autocomplete="off"></label>
        <select id="catFilter" class="select" aria-label="Filter by category">
            <option value="">All</option>
            <option value="__mine" ${S.cat === '__mine' ? 'selected' : ''}>Involving me</option>
            ${usedCats.map((c) => `<option value="${c}" ${S.cat === c ? 'selected' : ''}>${esc(catOf(c).l)}</option>`).join('')}
        </select>
    </div>
    <div id="xlist">${renderExpenseList()}</div>`;
}

function renderExpenseList() {
    const pending = outboxFor(S.groupId);
    const pendingHtml = pending.length ? `<div class="day-head"><span class="dh-ic">${icon('cloud')}Waiting to sync</span></div><div class="x-list pending">${pending.map((x) => `<div class="x-row pending-row">
        ${catTile(x.body.kind === 'transfer' ? 'transfer' : x.body.category || 'other')}
        <span class="x-main"><span class="x-title">${esc(x.body.title || 'Payment')}</span><span class="x-sub num">${money(Math.round((parseAmount(x.body.amount) || 0) * 10 ** digits(x.body.currency || S.data.group.currency)), x.body.currency || S.data.group.currency)} · on this device</span></span>
        <span class="x-right muted"><span class="x-lbl">${icon('clock')} Pending</span></span></div>`).join('')}</div>` : '';
    return pendingHtml + renderExpenseListInner();
}
function renderExpenseListInner() {
    const d = S.data; const cur = d.group.currency;
    if (!d.expenses.length) return '';
    const q = S.q.trim().toLowerCase();
    let list = d.expenses;
    if (q) list = list.filter((e) => e.title.toLowerCase().includes(q) || nameOf(e.payerId, { you: false }).toLowerCase().includes(q) || (e.notes || '').toLowerCase().includes(q) || (CATS[e.category]?.l || '').toLowerCase().includes(q));
    if (S.cat === '__mine') list = list.filter((e) => e.payerId === d.meId || e.shares.some((s) => s.m === d.meId));
    else if (S.cat) list = list.filter((e) => e.category === S.cat);
    if (!list.length) return `<div class="card"><div class="empty">${illo('search')}<h3>No matches</h3><p>Adjust your search or filter.</p></div></div>`;
    const days = [];
    for (const e of list) { const last = days[days.length - 1]; if (last && last.date === e.date) last.items.push(e); else days.push({ date: e.date, items: [e] }); }
    return days.map((day) => {
        const sum = day.items.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.amount, 0);
        return `<div class="day-head"><span>${esc(dayLabel(day.date))}</span>${sum ? `<span class="num">${money(sum, cur)}</span>` : ''}</div>
        <div class="x-list">${day.items.map(expenseRowHtml).join('')}</div>`;
    }).join('');
}

function expenseRowHtml(e) {
    const d = S.data; const cur = d.group.currency; const me = d.meId;
    const cat = CATS[e.category] || CATS.other;
    const mine = myShareOf(e);
    const right = (label, amt, cls) => `<span class="x-right ${cls}"><span class="x-lbl">${label}</span>${amt != null ? `<span class="x-amt num">${money(amt, cur)}</span>` : ''}</span>`;
    let sub, mineHtml;
    if (e.kind === 'transfer') {
        const to = e.shares[0]?.m;
        sub = `${money(e.amount, cur)}${e.title && e.title !== 'Payment' ? ` · ${esc(e.title)}` : ''}`;
        mineHtml = e.payerId === me ? right('You paid', e.amount, 'xfer') : to === me ? right('You received', e.amount, 'xfer') : right('Payment', e.amount, 'muted');
        return `<button type="button" class="x-row transfer" data-x="${esc(e.id)}">
            ${catTile('transfer')}
            <span class="x-main"><span class="x-title">${esc(nameOf(e.payerId))} paid ${esc(nameOf(to, { cap: false }))}</span><span class="x-sub num">${sub}</span></span>
            ${mineHtml}
        </button>`;
    }
    const fx = e.origCurrency !== cur ? ` (${esc(money(e.origAmount, e.origCurrency))})` : '';
    if (e.kind === 'income') {
        sub = `${esc(nameOf(e.payerId))} received ${money(e.amount, cur)}${fx}`;
        if (e.payerId === me) { const owe = e.amount - mine; mineHtml = owe > 0 ? right('You owe', owe, 'neg') : right('Personal', null, 'muted'); }
        else mineHtml = mine ? right('You receive', mine, 'pos') : right('Not involved', null, 'muted');
    } else {
        sub = `${esc(nameOf(e.payerId))} paid ${money(e.amount, cur)}${fx}${e.tax && e.tip ? ' · incl. tax & tip' : e.tax ? ' · incl. tax' : e.tip ? ' · incl. tip' : ''}`;
        if (e.payerId === me) { const lent = e.amount - mine; mineHtml = lent > 0 ? right('You are owed', lent, 'pos') : right('Personal', null, 'muted'); }
        else mineHtml = mine ? right('You owe', mine, 'neg') : right('Not involved', null, 'muted');
    }
    return `<button type="button" class="x-row" data-x="${esc(e.id)}">
        ${catTile(e.category)}
        <span class="x-main"><span class="x-title">${esc(e.title)}${e.kind === 'income' ? ' <span class="badge pos">Income</span>' : ''}${e.receipt ? `<span class="x-rc" title="Receipt attached" aria-label="Receipt attached">${icon('receipt')}</span>` : ''}${e.comments ? `<span class="x-cm" title="${e.comments} comment${e.comments === 1 ? '' : 's'}">${icon('chat')}${e.comments}</span>` : ''}</span><span class="x-sub num">${sub}</span></span>
        ${mineHtml}
    </button>`;
}

document.addEventListener('click', (e) => {
    const row = e.target.closest('[data-x]');
    if (row && S.data) openExpenseDetail(row.dataset.x);
});

// ── Balances tab
function renderBalancesTab() {
    const d = S.data; const cur = d.group.currency;
    if (d.members.length < 2) return `<div class="card"><div class="empty">${illo('users')}<h3>No other members yet</h3><p>Invite members to begin sharing expenses.</p><button type="button" class="btn btn-primary" data-act="share">${icon('link')}Invite friends</button></div></div>`;
    const bal = unitBalances(computeBalances());
    const max = Math.max(1, ...Object.values(bal).map(Math.abs));
    const units = [...new Set(d.members.map((m) => unitOf(m.id)))].sort((a, b) => bal[b] - bal[a]);
    const txs = settlePlan();
    const myUnit = unitOf(d.meId);
    const isMine = (t) => t.from === myUnit || t.to === myUnit;
    const couples = hasCouples();
    const inCouple = myUnit.includes('+');
    const partner = inCouple ? unitMembers(myUnit).find((m) => m.id !== d.meId) : null;
    // "Just me": my own share, worked out as if couples were not combined.
    const justMe = inCouple && S.myView === 'me';
    let cardUnit = myUnit, myBal = bal[myUnit] || 0, cardTxs = txs;
    if (justMe) {
        const saved = S.combine; S.combine = false;
        try { cardUnit = d.meId; myBal = computeBalances()[d.meId] || 0; cardTxs = settlePlan(); } finally { S.combine = saved; }
    }
    const iOwe = cardTxs.filter((t) => t.from === cardUnit);
    const owedMe = cardTxs.filter((t) => t.to === cardUnit);
    const others = txs.filter((t) => !isMine(t));
    const nOwed = units.filter((u) => (bal[u] || 0) > 0).length; const nOwe = units.filter((u) => (bal[u] || 0) < 0).length;
    const who = inCouple && !justMe ? `You & ${partner.name}` : 'You';
    const youRow = (t) => {
        const pay = t.from === cardUnit; const other = pay ? t.to : t.from;
        return `<div class="yb-row">${unitAv(other, 40)}
            <span class="yb-tx"><strong>${pay ? `Pay ${esc(unitName(other, { cap: false }))}` : `${esc(unitName(other))} ${other.includes('+') ? 'owe' : 'owes'} you`}</strong><span class="num ${pay ? 'neg' : 'pos'}">${money(t.amount, cur)}</span></span>
            ${pay ? `<button type="button" class="btn btn-primary btn-sm" data-act="mark-paid" data-from="${esc(unitRep(t.from))}" data-to="${esc(unitRep(t.to))}" data-amt="${t.amount}">${icon('check')}Pay</button>`
                  : `<span class="yb-acts"><button type="button" class="icon-btn sm" data-act="remind" data-from="${esc(t.from)}" data-amt="${t.amount}" aria-label="Send a reminder">${icon('bell')}</button><button type="button" class="btn btn-secondary btn-sm" data-act="mark-paid" data-from="${esc(unitRep(t.from))}" data-to="${esc(unitRep(t.to))}" data-amt="${t.amount}">${icon('check')}Received</button></span>`}
        </div>`;
    };
    return `
    <section class="yb-card ${myBal > 0 ? 'is-pos' : myBal < 0 ? 'is-neg' : 'is-zero'}">
        <div class="yb-head">
            <span class="yb-ic">${icon(myBal > 0 ? 'up' : myBal < 0 ? 'down' : 'check')}</span>
            <div style="min-width:0"><div class="yb-l">${myBal > 0 ? `${esc(who)} are owed` : myBal < 0 ? `${esc(who)} owe` : inCouple && !justMe ? `Balance for ${esc(who)}` : 'Your balance'}</div><div class="yb-amt num">${myBal ? money(myBal, cur, { abs: true }) : 'All settled up'}</div></div>
        </div>
        ${inCouple ? `<div class="segmented yb-view" role="group" aria-label="Show balance for">
            <button type="button" data-my-view="unit" aria-pressed="${!justMe}">${icon('heart')}You & ${esc(partner.name)}</button>
            <button type="button" data-my-view="me" aria-pressed="${justMe}">Just me</button>
        </div>` : ''}
        ${iOwe.length || owedMe.length ? `<div class="yb-list">${[...iOwe, ...owedMe].map(youRow).join('')}</div>` : `<p class="yb-empty">${cardTxs.length ? 'You have nothing to pay or collect.' : 'Nobody in this group owes anything.'}</p>`}
        ${justMe ? `<p class="yb-note">Only your own share. ${esc(partner.name)}'s share is not included.</p>` : ''}
    </section>
    <div class="section-head"><h2>Everyone</h2><span class="bal-sum">${nOwed ? `<span class="pos">${nOwed} owed</span>` : ''}${nOwe ? `<span class="neg">${nOwe} owe${nOwe === 1 ? 's' : ''}</span>` : ''}</span></div>
    <div class="card bal-list ${units.some((u) => u.includes('+')) ? 'has-couples' : ''}">
        ${units.map((u) => {
            const b = bal[u] || 0; const w = Math.max(b ? 2 : 0, Math.round((Math.abs(b) / max) * 50));
            const ms = unitMembers(u); const pair = ms.length > 1;
            return `<div class="bal-row ${pair ? 'couple' : ''} ${u === myUnit ? 'me' : ''}">
                <div class="bal-who">${unitAv(u, 32)}<span class="nm">${pair ? `<span class="nm-main">${esc(ms.map((m) => m.name).join(' & '))}</span><small class="couple-tag">${icon('heart')}Couple</small>` : `${esc(ms[0].name)}${ms[0].isMe ? ' <span class="badge primary">You</span>' : ''}`}</span><span class="bal-amt num ${b > 0 ? 'pos' : b < 0 ? 'neg' : 'zero'}">${b === 0 ? 'Settled' : money(b, cur, { sign: true })}</span></div>
                <div class="bal-track">${b ? `<div class="bal-bar ${b > 0 ? 'pos' : 'neg'}" style="width:${w}%"></div>` : ''}
                    <span class="bal-val num ${b > 0 ? 'pos' : b < 0 ? 'neg' : 'zero'}">${b === 0 ? 'Settled' : money(b, cur, { sign: true })}</span></div>
            </div>`;
        }).join('')}
    </div>
    ${others.length ? `<div class="section-head"><h2>Other payments</h2><span class="bal-sum"><span>${others.length} to settle</span></span></div>
    <div class="card op-list">${others.map((t) => `<div class="op-row">
        <span class="op-avs">${unitAv(t.from, 30)}<span class="op-arrow">${icon('right')}</span>${unitAv(t.to, 30)}</span>
        <span class="op-tx"><span><strong>${esc(unitName(t.from))}</strong> pays <strong>${esc(unitName(t.to, { cap: false }))}</strong></span><span class="num">${money(t.amount, cur)}</span></span>
        <button type="button" class="icon-btn sm op-paid" data-act="mark-paid" data-from="${esc(unitRep(t.from))}" data-to="${esc(unitRep(t.to))}" data-amt="${t.amount}" aria-label="Mark as paid">${icon('check')}</button>
    </div>`).join('')}</div>` : ''}
    <div class="section-head"><h2>Options</h2></div>
    <div class="card" style="overflow:hidden">
        <div class="toggle-row">
            <div class="t"><strong>Simplify debts</strong><span>Reduce the number of payments needed to settle</span></div>
            <label class="switch"><input type="checkbox" id="simplify" ${S.simplify ? 'checked' : ''} aria-label="Simplify debts"><span></span></label>
        </div>
        ${couples ? `<div class="toggle-row">
            <div class="t"><strong>Combine couples</strong><span>Couples settle their balance as a single party</span></div>
            <label class="switch"><input type="checkbox" id="combine" ${S.combine ? 'checked' : ''} aria-label="Combine couples"><span></span></label>
        </div>` : `<div class="toggle-row"><div class="t"><strong>Couples</strong><span>Link two members so they settle as one party</span></div><button type="button" class="btn btn-secondary btn-sm" data-act="couples">${icon('heart')}Set up</button></div>`}
    </div>`;
}

ACTIONS['mark-paid'] = (el) => openExpenseEditor(null, { kind: 'transfer', payerId: el.dataset.from, toId: el.dataset.to, amount: majorStr(+el.dataset.amt, S.data.group.currency) });
ACTIONS['remind'] = async (el) => {
    const d = S.data; const ms = unitMembers(el.dataset.from);
    const text = `Hello ${ms.map((m) => m.name.split(' ')[0]).join(' and ')}, this is a reminder that ${money(+el.dataset.amt, d.group.currency)} is outstanding to ${unitOf(d.meId).includes('+') ? 'us' : 'me'} for “${d.group.name}”. Details: ${location.origin}/g/${d.group.id}/balances`;
    if (canNativeShare() && isTouch() && await nativeShare({ text })) return;
    copyWithFeedback(el, text, null, 'Reminder copied to clipboard');
};
ACTIONS['settle-up'] = () => {
    const d = S.data;
    const txs = simplifyDebts(unitBalances(computeBalances()));
    const myUnit = unitOf(d.meId);
    const mineTx = txs.filter((t) => t.from === myUnit || t.to === myUnit);
    if (!txs.length) return toast("Everyone's settled up", { ic: 'sparkles' });
    if (mineTx.length === 1 && mineTx[0].from === myUnit) {
        const t = mineTx[0];
        return openExpenseEditor(null, { kind: 'transfer', payerId: d.meId, toId: unitRep(t.to), amount: majorStr(t.amount, d.group.currency) });
    }
    navigate(`/g/${d.group.id}/balances`);
};

// ── Stats tab
function renderStatsTab() {
    const d = S.data; const cur = d.group.currency;
    const exps = d.expenses.filter((e) => e.kind === 'expense');
    if (!exps.length) return `<div class="card"><div class="empty">${illo('chart')}<h3>No stats yet</h3><p>Statistics appear once expenses are recorded.</p></div></div>`;
    const t = groupTotals();
    const byCat = {};
    for (const e of exps) byCat[e.category] = (byCat[e.category] || 0) + e.amount;
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const catMax = cats[0][1];
    const per = d.members.map((m) => {
        let paid = 0, share = 0;
        for (const e of exps) { if (e.payerId === m.id) paid += e.amount; const s = e.shares.find((x) => x.m === m.id); if (s) share += s.c; }
        return { m, paid, share };
    }).sort((a, b) => b.share - a.share);
    const ppMax = Math.max(1, ...per.flatMap((p) => [p.paid, p.share]));
    // months
    const byMonth = {};
    for (const e of exps) { const k = e.date.slice(0, 7); byMonth[k] = (byMonth[k] || 0) + e.amount; }
    const keys = Object.keys(byMonth).sort();
    const months = [];
    if (keys.length) {
        let [y, mo] = keys[0].split('-').map(Number);
        const [ey, em] = keys[keys.length - 1].split('-').map(Number);
        while (y < ey || (y === ey && mo <= em)) { const k = `${y}-${String(mo).padStart(2, '0')}`; months.push([k, byMonth[k] || 0]); mo++; if (mo > 12) { mo = 1; y++; } }
    }
    const shownMonths = months.slice(-12);
    const mMax = Math.max(1, ...shownMonths.map((x) => x[1]));
    const days = new Set(exps.map((e) => e.date)).size;
    const compact = (minor) => new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, notation: 'compact', maximumFractionDigits: 1 }).format(minor / 10 ** digits(cur));
    // Daily spending when everything falls within one month
    const byDay = {};
    for (const e of exps) byDay[e.date] = (byDay[e.date] || 0) + e.amount;
    const dayKeys = Object.keys(byDay).sort();
    const dayCols = [];
    if (shownMonths.length <= 1 && dayKeys.length > 1) {
        const d0 = new Date(dayKeys[0] + 'T12:00'); const d1 = new Date(dayKeys[dayKeys.length - 1] + 'T12:00');
        for (let x = new Date(Math.max(d0, d1 - 20 * 864e5)); x <= d1; x = new Date(+x + 864e5)) { const k = x.toISOString().slice(0, 10); dayCols.push([k, byDay[k] || 0]); }
    }
    const dMax = Math.max(1, ...dayCols.map((x) => x[1]));
    const pct = (v) => (t.spent ? Math.round((v / t.spent) * 100) : 0);
    // Donut of categories (conic gradient)
    let acc = 0;
    const stops = cats.map(([c, v]) => { const from = acc; acc += (v / t.spent) * 100; return `${catOf(c).t} ${from.toFixed(2)}% ${acc.toFixed(2)}%`; }).join(', ');
    const biggest = exps.reduce((m, e) => (e.amount > m.amount ? e : m), exps[0]);
    const avgPP = Math.round(t.spent / Math.max(1, d.members.length));
    return `
    <section class="card st-summary">
        <div class="st-donut" style="--stops:${stops}" role="img" aria-label="Spending by category"><div class="st-donut-in"><span class="num">${cats.length}</span><small>${cats.length === 1 ? 'Category' : 'Categories'}</small></div></div>
        <div class="st-sum-main">
            <div class="eyebrow">Total group spending</div>
            <div class="st-total num">${money(t.spent, cur)}</div>
            <div class="st-sub">${exps.length} expense${exps.length === 1 ? '' : 's'} over ${days} day${days === 1 ? '' : 's'}</div>
            <div class="st-facts">
                <div><span class="l">Per person</span><strong class="num">${money(avgPP, cur)}</strong></div>
                <div><span class="l">Largest expense</span><strong class="num" title="${esc(biggest.title)}">${money(biggest.amount, cur)}</strong><small>${esc(biggest.title)}</small></div>
            </div>
        </div>
    </section>
    <div class="st-pair">
        <div class="card st-me"><div class="st-me-top"><span class="st-me-ic pay">${icon('coins')}</span><span class="l">You paid</span></div><div class="v num">${money(t.myPaid, cur)}</div><div class="st-meter"><i style="width:${pct(t.myPaid)}%"></i></div><div class="s">${pct(t.myPaid)}% of the total</div></div>
        <div class="card st-me"><div class="st-me-top"><span class="st-me-ic share">${icon('percent')}</span><span class="l">Your share</span></div><div class="v num">${money(t.myShare, cur)}</div><div class="st-meter share"><i style="width:${pct(t.myShare)}%"></i></div><div class="s">${pct(t.myShare)}% of the total</div></div>
    </div>
    ${shownMonths.length > 1 ? `<div class="section-head"><h2>Spending by month</h2></div>
    <div class="card card-pad"><div class="months">${shownMonths.map(([k, v]) => `<div class="month"><div class="col" style="height:${Math.max(2, (v / mMax) * 100)}%" title="${money(v, cur)}"><span class="num">${v ? compact(v) : ''}</span></div><div class="m">${new Date(k + '-15').toLocaleDateString(undefined, { month: 'short' })}</div></div>`).join('')}</div></div>` : ''}
    ${dayCols.length > 1 ? `<div class="section-head"><h2>Spending by day</h2></div>
    <div class="card card-pad"><div class="months days">${dayCols.map(([k, v]) => { const dt = new Date(k + 'T12:00'); return `<div class="month${v ? '' : ' empty'}"><div class="col" style="height:${v ? Math.max(4, (v / dMax) * 100) : 2}%" title="${esc(dt.toLocaleDateString())}: ${money(v, cur)}"><span class="num">${v ? compact(v) : ''}</span></div><div class="m">${dt.getDate()}</div></div>`; }).join('')}</div></div>` : ''}
    <div class="section-head"><h2>By category</h2></div>
    <div class="card st-cats">
        ${cats.map(([c, v]) => `<div class="st-cat">${catTile(c, 'x-ic sm')}<div class="st-cat-main"><span class="nm">${esc(catOf(c).l)}</span><div class="bar"><i style="width:${(v / catMax) * 100}%;background:${catOf(c).t}"></i></div></div><div class="st-cat-v"><strong class="num">${money(v, cur)}</strong><small class="num">${pct(v)}%</small></div></div>`).join('')}
    </div>
    <div class="section-head"><h2>Paid vs. share</h2><span class="st-legend"><i class="paid"></i>Paid<i class="share"></i>Share</span></div>
    <div class="card st-pp">
        ${per.map((p) => { return `<div class="pp-row"><div class="pp-head">${av(p.m, 30)}<span class="nm">${esc(p.m.name)}${p.m.isMe ? ' <span class="badge primary">You</span>' : ''}</span></div>
            <div class="pp-bars">
                <div class="pp-bar"><div class="bar"><i class="paid" style="width:${(p.paid / ppMax) * 100}%"></i></div><span class="v num">${money(p.paid, cur)}</span></div>
                <div class="pp-bar"><div class="bar"><i class="share" style="width:${(p.share / ppMax) * 100}%"></i></div><span class="v num">${money(p.share, cur)}</span></div>
            </div></div>`; }).join('')}
    </div>`;
}

// ── Activity tab
function renderActivityTab() {
    if (!S.activity) return `<div class="card">${skeletonRows(5)}</div>`;
    if (!S.activity.length) return `<div class="card"><div class="empty">${illo('clock')}<h3>No activity yet</h3></div></div>`;
    const byName = Object.fromEntries(S.data.members.map((m) => [m.name, m]));
    const actIcon = (a) => {
        const t = a.summary;
        if (/^recorded a payment/.test(t)) return ['send', 'pos'];
        if (/^added .*\(/.test(t) || a.action === 'add') return ['plus', 'pri'];
        if (a.action === 'delete' || /^removed /.test(t)) return ['trash', 'neg'];
        if (/receipt/.test(t)) return ['camera', 'pri'];
        if (a.action === 'edit') return ['edit', 'muted'];
        if (a.action === 'join') return ['users', 'pos'];
        if (a.action === 'leave') return ['door', 'neg'];
        if (a.action === 'invite') return ['link', 'muted'];
        if (/couple/.test(t)) return ['heart', 'pri'];
        if (/^created the group/.test(t)) return ['sparkles', 'pri'];
        return ['user', 'muted'];
    };
    return `<div class="card act-card">${S.activity.map((a) => { const [ic, tone] = actIcon(a); return `<div class="act-row"><span class="act-av">${av(byName[a.actor] || { name: a.actor, color: 0 }, 36)}<span class="act-ic ${tone}">${icon(ic)}</span></span><div class="tx"><div><strong>${esc(a.actor === (S.data.members.find((m) => m.isMe) || {}).name ? 'You' : a.actor)}</strong> ${esc(a.summary)}</div><div class="when" title="${esc(new Date(a.at).toLocaleString())}">${esc(ago(a.at))}</div></div></div>`; }).join('')}</div>
    ${S.activityMore ? `<div style="text-align:center;margin-top:14px"><button type="button" class="btn btn-secondary" data-act="more-activity">Load older activity</button></div>` : ''}`;
}
async function loadActivity(more = false) {
    try {
        const before = more && S.activity?.length ? S.activity[S.activity.length - 1].id : '';
        const r = await api('GET', `/api/groups/${encodeURIComponent(S.groupId)}/activity${before ? `?before=${before}` : ''}`);
        S.activity = more ? [...(S.activity || []), ...r.items] : r.items;
        S.activityMore = r.items.length === 50;
        if (S.tab === 'activity' && $('#tabBody')) $('#tabBody').innerHTML = renderActivityTab();
    } catch (e) { toastError(e); }
}
ACTIONS['more-activity'] = (btn) => withBusy(btn, () => loadActivity(true));

// ════════════════════════════════════════════════════════════
//  Expense detail
// ════════════════════════════════════════════════════════════
function openExpenseDetail(id) {
    const d = S.data; const e = d.expenses.find((x) => x.id === id);
    if (!e) return toast('That entry no longer exists');
    const cur = d.group.currency; const mm = memberMap();
    const catKey = e.kind === 'transfer' ? 'transfer' : e.category; const cat = catOf(catKey);
    const isT = e.kind === 'transfer';
    const title = isT ? `${nameOf(e.payerId)} paid ${nameOf(e.shares[0]?.m, { cap: false })}` : e.title;
    const modeLabel = { equal: 'Split equally', amount: 'Split by exact amounts', percent: 'Split by percentage', shares: 'Split by shares' }[e.splitMode];
    openSheet({
        title: isT ? 'Payment' : e.kind === 'income' ? 'Income' : 'Expense', cls: 'wide xd-sheet',
        body: `<div class="xd-grid"><div class="xd-col">
        <div class="xd-top">
            ${catTile(catKey)}
            <h3>${esc(title)}</h3>
            <div class="amt num">${money(e.amount, cur)}</div>
            ${e.origCurrency !== cur ? `<div class="sub num">${money(e.origAmount, e.origCurrency)} · 1 ${e.origCurrency} = ${(+e.rate).toLocaleString(undefined, { maximumFractionDigits: 6 })} ${cur}</div>` : ''}
            <div class="sub">${esc(fullDate(e.date))}</div>
        </div>
        ${e.notes ? `<div class="xd-notes">${esc(e.notes)}</div>` : ''}
        ${e.receipt ? `<button type="button" class="xd-receipt" data-receipt aria-label="View receipt"><img src="${esc(receiptUrl(e))}" alt="Receipt for ${esc(e.title)}" loading="lazy"><span class="xd-receipt-tag">${icon('receipt')}Receipt</span></button>`
            : `<button type="button" class="rc-add rc-add-inline" data-attach>${icon('camera')}<span><strong>Attach a receipt</strong><small>Take a photo or choose one from your library</small></span></button><input type="file" id="xd-file" accept="image/*" class="visually-hidden" tabindex="-1" aria-hidden="true">`}
        ${isT ? `<dl class="kv"><dt>From</dt><dd>${esc(nameOf(e.payerId))}</dd><dt>To</dt><dd>${esc(nameOf(e.shares[0]?.m))}</dd>${e.title !== 'Payment' ? `<dt>Note</dt><dd>${esc(e.title)}</dd>` : ''}</dl></div><div class="xd-col">` : `
        ${e.subtotal != null ? `<dl class="kv"><dt>Subtotal</dt><dd class="num">${money(e.subtotal, e.origCurrency)}</dd>${e.tax ? `<dt>${esc(taxLabel(e.tax))}</dt><dd class="num">${money(e.tax.amount, e.origCurrency)}</dd>` : ''}${e.tip ? `<dt>${esc(tipLabel(e.tip))}</dt><dd class="num">${money(e.tip.amount, e.origCurrency)}</dd>` : ''}<dt><strong>Total</strong></dt><dd class="num"><strong>${money(e.origAmount, e.origCurrency)}</strong></dd></dl>` : ''}
        <dl class="kv"><dt>${e.kind === 'income' ? 'Received by' : 'Paid by'}</dt><dd>${esc(nameOf(e.payerId))}</dd><dt>Category</dt><dd><span class="kv-cat" style="--tint:${cat.t}">${icon(cat.i)}${esc(cat.l)}</span></dd><dt>Split</dt><dd>${esc(modeLabel)}</dd></dl>
        </div><div class="xd-col">
        <div class="eyebrow" style="margin:4px 0 6px">${e.kind === 'income' ? 'Who gets what' : 'Who owes what'}</div>
        <div class="xd-shares">${e.shares.map((s) => {
            const inp = e.splitInput.find((x) => x.m === s.m);
            const extra = e.splitMode === 'percent' ? ` · ${inp?.v}%` : e.splitMode === 'shares' ? ` · ${inp?.v} share${inp?.v === 1 ? '' : 's'}` : '';
            const isPayer = s.m === e.payerId;
            return `<div class="m-row">${av(mm[s.m], 32)}<span class="nm">${esc(nameOf(s.m))}<small>${isPayer ? (e.kind === 'income' ? 'Received the payment' : 'Paid') + ' · Share' : 'Share'}${extra}</small></span><span class="bv num">${money(s.c, cur)}</span></div>`;
        }).join('')}</div>`}
        <div class="xd-meta">Added by ${esc(e.createdBy || 'someone')} · ${esc(ago(e.createdAt))}${e.updatedAt > e.createdAt + 1000 ? `<br>Last edited by ${esc(e.updatedBy || 'someone')} · ${esc(ago(e.updatedAt))}` : ''}</div>
        <section class="xd-comments">
            <div class="xd-cm-head">${icon('chat')}<h4>Comments</h4><span class="count" id="cmCount">${e.comments || ''}</span></div>
            <div id="cmList" class="cm-list">${e.comments ? '<div class="cm-loading"><span class="spin"></span></div>' : '<p class="cm-empty">No comments yet. Ask a question or add a detail for the group.</p>'}</div>
            <form id="cmForm" class="cm-form"><textarea id="cmText" rows="1" maxlength="1000" placeholder="Write a comment…" aria-label="Write a comment"></textarea><button type="submit" class="icon-btn cm-send" aria-label="Send comment">${icon('send')}</button></form>
        </section></div></div>`,
        foot: `<button type="button" class="btn btn-danger-ghost" data-del>${icon('trash')}Delete</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-edit>${icon('edit')}Edit</button>`,
        onMount(el, close) {
            $('[data-edit]', el).addEventListener('click', () => { close(); openExpenseEditor(e.id); });
            const rv = $('[data-receipt]', el);
            if (rv) rv.addEventListener('click', () => openReceiptViewer(receiptUrl(e), e.title || 'Receipt'));
            const at = $('[data-attach]', el); const fi = $('#xd-file', el);
            if (at) {
                at.addEventListener('click', () => { fi.value = ''; fi.click(); });
                fi.addEventListener('change', async () => {
                    const f = fi.files[0]; if (!f) return;
                    at.classList.add('loading'); at.disabled = true;
                    try { setData(await uploadReceipt(e.id, await compressImage(f))); close(); toast('Receipt attached', { ic: 'receipt' }); openExpenseDetail(e.id); }
                    catch (ex) { toastError(ex); at.classList.remove('loading'); at.disabled = false; }
                });
            }
            $('[data-del]', el).addEventListener('click', async () => { close(); await deleteExpense(e); });
            bindComments(el, e);
        },
    });
}

function bindComments(el, e) {
    const base = `/api/groups/${encodeURIComponent(S.groupId)}/expenses/${encodeURIComponent(e.id)}/comments`;
    const listEl = $('#cmList', el); const form = $('#cmForm', el); const ta = $('#cmText', el);
    const mm = memberMap();
    const render = (comments) => {
        $('#cmCount', el).textContent = comments.length || '';
        listEl.innerHTML = comments.length ? comments.map((c) => `<div class="cm ${c.mine ? 'mine' : ''}">${av(mm[c.memberId] || { name: c.author, color: 0 }, 30)}
            <div class="cm-bubble"><div class="cm-top"><strong>${esc(c.mine ? 'You' : c.author)}</strong><span title="${esc(new Date(c.at).toLocaleString())}">${esc(ago(c.at))}</span>${c.mine || S.data.group.isOwner ? `<button type="button" class="cm-del" data-cdel="${esc(c.id)}" aria-label="Delete comment">${icon('x')}</button>` : ''}</div>
            <div class="cm-body">${esc(c.body)}</div></div></div>`).join('')
            : '<p class="cm-empty">No comments yet. Ask a question or add a detail for the group.</p>';
    };
    const toEnd = () => { const sb = $('.sheet-body', el); if (sb) sb.scrollTop = sb.scrollHeight; };
    if (e.comments) api('GET', base).then((r) => render(r.comments)).catch((ex) => { listEl.innerHTML = `<p class="cm-empty">${esc(ex.message)}</p>`; });
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const text = ta.value.trim(); if (!text) return;
        const btn = $('.cm-send', el); btn.disabled = true;
        try { const r = await api('POST', base, { body: text }); ta.value = ''; grow(); render(r.comments); toEnd(); }
        catch (ex) { toastError(ex); }
        finally { btn.disabled = false; }
    });
    listEl.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-cdel]'); if (!b) return;
        if (!await confirmDialog({ title: 'Delete this comment?', confirm: 'Delete', danger: true, ic: 'trash' })) return;
        try { render((await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}/comments/${encodeURIComponent(b.dataset.cdel)}`)).comments); }
        catch (ex) { toastError(ex); }
    });
}

async function deleteExpense(e) {
    const ok = await confirmDialog({ title: `Delete “${e.kind === 'transfer' ? 'payment' : e.title}”?`, message: 'Balances will be recalculated for everyone in the group.', confirm: 'Delete', danger: true, ic: 'trash' });
    if (!ok) return;
    try {
        setData(await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}/expenses/${encodeURIComponent(e.id)}`));
        toast(e.kind === 'transfer' ? 'Payment deleted' : `Deleted “${e.title}”`, {
            action: 'Undo',
            onAction: async () => {
                try {
                    setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/expenses`, {
                        kind: e.kind, title: e.title, amount: majorStr(e.subtotal ?? e.origAmount, e.origCurrency), currency: e.origCurrency, rate: e.rate,
                        receipt: e.receipt || undefined,
                        tip: e.tip ? (e.tip.kind === 'fixed' ? { kind: 'fixed', value: majorStr(e.tip.amount, e.origCurrency) } : { kind: 'pct', value: e.tip.value, afterTax: e.tip.afterTax }) : undefined,
                        tax: e.tax ? { region: e.tax.region, rate: e.tax.region === 'custom' ? Math.round(e.tax.rate * 100000) / 1000 : undefined } : undefined,
                        payerId: e.payerId, date: e.date, category: e.category, notes: e.notes, splitMode: e.splitMode,
                        splits: e.splitInput.map((s) => ({ memberId: s.m, value: s.v })),
                    }));
                    toast('Restored');
                } catch (ex) { toastError(ex); }
            },
        });
    } catch (ex) { toastError(ex); }
}

// ════════════════════════════════════════════════════════════
//  Expense editor
// ════════════════════════════════════════════════════════════
ACTIONS['add-expense'] = () => openExpenseEditor();

function openExpenseEditor(id = null, preset = {}) {
    const d = S.data; const gcur = d.group.currency;
    if (!id && d.members.length < 2) {
        toast('Add at least one more member to split expenses');
        return openShare();
    }
    const ex = id ? d.expenses.find((x) => x.id === id) : null;
    if (id && !ex) return toast('That entry no longer exists');
    const ed = ex ? {
        kind: ex.kind, title: ex.kind === 'transfer' && ex.title === 'Payment' ? '' : ex.title,
        amount: majorStr(ex.origAmount, ex.origCurrency), currency: ex.origCurrency, rate: String(ex.rate),
        payerId: ex.payerId, date: ex.date, category: ex.category, catTouched: true, notes: ex.notes,
        mode: ex.splitMode, included: new Set(ex.splitInput.map((s) => s.m)),
        values: Object.fromEntries(ex.splitInput.filter((s) => s.v !== undefined).map((s) => [s.m, String(s.v)])),
        toId: ex.kind === 'transfer' ? ex.shares[0]?.m : null,
        taxOn: !!ex.tax, taxRegion: ex.tax?.region || localStorage.getItem('splitcount-tax-region') || 'QC',
        taxCustom: ex.tax?.region === 'custom' ? String(Math.round(ex.tax.rate * 100000) / 1000) : (localStorage.getItem('splitcount-tax-custom') || ''),
        receiptKey: ex.receipt || null, dateTouched: true,
        tipOn: !!ex.tip, tipKind: ex.tip?.kind || 'pct', tipAfterTax: !!ex.tip?.afterTax,
        tipPct: ex.tip?.kind === 'pct' ? String(ex.tip.value) : (localStorage.getItem('splitcount-tip-pct') || '15'),
        tipFixed: ex.tip?.kind === 'fixed' ? majorStr(ex.tip.amount, ex.origCurrency) : '',
    } : {
        kind: 'expense', title: '', amount: '', currency: gcur, rate: '', payerId: d.meId, date: todayISO(), category: 'other', catTouched: false, notes: '',
        mode: 'equal', included: new Set(d.members.map((m) => m.id)), values: {}, toId: null,
        taxOn: localStorage.getItem(`splitcount-tax-on-${d.group.id}`) === '1',
        taxRegion: localStorage.getItem('splitcount-tax-region') || 'QC', taxCustom: localStorage.getItem('splitcount-tax-custom') || '',
        tipOn: false, tipKind: 'pct', tipAfterTax: localStorage.getItem('splitcount-tip-after-tax') === '1',
        tipPct: localStorage.getItem('splitcount-tip-pct') || '15', tipFixed: '',
        ...preset,
    };
    if (ex && ex.subtotal != null) ed.amount = majorStr(ex.subtotal, ex.origCurrency); // edit the amount before tax/tip
    ed.autoFill = !ex; // values were generated by us (not typed), so they can be re-spread
    ed.clientKey = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^\w-]/g, '');
    ed.items = [];
    if (ed.kind === 'transfer' && !ed.toId) ed.toId = d.members.find((m) => m.id !== ed.payerId)?.id;
    if (!d.members.some((m) => m.id === ed.payerId)) ed.payerId = d.meId;

    const title = id ? (ed.kind === 'transfer' ? 'Edit payment' : 'Edit expense') : (ed.kind === 'transfer' ? 'Record a payment' : 'Add expense');
    const memberChips = (sel, attr) => d.members.map((m) => `<button type="button" class="chip" data-${attr}="${esc(m.id)}" aria-pressed="${sel === m.id}">${av(m, 28)}${esc(m.isMe ? 'You' : m.name)}</button>`).join('');

    openSheet({
        title, cls: 'wide xe-sheet',
        body: `<form id="xf" class="xe" novalidate autocomplete="off">
            <div class="form-error" id="xErr"></div>
            <div class="segmented kind-row" role="group" aria-label="Type">
                <button type="button" data-kind="expense" aria-pressed="${ed.kind === 'expense'}">${icon('receipt')}Expense</button>
                <button type="button" data-kind="income" aria-pressed="${ed.kind === 'income'}">${icon('download')}Income</button>
                <button type="button" data-kind="transfer" aria-pressed="${ed.kind === 'transfer'}">${icon('right')}Payment</button>
            </div>

            <section class="xe-hero" aria-label="Amount">
                <div class="xe-head" id="nonTransfer">
                    <span class="xe-tile" id="catTile" aria-hidden="true"></span>
                    <label class="visually-hidden" for="x-title" id="titleLbl">${ed.kind === 'income' ? 'What was it?' : 'What was it for?'}</label>
                    <input class="xe-title" id="x-title" maxlength="80" placeholder="${ed.kind === 'income' ? 'What was it?' : 'What was it for?'}" value="${esc(ed.title)}">
                </div>
                <div class="amount-box">
                    <select class="select cur" id="x-cur" aria-label="Currency">${CURRENCIES.map(([c]) => `<option value="${c}" ${c === ed.currency ? 'selected' : ''}>${c}</option>`).join('')}</select>
                    <input id="x-amt" inputmode="decimal" placeholder="0.00" value="${esc(ed.amount)}" aria-label="Amount">
                </div>
                <div class="fx-row hidden" id="fxRow"><span>1 <strong id="fxFrom"></strong> =</span><input class="input num" id="x-rate" inputmode="decimal" placeholder="Rate" value="${esc(ed.rate)}" aria-label="Exchange rate"><span><strong>${gcur}</strong></span><span id="fxOut" class="num" style="margin-left:auto"></span></div>
                <div class="xe-addons" id="addons" role="group" aria-label="Extras">
                    ${S.features?.scan ? `<button type="button" class="addon addon-scan" id="scanBtn">${icon('scan')}<span>Scan receipt</span></button>` : ''}
                    <label class="addon" id="taxChip"><input type="checkbox" id="x-tax" class="visually-hidden" ${ed.taxOn ? 'checked' : ''}>${icon('percent')}<span id="taxChipLbl">Sales tax</span></label>
                    <label class="addon" id="tipChip"><input type="checkbox" id="x-tip" class="visually-hidden" ${ed.tipOn ? 'checked' : ''}>${icon('coins')}<span id="tipChipLbl">Tip</span></label>
                </div>
                <div class="xe-panel" id="taxRow">
                    <div class="xe-panel-head"><strong>Sales tax</strong><span id="taxHint"></span></div>
                    <div class="tax-controls">
                        <select class="select tax-sel" id="x-taxreg" aria-label="Province">${Object.entries(TAXES).map(([k, t]) => `<option value="${k}" ${k === ed.taxRegion ? 'selected' : ''}>${k === 'custom' ? 'Custom rate…' : `${t.l} · ${t.d}`}</option>`).join('')}</select>
                        <span class="tax-custom ${ed.taxRegion === 'custom' ? '' : 'hidden'}"><input class="input num" id="x-taxpct" inputmode="decimal" placeholder="0" value="${esc(ed.taxCustom)}" aria-label="Custom tax rate in percent"><span>%</span></span>
                    </div>
                </div>
                <div class="xe-panel" id="tipRow">
                    <div class="xe-panel-head"><strong>Tip</strong><span id="tipHint"></span></div>
                    <div class="tip-controls">
                        <div class="tip-chips" role="group" aria-label="Tip">
                            ${TIP_PRESETS.map((v) => `<button type="button" class="tip-opt" data-tipopt="${v}">${v}%</button>`).join('')}
                            <button type="button" class="tip-opt" data-tipopt="custom">Other</button>
                            <button type="button" class="tip-opt" data-tipopt="fixed">$</button>
                        </div>
                        <span class="tax-custom hidden" id="tipPctWrap"><input class="input num" id="x-tippct" inputmode="decimal" placeholder="0" value="${esc(ed.tipPct)}" aria-label="Tip percent"><span>%</span></span>
                        <span class="tax-custom hidden" id="tipFixedWrap"><input class="input num" id="x-tipfixed" inputmode="decimal" placeholder="0.00" value="${esc(ed.tipFixed)}" aria-label="Tip amount"><span id="tipCur">${esc(ed.currency)}</span></span>
                        <label class="tip-after hidden" id="tipAfterWrap"><span class="check"><input type="checkbox" id="x-tipafter" ${ed.tipAfterTax ? 'checked' : ''}>${icon('check')}</span>Calculate on the total after tax</label>
                    </div>
                </div>
                <div class="xe-breakdown num" id="taxSum"></div>
                <div class="scan-status hidden" id="scanStatus" role="status" aria-live="polite"></div>
            </section>

            <section class="xe-sec" id="catSection">
                <div class="xe-label">Category</div>
                <div class="cat-scroll" id="catScroll" role="group" aria-label="Category">${Object.entries(CATS).filter(([k]) => k !== 'transfer').map(([k, c]) => `<button type="button" class="chip cat-chip" style="--tint:${c.t}" data-cat="${k}" aria-pressed="${ed.category === k}">${icon(c.i)}${c.l}</button>`).join('')}</div>
            </section>

            <section class="xe-sec" id="payerSection">
                <div class="xe-label" id="payerLbl">${ed.kind === 'income' ? 'Received by' : ed.kind === 'transfer' ? 'From' : 'Paid by'}</div>
                <div class="payer-grid" id="payerGrid">${memberChips(ed.payerId, 'payer')}</div>
                <div class="${ed.kind === 'transfer' ? '' : 'hidden'}" id="toField">
                    <div class="xe-label" style="margin-top:14px">To</div>
                    <div class="payer-grid" id="toGrid">${memberChips(ed.toId, 'to')}</div>
                </div>
            </section>

            <section class="xe-sec ${ed.kind === 'transfer' ? 'hidden' : ''}" id="splitSection">
                <div class="split-head"><span class="xe-label">${ed.kind === 'income' ? 'Shared with' : 'Split'}</span><span class="split-head-acts"><button type="button" class="btn btn-soft btn-sm" id="itemizeBtn">${icon('list')}By item</button><button type="button" class="btn btn-ghost btn-sm" id="allNone">Select all</button></span></div>
                <div class="segmented seg-sm" role="group" aria-label="Split mode">
                    <button type="button" data-mode="equal" aria-pressed="${ed.mode === 'equal'}">Equally</button>
                    <button type="button" data-mode="amount" aria-pressed="${ed.mode === 'amount'}">Amounts</button>
                    <button type="button" data-mode="percent" aria-pressed="${ed.mode === 'percent'}">Percent</button>
                    <button type="button" data-mode="shares" aria-pressed="${ed.mode === 'shares'}">Shares</button>
                </div>
                <div class="split-list" id="splitList"></div>
                <div class="split-foot" id="splitFoot"></div>
            </section>

            <section class="xe-sec" id="detailsSection">
                <div class="xe-label">Details</div>
                <div class="xe-details">
                    <label class="xe-line xe-date-line" for="x-date">${icon('calendar')}<span class="xe-line-lbl">Date</span>
                        <span class="xe-date-quick" id="dateQuick"><button type="button" data-dq="0">Today</button><button type="button" data-dq="1">Yesterday</button></span>
                        <input class="xe-date" type="date" id="x-date" value="${esc(ed.date)}" max="2100-12-31"></label>
                    <label class="xe-line" for="x-notes" id="noteF">${icon('edit')}<span class="xe-line-lbl">Note</span><input class="xe-note" id="x-notes" maxlength="500" value="${esc(ed.kind === 'transfer' ? ed.title : ed.notes)}" placeholder="${ed.kind === 'transfer' ? 'e.g. e-Transfer, cash' : 'Optional'}"></label>
                </div>
                <div class="receipt-field" id="receiptF">
                    <div id="rcBox"></div>
                    <input type="file" id="x-receipt" accept="image/*" class="visually-hidden" tabindex="-1" aria-hidden="true">
                </div>
            </section>
        </form>`,
        foot: `${id ? `<button type="button" class="icon-btn danger-icon" data-del aria-label="Delete">${icon('trash')}</button>` : ''}<div class="xe-foot-sum" id="footSum"></div><button type="button" class="btn btn-secondary hide-sm" data-close>Cancel</button><button type="submit" form="xf" class="btn btn-primary btn-lg xe-submit">${id ? 'Save' : ed.kind === 'transfer' ? 'Record payment' : 'Add expense'}</button>`,
        onMount(el, close) {
            const amtIn = $('#x-amt', el); const curSel = $('#x-cur', el); const rateIn = $('#x-rate', el);
            const titleIn = $('#x-title', el);
            const lastRateKey = (c) => `splitcount-rate-${c}-${gcur}`;

            const updateFx = () => {
                const fx = ed.currency !== gcur;
                $('#fxRow', el).classList.toggle('hidden', !fx);
                if (!fx) return;
                $('#fxFrom', el).textContent = ed.currency;
                const conv = convertedTotal();
                $('#fxOut', el).textContent = conv != null ? `≈ ${money(conv, gcur)}` : '';
            };
            const curParts = () => (ed.taxOn && ed.kind !== 'transfer' ? taxParts(ed.taxRegion, ed.taxCustom) : null);
            // Entered amount (pre-tax when tax is on) and the gross total, both in the expense currency's minor units.
            const subtotalMinor = () => { const a = parseAmount(ed.amount); return a > 0 ? Math.round(a * 10 ** digits(ed.currency)) : null; };
            const tipActive = () => ed.tipOn && ed.kind !== 'transfer';
            const tipMinor = (sub, withTax) => {
                if (!tipActive() || sub == null) return 0;
                if (ed.tipKind === 'fixed') { const f = parseAmount(ed.tipFixed); return f > 0 ? Math.round(f * 10 ** digits(ed.currency)) : 0; }
                const pct = parseAmount(ed.tipPct);
                if (!(pct > 0)) return 0;
                return Math.round(((ed.tipAfterTax && curParts() ? withTax : sub) * pct) / 100);
            };
            const grossMinor = () => {
                const sub = subtotalMinor(); if (sub == null) return null;
                const parts = curParts(); const withTax = parts ? sub + taxAmount(sub, parts) : sub;
                return withTax + tipMinor(sub, withTax);
            };
            const preLabel = () => { const t = !!curParts(); const tp = tipActive(); return t && tp ? ' (before tax & tip)' : t ? ' (before tax)' : tp ? ' (before tip)' : ''; };
            const convertedTotal = () => {
                const g = grossMinor();
                if (g == null) return null;
                if (ed.currency === gcur) return g;
                const r = parseAmount(ed.rate);
                if (!(r > 0)) return null;
                return Math.round((g / 10 ** digits(ed.currency)) * r * 10 ** digits(gcur));
            };
            const updateTax = () => {
                const isT = ed.kind === 'transfer';
                const row = $('#taxRow', el);
                row.classList.toggle('hidden', isT);
                row.classList.toggle('on', ed.taxOn);
                $('#addons', el).classList.toggle('hidden', isT);
                $('#taxChip', el).classList.toggle('on', ed.taxOn);
                $('#tipChip', el).classList.toggle('on', ed.tipOn);
                $('#taxChipLbl', el).textContent = ed.taxOn ? (ed.taxRegion === 'custom' ? `Tax ${parseAmount(ed.taxCustom) || 0}%` : `Tax · ${ed.taxRegion}`) : 'Sales tax';
                $('#tipChipLbl', el).textContent = ed.tipOn ? (ed.tipKind === 'fixed' ? 'Tip · amount' : `Tip · ${parseAmount(ed.tipPct) || 0}%`) : 'Tip';
                const cat = catOf(ed.category);
                const tile = $('#catTile', el);
                if (tile.dataset.cat !== ed.category) { tile.dataset.cat = ed.category; tile.style.setProperty('--tint', cat.t); tile.innerHTML = icon(cat.i); }
                $('.tax-custom', el).classList.toggle('hidden', ed.taxRegion !== 'custom');
                $('#taxHint', el).textContent = 'Enter the amount before tax';
                const sub = subtotalMinor(); const parts = curParts();
                // tip row
                const tipRow = $('#tipRow', el);
                tipRow.classList.toggle('hidden', ed.kind === 'transfer');
                tipRow.classList.toggle('on', ed.tipOn);
                const sel = ed.tipKind === 'fixed' ? 'fixed' : (TIP_PRESETS.includes(parseAmount(ed.tipPct)) && !ed.tipCustomOpen ? String(parseAmount(ed.tipPct)) : 'custom');
                $$('[data-tipopt]', el).forEach((b) => b.setAttribute('aria-pressed', String(ed.tipOn && b.dataset.tipopt === sel)));
                $('#tipPctWrap', el).classList.toggle('hidden', !(ed.tipOn && sel === 'custom'));
                $('#tipFixedWrap', el).classList.toggle('hidden', !(ed.tipOn && sel === 'fixed'));
                $('#tipCur', el).textContent = ed.currency;
                $('#tipAfterWrap', el).classList.toggle('hidden', !(ed.tipOn && ed.tipKind === 'pct' && parts));
                $('#tipHint', el).textContent = ed.tipKind === 'fixed' ? 'Fixed amount, shared in proportion' : (ed.tipAfterTax && parts ? 'On the total after tax' : 'On the amount before tax');
                // combined summary
                const withTax = sub != null && parts ? sub + taxAmount(sub, parts) : sub;
                const tip = tipMinor(sub, withTax);
                const bits = [];
                const line = (l, v, cls = '') => `<div class="bd-row ${cls}"><span>${l}</span><span>${v}</span></div>`;
                if (!isT && sub && (parts || tip)) {
                    bits.push(line('Subtotal', money(sub, ed.currency)));
                    if (parts) bits.push(line(esc(ed.taxRegion === 'custom' ? `Tax ${pctStr(parts[0])}` : TAXES[ed.taxRegion].d), money(taxAmount(sub, parts), ed.currency)));
                    if (tip) bits.push(line(ed.tipKind === 'fixed' ? 'Tip' : `Tip ${parseAmount(ed.tipPct)}%`, money(tip, ed.currency)));
                    bits.push(line('Total', money(withTax + tip, ed.currency), 'total'));
                } else if (!isT && ed.taxOn && ed.taxRegion === 'custom' && !parts) bits.push('<div class="bd-note">Enter the tax rate</div>');
                else if (!isT && tipActive() && sub && !tip) bits.push('<div class="bd-note">Enter the tip</div>');
                $('#taxSum', el).innerHTML = bits.join('');
            };

            const preview = () => {
                // returns { shares: {id: minor}, msg, ok }
                const total = convertedTotal();
                const inc = d.members.filter((m) => ed.included.has(m.id));
                const res = { shares: {}, ok: false, msg: '' };
                if (!inc.length) { res.msg = 'Select at least one person'; return res; }
                let weights;
                if (ed.mode === 'equal') weights = inc.map(() => 1);
                else if (ed.mode === 'shares') weights = inc.map((m) => Math.max(0, parseAmount(ed.values[m.id] ?? '1') || 0));
                else if (ed.mode === 'percent') {
                    weights = inc.map((m) => Math.round((parseAmount(ed.values[m.id]) || 0) * 1000));
                    const sum = weights.reduce((a, b) => a + b, 0) / 1000;
                    const left = Math.round((100 - sum) * 1000) / 1000;
                    res.msg = left === 0 ? `<span class="ok">${icon('check')}100%</span>` : `<span class="bad">${left > 0 ? `${left}% left` : `${-left}% over`}</span>`;
                    res.ok = left === 0;
                } else {
                    const dg = digits(ed.currency);
                    weights = inc.map((m) => Math.round((parseAmount(ed.values[m.id]) || 0) * 10 ** dg));
                    const sum = weights.reduce((a, b) => a + b, 0);
                    const want = Math.round((parseAmount(ed.amount) || 0) * 10 ** dg);
                    const left = want - sum;
                    const pre = preLabel();
                    res.msg = left === 0 ? `<span class="ok">${icon('check')}Adds up${pre}</span>` : `<span class="bad">${money(Math.abs(left), ed.currency)} ${left > 0 ? 'left to assign' : 'over the total'}${pre}</span>`;
                    res.ok = left === 0 && want > 0;
                }
                if (ed.mode === 'equal' || ed.mode === 'shares') res.ok = weights.some((w) => w > 0);
                if (total != null) {
                    const alloc = allocate(total, weights);
                    if (alloc) inc.forEach((m, i) => { res.shares[m.id] = alloc[i]; });
                }
                return res;
            };

            const renderSplit = () => {
                const list = $('#splitList', el);
                const unit = ed.mode === 'percent' ? '%' : ed.mode === 'shares' ? '×' : ed.currency;
                list.innerHTML = d.members.map((m) => {
                    const on = ed.included.has(m.id);
                    let input = '';
                    if (ed.mode === 'amount' || ed.mode === 'percent') input = `<input class="input sinput num" data-v="${esc(m.id)}" inputmode="decimal" placeholder="${ed.mode === 'percent' ? '0 %' : '0.00'}" value="${esc(ed.values[m.id] ?? '')}" ${on ? '' : 'disabled'} aria-label="${esc(m.name)} ${unit}">`;
                    if (ed.mode === 'shares') input = `<span class="stepper"><button type="button" class="icon-btn" data-step="-1" data-m="${esc(m.id)}" ${on ? '' : 'disabled'} aria-label="Fewer shares">${icon('minus')}</button><input class="input sinput num" data-v="${esc(m.id)}" inputmode="decimal" value="${esc(ed.values[m.id] ?? '1')}" ${on ? '' : 'disabled'} aria-label="${esc(m.name)} shares"><button type="button" class="icon-btn" data-step="1" data-m="${esc(m.id)}" ${on ? '' : 'disabled'} aria-label="More shares">${icon('plus')}</button></span>`;
                    return `<div class="split-row ${on ? '' : 'off'}" data-row="${esc(m.id)}">
                        <label class="check"><input type="checkbox" data-inc="${esc(m.id)}" ${on ? 'checked' : ''} aria-label="Include ${esc(m.name)}">${icon('check')}</label>
                        ${av(m, 30)}<span class="nm" data-toggle="${esc(m.id)}">${esc(m.isMe ? `${m.name} (you)` : m.name)}</span>
                        ${input}<span class="share num" data-share="${esc(m.id)}"></span>
                    </div>`;
                }).join('');
                updatePreview();
            };
            const updatePreview = () => {
                const p = preview();
                for (const m of d.members) {
                    const s = $(`[data-share="${CSS.escape(m.id)}"]`, el);
                    if (s) s.textContent = ed.included.has(m.id) && p.shares[m.id] != null ? money(p.shares[m.id], gcur) : '–';
                }
                const n = ed.included.size;
                const total = convertedTotal();
                let left = '';
                if (ed.mode === 'equal') left = n ? `${n} ${n === 1 ? 'person' : 'people'}${total ? ` · ${money(Math.floor(total / n), gcur)} each` : ''}` : '<span class="bad">Select at least one person</span>';
                else if (ed.mode === 'shares') { const sum = d.members.filter((m) => ed.included.has(m.id)).reduce((a, m) => a + (parseAmount(ed.values[m.id] ?? '1') || 0), 0); left = `${sum} share${sum === 1 ? '' : 's'} total`; }
                $('#splitFoot', el).innerHTML = `<span class="muted">${ed.mode === 'equal' || ed.mode === 'shares' ? left : (total ? `Total ${money(total, gcur)}${grossMinor() !== subtotalMinor() ? ' incl. tax/tip' : ''}` : '')}</span><span>${ed.mode === 'percent' || ed.mode === 'amount' ? p.msg : ''}</span>`;
                $('#allNone', el).textContent = ed.included.size === d.members.length ? 'Select none' : 'Select all';
                const mineShare = ed.kind === 'transfer' ? null : p.shares[d.meId];
                $('#footSum', el).innerHTML = total
                    ? `<span class="fs-total num">${money(total, gcur)}</span><span class="fs-sub">${ed.kind === 'transfer' ? 'Payment' : mineShare != null ? `Your share ${money(mineShare, gcur)}` : 'You are not included'}</span>`
                    : `<span class="fs-sub">${ed.kind === 'transfer' ? 'Enter the amount paid' : 'Enter an amount'}</span>`;
                $$('[data-dq]', el).forEach((b) => b.setAttribute('aria-pressed', String(ed.date === isoDaysAgo(+b.dataset.dq))));
                updateFx();
                updateTax();
            };

            // Spread percent / exact amounts evenly over the included people.
            const autoSpread = () => {
                const inc = d.members.filter((m) => ed.included.has(m.id));
                if (!inc.length) return;
                if (ed.mode === 'percent') {
                    const alloc = allocate(10000, inc.map(() => 1));
                    inc.forEach((m, i) => { ed.values[m.id] = String(alloc[i] / 100); });
                } else if (ed.mode === 'amount') {
                    const a = parseAmount(ed.amount); const dg = digits(ed.currency);
                    if (a > 0) { const alloc = allocate(Math.round(a * 10 ** dg), inc.map(() => 1)); inc.forEach((m, i) => { ed.values[m.id] = (alloc[i] / 10 ** dg).toFixed(dg); }); }
                    else inc.forEach((m) => { ed.values[m.id] = ''; });
                }
                d.members.forEach((m) => { if (!ed.included.has(m.id) && (ed.mode === 'percent' || ed.mode === 'amount')) ed.values[m.id] = ''; });
            };

            const setKind = (k) => {
                ed.kind = k;
                $$('[data-kind]', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === k));
                $('#nonTransfer', el).classList.toggle('hidden', k === 'transfer');
                $('#splitSection', el).classList.toggle('hidden', k === 'transfer');
                $('#catSection', el).classList.toggle('hidden', k === 'transfer');
                $('#x-title', el).placeholder = k === 'income' ? 'What was it?' : 'What was it for?';
                $('#toField', el).classList.toggle('hidden', k !== 'transfer');
                $('#payerLbl', el).textContent = k === 'income' ? 'Received by' : k === 'transfer' ? 'From' : 'Paid by';
                $('#x-notes', el).placeholder = k === 'transfer' ? 'e.g. e-Transfer, cash' : 'Add details';
                updatePreview();
                if (k === 'transfer' && (!ed.toId || ed.toId === ed.payerId)) {
                    ed.toId = d.members.find((m) => m.id !== ed.payerId)?.id;
                    $$('[data-to]', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.to === ed.toId));
                }
                const sb = $('.sheet-foot .btn-primary', el);
                if (!id) { sb.textContent = k === 'transfer' ? 'Record payment' : k === 'income' ? 'Add income' : 'Add expense'; $('.sheet-head h2', el).textContent = k === 'transfer' ? 'Record a payment' : k === 'income' ? 'Add income' : 'Add expense'; }
            };

            el.addEventListener('click', (e) => {
                const t = e.target;
                let b;
                if ((b = t.closest('[data-kind]'))) return setKind(b.dataset.kind);
                if ((b = t.closest('[data-cat]'))) { ed.category = b.dataset.cat; ed.catTouched = true; $$('[data-cat]', el).forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
                if ((b = t.closest('[data-payer]'))) {
                    ed.payerId = b.dataset.payer; $$('[data-payer]', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
                    if (ed.kind === 'transfer' && ed.toId === ed.payerId) { ed.toId = d.members.find((m) => m.id !== ed.payerId)?.id; $$('[data-to]', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.to === ed.toId)); }
                    return;
                }
                if ((b = t.closest('[data-to]'))) { if (b.dataset.to === ed.payerId) return toast("Can't pay yourself"); ed.toId = b.dataset.to; $$('[data-to]', el).forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
                if ((b = t.closest('[data-mode]'))) {
                    ed.mode = b.dataset.mode; $$('[data-mode]', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
                    // sensible defaults when switching: spread evenly
                    const inc = d.members.filter((m) => ed.included.has(m.id));
                    if (ed.mode === 'percent' || ed.mode === 'amount') { ed.autoFill = true; autoSpread(); }
                    else if (ed.mode === 'shares') inc.forEach((m) => { const v = parseAmount(ed.values[m.id]); ed.values[m.id] = Number.isInteger(v) && v > 0 && v < 20 ? String(v) : '1'; });
                    return renderSplit();
                }
                if ((b = t.closest('[data-toggle]'))) { const cb = $(`[data-inc="${CSS.escape(b.dataset.toggle)}"]`, el); cb.checked = !cb.checked; cb.dispatchEvent(new Event('change', { bubbles: true })); return; }
                if (t.closest('#allNone') && ed.autoFill && (ed.mode === 'percent' || ed.mode === 'amount')) {
                    if (ed.included.size === d.members.length) ed.included.clear(); else d.members.forEach((m) => ed.included.add(m.id));
                    autoSpread(); return renderSplit();
                }
                if ((b = t.closest('[data-step]'))) {
                    const mid = b.dataset.m; const v = Math.max(0, (parseAmount(ed.values[mid] ?? '1') || 0) + Number(b.dataset.step));
                    ed.values[mid] = String(v); $(`[data-v="${CSS.escape(mid)}"]`, el).value = v; return updatePreview();
                }
                if (t.closest('#allNone')) {
                    if (ed.included.size === d.members.length) ed.included.clear(); else d.members.forEach((m) => ed.included.add(m.id));
                    return renderSplit();
                }
                if (t.closest('[data-del]')) { close(); deleteExpense(ex); }
            });
            el.addEventListener('change', (e) => {
                const cb = e.target.closest('[data-inc]');
                if (!cb) return;
                const mid = cb.dataset.inc;
                if (cb.checked) ed.included.add(mid); else ed.included.delete(mid);
                const row = cb.closest('.split-row'); row.classList.toggle('off', !cb.checked);
                $$('input.sinput, [data-step]', row).forEach((x) => { x.disabled = !cb.checked; });
                if (cb.checked && ed.mode === 'shares' && !ed.values[mid]) ed.values[mid] = '1';
                if (ed.autoFill && (ed.mode === 'percent' || ed.mode === 'amount')) return renderSplit(autoSpread());
                updatePreview();
            });
            el.addEventListener('input', (e) => {
                const v = e.target.closest('[data-v]');
                if (v) { ed.values[v.dataset.v] = v.value; if (ed.mode !== 'shares') ed.autoFill = false; updatePreview(); }
            });
            const respreadAmounts = debounce(() => { if (ed.autoFill && ed.mode === 'amount') { autoSpread(); renderSplit(); } }, 300);
            amtIn.addEventListener('input', () => { ed.amount = amtIn.value; updatePreview(); respreadAmounts(); });
            amtIn.addEventListener('blur', () => { const a = parseAmount(amtIn.value); if (a > 0) { amtIn.value = a.toFixed(digits(ed.currency)); ed.amount = amtIn.value; updatePreview(); } });
            rateIn.addEventListener('input', () => { ed.rate = rateIn.value; updatePreview(); });
            $('#x-tax', el).addEventListener('change', (e) => { ed.taxOn = e.target.checked; updatePreview(); if (ed.taxOn && ed.taxRegion === 'custom' && !ed.taxCustom) $('#x-taxpct', el).focus(); });
            $('#x-taxreg', el).addEventListener('change', (e) => { ed.taxRegion = e.target.value; if (!ed.taxOn) { ed.taxOn = true; $('#x-tax', el).checked = true; } updatePreview(); if (ed.taxRegion === 'custom') $('#x-taxpct', el).focus(); });
            $('#x-taxpct', el).addEventListener('input', (e) => { ed.taxCustom = e.target.value; updatePreview(); });
            const renderReceipt = () => {
                const src = ed.receiptPreview || (ed.receiptKey && !ed.receiptRemove ? `/api/groups/${encodeURIComponent(S.groupId)}/receipts/${encodeURIComponent(ed.receiptKey)}` : null);
                $('#rcBox', el).innerHTML = src
                    ? `<div class="rc-item"><button type="button" class="rc-thumb" data-rc-view aria-label="View receipt"><img src="${esc(src)}" alt=""></button>
                        <div class="rc-meta"><strong>${ed.receiptPreview ? 'New photo' : 'Receipt attached'}</strong><span>${ed.receiptPreview ? 'Uploads on save' : 'Tap to view'}</span></div>
                        <div class="rc-actions"><button type="button" class="btn btn-secondary btn-sm" data-rc-pick>Replace</button><button type="button" class="icon-btn sm" data-rc-remove aria-label="Remove receipt">${icon('trash')}</button></div></div>`
                    : `<button type="button" class="rc-add" data-rc-pick>${icon('camera')}<span><strong>Add a receipt photo</strong><small>Take a photo or choose one from your library</small></span></button>`;
            };
            renderReceipt();
            const rcInput = $('#x-receipt', el);
            $('#receiptF', el).addEventListener('click', (e) => {
                if (e.target.closest('[data-rc-pick]')) { rcInput.value = ''; rcInput.click(); }
                else if (e.target.closest('[data-rc-remove]')) {
                    if (ed.receiptPreview) { URL.revokeObjectURL(ed.receiptPreview); ed.receiptPreview = null; ed.receiptBlob = null; }
                    else ed.receiptRemove = true;
                    renderReceipt();
                } else if (e.target.closest('[data-rc-view]')) openReceiptViewer($('.rc-thumb img', el).src);
            });
            const status = $('#scanStatus', el);
            const setStatus = (html, cls = '') => { status.className = `scan-status ${cls}`; status.innerHTML = html; };
            const fmtAmt = (v) => v.toFixed(digits(ed.currency));
            const applyScan = (r) => {
                amtIn.value = fmtAmt(r.total); amtIn.dispatchEvent(new Event('input'));
                // The receipt total already includes tax and tip.
                ed.taxOn = false; ed.tipOn = false; $('#x-tax', el).checked = false; $('#x-tip', el).checked = false;
                if (r.merchant && !ed.title.trim() && ed.kind !== 'transfer') { const ti = $('#x-title', el); ti.value = r.merchant; ti.dispatchEvent(new Event('input')); }
                if (r.date && !ed.dateTouched) { ed.date = r.date; $('#x-date', el).value = r.date; }
                updatePreview();
                const box = $('.amount-box', el); box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
            };
            const describe = (r) => [r.merchant ? esc(r.merchant) : '', r.date ? esc(new Date(r.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })) : '', r.tax && r.confidence === 'high' ? `Includes ${money(Math.round(r.tax * 10 ** digits(ed.currency)), ed.currency)} tax` : '', r.tip ? `${money(Math.round(r.tip * 10 ** digits(ed.currency)), ed.currency)} tip` : ''].filter(Boolean).join(' · ');
            const handlePhoto = async (f, { scan = false } = {}) => {
                const box = $('#rcBox', el); box.classList.add('loading');
                try {
                    const blob = await compressImage(f);
                    if (ed.receiptPreview) URL.revokeObjectURL(ed.receiptPreview);
                    ed.receiptBlob = blob; ed.receiptPreview = URL.createObjectURL(blob); ed.receiptRemove = false;
                    renderReceipt();
                } catch (ex) { box.classList.remove('loading'); return toastError(ex); }
                box.classList.remove('loading');
                if (!S.features?.scan || ed.kind === 'transfer') return;
                const force = scan || !parseAmount(ed.amount);
                setStatus(`<span class="spin"></span>Reading the receipt…`, 'busy');
                try {
                    const r = await scanReceipt(f);
                    if (Array.isArray(r.items) && r.items.length) ed.items = r.items.map((it) => ({ name: it.name, price: it.price, who: [] }));
                    if (!r.total) return setStatus(`${icon('alert')}<span>No total was found on this receipt. Please enter the amount.</span>`, 'warn');
                    const found = money(Math.round(r.total * 10 ** digits(ed.currency)), ed.currency);
                    const extra = describe(r);
                    const itemBtn = ed.items.length >= 2 ? `<button type="button" class="btn btn-soft btn-sm" data-itemize>${icon('list')}Split by item (${ed.items.length})</button>` : '';
                    if (force) {
                        applyScan(r);
                        setStatus(`${icon(r.confidence === 'low' ? 'alert' : 'check')}<span><strong>Total ${found} filled in</strong>${extra ? `<small>${extra}</small>` : ''}${r.confidence === 'low' ? '<small>Please check the amount; the total was not clearly labelled.</small>' : ''}</span>`, r.confidence === 'low' ? 'warn' : 'ok');
                        if (itemBtn) status.insertAdjacentHTML('beforeend', itemBtn);
                    } else {
                        setStatus(`${icon('scan')}<span><strong>Total on receipt: ${found}</strong>${extra ? `<small>${extra}</small>` : ''}</span><button type="button" class="btn btn-secondary btn-sm" data-use-scan>Use this amount</button>`, 'ok');
                        $('[data-use-scan]', status).addEventListener('click', () => { applyScan(r); setStatus(`${icon('check')}<span><strong>Total ${found} filled in</strong>${extra ? `<small>${extra}</small>` : ''}</span>`, 'ok'); });
                    }
                } catch (ex) { setStatus(`${icon('alert')}<span>${esc(ex.message)}</span>`, 'warn'); }
            };
            rcInput.addEventListener('change', () => { const f = rcInput.files[0]; if (f) handlePhoto(f, { scan: rcInput.dataset.scan === '1' }); rcInput.dataset.scan = ''; });
            $('#x-date', el).addEventListener('change', (e) => { ed.dateTouched = true; ed.date = e.target.value; updatePreview(); });
            $('#dateQuick', el).addEventListener('click', (e) => {
                const b = e.target.closest('[data-dq]'); if (!b) return;
                e.preventDefault();
                ed.date = isoDaysAgo(+b.dataset.dq); ed.dateTouched = true; $('#x-date', el).value = ed.date; updatePreview();
            });
            const openItems = () => openItemizer(ed, d, (res) => {
                const dg = digits(ed.currency);
                let a = parseAmount(ed.amount);
                if (!(a > 0)) { a = res.total; amtIn.value = a.toFixed(dg); amtIn.dispatchEvent(new Event('input')); }
                // Each person's items, scaled to the amount so tax, tip and anything not itemized is shared in proportion.
                const ids = Object.keys(res.per).filter((k) => res.per[k] > 0);
                const alloc = allocate(Math.round(a * 10 ** dg), ids.map((k) => res.per[k]));
                ed.mode = 'amount'; ed.autoFill = false; ed.included = new Set(ids); ed.values = {};
                ids.forEach((k, i) => { ed.values[k] = (alloc[i] / 10 ** dg).toFixed(dg); });
                $$('[data-mode]', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.mode === 'amount'));
                renderSplit(); updatePreview();
                toast('Split by item. Tax and tip are shared in proportion.', { ic: 'list' });
            });
            $('#itemizeBtn', el).addEventListener('click', openItems);
            status.addEventListener('click', (ev) => { if (ev.target.closest('[data-itemize]')) openItems(); });
            const scanBtn = $('#scanBtn', el);
            if (scanBtn) scanBtn.addEventListener('click', () => { rcInput.value = ''; rcInput.dataset.scan = '1'; rcInput.click(); });
            $('#x-tip', el).addEventListener('change', (e) => { ed.tipOn = e.target.checked; updatePreview(); });
            $('#x-tippct', el).addEventListener('input', (e) => { ed.tipPct = e.target.value; ed.tipCustomOpen = true; updatePreview(); });
            $('#x-tipfixed', el).addEventListener('input', (e) => { ed.tipFixed = e.target.value; updatePreview(); });
            $('#x-tipafter', el).addEventListener('change', (e) => { ed.tipAfterTax = e.target.checked; updatePreview(); });
            $('#tipRow', el).addEventListener('click', (e) => {
                const b = e.target.closest('[data-tipopt]'); if (!b) return;
                const v = b.dataset.tipopt;
                ed.tipOn = true; $('#x-tip', el).checked = true;
                if (v === 'fixed') { ed.tipKind = 'fixed'; updatePreview(); return $('#x-tipfixed', el).focus(); }
                ed.tipKind = 'pct';
                if (v === 'custom') { ed.tipCustomOpen = true; updatePreview(); const i = $('#x-tippct', el); i.focus(); i.select(); return; }
                ed.tipCustomOpen = false; ed.tipPct = v; $('#x-tippct', el).value = v; updatePreview();
            });
            curSel.addEventListener('change', () => {
                ed.currency = curSel.value;
                if (ed.currency !== gcur && !ed.rate) { const last = localStorage.getItem(lastRateKey(ed.currency)); if (last) { ed.rate = last; rateIn.value = last; } }
                if (ed.currency !== gcur) setTimeout(() => rateIn.focus(), 30);
                if (ed.mode === 'amount') renderSplit(); else updatePreview();
            });
            if (titleIn) titleIn.addEventListener('input', () => {
                ed.title = titleIn.value;
                if (ed.catTouched) return;
                const s = suggestCategory(ed.title) || 'other';
                if (s !== ed.category) { ed.category = s; $$('[data-cat]', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.cat === s)); const btn = $(`[data-cat="${s}"]`, el); btn && btn.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
            });
            renderSplit();
            setKind(ed.kind);
            setTimeout(() => { if (matchMedia('(hover: hover)').matches || !id) (ed.kind === 'transfer' || ed.amount === '' ? amtIn : titleIn).focus(); }, 80);

            $('#xf', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const err = $('#xErr', el); err.textContent = '';
                const fail = (msg, focus) => { err.textContent = msg; if (focus) focus.focus(); err.scrollIntoView({ block: 'nearest' }); };
                ed.date = $('#x-date', el).value;
                const note = $('#x-notes', el).value.trim();
                const a = parseAmount(ed.amount);
                if (!(a > 0)) return fail('Enter an amount', amtIn);
                if (ed.currency !== gcur && !(parseAmount(ed.rate) > 0)) return fail(`Enter the exchange rate from ${ed.currency} to ${gcur}`, rateIn);
                if (!ed.date) return fail('Pick a date', $('#x-date', el));
                const body = { kind: ed.kind, amount: a, currency: ed.currency, rate: ed.currency !== gcur ? parseAmount(ed.rate) : 1, payerId: ed.payerId, date: ed.date };
                if (ed.kind !== 'transfer' && ed.taxOn) {
                    if (!curParts()) return fail('Enter the tax rate in %', $('#x-taxpct', el));
                    if (ed.taxRegion === 'custom' && parseAmount(ed.taxCustom) > 30) return fail('Tax rate must be 30% or less', $('#x-taxpct', el));
                    body.tax = { region: ed.taxRegion, rate: ed.taxRegion === 'custom' ? parseAmount(ed.taxCustom) : undefined };
                }
                if (ed.kind !== 'transfer' && ed.tipOn) {
                    if (ed.tipKind === 'fixed') {
                        if (!(parseAmount(ed.tipFixed) > 0)) return fail('Enter the tip amount', $('#x-tipfixed', el));
                        body.tip = { kind: 'fixed', value: parseAmount(ed.tipFixed) };
                    } else {
                        const pct = parseAmount(ed.tipPct);
                        if (!(pct > 0) || pct > 100) return fail('Enter a tip between 0 and 100%', $('#x-tippct', el));
                        body.tip = { kind: 'pct', value: pct, afterTax: !!(ed.tipAfterTax && curParts()) };
                    }
                }
                if (ed.kind === 'transfer') {
                    if (!ed.toId || ed.toId === ed.payerId) return fail('Select who received the payment');
                    Object.assign(body, { title: note || 'Payment', notes: '', category: 'transfer', splitMode: 'equal', splits: [{ memberId: ed.toId }] });
                } else {
                    if (!ed.title.trim()) return fail('Add a short description', titleIn);
                    const inc = d.members.filter((m) => ed.included.has(m.id));
                    if (!inc.length) return fail('Select at least one person to split with');
                    const p = preview();
                    if ((ed.mode === 'percent' || ed.mode === 'amount') && !p.ok) return fail(ed.mode === 'percent' ? 'Percentages must add up to 100%' : `The amounts must add up to ${money(Math.round(a * 10 ** digits(ed.currency)), ed.currency)}${preLabel()}`);
                    if (ed.mode === 'shares' && !p.ok) return fail('Give at least one person a share');
                    Object.assign(body, {
                        title: ed.title.trim(), notes: note, category: ed.category, splitMode: ed.mode,
                        splits: inc.map((m) => ({ memberId: m.id, value: ed.mode === 'equal' ? undefined : (ed.mode === 'shares' ? parseAmount(ed.values[m.id] ?? '1') : parseAmount(ed.values[m.id]) || 0) })),
                    });
                }
                if (ed.currency !== gcur) localStorage.setItem(lastRateKey(ed.currency), String(body.rate));
                if (ed.kind !== 'transfer') {
                    localStorage.setItem(`splitcount-tax-on-${d.group.id}`, ed.taxOn ? '1' : '0');
                    if (ed.taxOn) { localStorage.setItem('splitcount-tax-region', ed.taxRegion); if (ed.taxRegion === 'custom') localStorage.setItem('splitcount-tax-custom', ed.taxCustom); }
                    if (ed.tipOn && ed.tipKind === 'pct') { localStorage.setItem('splitcount-tip-pct', String(parseAmount(ed.tipPct))); localStorage.setItem('splitcount-tip-after-tax', ed.tipAfterTax ? '1' : '0'); }
                }
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try {
                        const path = `/api/groups/${encodeURIComponent(S.groupId)}/expenses${id ? `/${encodeURIComponent(id)}` : ''}`;
                        if (!id) body.clientKey = ed.clientKey;
                        let data;
                        try { data = await api(id ? 'PUT' : 'POST', path, body); }
                        catch (ex) {
                            if (ex.status !== 0 || id) throw ex;
                            // No connection: keep it on this device and send it later.
                            queueExpense(S.groupId, body);
                            if (ed.receiptPreview) URL.revokeObjectURL(ed.receiptPreview);
                            close();
                            if (S.tab === 'expenses' && $('#tabBody')) { $('#tabBody').innerHTML = renderTab(); bindTab(); }
                            toast(`Saved on this device. It will sync when you are back online${ed.receiptBlob ? ' (attach the receipt photo again then)' : ''}.`, { ic: 'cloud' });
                            return;
                        }
                        const eid = id || data.createdId;
                        let rcErr = null;
                        if (eid && ed.receiptBlob) {
                            try { data = await uploadReceipt(eid, ed.receiptBlob); } catch (ex) { rcErr = ex; }
                        } else if (eid && ed.receiptRemove && ed.receiptKey) {
                            try { data = await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}/expenses/${encodeURIComponent(eid)}/receipt`); } catch (ex) { rcErr = ex; }
                        }
                        if (ed.receiptPreview) URL.revokeObjectURL(ed.receiptPreview);
                        setData(data);
                        close();
                        if (rcErr) toast(`Saved, but the receipt could not be updated: ${rcErr.message}`, { error: true });
                        else toast(id ? 'Changes saved' : ed.kind === 'transfer' ? 'Payment recorded' : ed.kind === 'income' ? 'Income added' : 'Expense added');
                    } catch (ex) { fail(ex.message); }
                });
            });
        },
    });
}

// ════════════════════════════════════════════════════════════
//  Split by item: list what was on the bill and who had each item.
//  The result is per-person weights; the editor turns them into exact amounts.
// ════════════════════════════════════════════════════════════
function openItemizer(ed, d, onApply) {
    const cur = ed.currency; const dg = digits(cur);
    const members = d.members;
    let items = ed.items.length ? ed.items.map((it) => ({ ...it, who: [...(it.who || [])] })) : [{ name: '', price: '', who: [] }];
    openSheet({
        title: 'Split by item', cls: 'wide it-sheet',
        body: `<p class="it-lede">Tap who had each item. Items shared by several people are split equally between them. Tax and tip are then shared in proportion.</p>
            <div id="itList" class="it-list"></div>
            <button type="button" class="it-add" id="itAdd">${icon('plus')}Add an item</button>`,
        foot: `<div class="it-sum" id="itSum"></div><span class="spacer"></span><button type="button" class="btn btn-secondary hide-sm" data-close>Cancel</button><button type="button" class="btn btn-primary" id="itApply">${icon('check')}Apply split</button>`,
        onMount(el, close) {
            const listEl = $('#itList', el);
            const price = (it) => Math.round((parseAmount(it.price) || 0) * 10 ** dg);
            const draw = () => {
                listEl.innerHTML = items.map((it, i) => `<div class="it-row" data-i="${i}">
                    <div class="it-top"><input class="input it-name" data-f="name" value="${esc(it.name)}" placeholder="Item ${i + 1}" maxlength="40" aria-label="Item name">
                        <span class="it-price-wrap"><input class="input it-price num" data-f="price" inputmode="decimal" value="${esc(it.price === '' ? '' : (+it.price).toFixed(dg))}" placeholder="0.00" aria-label="Price"></span>
                        <button type="button" class="icon-btn sm" data-rm="${i}" aria-label="Remove item">${icon('x')}</button></div>
                    <div class="it-who">${members.map((m) => `<button type="button" class="it-chip" data-who="${esc(m.id)}" aria-pressed="${it.who.includes(m.id)}">${av(m, 22)}<span>${esc(m.isMe ? 'You' : m.name.split(' ')[0])}</span></button>`).join('')}
                        <button type="button" class="it-chip it-all" data-all="${i}">Everyone</button></div>
                </div>`).join('');
                sum();
            };
            const sum = () => {
                const tot = items.reduce((a, it) => a + price(it), 0);
                const missing = items.filter((it) => price(it) > 0 && !it.who.length).length;
                $('#itSum', el).innerHTML = `<strong class="num">${money(tot, cur)}</strong><small>${items.length} item${items.length === 1 ? '' : 's'}${missing ? ` · <span class="bad">${missing} without anyone</span>` : ''}</small>`;
            };
            listEl.addEventListener('input', (e) => {
                const row = e.target.closest('[data-i]'); const f = e.target.dataset.f; if (!row || !f) return;
                items[+row.dataset.i][f] = e.target.value; if (f === 'price') sum();
            });
            listEl.addEventListener('click', (e) => {
                const row = e.target.closest('[data-i]'); if (!row) return;
                const it = items[+row.dataset.i]; let b;
                if ((b = e.target.closest('[data-who]'))) {
                    const id = b.dataset.who; it.who = it.who.includes(id) ? it.who.filter((x) => x !== id) : [...it.who, id];
                    b.setAttribute('aria-pressed', it.who.includes(id)); return sum();
                }
                if (e.target.closest('[data-all]')) {
                    it.who = it.who.length === members.length ? [] : members.map((m) => m.id);
                    $$('[data-who]', row).forEach((x) => x.setAttribute('aria-pressed', it.who.includes(x.dataset.who))); return sum();
                }
                if ((b = e.target.closest('[data-rm]'))) { items.splice(+b.dataset.rm, 1); if (!items.length) items.push({ name: '', price: '', who: [] }); draw(); }
            });
            $('#itAdd', el).addEventListener('click', () => { items.push({ name: '', price: '', who: [] }); draw(); const last = $$('.it-name', el).pop(); if (last) last.focus(); });
            $('#itApply', el).addEventListener('click', () => {
                const priced = items.filter((it) => price(it) > 0);
                if (!priced.length) return toast('Add at least one item with a price', { error: true });
                const lonely = priced.find((it) => !it.who.length);
                if (lonely) return toast(`Choose who had “${lonely.name || 'an item'}”`, { error: true });
                const per = {};
                for (const it of priced) {
                    const parts = allocate(price(it), it.who.map(() => 1));
                    it.who.forEach((id, k) => { per[id] = (per[id] || 0) + parts[k]; });
                }
                ed.items = items.map((it) => ({ name: it.name, price: parseAmount(it.price) || 0, who: it.who }));
                close();
                onApply({ per, total: priced.reduce((a, it) => a + price(it), 0) / 10 ** dg });
            });
            draw();
        },
    });
}

// ════════════════════════════════════════════════════════════
//  Share / invite
// ════════════════════════════════════════════════════════════
ACTIONS['share'] = () => openShare();
function inviteUrl() { return `${location.origin}/join/${S.data.group.inviteCode}`; }
function inviteMessage() { const g = S.data.group; return `You are invited to join “${g.name}” on SplitCount to track shared expenses: ${inviteUrl()}`; }
const canNativeShare = () => typeof navigator.share === 'function';
const isTouch = () => matchMedia('(pointer: coarse)').matches;

// Copy with visible feedback on the button; if the clipboard is blocked, select the text so it can be copied by hand.
async function copyWithFeedback(btn, text, selectEl, okMsg) {
    const ok = await copyText(text);
    if (ok) {
        toast(okMsg || 'Copied');
        if (btn && document.contains(btn)) {
            const html = btn.innerHTML;
            btn.classList.add('copied'); btn.innerHTML = btn.classList.contains('icon-btn') ? icon('check') : `${icon('check')}Copied`;
            setTimeout(() => { if (document.contains(btn)) { btn.classList.remove('copied'); btn.innerHTML = html; } }, 1800);
        }
        return true;
    }
    if (selectEl) {
        if (selectEl.select) { selectEl.focus(); selectEl.select(); selectEl.setSelectionRange?.(0, text.length); }
        else { const r = document.createRange(); r.selectNodeContents(selectEl); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    }
    toast(isTouch() ? 'Press and hold the link to copy it' : 'Press Ctrl+C (⌘C) to copy the selected link', { ic: 'info' });
    return false;
}

async function nativeShare(data) {
    try { await navigator.share(data); return true; }
    catch (e) { if (e && e.name === 'AbortError') return true; return false; }
}

function openShare(fresh = false) {
    if (!S.data) return;
    const d = S.data; const g = d.group;
    const joined = d.members.filter((m) => m.claimed).length;
    const native = canNativeShare();
    openSheet({
        title: fresh ? 'Your group is ready' : 'Invite people',
        body: `
        <div class="share-art">
            <span class="g-emoji" style="--tint:${gTint(g.id)}">${esc(g.emoji)}</span>
            <h3>${esc(g.name)}</h3>
            <p>Anyone with this link can create an account and join. New members select their name from the list, so previously recorded expenses are linked to them.</p>
        </div>
        <label class="label" for="inviteUrl">Invite link</label>
        <div class="link-box">
            <span class="lb-ic">${icon('link')}</span>
            <input id="inviteUrl" class="lb-input" readonly value="${esc(inviteUrl())}" aria-label="Invite link">
            <button type="button" class="btn btn-sm ${native && isTouch() ? 'btn-secondary' : 'btn-primary'}" data-copy>${icon('copy')}Copy</button>
        </div>
        <div class="share-actions">
            ${native ? `<button type="button" class="btn ${isTouch() ? 'btn-primary' : 'btn-secondary'}" data-native>${icon('share')}Share invite</button>` : ''}
            <button type="button" class="btn btn-secondary" data-copy-msg>${icon('send')}Copy message</button>
        </div>
        <ol class="steps"><li>Share the link with participants</li><li>Participants sign in and select their name</li><li>All members see the same expenses and balances in real time</li></ol>
        <div class="section-head" style="margin:24px 0 6px"><h2>People</h2><span class="muted" style="font-size:13px">${joined} of ${d.members.length} joined</span></div>
        ${d.members.map((m) => `<div class="member-edit">${av(m, 32)}<span class="nm">${esc(m.name)}${m.isMe ? ' <span class="badge primary">You</span>' : ''}</span>${m.claimed ? `<span class="badge pos">${icon('check')}Joined</span>` : '<span class="badge warn">Not joined yet</span>'}</div>`).join('')}
        <form id="addMemberForm" class="input-group" style="margin-top:12px"><input class="input" id="newMember" placeholder="Add someone by name" maxlength="40" autocomplete="off"><button type="submit" class="btn btn-secondary">${icon('plus')}Add</button></form>
        ${g.isOwner ? `<div class="danger-zone"><button type="button" class="btn btn-ghost btn-sm" data-reset>${icon('refresh')}Reset invite link</button><span class="muted" style="font-size:12.5px;align-self:center;flex:1;min-width:200px">The current link will stop working. Existing members are not affected.</span></div>` : ''}`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-primary" data-close>Done</button>`,
        onMount(el, close) {
            const input = $('#inviteUrl', el);
            input.addEventListener('focus', () => input.select());
            input.addEventListener('click', () => input.select());
            $('[data-copy]', el).addEventListener('click', (e) => copyWithFeedback(e.currentTarget, inviteUrl(), input, 'Invite link copied'));
            $('[data-copy-msg]', el).addEventListener('click', (e) => copyWithFeedback(e.currentTarget, inviteMessage(), input, 'Invitation copied to clipboard'));
            const n = $('[data-native]', el);
            if (n) n.addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                const ok = await nativeShare({ title: `Join ${g.name} on SplitCount`, text: `You are invited to join “${g.name}” on SplitCount to track shared expenses.`, url: inviteUrl() });
                if (!ok) copyWithFeedback(btn, inviteUrl(), input, 'Sharing is not available on this device. The link was copied instead.');
            });
            const r = $('[data-reset]', el);
            if (r) r.addEventListener('click', async () => {
                const ok = await confirmDialog({ title: 'Reset invite link?', message: "The current link will stop working. You'll need to share the new link with anyone who hasn't joined yet.", confirm: 'Reset link', ic: 'refresh' });
                if (!ok) return;
                try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/invite/reset`)); input.value = inviteUrl(); toast('New invite link created'); } catch (ex) { toastError(ex); }
            });
            $('#addMemberForm', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = $('#newMember', el).value.trim(); if (!name) return;
                try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/members`, { name })); close(); toast(`Added ${name}`); openShare(); } catch (ex) { toastError(ex); }
            });
        },
    });
}
ACTIONS['add-member'] = async () => {
    const name = await promptDialog({ title: 'Add someone', label: 'Name', confirm: 'Add', placeholder: 'e.g. Alex' });
    if (!name) return;
    try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/members`, { name })); toast(`${name} was added. Share the invite link so they can join.`); } catch (e) { toastError(e); }
};

// ════════════════════════════════════════════════════════════
//  Group settings
// ════════════════════════════════════════════════════════════
ACTIONS['group-settings'] = () => openGroupSettings();
ACTIONS['couples'] = () => openCouples();
function openCouples() {
    const d = S.data;
    const pairs = []; const seen = new Set();
    for (const m of d.members) if (m.partnerId && !seen.has(m.id)) { const p = d.members.find((x) => x.id === m.partnerId); if (p) { pairs.push([m, p]); seen.add(m.id); seen.add(p.id); } }
    const free = d.members.filter((m) => !seen.has(m.id));
    let pick = [];
    openSheet({
        title: 'Couples', cls: 'small',
        body: `<p class="muted" style="margin:0 0 14px">Linked members settle as a single party: their balances are combined, so payments are made to and from the couple. Expenses are still split per person.</p>
            ${pairs.length ? `<div class="couple-list">${pairs.map(([a, b]) => `<div class="member-edit">${unitAv([a.id, b.id].sort().join('+'), 34)}<span class="nm">${esc(a.name)} &amp; ${esc(b.name)}<small>${icon('heart')} Couple</small></span><button type="button" class="btn btn-secondary btn-sm" data-unpair="${esc(a.id)}">Remove</button></div>`).join('')}</div>` : ''}
            ${free.length >= 2 ? `<div class="field" style="margin-top:14px"><label>Select two members</label><div class="chips" id="cpPick">${free.map((m) => `<button type="button" class="chip" data-cp="${esc(m.id)}" aria-pressed="false">${av(m, 22)}${esc(m.name)}</button>`).join('')}</div></div>` : (pairs.length ? '' : '<p class="muted">At least two members are required.</p>')}`,
        foot: free.length >= 2 ? `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Done</button><button type="button" class="btn btn-primary" id="cpGo" disabled>${icon('heart')}Link as couple</button>` : '<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Done</button>',
        onMount(el, close) {
            const go = $('#cpGo', el);
            el.addEventListener('click', async (e) => {
                const c = e.target.closest('[data-cp]');
                if (c) {
                    const id = c.dataset.cp;
                    pick = pick.includes(id) ? pick.filter((x) => x !== id) : [...pick, id].slice(-2);
                    $$('[data-cp]', el).forEach((b) => b.setAttribute('aria-pressed', String(pick.includes(b.dataset.cp))));
                    if (go) { go.disabled = pick.length !== 2; }
                    return;
                }
                const u = e.target.closest('[data-unpair]');
                if (u) {
                    try { setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(u.dataset.unpair)}`, { partnerId: null })); close(); toast('Couple removed'); openCouples(); } catch (ex) { toastError(ex); }
                }
            });
            if (go) go.addEventListener('click', async () => {
                if (pick.length !== 2) return;
                try {
                    setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(pick[0])}`, { partnerId: pick[1] }));
                    S.combine = true; localStorage.setItem('splitcount-combine-couples', '1');
                    close(); toast(`${unitName(unitOf(pick[0]), { you: false })} are now linked as a couple`, { ic: 'heart' });
                } catch (ex) { toastError(ex); }
            });
        },
    });
}

function openGroupSettings() {
    const d = S.data; const g = d.group;
    let emoji = g.emoji;
    const hasExp = d.expenses.length > 0;
    const bal = computeBalances();
    openSheet({
        title: 'Group settings', cls: 'wide gs-sheet',
        body: `
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('gear')}</span><h3>Group</h3></div>
            <form id="gsForm">
                <div class="form-error" id="gsErr"></div>
                <div class="gs-ident">
                    <button type="button" class="g-emoji gs-emoji" id="gs-emoji-btn" style="--tint:${gTint(g.id)}" aria-label="Change icon">${esc(emoji)}<span class="gs-emoji-edit">${icon('edit')}</span></button>
                    <div class="field" style="flex:1;margin:0"><label for="gs-name">Group name</label><input class="input" id="gs-name" maxlength="60" value="${esc(g.name)}"></div>
                </div>
                <div class="field hidden" id="gs-emoji-wrap"><div class="emoji-grid">${GROUP_EMOJI.map((e) => `<button type="button" data-e="${e}" aria-pressed="${e === emoji}">${e}</button>`).join('')}</div></div>
                <div class="field" style="margin-bottom:0"><label for="gs-cur">Currency</label><select class="select" id="gs-cur" ${hasExp ? 'disabled' : ''}>${CURRENCIES.map(([c, n]) => `<option value="${c}" ${c === g.currency ? 'selected' : ''}>${c} · ${esc(n)}</option>`).join('')}</select>
                ${hasExp ? `<span class="hint gs-lock">${icon('lock')}Locked because the group has expenses. Individual expenses can still use another currency.</span>` : ''}</div>
            </form>
        </section>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('users')}</span><h3>People <span class="count">${d.members.length}</span></h3><button type="button" class="btn btn-soft btn-sm" data-share>${icon('link')}Invite</button></div>
            <div id="gsMembers">${d.members.map((m) => { const b = bal[m.id] || 0; const partner = m.partnerId && d.members.find((x) => x.id === m.partnerId); return `<div class="member-edit">${av(m, 38)}
                <span class="nm"><span class="nm-line">${esc(m.name)}${m.isMe ? ' <span class="badge primary">You</span>' : ''}${m.isOwner ? ' <span class="badge">Owner</span>' : ''}</span>
                <small><i class="st-dot ${m.claimed ? 'on' : ''}"></i>${m.claimed ? 'Joined' : 'Pending'}${partner ? ` · ${icon('heart')}${esc(partner.name)}` : ''}<span class="gs-bal-in num ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}">· ${b ? money(b, g.currency, { sign: true }) : 'Settled'}</span></small></span>
                <span class="gs-bal num ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}">${b ? money(b, g.currency, { sign: true }) : 'Settled'}</span>
                <span class="gs-acts"><button type="button" class="icon-btn sm" data-rename="${esc(m.id)}" aria-label="Rename ${esc(m.name)}">${icon('edit')}</button>
                ${m.isMe ? '<span class="icon-btn sm" aria-hidden="true"></span>' : `<button type="button" class="icon-btn sm danger-icon" data-remove="${esc(m.id)}" aria-label="Remove ${esc(m.name)}">${icon('trash')}</button>`}</span></div>`; }).join('')}</div>
            <form id="gsAdd" class="gs-add"><span class="gs-add-ic">${icon('plus')}</span><input class="input" id="gs-new" placeholder="Add someone by name" maxlength="40" autocomplete="off"><button type="submit" class="btn btn-secondary btn-sm">Add</button></form>
            ${d.members.length >= 2 ? `<button type="button" class="gs-row" data-couples><span class="gs-row-ic pink">${icon('heart')}</span><span><strong>${hasCouples() ? 'Manage couples' : 'Set up couples'}</strong><small>Combine partners into one balance</small></span>${icon('right')}</button>` : ''}
        </section>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('download')}</span><h3>Data</h3></div>
            <a class="gs-row" href="/api/groups/${esc(g.id)}/export.csv" download><span class="gs-row-ic green">${icon('download')}</span><span><strong>Export as CSV</strong><small>Open every expense in Excel, Numbers or Google Sheets</small></span>${icon('right')}</a>
        </section>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('archive')}</span><h3>Archive</h3></div>
            <button type="button" class="gs-row" data-archive><span class="gs-row-ic">${icon('archive')}</span><span><strong>${g.archived ? 'Unarchive group' : 'Archive group'}</strong><small>${g.archived ? 'Show it in your groups again' : 'Hide it from your home screen. Only for you; others are not affected.'}</small></span>${icon('right')}</button>
        </section>
        <section class="gs-card gs-danger">
            <div class="gs-card-head"><span class="gs-ic">${icon('alert')}</span><h3>Danger zone</h3></div>
            <button type="button" class="gs-row" data-leave><span class="gs-row-ic red">${icon('door')}</span><span><strong>Leave group</strong><small>Your expenses stay; your name becomes unclaimed</small></span>${icon('right')}</button>
            ${g.isOwner ? `<button type="button" class="gs-row" data-delete><span class="gs-row-ic red">${icon('trash')}</span><span><strong>Delete group</strong><small>Permanently removes the group for everyone</small></span>${icon('right')}</button>` : ''}
        </section>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>Close</button><button type="submit" form="gsForm" class="btn btn-primary">Save</button>`,
        onMount(el, close) {
            $('#gs-emoji-btn', el).addEventListener('click', () => $('#gs-emoji-wrap', el).classList.toggle('hidden'));
            $('#gs-emoji-wrap', el).addEventListener('click', (e) => {
                const b = e.target.closest('[data-e]'); if (!b) return;
                emoji = b.dataset.e; $('#gs-emoji-btn', el).firstChild.textContent = emoji;
                $$('[data-e]', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
                $('#gs-emoji-wrap', el).classList.add('hidden');
            });
            $('#gsForm', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const body = { name: $('#gs-name', el).value.trim(), emoji };
                if (!hasExp) body.currency = $('#gs-cur', el).value;
                if (!body.name) { $('#gsErr', el).textContent = 'Group name is required'; return; }
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try { setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}`, body)); close(); toast('Group updated'); }
                    catch (ex) { $('#gsErr', el).textContent = ex.message; }
                });
            });
            $('#gsAdd', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = $('#gs-new', el).value.trim(); if (!name) return;
                try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/members`, { name })); close(); toast(`Added ${name}`); openGroupSettings(); } catch (ex) { toastError(ex); }
            });
            el.addEventListener('click', async (e) => {
                let b;
                if (e.target.closest('[data-share]')) { close(); return openShare(); }
                if (e.target.closest('[data-couples]')) { close(); return openCouples(); }
                if (e.target.closest('[data-archive]')) {
                    const to = !g.archived;
                    const owed = Object.values(bal).some((v) => v);
                    if (to && owed && !await confirmDialog({ title: 'Archive a group that is not settled?', message: 'Some balances are still outstanding. Archiving only hides the group from your home screen; balances stay as they are.', confirm: 'Archive', ic: 'archive' })) return;
                    if (await setArchived(g.id, to)) { close(); if (to) navigate('/'); else renderGroup(); }
                    return;
                }
                if ((b = e.target.closest('[data-rename]'))) {
                    const m = d.members.find((x) => x.id === b.dataset.rename);
                    const name = await promptDialog({ title: `Rename ${m.name}`, label: 'Name', value: m.name });
                    if (!name || name === m.name) return;
                    try { setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(m.id)}`, { name })); close(); openGroupSettings(); toast('Name updated'); } catch (ex) { toastError(ex); }
                }
                if ((b = e.target.closest('[data-remove]'))) {
                    const m = d.members.find((x) => x.id === b.dataset.remove);
                    const ok = await confirmDialog({ title: `Remove ${m.name}?`, message: m.claimed ? `${m.name} will lose access to this group.` : 'They can be added again at any time.', confirm: 'Remove', danger: true, ic: 'userMinus' });
                    if (!ok) return;
                    try { setData(await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(m.id)}`)); close(); openGroupSettings(); toast(`Removed ${m.name}`); } catch (ex) { toastError(ex); }
                }
                if (e.target.closest('[data-leave]')) {
                    const others = d.members.filter((m) => m.claimed && !m.isMe).length;
                    const myBal = bal[d.meId] || 0;
                    const ok = await confirmDialog({
                        title: `Leave ${g.name}?`,
                        message: !others ? "You're the only person who has joined, so leaving will permanently delete the group and all its expenses." : `Your name and expenses stay in the group so balances remain correct${myBal ? ` (you currently ${myBal > 0 ? 'are owed' : 'owe'} ${money(myBal, g.currency, { abs: true })})` : ''}. You can rejoin with the invite link.`,
                        confirm: !others ? 'Leave and delete' : 'Leave group', danger: true, ic: 'door',
                    });
                    if (!ok) return;
                    try { await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/leave`); close(); stopLive(); S.groups = null; toast(`You left ${g.name}`); navigate('/'); } catch (ex) { toastError(ex); }
                }
                if (e.target.closest('[data-delete]')) {
                    const ok = await confirmDialog({ title: `Delete ${g.name}?`, message: `This permanently deletes the group and all ${d.expenses.length} entries for everyone. This can't be undone.`, confirm: 'Delete forever', danger: true, ic: 'trash' });
                    if (!ok) return;
                    try { await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}`); close(); stopLive(); S.groups = null; toast('Group deleted'); navigate('/'); } catch (ex) { toastError(ex); }
                }
            });
        },
    });
}

// ════════════════════════════════════════════════════════════
//  Boot
// ════════════════════════════════════════════════════════════
(async function boot() {
    applyTheme();
    try { const me = await api('GET', '/api/me'); S.user = me.user; S.features = me.features || {}; }
    catch (e) {
        $('#app').innerHTML = `<main class="page page-narrow"><div class="card" style="margin-top:40px"><div class="empty">${illo('wifiOff', 'warn')}<h3>Connection unavailable</h3><p>${esc(e.message)}</p><button type="button" class="btn btn-primary" id="retry">Try again</button></div></div></main>`;
        $('#retry').addEventListener('click', () => location.reload());
        return;
    }
    route();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    setTimeout(syncOutbox, 1500);
})();

// ════════════════════════════════════════════════════════════
//  Offline: an "Offline" pill, and an outbox for expenses added without a
//  connection. Each queued entry carries a clientKey, so a retry that reaches
//  the server twice still creates only one expense.
// ════════════════════════════════════════════════════════════
const OUTBOX_KEY = 'splitcount-outbox';
function readOutbox() { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]'); } catch { return []; } }
function writeOutbox(list) { localStorage.setItem(OUTBOX_KEY, JSON.stringify(list)); }
function outboxFor(gid) { return readOutbox().filter((x) => x.gid === gid && x.uid === S.user?.id); }
function queueExpense(gid, body) {
    const list = readOutbox();
    list.push({ key: body.clientKey, uid: S.user.id, gid, body, at: Date.now() });
    writeOutbox(list);
}
let syncing = false;
async function syncOutbox() {
    if (syncing || !S.user || !navigator.onLine) return;
    const mine = readOutbox().filter((x) => x.uid === S.user.id);
    if (!mine.length) return;
    syncing = true;
    let done = 0;
    try {
        for (const item of mine) {
            try {
                const data = await api('POST', `/api/groups/${encodeURIComponent(item.gid)}/expenses`, item.body);
                writeOutbox(readOutbox().filter((x) => x.key !== item.key));
                done++;
                if (S.data && S.groupId === item.gid) setData(data);
            } catch (ex) {
                if (ex.status === 0) break; // still offline
                writeOutbox(readOutbox().filter((x) => x.key !== item.key));
                toast(`“${item.body.title}” could not be synced: ${ex.message}`, { error: true });
            }
        }
    } finally { syncing = false; }
    if (done) { toast(`${done} offline ${done === 1 ? 'entry' : 'entries'} synced`, { ic: 'cloud' }); S.groups = null; }
    if (S.data && S.tab === 'expenses' && $('#tabBody')) { $('#tabBody').innerHTML = renderTab(); bindTab(); }
}
function renderOfflineState() {
    document.body.classList.toggle('is-offline', !navigator.onLine);
    let pill = $('#offlinePill');
    if (!navigator.onLine && !pill) {
        pill = document.createElement('div'); pill.id = 'offlinePill'; pill.className = 'offline-pill'; pill.setAttribute('role', 'status');
        pill.innerHTML = `${icon('wifiOff')}<span>Offline · new expenses sync when you reconnect</span>`;
        document.body.appendChild(pill);
    } else if (navigator.onLine && pill) pill.remove();
}
window.addEventListener('online', () => { renderOfflineState(); syncOutbox(); });
window.addEventListener('offline', renderOfflineState);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncOutbox(); });
renderOfflineState();

// ════════════════════════════════════════════════════════════
//  Auto-update: a tab or home-screen app left open keeps the old code in
//  memory. When the app comes back into view (and every 5 minutes), check
//  the version the server is serving and reload if it changed, but never
//  while a form or dialog is open.
// ════════════════════════════════════════════════════════════
(() => {
    const mine = (document.querySelector('script[src*="app.js?v="]')?.getAttribute('src') || '').match(/v=([a-f0-9]+)/)?.[1];
    if (!mine) return;
    let pending = false, last = 0;
    const busy = () => !!document.querySelector('.sheet, .menu') || document.activeElement?.matches('input, textarea, select');
    const apply = () => { if (pending && !busy() && document.visibilityState === 'visible') location.reload(); };
    async function check() {
        if (pending || Date.now() - last < 30e3) return apply();
        last = Date.now();
        try {
            const html = await (await fetch('/', { cache: 'no-store', credentials: 'same-origin' })).text();
            const live = html.match(/app\.js\?v=([a-f0-9]+)/)?.[1];
            if (live && live !== mine) pending = true;
        } catch { /* offline: try again later */ }
        apply();
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('focus', check);
    window.addEventListener('popstate', apply);
    document.addEventListener('click', () => setTimeout(apply, 0), true);
    setInterval(check, 5 * 60e3);
})();
