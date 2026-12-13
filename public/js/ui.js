import { icon } from './constants.js';
import { $, $$, esc } from './util.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Toasts
// ════════════════════════════════════════════════════════════
export function toast(msg, { error = false, action, onAction, ms = 3600, ic } = {}) {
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
export const toastError = (e) => toast(e.message || String(e), { error: true });

// ════════════════════════════════════════════════════════════
//  Sheets / dialogs
// ════════════════════════════════════════════════════════════
export const sheets = [];
export function openSheet({ title = '', body = '', foot = '', cls = '', onMount, onClose, dismissable = true, raw = false }) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-grip"></div>
        ${raw ? body : `
        <div class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="${esc(tr('Close'))}">${icon('x')}</button></div>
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
export function closeSheet(entry) {
    const i = sheets.indexOf(entry);
    if (i < 0) return;
    sheets.splice(i, 1);
    entry.scrim.classList.add('closing');
    setTimeout(() => entry.scrim.remove(), 190);
    if (!sheets.length) document.body.style.overflow = '';
    if (entry.onClose) entry.onClose();
    if (entry.lastFocus && document.contains(entry.lastFocus)) entry.lastFocus.focus({ preventScroll: true });
}
export function closeAllSheets() { while (sheets.length) closeSheet(sheets[sheets.length - 1]); }

export function confirmDialog({ title, message = '', confirm = tr('Confirm'), danger = false, ic = 'alert' }) {
    return new Promise((resolve) => {
        let result = false;
        openSheet({
            cls: 'small dialog', raw: true, title,
            body: `<div class="dialog-body"><div class="d-ic ${danger ? 'danger' : ''}">${icon(ic)}</div><h2>${esc(title)}</h2>${message ? `<p>${esc(message)}</p>` : ''}</div>
                   <div class="dialog-foot"><button type="button" class="btn btn-secondary btn-lg" data-close>${esc(tr('Cancel'))}</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-lg" data-ok>${esc(confirm)}</button></div>`,
            onMount(el, close) {
                const ok = $('[data-ok]', el);
                ok.addEventListener('click', () => { result = true; close(); });
                setTimeout(() => ok.focus(), 50);
            },
            onClose: () => resolve(result),
        });
    });
}

export function promptDialog({ title, label, value = '', confirm = tr('Save'), max = 40, placeholder = '' }) {
    return new Promise((resolve) => {
        let result = null;
        openSheet({
            cls: 'small', title,
            body: `<form id="pf"><div class="field"><label for="pf-in">${esc(label)}</label><input id="pf-in" class="input" maxlength="${max}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" autofocus></div></form>`,
            foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${esc(tr('Cancel'))}</button><button type="submit" form="pf" class="btn btn-primary">${esc(confirm)}</button>`,
            onMount(el, close) {
                const inp = $('#pf-in', el);
                setTimeout(() => { inp.focus(); inp.select(); }, 60);
                $('#pf', el).addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value.trim(); if (!v) return inp.focus(); result = v; close(); });
            },
            onClose: () => resolve(result),
        });
    });
}

export async function withBusy(btn, fn) {
    if (btn && btn.disabled) return;
    const html = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spinner"></span>${html.includes('<svg') ? '' : `<span>${btn.textContent.trim()}</span>`}`; }
    try { return await fn(); }
    finally { if (btn && document.contains(btn)) { btn.disabled = false; btn.innerHTML = html; } }
}
