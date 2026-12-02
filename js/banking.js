import { qs, escapeHtml, escapeAttr } from './utils.js';

let wired = false;

export function renderBanking(banking) {
    const titleTemplate = banking?.transfer_title_template || '';
    const bankingBox = qs('#banking-data');
    bankingBox.innerHTML = `
        <p><strong>Numer konta:</strong> <span class="copy" data-copy="${escapeAttr(banking?.account_number || '')}">${escapeHtml(banking?.account_number || '')}</span></p>
        <p><strong>BLIK:</strong> <span class="copy" data-copy="${escapeAttr(banking?.blik || '')}">${escapeHtml(banking?.blik || '')}</span></p>
        <p><strong>Revolut:</strong> <span class="copy" data-copy="${escapeAttr(banking?.revolut || '')}">${escapeHtml(banking?.revolut || '')}</span></p>
        <p><strong>Tytuł przelewu (przykład dla nr 8):</strong> <span class="copy" data-copy="${escapeAttr(titleTemplate.replace('{nr}', '8'))}">${escapeHtml(titleTemplate.replace('{nr}', '8'))}</span></p>
    `;

    // Nasłuch na stałym kontenerze (nie na podmienianych dzieciach) — podpinamy raz,
    // żeby kolejne odświeżenia danych w tle nie stackowały tego samego listenera.
    if (wired) return;
    wired = true;
    bankingBox.addEventListener('click', (e) => {
        const el = e.target.closest('.copy');
        if (!el) return;
        const text = el.getAttribute('data-copy') || el.textContent || '';
        navigator.clipboard?.writeText(text).then(() => {
            el.style.opacity = 0.7;
            setTimeout(() => { el.style.opacity = 1; }, 400);
        });
    });
}
