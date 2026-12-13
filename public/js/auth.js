import { catTile, gTint, icon } from './constants.js';
import { $, esc, money } from './util.js';
import { S, api } from './state.js';
import { toast, withBusy } from './ui.js';
import { route } from './router.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Auth view
// ════════════════════════════════════════════════════════════
export function viewAuth(mode, invite = null) {
    document.title = `${mode === 'signup' ? tr('Create account') : tr('Log in')} · SplitCount`;
    const signup = mode === 'signup';
    const inviteHtml = invite ? `<div class="auth-invite"><span class="g-emoji" style="--tint:${gTint(invite.name)}">${esc(invite.emoji)}</span><div><span>${th("You've been invited to join")}</span><strong>${esc(invite.name)}</strong><span>${signup ? th('Create a free account to join the group.') : th('Log in to join the group.')}</span></div></div>` : '';
    const demoCur = LANG === 'fr' ? 'CAD' : 'USD';
    const pendingImport = !invite && sessionStorage.getItem('sc-import');
    $('#app').innerHTML = `
    <div class="auth">
        <section class="auth-hero">
            <a class="brand" href="/login"><span class="brand-mark"></span>SplitCount</a>
            <div class="auth-pitch">
                <h1>${th('Shared expenses,')}<br>${th('clearly accounted for.')}</h1>
                <p>${th('Track costs for trips, households and events. Every member sees the same figures in real time.')}</p>
                <ul class="auth-points">
                    <li><span class="dot">${icon('scale')}</span>${th('Split equally, by amount, percentage or shares')}</li>
                    <li><span class="dot">${icon('link')}</span>${th('Invite members with a secure link')}</li>
                    <li><span class="dot">${icon('check')}</span>${th('Settle balances in the fewest payments')}</li>
                </ul>
            </div>
            <div class="auth-receipt" aria-hidden="true">
                <div class="r-row">${catTile('lodging', 'r-ic')}<span class="r-t">${th('Cabin weekend')}<div class="r-sub">${th('Paid by {name}', { name: 'Maya' })}</div></span><span class="r-a">${money(64000, demoCur)}</span></div>
                <div class="r-row">${catTile('food', 'r-ic')}<span class="r-t">${th('Pizza night')}<div class="r-sub">${th('Paid by you')}</div></span><span class="r-a">${money(5820, demoCur)}</span></div>
                <div class="r-row">${catTile('fuel', 'r-ic')}<span class="r-t">${th('Gas')}<div class="r-sub">${th('Paid by {name}', { name: 'Leo' })}</div></span><span class="r-a">${money(7245, demoCur)}</span></div>
            </div>
        </section>
        <section class="auth-panel">
            <div class="auth-box fade-in">
                <a class="brand" href="/login"><span class="brand-mark"></span>SplitCount</a>
                ${inviteHtml}
                ${pendingImport ? `<div class="banner"><span class="b-ic">${icon('upload')}</span><div class="b-tx"><strong>${th('Your saved groups are ready to import')}</strong>${th('Log in or create an account to keep them.')}</div></div>` : ''}
                <h2>${signup ? th('Create your account') : th('Welcome back')}</h2>
                <p class="lede">${signup ? th('Free to use. Setup takes less than a minute.') : th('Log in to view your groups and balances.')}</p>
                <form id="authForm" novalidate>
                    <div class="form-error" id="authErr"></div>
                    ${signup ? `<div class="field"><label for="a-name">${th('Your name')}</label><input class="input" id="a-name" name="name" autocomplete="name" maxlength="40" placeholder="${th('How friends know you')}" required></div>` : ''}
                    <div class="field"><label for="a-email">${th('Email')}</label><input class="input" id="a-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="200" placeholder="${th('you@example.com')}" required></div>
                    <div class="field"><label for="a-pw">${th('Password')}</label>
                        <div class="pw-wrap"><input class="input" id="a-pw" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="${signup ? 8 : 1}" placeholder="${signup ? th('At least 8 characters') : th('Your password')}" required>
                        <button type="button" class="icon-btn sm" data-pw-toggle aria-label="${th('Show password')}">${icon('eye')}</button></div>
                    </div>
                    <button class="btn btn-primary btn-lg btn-block" type="submit">${signup ? th('Create account') : th('Log in')}</button>
                </form>
                <p class="auth-switch">${signup ? th('Already have an account?') : th('New to SplitCount?')} <button type="button" data-switch>${signup ? th('Log in') : th('Create an account')}</button></p>
                <p class="auth-lang"><button type="button" data-lang="${LANG === 'fr' ? 'en' : 'fr'}" lang="${LANG === 'fr' ? 'en' : 'fr'}">${icon('globe')}${LANG === 'fr' ? 'English' : 'Français'}</button></p>
            </div>
        </section>
    </div>`;
    const form = $('#authForm');
    $('[data-pw-toggle]').addEventListener('click', (e) => {
        const pw = $('#a-pw'); const show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        e.currentTarget.innerHTML = icon(show ? 'eyeOff' : 'eye');
        e.currentTarget.setAttribute('aria-label', show ? tr('Hide password') : tr('Show password'));
    });
    $('[data-lang]').addEventListener('click', (e) => setLangPref(e.currentTarget.dataset.lang));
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
        if (signup && !body.name.trim()) { err.textContent = tr('Enter your name'); return $('#a-name').focus(); }
        if (!body.email.trim()) { err.textContent = tr('Enter your email'); return $('#a-email').focus(); }
        if (signup && body.password.length < 8) { err.textContent = tr('Password must be at least 8 characters'); return $('#a-pw').focus(); }
        await withBusy(form.querySelector('[type=submit]'), async () => {
            try {
                const r = await api('POST', signup ? '/api/auth/signup' : '/api/auth/login', body);
                S.user = r.user;
                if (signup) toast(tr('Welcome to SplitCount, {name}.', { name: r.user.name.split(' ')[0] }), { ic: 'sparkles' });
                route();
            } catch (ex) { err.textContent = ex.message; }
        });
    });
    (signup ? $('#a-name') : $('#a-email')).focus();
}
