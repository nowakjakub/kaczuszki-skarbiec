import { qs, PLN, escapeHtml } from './utils.js';

// Dane czytane przez handler submitu — aktualizowane przy odświeżeniu w tle (updateLookupData),
// bez zrywania listenera ani (gdy liczba dzieci się nie zmieniła) bez resetowania wyboru rodzica.
let state = { openCols: [], totalChildren: 0 };

export function updateLookupData(openCols, totalChildren) {
    const rebuildSelect = state.totalChildren !== totalChildren;
    state = { openCols, totalChildren };
    if (!rebuildSelect) return;
    qs('#child-number').innerHTML = Array.from({ length: totalChildren }, (_, i) => {
        const value = i + 1;
        return `<option value="${value}">${value}</option>`;
    }).join('');
}

export function setupLookupForm(openCols, totalChildren) {
    updateLookupData(openCols, totalChildren);
    const form = qs('#lookup-form');
    const result = qs('#lookup-result');

    form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const { openCols, totalChildren } = state;
        const n = Number(new FormData(form).get('child-number'));

        if (!Number.isInteger(n) || n < 1 || n > totalChildren) {
            result.innerHTML = `<p class="badge due">Wybierz numer od 1 do ${totalChildren}.</p>`;
            return;
        }

        const rows = openCols.map((c) => {
            const paid = c.paid.includes(n);
            const isAbsent = (c.absent || []).includes(n);
            const due = (c.halfPrice || []).includes(n) ? c.amount * 0.5 : c.amount;
            return `<li>${escapeHtml(c.name)} — ${paid
                ? '<span class="badge ok">✅ Hurra! Opłacono</span>'
                : isAbsent
                    ? '<span class="badge">🏠 Nieobecność zgłoszona</span>'
                    : `<span class="badge due">⏰ Czas zapłacić: ${PLN(due)}</span>`
            }</li>`;
        });

        const totalDue = openCols.reduce((sum, c) => {
            if (c.paid.includes(n)) return sum;
            if ((c.absent || []).includes(n)) return sum;
            return sum + ((c.halfPrice || []).includes(n) ? c.amount * 0.5 : c.amount);
        }, 0);
        result.innerHTML = `
            <p><strong>🎯 Status płatności dla numerka ${n}:</strong></p>
            <ul class="list">${rows.join('')}</ul>
            <p class="sum">${totalDue
                ? `💰 Do zapłaty zostało: ${PLN(totalDue)}`
                : '<span class="badge ok">🎉 Wszystko opłacone! Świetna robota!</span>'
            }</p>
        `;
    });
}
