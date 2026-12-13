import { icon } from './constants.js';
import { $, esc } from './util.js';
import { ApiError, S, api, groupReply } from './state.js';
import { sinceFor } from './sync.js';
import { openSheet } from './ui.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ── Receipt photos: shrink on the device (max 1600 px, JPEG), which also drops location metadata.
export async function compressImage(file, { max = 1600, quality = 0.82, gray = false } = {}) {
    if (!file || !/^image\//.test(file.type || 'image/')) throw new Error(tr('Please choose a photo'));
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch {
        src = await new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file); const img = new Image();
            img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(tr('This photo format is not supported. Please use JPEG or PNG.'))); };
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
    if (!blob) throw new Error(tr('The photo could not be processed'));
    return blob;
}
export async function uploadReceipt(expenseId, blob) {
    let res;
    try {
        const path = `/api/groups/${encodeURIComponent(S.groupId)}/expenses/${encodeURIComponent(expenseId)}/receipt`;
        res = await fetch(path + sinceFor(path), {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'image/jpeg', 'X-SplitCount': '1', 'X-Lang': LANG }, body: blob,
        });
    } catch { throw new ApiError(0, tr('The photo could not be uploaded. Check your connection and try again.')); }
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new ApiError(res.status, data.error || tr('The photo could not be uploaded'));
    return groupReply(data);
}
export async function scanReceipt(file) {
    const blob = await compressImage(file, { max: 2000, quality: 0.9, gray: true });
    let res;
    try { res = await fetch('/api/scan-receipt', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'image/jpeg', 'X-SplitCount': '1', 'X-Lang': LANG }, body: blob }); }
    catch { throw new ApiError(0, tr('The receipt could not be read. Check your connection and try again.')); }
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new ApiError(res.status, data.error || tr('The receipt could not be read'));
    return data;
}
export const receiptUrl = (e) => `/api/groups/${encodeURIComponent(S.groupId)}/receipts/${encodeURIComponent(e.receipt)}`;
export function openReceiptViewer(src, title = tr('Receipt')) {
    openSheet({
        title, cls: 'receipt-viewer',
        body: `<div class="rv-wrap"><img src="${esc(src)}" alt="${esc(title)}"></div>`,
        foot: `<a class="btn btn-secondary" href="${esc(src)}" target="_blank" rel="noopener">${icon('external')}${esc(tr('Open full size'))}</a><span class="spacer"></span><button type="button" class="btn btn-primary" data-close>${esc(tr('Close'))}</button>`,
    });
}
