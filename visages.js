/* ==========================================================
   VISAGES — l'œil du robot de l'album
   ----------------------------------------------------------
   À chaque photo ajoutée, le robot regarde réellement l'image :

     • il COMPTE les visages          → 4 et plus = « Photos de groupe »
     • il RECONNAÎT les visages déjà vus
         – les mariés (vos portraits) et les visages déjà rangés
           dans « Les familles » = un visage CONNU ;
         – jamais vu = une NOUVELLE FACE → la photo part chez
           « Les amis et les invités » (famille et invités restent
           mélangés dans la même rubrique, comme voulu) ;
     • il lit l'HUMEUR (sourire)      → « Moments de joie » ;

   Rangement, dans cet ordre :
     4 visages et plus → groupe · nouvelle face → amis ·
     famille connue → familles · sourire → joie ·
     sinon repli sur l'assistant de scène (intelligence.js) ·
     sinon (hors ligne) → meilleurs moments.

   Honnêteté :
   - tout se fait SUR L'APPAREIL : vos photos ne quittent jamais
     votre téléphone, aucun service externe n'est appelé ;
   - le module de visages (~7 Mo) n'est téléchargé qu'UNE SEULE
     fois, et seulement lors d'une vraie analyse — les visiteurs
     du site ne le téléchargent jamais ;
   - les « empreintes » des visages connus sont calculées ici et
     gardées dans le stockage local de l'appareil qui analyse ;
   - c'est une suggestion automatique : on peut toujours corriger
     la catégorie ensuite (studio ou administration).
   ========================================================== */
(function () {
  'use strict';

  var SCRIPT = 'vendor/face-api.min.js';   // moteur de détection (~650 Ko)
  var DOSSIER = 'modeles';                 // poids des réseaux (~7 Mo)
  var SEUIL_VISAGE = 0.45;                 // score minimal d'un visage détecté
  var SEUIL_RECONNAISSANCE = 0.55;         // distance max pour « déjà vu »
  var SEUIL_JOIE = 0.55;                   // part de sourire pour « en joie »
  var CLE_CACHE = 'album-visages-references-v1';

  var etat = 'initial';     // 'initial' | 'chargement' | 'pret' | 'echec'
  var promesse = null;      // chargement des réseaux
  var references = null;    // { labels: [], descs: [] } — visages connus

  /* -------------------------------------------------------
     1. CHARGEMENT PARESSEUX (une seule fois, à la 1re analyse)
     ------------------------------------------------------- */
  function chargerScript(src) {
    return new Promise(function (resoudre, rejeter) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resoudre(true); };
      s.onerror = function () { rejeter(new Error('module absent : ' + src)); };
      document.head.appendChild(s);
    });
  }

  /* Si la carte graphique (WebGL) du téléphone ne sait pas faire
     tourner les réseaux, on bascule sur le processeur : c'est plus
     lent, mais l'analyse reste possible partout. */
  function basculerSurProcesseur() {
    var tf = window.faceapi && window.faceapi.tf;
    if (!tf || typeof tf.setBackend !== 'function') return Promise.resolve(false);
    try {
      if (typeof tf.getBackend === 'function' && tf.getBackend() === 'cpu') {
        return Promise.resolve(false);   /* déjà sur le processeur */
      }
    } catch (e) { /* on tente quand même */ }
    return Promise.resolve(tf.setBackend('cpu')).then(
      function () { return true; },
      function () { return false; }
    );
  }

  /* essai sur la carte graphique, repli immédiat sur le processeur
     si le navigateur n'arrive pas à compiler les shaders */
  function chaude() {
    var tf = window.faceapi && window.faceapi.tf;
    if (!tf) return;
    var a = tf.randomNormal([1, 16, 16, 3]);
    var k = tf.randomNormal([3, 3, 3, 4]);
    var c = tf.conv2d(a, k, 1, 'same');
    c.dataSync();
    a.dispose(); k.dispose(); c.dispose();
  }

  function preparerMoteur() {
    var tf = window.faceapi && window.faceapi.tf;
    if (!tf || typeof tf.setBackend !== 'function') return Promise.resolve();
    try {
      chaude();
      return Promise.resolve();
    } catch (e) {
      return basculerSurProcesseur();
    }
  }

  /* détection complète d'une image : visages + humeur + empreintes,
     avec repli automatique sur le processeur en cas d'échec WebGL */
  function analyserImage(img) {
    var f = window.faceapi;
    function lancer() {
      return f.detectAllFaces(img, options())
        .withFaceLandmarks()
        .withFaceExpressions()
        .withFaceDescriptors();
    }
    return Promise.resolve(lancer()).catch(function (err) {
      return basculerSurProcesseur().then(function (ok) {
        if (!ok) throw err;
        return lancer();
      });
    });
  }

  function chargerModeles() {
    if (promesse) return promesse;
    etat = 'chargement';
    promesse = (window.faceapi ? Promise.resolve() : chargerScript(SCRIPT))
      .then(function () {
        var f = window.faceapi;
        return Promise.all([
          f.nets.tinyFaceDetector.loadFromUri(DOSSIER),
          f.nets.faceLandmark68Net.loadFromUri(DOSSIER),
          f.nets.faceExpressionNet.loadFromUri(DOSSIER),
          f.nets.faceRecognitionNet.loadFromUri(DOSSIER)
        ]);
      })
      .then(preparerMoteur)
      .then(function () { etat = 'pret'; return true; })
      .catch(function (err) {
        etat = 'echec';
        promesse = null;          // on pourra réessayer plus tard
        throw err;
      });
    return promesse;
  }

  /* -------------------------------------------------------
     2. VISAGES CONNUS (mariés + familles déjà rangées)
     ------------------------------------------------------- */
  function sourcesReferences() {
    var liste = [
      { src: 'images/portraits/armand.webp', label: 'maries' },
      { src: 'images/portraits/josiane.webp', label: 'maries' }
    ];
    var vus = {};
    vus[liste[0].src] = 1;
    vus[liste[1].src] = 1;

    /* les photos déjà classées « familles » servent de référence :
       leurs visages sont alors des visages de la famille */
    var photos = window.PHOTOS || [];
    for (var i = 0; i < photos.length; i++) {
      var p = photos[i];
      if (p && p.cat === 'familles' && typeof p.src === 'string' &&
          p.src.indexOf('images/') === 0 && !vus[p.src]) {
        vus[p.src] = 1;
        liste.push({ src: p.src, label: 'famille' });
      }
    }
    return liste;
  }

  function lireCache(sources) {
    try {
      var brut = localStorage.getItem(CLE_CACHE);
      if (!brut) return null;
      var d = JSON.parse(brut);
      if (!d || !Array.isArray(d.sources) || !Array.isArray(d.labels) ||
          !Array.isArray(d.descs) || d.labels.length !== d.descs.length) return null;
      if (!d.descs.length) return null;   /* rien de valide : on rebâtira */
      if (d.sources.join('|') !== sources.map(function (s) { return s.src; }).join('|')) return null;
      return d;
    } catch (e) { return null; }
  }

  /* charge une image à partir d'un chemin, d'une dataURL ou d'un Blob */
  function chargerImage(source) {
    if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement &&
        source.complete && source.naturalWidth) {
      return Promise.resolve(source);
    }
    if (typeof Blob !== 'undefined' && source instanceof Blob &&
        window.faceapi && window.faceapi.bufferToImage) {
      return window.faceapi.bufferToImage(source);
    }
    return new Promise(function (resoudre, rejeter) {
      var img = new Image();
      img.onload = function () { resoudre(img); };
      img.onerror = function () { rejeter(new Error('image illisible')); };
      img.src = source;
    });
  }

  function options() {
    return new window.faceapi.TinyFaceDetectorOptions({
      inputSize: 512,
      scoreThreshold: SEUIL_VISAGE
    });
  }

  function construireReferences() {
    var sources = sourcesReferences();
    var cache = lireCache(sources);
    if (cache) {
      references = { labels: cache.labels, descs: cache.descs };
      return Promise.resolve(references);
    }

    var f = window.faceapi;
    var labels = [], descs = [];
    var suite = Promise.resolve();

    sources.forEach(function (s) {
      suite = suite.then(function () {
        return chargerImage(s.src).then(function (img) {
          return analyserImage(img);
        }).then(function (res) {
          /* on garde le visage le plus net de l'image */
          if (!res || !res.length) return;
          var meilleur = res[0];
          for (var i = 1; i < res.length; i++) {
            if (res[i].detection.score > meilleur.detection.score) meilleur = res[i];
          }
          if (meilleur.descriptor) {
            labels.push(s.label);
            descs.push(Array.prototype.slice.call(meilleur.descriptor));
          }
        }).catch(function () { /* image absente ou sans visage : on l'ignore */ });
      });
    });

    return suite.then(function () {
      references = { labels: labels, descs: descs };
      try {
        if (descs.length) {
          localStorage.setItem(CLE_CACHE, JSON.stringify({
            sources: sources.map(function (s) { return s.src; }),
            labels: labels,
            descs: descs
          }));
        }
      } catch (e) { /* stockage plein : on rebâtira la prochaine fois */ }
      return references;
    });
  }

  function visageConnu(descriptor) {
    if (!references || !references.descs.length) return null;
    var meilleur = -1, distance = Infinity;
    for (var i = 0; i < references.descs.length; i++) {
      var d = window.faceapi.euclideanDistance(descriptor, references.descs[i]);
      if (d < distance) { distance = d; meilleur = i; }
    }
    if (meilleur < 0 || distance > SEUIL_RECONNAISSANCE) return null;
    return { label: references.labels[meilleur], distance: distance };
  }

  /* -------------------------------------------------------
     3. ANALYSE D'UNE PHOTO
     entrée : dataURL (photo réduite) ou image déjà en mémoire
     sortie : { cat, detail, moteur } — cat vaut null si le
              robot ne peut pas trancher (repli scène)
     ------------------------------------------------------- */
  function analyser(source) {
    if (!source) return Promise.reject(new Error('rien à analyser'));
    return chargerModeles()
      .then(construireReferences)
      .then(function () {
        return chargerImage(source).then(analyserImage);
      })
      .then(function (resultats) {
        var nb = resultats.length;
        var detail = { nb: nb, nouveaux: 0, connus: 0, familles: 0, sourires: 0 };

        /* pas de visage visible → on ne peut pas décider :
           le repli (scène) prendra le relais */
        if (!nb) return { cat: null, detail: detail, moteur: 'visages' };

        var nouvelleFace = false, familleConnue = false, enJoie = false;

        for (var i = 0; i < nb; i++) {
          var r = resultats[i];

          var m = visageConnu(r.descriptor);
          if (!m) {
            nouvelleFace = true;
            detail.nouveaux++;
          } else {
            detail.connus++;
            if (m.label === 'famille') { familleConnue = true; detail.familles++; }
          }

          var e = r.expressions || {};
          var bonheur = e.happy || 0;
          if (bonheur >= SEUIL_JOIE &&
              bonheur >= (e.neutral || 0) &&
              bonheur >= (e.sad || 0) &&
              bonheur >= (e.angry || 0) &&
              bonheur >= (e.fearful || 0) &&
              bonheur >= (e.surprised || 0) &&
              bonheur >= (e.disgusted || 0)) {
            enJoie = true;
            detail.sourires++;
          }
        }

        /* ordre de priorité du rangement automatique */
        var cat = null;
        if (nb >= 4)                 cat = 'groupe';    // photo de groupe
        else if (nouvelleFace)        cat = 'amis';      // nouvelle face → invités
        else if (familleConnue)       cat = 'familles';  // famille déjà connue
        else if (enJoie)              cat = 'joie';      // sourire → joie
        /* sinon cat reste null : repli sur l'assistant de scène */

        return { cat: cat, detail: detail, moteur: 'visages' };
      });
  }

  /* -------------------------------------------------------
     4. API publique
     -------------------------------------------------------
     Le moteur tourne dans SA PROPRE fenêtre (visages-cadre.html).
     Raison : ce moteur embarque son propre moteur de calcul
     d'images, et l'assistant de scène (intelligence.js) aussi —
     posés sur la même page, ils se marchent dessus et
     l'assistant de scène casse. Chacun chez soi, tout marche.

     La page du site n'ouvre donc que la fenêtre du moteur et
     lui transmet les photos (tout reste sur l'appareil).
     ------------------------------------------------------- */
  var URL_CADRE = 'visages-cadre.html';

  function estMoteur() {
    try { return location.pathname.indexOf('visages-cadre') !== -1; }
    catch (e) { return false; }
  }

  if (estMoteur()) {
    /* ---- nous sommes dans la fenêtre du moteur ---- */
    window.Visages = {
      analyser: analyser,
      charger: chargerModeles,
      /* préchauffage : charge les réseaux ET apprend les visages
         connus (utile juste avant un lot de photos) */
      preparer: function () { return chargerModeles().then(construireReferences); },
      etat: function () { return etat; },
      dispo: function () { return etat === 'pret'; }
    };
  } else {
    /* ---- nous sommes sur la page du site : on relaie ---- */
    var cadre = null;

    function moteur() {
      if (cadre) return cadre;
      cadre = new Promise(function (resoudre, rejeter) {
        var f = document.createElement('iframe');
        f.title = 'Robot de rangement des photos';
        f.setAttribute('aria-hidden', 'true');
        /* hors écran mais bien dimensionné : le moteur a besoin
           d'un vrai rectangle pour dessiner ses images */
        f.style.cssText = 'position:fixed;left:-10000px;top:0;width:420px;height:320px;' +
          'border:0;opacity:0;pointer-events:none;';
        f.src = URL_CADRE;
        f.onload = function () {
          try {
            var m = f.contentWindow && f.contentWindow.Visages;
            if (m && typeof m.analyser === 'function') resoudre(m);
            else rejeter(new Error('moteur de visages indisponible'));
          } catch (e) {
            rejeter(new Error('fenêtre du moteur inaccessible'));
          }
        };
        f.onerror = function () { rejeter(new Error('fenêtre du moteur introuvable')); };
        document.body.appendChild(f);
      });
      cadre.catch(function () { cadre = null; });   /* on réessaiera plus tard */
      return cadre;
    }

    window.Visages = {
      analyser: function (source) {
        return moteur().then(function (m) { return m.analyser(source); });
      },
      preparer: function () {
        return moteur().then(function (m) { return m.preparer(); });
      },
      charger: function () {
        return moteur().then(function () { return true; });
      },
      etat: function () { return cadre ? 'cadre' : 'inactif'; },
      dispo: function () { return !!cadre; }
    };
  }
})();
