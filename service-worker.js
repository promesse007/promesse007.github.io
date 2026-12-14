/* Cache léger du cœur de l'application. Les photos et vidéos restent en ligne. */
'use strict';

var CACHE_NAME = 'album-josiane-armand-v19';
var APP_FILES = [
  './',
  './index.html',
  './style.css?v=premium-blanc-or-20261214-1',
  './polices.css',
  /* polices auto-hébergées : le sous-ensemble latin suffit au français,
     le latin-ext se télécharge à la demande si un glyphe en a besoin */
  './polices/inter-300-latin.woff2',
  './polices/inter-400-latin.woff2',
  './polices/inter-600-latin.woff2',
  './polices/inter-700-latin.woff2',
  './polices/playfair-display-400-latin.woff2',
  './polices/playfair-display-700-latin.woff2',
  './polices/playfair-display-400-italique-latin.woff2',
  './galerie.js',
  './site-content.js',
  './intelligence.js',
  './visages.js',
  './visages-cadre.html',
  './jaimes.js',
  './souvenirs.js',
  './tailles-images.js',
  './mode-sombre.js',
  './script.js',
  './manifest.webmanifest',
  './icons/app-192.png',
  './icons/app-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function (cache) {
    return cache.addAll(APP_FILES);
  }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (key) {
      if (key.indexOf('album-josiane-armand-') === 0 && key !== CACHE_NAME) {
        return caches.delete(key);
      }
    }));
  }).then(function () {
    return self.clients.claim();
  }));
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  /* Évite de remplir le stockage du téléphone avec les photos, musiques et vidéos. */
  if (/\.(?:jpe?g|webp|png|gif|mp4|webm|mp3|ogg)$/i.test(url.pathname) && url.pathname.indexOf('/icons/') === -1) return;

  var indexURL = new URL('./index.html', self.registration.scope).href;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(function (response) {
      if (response && response.ok) {
        return caches.open(CACHE_NAME).then(function (cache) {
          return Promise.all([
            cache.put(request, response.clone()),
            cache.put(indexURL, response.clone())
          ]).then(function () { return response; });
        });
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (saved) {
        return saved || caches.match(indexURL);
      });
    }));
    return;
  }

  event.respondWith(fetch(request).then(function (response) {
    if (!response || !response.ok) return response;
    return caches.open(CACHE_NAME).then(function (cache) {
      return cache.put(request, response.clone()).then(function () { return response; });
    });
  }).catch(function () {
    return caches.match(request);
  }));
});

/* ---------- Notifications (Web Push) ----------
   Le serveur envoie un petit message JSON ; on l'affiche en
   notification système. Un clic ouvre l'album à la bonne section. */
function urlVersOuvrir(donnees) {
  var url = (donnees && donnees.url) || '';
  if (!url) return './index.html';
  if (url.charAt(0) === '#') return './index.html' + url;
  return url;
}

self.addEventListener('push', function (event) {
  var titre = 'Nouveauté dans l\u2019album';
  var message = '';
  var url = './index.html';

  if (event.data) {
    try {
      var donnees = event.data.json();
      if (donnees.titre) titre = String(donnees.titre);
      if (donnees.message) message = String(donnees.message);
      url = urlVersOuvrir(donnees);
    } catch (e) {
      message = event.data.text();
    }
  }

  event.waitUntil(self.registration.showNotification(titre, {
    body: message,
    icon: './icons/app-192.png',
    badge: './icons/app-192.png',
    lang: 'fr',
    data: { url: url }
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = urlVersOuvrir(event.notification.data);
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (liste) {
      for (var i = 0; i < liste.length; i++) {
        if ('focus' in liste[i]) return liste[i].focus();
      }
      if (clients.openWindow) return clients.openWindow(url);
      return undefined;
    })
  );
});
