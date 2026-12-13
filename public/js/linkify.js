// ════════════════════════════════════════════════════════════
//  Clickable web addresses in text people type (notes, comments).
//  Only http(s):// and www. addresses become links; everything is HTML-escaped,
//  and links open in a new tab without giving that page access to this one.
// ════════════════════════════════════════════════════════════
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;

// Leave out punctuation that ends the sentence, and a closing bracket the address did not open.
function trimEnd(u) {
    for (;;) {
        const last = u.slice(-1);
        if (/[.,;:!?*]/.test(last)) { u = u.slice(0, -1); continue; }
        if (last === ')' && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) { u = u.slice(0, -1); continue; }
        if (last === ']' && (u.match(/\[/g) || []).length < (u.match(/\]/g) || []).length) { u = u.slice(0, -1); continue; }
        return u;
    }
}

export function linkify(text) {
    const s = String(text ?? '');
    let out = ''; let at = 0;
    for (const m of s.matchAll(URL_RE)) {
        const url = trimEnd(m[0]);
        if (/^www\.$/i.test(url) || /^https?:\/\/$/i.test(url)) continue;
        out += esc(s.slice(at, m.index));
        const href = /^www\./i.test(url) ? `https://${url}` : url;
        out += `<a class="ulink" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${esc(url)}</a>`;
        at = m.index + url.length;
    }
    return out + esc(s.slice(at));
}
