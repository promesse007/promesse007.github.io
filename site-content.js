/* Chargement et sauvegarde sécurisés du contenu public dans Neon. */
(function () {
  'use strict';

  var API = 'https://br-falling-lab-b9lsl3j6-souvenirs.compute.c-7.eu-central-1.aws.neon.tech';
  var OPTIONS = { cache: 'no-store' };

  function appliquer(payload) {
    if (!payload || typeof payload !== 'object') return;
    if (Array.isArray(payload.categories)) window.CATEGORIES = payload.categories;
    if (payload.settings && typeof payload.settings === 'object') window.REGLAGES = payload.settings;
    if (Array.isArray(payload.history)) window.HISTOIRE = payload.history;
    if (Array.isArray(payload.photos)) window.PHOTOS = payload.photos;
    if (Array.isArray(payload.family)) window.FAMILLE = payload.family;
    if (payload.book && typeof payload.book === 'object') window.LIVRE = payload.book;
    if (payload.theme && typeof payload.theme === 'object') {
      /* Thème partagé : garder la même harmonie que dans l'administration.
         On passe par les clés localStorage déjà comprises par script.js. */
      var t = payload.theme;
      if (typeof t.principale === 'string' && t.principale &&
          typeof t.accent === 'string' && t.accent) {
        /* « Blanc & or premium » publiée : on active l'harmonie nommée
           (bouton actif + fleurs roses/dorées comprises), sinon mode perso. */
        var PALETTE_PREMIUM = {
          principale: '#8A6B33', accent: '#C9A227', fond: '#FFFDF8',
          surface: '#FBF6EC', texte: '#3B3226', doux: '#877A66'
        };
        var egal = function (a, b) {
          return typeof a === 'string' && a.toUpperCase() === b;
        };
        var premium = ['principale', 'accent', 'fond', 'surface', 'texte', 'doux']
          .every(function (k) { return egal(t[k], PALETTE_PREMIUM[k]); });
        try {
          if (premium) {
            localStorage.setItem('theme-couleur', 'premium');
            localStorage.removeItem('theme-perso');
            localStorage.removeItem('theme-etendu');
          } else {
            localStorage.setItem('theme-couleur', 'perso');
            localStorage.setItem('theme-perso', JSON.stringify({ p: t.principale, a: t.accent }));
            localStorage.setItem('theme-etendu', JSON.stringify({
              fond: t.fond || '', surface: t.surface || '', texte: t.texte || '', doux: t.doux || ''
            }));
          }
        } catch (e) {}

        /* Le lecteur du livre utilise ses propres variables CSS : lui
           transmettre la palette publiée, sans affecter l'admin. */
        if (document.getElementById('corps-livre')) {
          var hex = /^#[0-9a-f]{6}$/i;
          var racine = document.documentElement.style;
          function nuance(couleur, part, eclaircir) {
            if (!hex.test(couleur || '')) return couleur;
            var n = parseInt(couleur.slice(1), 16);
            var canaux = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
            canaux = canaux.map(function (v) {
              return Math.max(0, Math.min(255, Math.round(eclaircir ? v + (255 - v) * part : v * (1 - part))));
            });
            return '#' + canaux.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
          }
          if (hex.test(t.principale)) {
            racine.setProperty('--bordeaux', t.principale);
            racine.setProperty('--bordeaux-f', nuance(t.principale, .3, false));
          }
          if (hex.test(t.accent)) {
            racine.setProperty('--dore', t.accent);
            racine.setProperty('--dore-clair', nuance(t.accent, .35, true));
          }
          if (hex.test(t.fond || '')) racine.setProperty('--ivoire', t.fond);
          if (hex.test(t.surface || '')) racine.setProperty('--blanc', t.surface);
          if (hex.test(t.texte || '')) racine.setProperty('--encre', t.texte);
          if (hex.test(t.doux || '')) racine.setProperty('--doux', t.doux);
        }
      }
    }

    if (window.REGLAGES && window.REGLAGES.installationApp === true && !document.querySelector('link[rel="manifest"]')) {
      var lien = document.createElement('link');
      lien.rel = 'manifest';
      lien.href = 'manifest.webmanifest';
      document.head.appendChild(lien);
    }
  }

  function chargerPublic() {
    return fetch(API + '/contenu', OPTIONS).then(function (r) {
      if (!r.ok) throw new Error('Contenu en ligne indisponible.');
      return r.json();
    }).then(function (payload) {
      appliquer(payload);
      return payload;
    }).catch(function () { return null; });
  }

  function chargerAdmin(jeton) {
    return fetch(API + '/admin/contenu', {
      cache: 'no-store',
      headers: { 'X-Admin-Jeton': jeton || '' }
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status === 401 ? 'Session d’administration expirée.' : 'Chargement du contenu en ligne impossible.');
      return r.json();
    }).then(function (resultat) {
      if (resultat.payload) appliquer(resultat.payload);
      return resultat;
    });
  }

  function collecterPhotos(payload) {
    var ids = Object.create(null);
    var uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
    var motif = new RegExp('/media/(' + uuid + ')(?:$|[?#])', 'i');
    function visiter(valeur) {
      if (typeof valeur === 'string') {
        var m = valeur.match(motif);
        if (m) ids[m[1]] = true;
      } else if (Array.isArray(valeur)) {
        valeur.forEach(visiter);
      } else if (valeur && typeof valeur === 'object') {
        Object.keys(valeur).forEach(function (cle) { visiter(valeur[cle]); });
      }
    }
    visiter(payload);
    return Object.keys(ids);
  }

  function enregistrer(payload, jeton) {
    var contenu = JSON.parse(JSON.stringify(payload));
    var assets = collecterPhotos(contenu);
    return fetch(API + '/admin/contenu', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Jeton': jeton || '' },
      body: JSON.stringify({ payload: contenu, assets: assets })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (resultat) {
        if (!r.ok) throw new Error(resultat.erreur || 'Enregistrement en ligne refusé.');
        return resultat;
      });
    });
  }

  function envoyerPhoto(dataUrl, nom, jeton) {
    return fetch(dataUrl).then(function (r) { return r.blob(); }).then(function (blob) {
      var formulaire = new FormData();
      formulaire.append('fichier', blob, nom || 'photo.jpg');
      formulaire.append('nom', nom || 'photo.jpg');
      return fetch(API + '/admin/media', {
        method: 'POST',
        headers: { 'X-Admin-Jeton': jeton || '' },
        body: formulaire
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (resultat) {
        if (!r.ok) throw new Error(resultat.erreur || 'Envoi de la photo impossible.');
        return API + '/media/' + resultat.id;
      });
    });
  }

  /* La page attend cette promesse avant de démarrer ses scripts. */
  var pret = chargerPublic();

  window.SiteContent = {
    api: API,
    ready: Promise.resolve(pret),
    apply: appliquer,
    loadPublic: chargerPublic,
    loadAdmin: chargerAdmin,
    save: enregistrer,
    uploadPhoto: envoyerPhoto,
    collectMediaIds: collecterPhotos
  };
})();
