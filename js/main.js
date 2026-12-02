import { qs, qsa, fetchJSON, DATE_FORMATTER, escapeHtml } from './utils.js';
import { initTheme } from './theme.js';
import { normalizeCollection, renderCollections } from './collections.js';
import { renderBalance } from './balance.js';
import { renderExpenses } from './expenses.js';
import { renderEvents } from './events.js';
import { renderBanking } from './banking.js';
import { setupLookupForm, updateLookupData } from './lookup.js';
import { TOTAL_CHILDREN } from './config.js';
import { registerServiceWorker, renderOfflineBanner } from './offline.js';

// Minimalny odstęp między odświeżeniami w tle — rodzic wracający do aplikacji/karty
// (ekran główny, przełączenie apek, powrót z bfcache przeglądarki) dostaje świeże dane,
// ale szybkie przełączanie się między aplikacjami nie odpytuje serwera za każdym razem.
const REFRESH_THROTTLE_MS = 30_000;
let lookupWired = false;
let lastLoadAt = 0;

function renderError(err) {
    qs('#balance-summary').textContent = 'Błąd ładowania danych.';
    const message = navigator.onLine
        ? String(err.message || err)
        : 'Brak internetu, a dane nie zostały jeszcze zapisane na tym urządzeniu. Otwórz stronę raz z internetem.';
    qsa('.hint-error').forEach((el) => el.remove());
    qsa('.card').forEach((card) =>
        card.insertAdjacentHTML('beforeend', `<p class="hint hint-error">${escapeHtml(message)}</p>`)
    );
}

async function fetchAndRender() {
    const files = ['collections.json', 'incomes.json', 'expenses.json', 'banking.json', 'events.json'];
    const responses = await Promise.all(files.map(fetchJSON));
    const [collectionsWrap, incomesWrap, expensesWrap, banking, eventsWrap] = responses.map((r) => r.data);
    renderOfflineBanner(responses.map((r) => r.cachedAt));

    qs('#site-title').textContent = '🦆 KACZUSZKI 🦆';
    qs('#current-date').textContent = DATE_FORMATTER.format(new Date());

    const collections = (collectionsWrap?.collections || [])
        .map((col) => normalizeCollection(col, TOTAL_CHILDREN));
    const openCols = collections.filter((c) => (c.status || 'open') === 'open');
    const closedCols = collections.filter((c) => (c.status || 'open') !== 'open');

    const fromCollections = collections.reduce((sum, c) => sum + c.collected, 0);
    const otherIncome = (incomesWrap?.incomes || []).reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const expenses = (expensesWrap?.expenses || []).reduce((sum, e) => sum + Number(e.amount || 0), 0);

    renderBalance(fromCollections, otherIncome, expenses);
    renderCollections(openCols, closedCols);
    renderExpenses(expensesWrap);
    renderEvents(eventsWrap, new Date());
    renderBanking(banking);
    if (lookupWired) {
        updateLookupData(openCols, TOTAL_CHILDREN);
    } else {
        lookupWired = true;
        setupLookupForm(openCols, TOTAL_CHILDREN);
    }
}

async function init() {
    lastLoadAt = Date.now();
    try {
        await fetchAndRender();
    } catch (err) {
        console.error(err);
        renderError(err);
    }
}

// Odświeżenie w tle: po cichu — awaria (np. chwilowy brak sieci w trakcie
// przełączania aplikacji) nie może nadpisać już poprawnie działającej strony błędem.
async function refreshIfStale() {
    if (Date.now() - lastLoadAt < REFRESH_THROTTLE_MS) return;
    lastLoadAt = Date.now();
    try {
        await fetchAndRender();
    } catch (err) {
        console.warn('Odświeżenie danych w tle nie powiodło się:', err);
    }
}

function watchForReturnToForeground() {
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') refreshIfStale();
    });
    // bfcache (głównie Safari/iOS): karta wraca z zamrożenia bez ponownego
    // uruchomienia skryptów — visibilitychange samo w sobie tego nie łapie.
    window.addEventListener('pageshow', (ev) => {
        if (ev.persisted) refreshIfStale();
    });
}

initTheme();
registerServiceWorker();
document.addEventListener('DOMContentLoaded', async () => {
    await init();
    watchForReturnToForeground();
});
