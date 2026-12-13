import { icon } from './constants.js';
import { $, $$, av, esc } from './util.js';
import { S, api } from './state.js';
import { stopLive } from './group.js';
import { openSheet, toast, withBusy } from './ui.js';
import { getThemePref, navigate, route, setTheme } from './router.js';
import { LANG, LOCALE, langPref, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Account settings
// ════════════════════════════════════════════════════════════
export function openAccount() {
    openSheet({
        title: tr('Account'), cls: 'wide gs-sheet acc-sheet',
        body: `
        <div class="acc-hero">${av({ name: S.user.name, color: 0 }, 64)}<div><h3>${esc(S.user.name)}</h3><p>${esc(S.user.email)}</p>${S.user.isAdmin ? `<span class="badge primary">${th('Administrator')}</span>` : ''}</div></div>
        <form id="accForm">
            <div class="form-error" id="accErr"></div>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('user')}</span><h3>${th('Profile')}</h3></div>
                <div class="field"><label for="acc-name">${th('Name')}</label><input class="input" id="acc-name" maxlength="40" value="${esc(S.user.name)}"></div>
                <div class="field" style="margin-bottom:0"><label>${th('Email')}</label><input class="input" value="${esc(S.user.email)}" disabled><span class="hint">${th('Your email is used to log in and cannot be changed here.')}</span></div>
            </section>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('lock')}</span><h3>${th('Change password')}</h3></div>
                <div class="field"><label for="acc-cur">${th('Current password')}</label><input class="input" id="acc-cur" type="password" autocomplete="current-password"></div>
                <div class="field" style="margin-bottom:0"><label for="acc-new">${th('New password')}</label><input class="input" id="acc-new" type="password" autocomplete="new-password" placeholder="${th('At least 8 characters')}"><span class="hint">${th('Other devices are signed out when you change it.')}</span></div>
            </section>
        </form>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('eye')}</span><h3>${th('Appearance')}</h3></div>
            <div class="segmented acc-theme" role="group" aria-label="${th('Theme')}">${['system', 'light', 'dark'].map((t) => `<button type="button" data-theme-set="${t}" aria-pressed="${getThemePref() === t}">${th(t[0].toUpperCase() + t.slice(1))}</button>`).join('')}</div>
        </section>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('globe')}</span><h3>${th('Language')}</h3></div>
            <div class="segmented acc-lang" role="group" aria-label="${th('Language')}">${[['auto', th('Automatic')], ['en', 'English'], ['fr', 'Français']].map(([v, l]) => `<button type="button" data-lang-set="${v}" aria-pressed="${langPref() === v}"${v === 'auto' ? '' : ` lang="${v}"`}>${l}</button>`).join('')}</div>
            <p class="muted" style="font-size:12.5px;margin:8px 0 0">${th('Automatic follows the language of your browser.')}</p>
        </section>
        <section class="gs-card gs-danger">
            <button type="button" class="gs-row" data-acc-logout style="border:0;margin:0;padding-top:2px;padding-bottom:2px"><span class="gs-row-ic red">${icon('logout')}</span><span><strong>${th('Log out')}</strong><small>${th('Sign out of SplitCount on this device')}</small></span>${icon('right')}</button>
        </section>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Cancel')}</button><button type="submit" form="accForm" class="btn btn-primary">${th('Save')}</button>`,
        onMount(el, close) {
            $('.acc-theme', el).addEventListener('click', (e) => { const t = e.target.closest('[data-theme-set]'); if (!t) return; setTheme(t.dataset.themeSet); $$('[data-theme-set]', el).forEach((b) => b.setAttribute('aria-pressed', b === t)); });
            $('.acc-lang', el).addEventListener('click', (e) => { const b = e.target.closest('[data-lang-set]'); if (b && b.dataset.langSet !== langPref()) setLangPref(b.dataset.langSet); });
            $('[data-acc-logout]', el).addEventListener('click', async () => {
                close();
                await api('POST', '/api/auth/logout').catch(() => {});
                if (window.caches) caches.delete('sc-data-v1').catch(() => {});
                S.user = null; S.groups = null; S.data = null; S.server = null; S.groupId = null; stopLive();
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
                        toast(body.newPassword ? tr('Password changed. Other devices were signed out.') : tr('Account updated'));
                        close(); route();
                    } catch (ex) { err.textContent = ex.message; }
                });
            });
        },
    });
}
