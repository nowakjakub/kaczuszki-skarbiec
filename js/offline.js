import { qs } from './utils.js';

const CACHED_AT_FORMAT = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeStyle: 'short' });

export function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker:', err));
    });
}

let reloadOnReconnectArmed = false;

// cachedDates: nagłówki x-cached-at odpowiedzi z danymi; puste = dane prosto z sieci.
// Wołane przy każdym odświeżeniu (nie tylko raz), więc chowa baner z powrotem, gdy dane znów są świeże.
export function renderOfflineBanner(cachedDates) {
    const banner = qs('#offline-banner');
    const oldest = cachedDates.filter(Boolean).sort()[0];
    if (!oldest) {
        banner.hidden = true;
        return;
    }
    banner.textContent = `📴 Tryb offline — pokazujemy dane zapisane ${CACHED_AT_FORMAT.format(new Date(oldest))}. Saldo i wpłaty mogą być nieaktualne.`;
    banner.hidden = false;
    if (!reloadOnReconnectArmed) {
        reloadOnReconnectArmed = true;
        window.addEventListener('online', () => window.location.reload(), { once: true });
    }
}
