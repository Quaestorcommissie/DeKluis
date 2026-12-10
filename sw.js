// De Kluis – minimale service worker zodat de site als app te installeren is.
// Bewaart bewust niets: je ziet altijd de nieuwste versie en de actuele gegevens.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
