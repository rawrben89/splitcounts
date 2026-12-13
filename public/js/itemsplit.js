import { icon } from './constants.js';
import { $, $$, allocate, av, digits, esc, money, parseAmount } from './util.js';
import { openSheet, toast } from './ui.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Split by item: list what was on the bill and who had each item.
//  The result is per-person weights; the editor turns them into exact amounts.
// ════════════════════════════════════════════════════════════
export function openItemizer(ed, d, onApply) {
    const cur = ed.currency; const dg = digits(cur);
    const members = d.members;
    let items = ed.items.length ? ed.items.map((it) => ({ ...it, who: [...(it.who || [])] })) : [{ name: '', price: '', who: [] }];
    openSheet({
        title: tr('Split by item'), cls: 'wide it-sheet',
        body: `<p class="it-lede">${th('Tap who had each item. Items shared by several people are split equally between them. Tax and tip are then shared in proportion.')}</p>
            <div id="itList" class="it-list"></div>
            <button type="button" class="it-add" id="itAdd">${icon('plus')}${th('Add an item')}</button>`,
        foot: `<div class="it-sum" id="itSum"></div><span class="spacer"></span><button type="button" class="btn btn-secondary hide-sm" data-close>${th('Cancel')}</button><button type="button" class="btn btn-primary" id="itApply">${icon('check')}${th('Apply split')}</button>`,
        onMount(el, close) {
            const listEl = $('#itList', el);
            const price = (it) => Math.round((parseAmount(it.price) || 0) * 10 ** dg);
            const draw = () => {
                listEl.innerHTML = items.map((it, i) => `<div class="it-row" data-i="${i}">
                    <div class="it-top"><input class="input it-name" data-f="name" value="${esc(it.name)}" placeholder="${th('Item {n}', { n: i + 1 })}" maxlength="40" aria-label="${th('Item name')}">
                        <span class="it-price-wrap"><input class="input it-price num" data-f="price" inputmode="decimal" value="${esc(it.price === '' ? '' : (+it.price).toFixed(dg))}" placeholder="0.00" aria-label="${th('Price')}"></span>
                        <button type="button" class="icon-btn sm" data-rm="${i}" aria-label="${th('Remove item')}">${icon('x')}</button></div>
                    <div class="it-who">${members.map((m) => `<button type="button" class="it-chip" data-who="${esc(m.id)}" aria-pressed="${it.who.includes(m.id)}">${av(m, 22)}<span>${esc(m.isMe ? tr('You') : m.name.split(' ')[0])}</span></button>`).join('')}
                        <button type="button" class="it-chip it-all" data-all="${i}">${th('Everyone')}</button></div>
                </div>`).join('');
                sum();
            };
            const sum = () => {
                const tot = items.reduce((a, it) => a + price(it), 0);
                const missing = items.filter((it) => price(it) > 0 && !it.who.length).length;
                $('#itSum', el).innerHTML = `<strong class="num">${money(tot, cur)}</strong><small>${thn(items.length, '{n} item', '{n} items')}${missing ? ` · <span class="bad">${thn(missing, '{n} without anyone|one', '{n} without anyone')}</span>` : ''}</small>`;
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
                if (!priced.length) return toast(tr('Add at least one item with a price'), { error: true });
                const lonely = priced.find((it) => !it.who.length);
                if (lonely) return toast(lonely.name ? tr('Choose who had “{name}”', { name: lonely.name }) : tr('Choose who had each item'), { error: true });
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
