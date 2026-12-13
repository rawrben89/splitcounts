import { catOf, catTile, icon, taxLabel, tipLabel, pctStr } from './constants.js';
import { $, ago, av, esc, fullDate, linkify, majorStr, money } from './util.js';
import { S, api } from './state.js';
import { confirmDialog, openSheet, toast, toastError } from './ui.js';
import { compressImage, openReceiptViewer, receiptUrl, uploadReceipt } from './receipts.js';
import { memberMap, nameOf, paidPhrase } from './calc.js';
import { rerender, setData } from './group.js';
import { isLocalId, queueDelete, undoQueuedDelete } from './sync.js';
import { openExpenseEditor } from './editor.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Expense detail
// ════════════════════════════════════════════════════════════
export function openExpenseDetail(id) {
    const d = S.data; const e = d.expenses.find((x) => x.id === id);
    if (!e) return toast(tr('That entry no longer exists'));
    const cur = d.group.currency; const mm = memberMap();
    const catKey = e.kind === 'transfer' ? 'transfer' : e.category; const cat = catOf(catKey);
    const isT = e.kind === 'transfer';
    const title = isT ? paidPhrase(e.payerId, e.shares[0]?.m) : e.title;
    const modeLabel = { equal: tr('Split equally'), amount: tr('Split by exact amounts'), percent: tr('Split by percentage'), shares: tr('Split by shares') }[e.splitMode];
    openSheet({
        title: isT ? tr('Payment') : e.kind === 'income' ? tr('Income') : tr('Expense'), cls: 'wide xd-sheet',
        body: `<div class="xd-grid"><div class="xd-col">
        <div class="xd-top">
            ${catTile(catKey)}
            <h3>${esc(title)}</h3>
            <div class="amt num">${money(e.amount, cur)}</div>
            ${e.origCurrency !== cur ? `<div class="sub num">${money(e.origAmount, e.origCurrency)} · 1 ${e.origCurrency} = ${(+e.rate).toLocaleString(LOCALE, { maximumFractionDigits: 6 })} ${cur}</div>` : ''}
            <div class="sub">${esc(fullDate(e.date))}</div>
        </div>
        ${e.notes ? `<div class="xd-notes">${linkify(e.notes)}</div>` : ''}
        ${e.receipt ? `<button type="button" class="xd-receipt" data-receipt aria-label="${th('View receipt')}"><img src="${esc(receiptUrl(e))}" alt="${th('Receipt for {title}', { title: e.title })}" loading="lazy"><span class="xd-receipt-tag">${icon('receipt')}${th('Receipt')}</span></button>`
            : e.pending ? '' : `<button type="button" class="rc-add rc-add-inline" data-attach>${icon('camera')}<span><strong>${th('Attach a receipt')}</strong><small>${th('Take a photo or choose one from your library')}</small></span></button><input type="file" id="xd-file" accept="image/*" class="visually-hidden" tabindex="-1" aria-hidden="true">`}
        ${isT ? `<dl class="kv"><dt>${th('From')}</dt><dd>${esc(nameOf(e.payerId))}</dd><dt>${th('To')}</dt><dd>${esc(nameOf(e.shares[0]?.m))}</dd>${e.title !== 'Payment' ? `<dt>${th('Note')}</dt><dd>${esc(e.title)}</dd>` : ''}</dl></div><div class="xd-col">` : `
        ${e.subtotal != null ? `<dl class="kv"><dt>${th('Subtotal')}</dt><dd class="num">${money(e.subtotal, e.origCurrency)}</dd>${e.tax ? `<dt>${esc(taxLabel(e.tax))}</dt><dd class="num">${money(e.tax.amount, e.origCurrency)}</dd>` : ''}${e.tip ? `<dt>${esc(tipLabel(e.tip))}</dt><dd class="num">${money(e.tip.amount, e.origCurrency)}</dd>` : ''}<dt><strong>${th('Total')}</strong></dt><dd class="num"><strong>${money(e.origAmount, e.origCurrency)}</strong></dd></dl>` : ''}
        <dl class="kv"><dt>${e.kind === 'income' ? th('Received by') : th('Paid by')}</dt><dd>${esc(nameOf(e.payerId))}</dd><dt>${th('Category')}</dt><dd><span class="kv-cat" style="--tint:${cat.t}">${icon(cat.i)}${esc(cat.l)}</span></dd><dt>${th('Split')}</dt><dd>${esc(modeLabel)}</dd></dl>
        </div><div class="xd-col">
        <div class="eyebrow" style="margin:4px 0 6px">${e.kind === 'income' ? th('Who gets what') : th('Who owes what')}</div>
        <div class="xd-shares">${e.shares.map((s) => {
            const inp = e.splitInput.find((x) => x.m === s.m);
            const extra = e.splitMode === 'percent' ? ` · ${pctStr((+inp?.v || 0) / 100)}` : e.splitMode === 'shares' ? ` · ${thn(+inp?.v || 0, '{n} share', '{n} shares', { n: (+inp?.v || 0).toLocaleString(LOCALE) })}` : '';
            const isPayer = s.m === e.payerId;
            return `<div class="m-row">${av(mm[s.m], 32)}<span class="nm">${esc(nameOf(s.m))}<small>${isPayer ? `${e.kind === 'income' ? th('Received the payment') : th('Paid')} · ${th('Share')}` : th('Share')}${extra}</small></span><span class="bv num">${money(s.c, cur)}</span></div>`;
        }).join('')}</div>`}
        <div class="xd-meta">${th('Added by {name}', { name: e.createdBy || tr('someone') })} · ${esc(ago(e.createdAt))}${e.updatedAt > e.createdAt + 1000 ? `<br>${th('Last edited by {name}', { name: e.updatedBy || tr('someone') })} · ${esc(ago(e.updatedAt))}` : ''}</div>
        ${e.pending ? `<div class="xd-pending">${icon('cloud')}<span><strong>${th('Waiting to sync')}</strong>${th('This change is saved on this device and will be sent when you are back online. Comments and receipt photos can be added after that.')}</span></div>` : `
        <section class="xd-comments">
            <div class="xd-cm-head">${icon('chat')}<h4>${th('Comments')}</h4><span class="count" id="cmCount">${e.comments || ''}</span></div>
            <div id="cmList" class="cm-list">${e.comments ? '<div class="cm-loading"><span class="spin"></span></div>' : `<p class="cm-empty">${th('No comments yet. Ask a question or add a detail for the group.')}</p>`}</div>
            <form id="cmForm" class="cm-form"><textarea id="cmText" rows="1" maxlength="1000" placeholder="${th('Write a comment…')}" aria-label="${th('Write a comment')}"></textarea><button type="submit" class="icon-btn cm-send" aria-label="${th('Send comment')}">${icon('send')}</button></form>
        </section>`}</div></div>`,
        foot: `<button type="button" class="btn btn-danger-ghost" data-del>${icon('trash')}${th('Delete')}</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-edit>${icon('edit')}${th('Edit')}</button>`,
        onMount(el, close) {
            $('[data-edit]', el).addEventListener('click', () => { close(); openExpenseEditor(e.id); });
            const rv = $('[data-receipt]', el);
            if (rv) rv.addEventListener('click', () => openReceiptViewer(receiptUrl(e), e.title || tr('Receipt')));
            const at = $('[data-attach]', el); const fi = $('#xd-file', el);
            if (at) {
                at.addEventListener('click', () => { fi.value = ''; fi.click(); });
                fi.addEventListener('change', async () => {
                    const f = fi.files[0]; if (!f) return;
                    at.classList.add('loading'); at.disabled = true;
                    try { setData(await uploadReceipt(e.id, await compressImage(f))); close(); toast(tr('Receipt attached'), { ic: 'receipt' }); openExpenseDetail(e.id); }
                    catch (ex) { toastError(ex); at.classList.remove('loading'); at.disabled = false; }
                });
            }
            $('[data-del]', el).addEventListener('click', async () => { if (!await confirmDeleteExpense(e)) return; close(); await deleteExpense(e, { confirmed: true }); });
            if (!e.pending) bindComments(el, e);
        },
    });
}

export function bindComments(el, e) {
    const base = `/api/groups/${encodeURIComponent(S.groupId)}/expenses/${encodeURIComponent(e.id)}/comments`;
    const listEl = $('#cmList', el); const form = $('#cmForm', el); const ta = $('#cmText', el);
    const mm = memberMap();
    const render = (comments) => {
        $('#cmCount', el).textContent = comments.length || '';
        listEl.innerHTML = comments.length ? comments.map((c) => `<div class="cm ${c.mine ? 'mine' : ''}">${av(mm[c.memberId] || { name: c.author, color: 0 }, 30)}
            <div class="cm-bubble"><div class="cm-top"><strong>${esc(c.mine ? tr('You') : c.author)}</strong><span title="${esc(new Date(c.at).toLocaleString(LOCALE))}">${esc(ago(c.at))}</span>${c.mine || S.data.group.isOwner ? `<button type="button" class="cm-del" data-cdel="${esc(c.id)}" aria-label="${th('Delete comment')}">${icon('x')}</button>` : ''}</div>
            <div class="cm-body">${linkify(c.body)}</div></div></div>`).join('')
            : `<p class="cm-empty">${th('No comments yet. Ask a question or add a detail for the group.')}</p>`;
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
        if (!await confirmDialog({ title: tr('Delete this comment?'), confirm: tr('Delete'), danger: true, ic: 'trash' })) return;
        try { render((await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}/comments/${encodeURIComponent(b.dataset.cdel)}`)).comments); }
        catch (ex) { toastError(ex); }
    });
}

// Ask first; the sheet the button is in stays open until the answer is yes.
export function confirmDeleteExpense(e) {
    return confirmDialog({ title: e.kind === 'transfer' ? tr('Delete this payment?') : tr('Delete “{title}”?', { title: e.title }), message: tr('Balances will be recalculated for everyone in the group.'), confirm: tr('Delete'), danger: true, ic: 'trash' });
}
export async function deleteExpense(e, { confirmed = false } = {}) {
    if (!confirmed && !await confirmDeleteExpense(e)) return;
    const gid = S.groupId;
    const done = e.kind === 'transfer' ? tr('Payment deleted') : tr('Deleted “{title}”', { title: e.title });
    // Not on the server yet, or no connection: change what is waiting to sync.
    const offline = () => {
        const removed = queueDelete(gid, e.id, e.updatedAt);
        rerender();
        toast(isLocalId(e.id) ? done : `${done}. ${tr('It will sync when you are back online.')}`, { ic: isLocalId(e.id) ? 'check' : 'cloud', action: tr('Undo'), onAction: () => { undoQueuedDelete(gid, e.id, removed); if (S.groupId === gid) rerender(); } });
    };
    if (e.pending) return offline();
    try {
        setData(await api('DELETE', `/api/groups/${encodeURIComponent(gid)}/expenses/${encodeURIComponent(e.id)}`));
        toast(done, {
            action: tr('Undo'),
            onAction: async () => {
                try { setData(await api('POST', `/api/groups/${encodeURIComponent(gid)}/expenses`, { ...bodyOf(e), receipt: e.receipt || undefined })); toast(tr('Restored')); }
                catch (ex) { toastError(ex); }
            },
        });
    } catch (ex) {
        if (ex.status === 0) return offline();
        toastError(ex);
    }
}
// The request body that recreates an entry (used by Undo).
export function bodyOf(e) {
    return {
        kind: e.kind, title: e.title, amount: majorStr(e.subtotal ?? e.origAmount, e.origCurrency), currency: e.origCurrency, rate: e.rate,
        tip: e.tip ? (e.tip.kind === 'fixed' ? { kind: 'fixed', value: majorStr(e.tip.amount, e.origCurrency) } : { kind: 'pct', value: e.tip.value, afterTax: e.tip.afterTax }) : undefined,
        tax: e.tax ? { region: e.tax.region, rate: e.tax.region === 'custom' ? Math.round(e.tax.rate * 100000) / 1000 : undefined } : undefined,
        payerId: e.payerId, date: e.date, category: e.category, notes: e.notes, splitMode: e.splitMode,
        splits: e.splitInput.map((s) => ({ memberId: s.m, value: s.v })),
    };
}
