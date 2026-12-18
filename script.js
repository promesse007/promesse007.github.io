/* ==========================================================
   Souvenirs de mariage — interactions
   Olakiba Armand & Bosseno Josiane → noms affichés : la mariée en premier
   Bosseno Josiane & Olakiba Armand
   ========================================================== */
(function () {
  'use strict';

  /* Démarrage différé : attendre le contenu en ligne éventuel avant
     de lire les listes (CATEGORIES, REGLAGES, PHOTOS, HISTOIRE, FAMILLE). */
  function demarrer() {

  /* ---------- Raccourcis ---------- */
  var REG   = window.REGLAGES   || {};
  var CATS  = window.CATEGORIES || [];
  var PHOTOS= window.PHOTOS     || [];
  var HIST  = window.HISTOIRE   || [];
  var FAM   = window.FAMILLE    || [];

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function nomCategorie(id) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].nom;
    return 'Souvenirs';
  }

  /* ==========================================================
     PHOTOS : variantes légères + dimensions (Étape 2)
     ----------------------------------------------------------
     Une photo s'affiche dans une vignette d'environ 240 px de
     large, ou en plein écran dans la visionneuse. Plutôt que de
     télécharger toujours l'original (1280 px), on propose au
     navigateur de choisir la bonne taille :

       images/x-400.webp  400w   → téléphone
       images/x-800.webp  800w   → tablette, écran dense
       images/x.webp     1280w   → visionneuse plein écran

     Les variantes sont créées par variations-images.mjs ; les
     dimensions viennent de tailles-images.js (width/height
     posés avant le chargement → pas de saut de mise en page).
     ========================================================== */
  var TAILLES = window.TAILLES_IMAGES || {};

  function cheminVariantes(src) {
    /* images/galerie/studio-05.webp → base « images/galerie/studio-05 ».
       On refuse seulement nos propres variantes (-400/-800) pour ne pas
       enchaîner studio-05-400-400.webp. */
    if (!src || !/\.webp$/i.test(src) || /-(400|800|1200)\.webp$/i.test(src)) return null;
    return src.replace(/\.webp$/i, '');
  }

  function poserPhoto(img, src, opts) {
    opts = opts || {};
    img.src = src;
    if (!img.hasAttribute('alt')) img.alt = '';
    img.decoding = img.decoding || 'async';

    var base = cheminVariantes(src);
    var d = TAILLES[src];
    /* d = [largeur, hauteur, variantes réellement générées] : on ne
       référence que ces largeurs-là, donc jamais de lien cassé. */
    if (base && d && d[2] && d[2].length) {
      var entrees = d[2].map(function (l) { return base + '-' + l + '.webp ' + l + 'w'; });
      entrees.push(src + ' ' + d[0] + 'w');
      img.srcset = entrees.join(', ');
      img.sizes = opts.sizes || '(max-width: 680px) 46vw, 240px';
    }

    if (d && !opts.pleineEcran) {
      img.width = d[0];
      img.height = d[1];
    } else if (d) {
      /* visionneuse : on garde le rapport, la CSS règle la taille */
      img.style.aspectRatio = d[0] + ' / ' + d[1];
    }
    return img;
  }

  /* ---------- Installation (PWA) : Android, desktop ET iPhone ----------
     • Android / Chrome / Edge (mobile ou PC) : le bouton n'apparaît que
       quand le navigateur propose réellement l'installation
       (beforeinstallprompt) — jamais de bouton qui échoue.
     • iPhone / Safari : aucun événement système — le bouton explique la
       procédure « Partager → Ajouter à l'écran d'accueil ».
     • Déjà installé (mode standalone) : plus rien à afficher. */
  (function installationApplication() {
    var bouton = $('#installer-application');
    var message = $('#installation-message');
    if (!bouton) return;

    var autorisee = REG.installationApp === true;
    var inviteInstallation = null;
    var dejaInstallee = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
    if (window.navigator.standalone) dejaInstallee = true;
    if (!autorisee || dejaInstallee) return;

    /* le service worker doit être en place avant la demande d'installation
       (condition d'installabilité de Chrome) */
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('./service-worker.js').catch(function () {});
    }

    if (ios) {
      bouton.textContent = '↗ Ajouter à l’écran d’accueil';
      bouton.hidden = false;
      bouton.addEventListener('click', function () {
        if (message) {
          message.textContent = 'Sur iPhone : touchez le bouton Partager (carré avec flèche), puis « Ajouter à l’écran d’accueil ».';
          message.hidden = false;
        }
      });
      return;
    }

    window.addEventListener('beforeinstallprompt', function (evenement) {
      evenement.preventDefault();
      inviteInstallation = evenement;
      bouton.hidden = false;
    });

    bouton.addEventListener('click', function () {
      if (!inviteInstallation) {
        if (message) {
          message.textContent = 'Ouvrez ce site dans Chrome ou Edge, puis choisissez « Installer l’application » dans le menu du navigateur.';
          message.hidden = false;
        }
        return;
      }
      inviteInstallation.prompt().then(function () {
        return inviteInstallation.userChoice;
      }).then(function (choix) {
        inviteInstallation = null;
        if (choix && choix.outcome === 'accepted') {
          bouton.hidden = true;
          if (message) {
            message.textContent = 'Installation lancée. Retrouvez l’album sur votre écran d’accueil.';
            message.hidden = false;
          }
        }
      }).catch(function () {
        inviteInstallation = null;
      });
    });

    window.addEventListener('appinstalled', function () {
      bouton.hidden = true;
      if (message) message.hidden = true;
    });
  })();

  /* ==========================================================
     1. ÉCRAN D'OUVERTURE + LANCEMENT DE LA VIDÉO
     ========================================================== */
  var ouverture   = $('#ouverture');
  var boutonOuvrir= $('#bouton-ouvrir');
  var video       = $('#video-souvenirs');

  // Source de la vidéo (définie ici pour ne pas la télécharger avant l'ouverture)
  if (REG.video && video) {
    var src = document.createElement('source');
    src.src = REG.video;
    src.type = 'video/mp4';
    video.appendChild(src);
    video.classList.add('anime');
  }

  if (boutonOuvrir) {
    boutonOuvrir.addEventListener('click', function () {
      ouverture.classList.add('ferme');
      document.body.classList.add('ouvert');
      if (video) {
        video.play().catch(function () { /* pas de lecture automatique : on ignore */ });
      }
      // Révèle immédiatement le contenu déjà visible à l'écran
      apparaitreTout();
    });
  }

  /* ==========================================================
     1 bis. BARRE DE MESSAGE (annonces discrètes)
     ========================================================== */
  function floater(texte, duree) {
    var boite = $('#message-flottant');
    if (!boite) return;
    boite.textContent = texte;
    boite.hidden = false;
    clearTimeout(floater._t);
    floater._t = setTimeout(function () { boite.hidden = true; }, duree || 7000);
  }

  /* ==========================================================
     2. MUSIQUE (jamais de lecture automatique)
     ----------------------------------------------------------
     Sources possibles, dans cet ordre :
     1. la musique choisie sur cet appareil (enregistrée dans le
        navigateur du visiteur, pour lui seul) ;
     2. le fichier indiqué dans galerie.js (audio/musique.mp3) ;
     3. rien : alors un clic sur ♪ ouvre le choix de fichiers
        audio du PC ou du téléphone. Double clic : en changer.
     ========================================================== */
  var boutonMusique = $('#musique');
  var lecteur       = $('#lecteur');
  var champMusique  = null;

  function ouvrirBase() {
    return new Promise(function (resoudre, rejeter) {
      var r = indexedDB.open('album-mariage', 2);
      r.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('photos'))  db.createObjectStore('photos',  { keyPath: 'id' });
        if (!db.objectStoreNames.contains('musique')) db.createObjectStore('musique', { keyPath: 'id' });
      };
      r.onsuccess = function () { resoudre(r.result); };
      r.onerror   = function () { rejeter(r.error); };
    });
  }

  function lirePisteEnregistree() {
    return ouvrirBase().then(function (db) {
      return new Promise(function (resoudre) {
        if (!db.objectStoreNames.contains('musique')) return resoudre(null);
        var tx = db.transaction('musique', 'readonly');
        var rq = tx.objectStore('musique').get('piste');
        rq.onsuccess = function () { resoudre(rq.result && rq.result.blob ? rq.result : null); };
        rq.onerror   = function () { resoudre(null); };
      });
    }).catch(function () { return null; });
  }

  function enregistrerPiste(blob, nom) {
    return ouvrirBase().then(function (db) {
      return new Promise(function (resoudre) {
        var tx = db.transaction('musique', 'readwrite');
        tx.objectStore('musique').put({ id: 'piste', blob: blob, nom: nom || 'musique', date: Date.now() });
        tx.oncomplete = function () { resoudre(true); };
        tx.onerror    = function () { resoudre(false); };
      });
    });
  }

  function joueurActiver() {
    lecteur.volume = 0.35;
    lecteur.play().then(function () {
      boutonMusique.classList.add('actif');
    }).catch(function () {
      floater('La lecture n\'a pas pu démarrer. Cliquez encore une fois sur le bouton ♪.');
    });
  }

  function choisirMusique() {
    if (!champMusique) {
      champMusique = document.createElement('input');
      champMusique.type = 'file';
      champMusique.accept = 'audio/*';
      champMusique.hidden = true;
      document.body.appendChild(champMusique);
      champMusique.addEventListener('change', function () {
        if (!champMusique.files || !champMusique.files[0]) return;
        var f = champMusique.files[0];
        enregistrerPiste(f, f.name).then(function () {
          lecteur.src = URL.createObjectURL(f);
          boutonMusique.title = 'Musique : ' + f.name + ' (double clic pour en changer)';
          joueurActiver();
          floater('Musique « ' + f.name + ' » enregistrée dans cet appareil. Elle n\'est pas visible chez les autres visiteurs : chaque appareil garde sa propre piste.');
        });
      });
    }
    champMusique.click();
  }

  if (lecteur) {
    lirePisteEnregistree().then(function (piste) {
      if (piste) {
        // la musique choisie sur cet appareil a la priorité
        lecteur.src = URL.createObjectURL(piste.blob);
        boutonMusique.title = 'Musique : ' + piste.nom + ' (double clic : en choisir une autre)';
      } else if (REG.musique) {
        lecteur.src = REG.musique;
        lecteur.addEventListener('error', function () {
          // fichier absent : on l'explique au lieu de faire semblant
          boutonMusique.title = 'Aucune musique configurée : cliquez pour en choisir une';
        });
      }
    });
  }

  if (boutonMusique && lecteur) {
    boutonMusique.addEventListener('dblclick', function (e) {
      e.preventDefault();
      choisirMusique();
    });
    boutonMusique.addEventListener('click', function () {
      if (!lecteur.src || lecteur.error) { choisirMusique(); return; }
      if (lecteur.paused) {
        joueurActiver();
      } else {
        lecteur.pause();
        boutonMusique.classList.remove('actif');
      }
    });
  }

  /* ==========================================================
     2 bis. PROTECTION DES PHOTOS
     ----------------------------------------------------------
     clic droit « enregistrer l'image », glisser-déposer et menu
     d'appui long sont bloqués sur les images. NB : une vraie
     capture d'écran reste possible — aucun site web ne peut
     l'empêcher, c'est le téléphone qui photographie son écran.
     ========================================================== */
  document.addEventListener('contextmenu', function (e) {
    if (e.target && e.target.tagName === 'IMG') e.preventDefault();
  });
  document.addEventListener('dragstart', function (e) {
    if (e.target && e.target.tagName === 'IMG') e.preventDefault();
  });

  /* ==========================================================
     3. PÉTALES DÉCORATIFS
     ========================================================== */
  (function petales() {
    var boite = $('#petales');
    if (!boite) return;
    var nombre = window.innerWidth < 640 ? 28 : 44;
    var i, petale, taille;
    for (i = 0; i < nombre; i++) {
      petale = document.createElement('span');
      petale.className = 'petale';
      if (Math.random() > .62) petale.classList.add('petale-rouge');
      if (Math.random() > .78) {
        petale.classList.add('fleur-decor');
        petale.setAttribute('data-fleur', Math.random() > .5 ? '✿' : '❀');
      }
      taille = petale.classList.contains('fleur-decor') ? 20 + Math.random() * 9 : 8 + Math.random() * 12;
      petale.style.width  = taille + 'px';
      petale.style.height = petale.classList.contains('fleur-decor') ? taille + 'px' : (taille * 0.82) + 'px';
      petale.style.left   = (Math.random() * 100) + 'vw';
      petale.style.animationDuration = (12 + Math.random() * 14) + 's';
      petale.style.animationDelay    = (-Math.random() * 24) + 's';
      boite.appendChild(petale);
    }
  })();

  /* ==========================================================
     4. BARRE DE PROGRESSION + NAVIGATION ACTIVE
     ========================================================== */
  var barre = $('#progression');
  var liens = $$('#navigation a');
  var sections = liens.map(function (a) { return $(a.getAttribute('href')); });

  /* ---------- Menu burger (petit écran) ---------- */
  var navEl = $('#navigation');
  var burger = $('#menu-burger');
  if (navEl && burger) {
    var fermerMenu = function () {
      navEl.classList.remove('ouvert');
      burger.setAttribute('aria-expanded', 'false');
    };
    burger.addEventListener('click', function () {
      var ouvert = navEl.classList.toggle('ouvert');
      burger.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
    });
    liens.forEach(function (a) { a.addEventListener('click', fermerMenu); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') fermerMenu();
    });
    document.addEventListener('click', function (e) {
      if (!navEl.contains(e.target)) fermerMenu();
    }, true);
  }

  window.addEventListener('scroll', function () {
    var h = document.documentElement;
    var total = h.scrollHeight - h.clientHeight;
    barre.style.width = (total > 0 ? (h.scrollTop / total) * 100 : 0) + '%';

    var pos = h.scrollTop + 140, actif = null;
    sections.forEach(function (sec, i) {
      if (sec && sec.offsetTop <= pos) actif = i;
    });
    liens.forEach(function (a, i) { a.classList.toggle('actif', i === actif); });
  }, { passive: true });

  /* ==========================================================
     5. COMPTE À REBOURS → REMERCIEMENT
     ----------------------------------------------------------
     Tant que la cérémonie n'a pas eu lieu : les quatre compteurs.
     Une fois le grand jour passé, la section devient un remerciement
     avec les trois chemins pour revivre la fête. La date est relue
     à chaque tic : un réglage changé s'applique sans recharger.
     ========================================================== */
  (function compteARebours() {
    var j = $('#cb-jours'), h = $('#cb-heures'), m = $('#cb-minutes'), s = $('#cb-secondes');
    if (!j || !h || !m || !s) return;
    var dejaPasse = false;

    function cible() {
      return new Date(REG.dateMariage || '2026-12-12T10:00:00').getTime();
    }
    function deux(n) { return (n < 10 ? '0' : '') + n; }

    function remerciement() {
      if (dejaPasse) return;
      dejaPasse = true;
      var g = $('#griffe-horloge'), msg = $('#cb-message');
      var surtitre = $('#cb-surtitre'), titre = $('#cb-titre'), liens = $('#cb-remerciement');
      if (g) g.hidden = true;
      if (surtitre) surtitre.textContent = 'Un immense merci';
      if (titre) titre.textContent = 'Merci d\u2019avoir été à nos côtés';
      if (msg) {
        msg.hidden = false;
        msg.textContent = 'Le grand jour est passé — merci d\u2019avoir célébré avec nous. ' +
          'Vos sourires, vos mots et vos photos restent gravés dans nos cœurs. \u2665';
      }
      if (liens) liens.hidden = false;
    }

    function tic() {
      var reste = cible() - Date.now();
      if (reste <= 0) { remerciement(); return; }
      j.textContent = deux(Math.floor(reste / 86400000));
      h.textContent = deux(Math.floor((reste % 86400000) / 3600000));
      m.textContent = deux(Math.floor((reste % 3600000) / 60000));
      s.textContent = deux(Math.floor((reste % 60000) / 1000));
    }
    tic();
    setInterval(tic, 1000);
  })();

  /* ==========================================================
     6. NOTRE HISTOIRE
     ========================================================== */
  (function histoire() {
    var boite = $('#recit-liste');
    if (!boite) return;
    if (!HIST.length) { boite.innerHTML = ''; return; }

    HIST.forEach(function (bloc, i) {
      var article = document.createElement('article');
      article.className = 'recit-bloc apparait' + (i % 2 ? ' inverse' : '') + (i > 1 ? ' retard-1' : '');

      var photo = document.createElement('div');
      photo.className = 'recit-photo';
      if (bloc.image) {
        var img = document.createElement('img');
        poserPhoto(img, bloc.image, { sizes: '(max-width: 680px) 80vw, 240px' });
        img.alt = bloc.titre || 'Souvenir';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.addEventListener('error', function () { cadreAVenir(photo, bloc.image); });
        photo.appendChild(img);
        article.appendChild(photo);
      } else {
        cadreAVenir(photo);
        article.appendChild(photo);
      }

      var texte = document.createElement('div');
      texte.className = 'recit-texte';
      var t = document.createElement('h3');
      t.textContent = bloc.titre || '';
      var p = document.createElement('p');
      p.textContent = bloc.texte || '';
      texte.appendChild(t); texte.appendChild(p);
      if (bloc.date) {
        var d = document.createElement('span');
        d.className = 'quand';
        d.textContent = bloc.date;
        texte.appendChild(d);
      }
      article.appendChild(texte);
      boite.appendChild(article);
    });
  })();

  /* cadre élégant qui annonce qu'une photo reste à ajouter */
  function cadreAVenir(cadre, chemin) {
    cadre.innerHTML = '';
    cadre.classList.add('recit-photo-vide');
    cadre.style.display = 'grid';
    cadre.style.placeItems = 'center';
    cadre.style.textAlign = 'center';
    cadre.style.padding = '18px';
    var icone = document.createElement('span');
    icone.style.fontSize = '2rem';
    icone.textContent = '📷';
    var txt = document.createElement('span');
    txt.style.fontSize = '.78rem';
    /* variable de thème : lisible aussi en mode sombre (AA) */
    txt.style.color = 'var(--texte-doux)';
    txt.style.marginTop = '8px';
    txt.innerHTML = chemin
      ? 'Photo introuvable<br><code>' + chemin + '</code>'
      : 'Photo à venir, très bientôt';
    cadre.appendChild(icone);
    cadre.appendChild(txt);
  }

  /* ==========================================================
     7. GALERIE DE SOUVENIRS
     ========================================================== */
  var galerie = {
    liste: PHOTOS.slice(),      // photos du fichier galerie.js
    affichees: [],              // photos de la catégorie choisie
    enCours: 0,
    pas: 36,                    // nombre de vignettes affichées par lot
    catActive: 'tout',          // catégorie sélectionnée
    recherche: ''               // texte de recherche courant
  };

  function chargerPhotosLocales() {
    // Photos ajoutées sur cet appareil (studio ou bouton « Ajouter »),
    // stockées dans le navigateur de l'appareil.
    return ouvrirBase().then(function (db) {
      return new Promise(function (resoudre) {
        if (!db.objectStoreNames.contains('photos')) return resoudre([]);
        var tx = db.transaction('photos', 'readonly');
        var out = [];
        tx.objectStore('photos').openCursor().onsuccess = function (e) {
          var c = e.target.result;
          if (c) { out.push(c.value); c.continue(); }
        };
        tx.oncomplete = function () { resoudre(out); };
        tx.onerror    = function () { resoudre([]); };
      });
    }).catch(function () { return []; });
  }

  function enregistrerPhotoLocale(objet) {
    return ouvrirBase().then(function (db) {
      return new Promise(function (resoudre, rejeter) {
        var tx = db.transaction('photos', 'readwrite');
        tx.objectStore('photos').put(objet);
        tx.oncomplete = function () { resoudre(true); };
        tx.onerror    = function () { rejeter(tx.error); };
      });
    });
  }

  /* réduit une image avant de l'enregistrer (plus léger sur le téléphone) */
  function reduire(fichier, largeurMax) {
    return new Promise(function (resoudre, rejeter) {
      var url = URL.createObjectURL(fichier);
      var img = new Image();
      img.onload = function () {
        var w = img.width, h = img.height;
        if (w > largeurMax) { h = Math.round(h * largeurMax / w); w = largeurMax; }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resoudre(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); rejeter(new Error('image illisible')); };
      img.src = url;
    });
  }

  /* ---------- Ajouter des photos depuis la barre des catégories ----------
     Chaque photo est lue par l'assistant intelligent (intelligence.js)
     qui propose la catégorie, puis rangée sur cet appareil.               */
  var champAjout = null;

  function choisirDesPhotos() {
    if (!champAjout) {
      champAjout = document.createElement('input');
      champAjout.type = 'file';
      champAjout.accept = 'image/*';
      champAjout.multiple = true;
      champAjout.hidden = true;
      document.body.appendChild(champAjout);
      champAjout.addEventListener('change', function () {
        if (champAjout.files && champAjout.files.length) {
          ajouterPhotosDepuisFichiers(champAjout.files);
          champAjout.value = '';
        }
      });
    }
    champAjout.click();
  }

  function ajouterPhotosDepuisFichiers(fichiers) {
    var images = Array.prototype.filter.call(fichiers || [], function (f) {
      return f.type.indexOf('image/') === 0;
    });
    if (!images.length) return;

    var IA = window.AssistantImage || null;
    var V = window.Visages || null;
    var enLigne = navigator.onLine;

    if (V && V.analyser) {
      floater('Robot de rangement : lecture des visages et de l\'humeur de ' +
        images.length + ' photo(s) sur cet appareil…', 60000);
    } else if (IA && IA.suggerer && enLigne) {
      floater('Assistant intelligent : lecture des ' + images.length + ' photo(s)…', 20000);
    }

    var resume = { ajoutees: 0, categories: {}, exemples: [], avecVisages: 0, avecIA: 0 };
    var suite = Promise.resolve();

    images.forEach(function (f) {
      suite = suite.then(function () {
        return reduire(f, 1100);
      }).then(function (src) {
        /* 1) le robot des visages (sur l'appareil) : visages,
              humeur, visage connu ou nouvelle face */
        var analyse = (V && V.analyser)
          ? V.analyser(src).catch(function () { return null; })
          : Promise.resolve(null);

        return analyse.then(function (v) {
          if (v && v.cat) {
            return { src: src, cat: v.cat, classe: '', visages: v.detail };
          }
          /* 2) repli : l'assistant de scène (scène/objets) */
          if (IA && IA.suggerer && enLigne) {
            return IA.suggerer(src).then(function (s) {
              return { src: src, cat: s.cat, classe: s.classe || '', visages: null };
            }).catch(function () {
              return { src: src, cat: 'meilleurs', classe: '', visages: null };
            });
          }
          /* 3) hors ligne sans visage lisible : à classer à la main */
          return { src: src, cat: 'meilleurs', classe: '', visages: null };
        });
      }).then(function (r) {
        resume.categories[r.cat] = (resume.categories[r.cat] || 0) + 1;
        resume.ajoutees++;
        if (r.visages) resume.avecVisages++;
        if (r.classe) { resume.exemples.push(r.classe); resume.avecIA++; }
        return enregistrerPhotoLocale({
          id: 'local-' + Date.now() + '-' + Math.round(Math.random() * 1e6),
          src: r.src,
          nom: f.name,
          cat: r.cat,
          legende: ''
        });
      }).catch(function () {
        floater('Le fichier « ' + f.name + ' » n\'a pas pu être ajouté sur cet appareil.');
      });
    });

    suite.then(function () {
      var parties = Object.keys(resume.categories).map(function (id) {
        return nomCategorie(id) + ' : ' + resume.categories[id];
      });
      var texte = resume.ajoutees + ' photo(s) ajoutée(s) sur cet appareil — ' + parties.join(', ') + '.';
      if (resume.avecVisages) {
        texte += ' Classement automatique par la reconnaissance de visages ' +
          '(nouvelle face → invités, sourire → joie, 4 visages et plus → groupe).';
      } else if (resume.avecIA) {
        texte += ' Rangement automatique par l\'assistant intelligent' +
          (resume.exemples.length ? ' (sujet reconnu : « ' + resume.exemples[0] + ' »)' : '') + '.';
      } else {
        texte += ' L\'assistant n\'a pas pu analyser (pas de connexion Internet) : voyez le studio pour les classer.';
      }
      if (resume.categories.meilleurs) {
        texte += ' Une correction manuelle reste possible dans le studio.';
      }
      floater(texte, 11000);
      return rafraichirAlbum();
    });
  }

  /* reconstruit tout l'album après un ajout (galerie + famille + films) */
  function rafraichirAlbum() {
    return chargerPhotosLocales().then(function (locales) {
      galerie.liste = PHOTOS.slice();
      locales.forEach(function (p) {
        galerie.liste.push({
          src: p.src,                       // image encodée en mémoire locale
          cat: p.cat || 'meilleurs',
          legende: p.legende || (p.nom || 'Photo ajoutée')
        });
      });
      if (!galerie.liste.length) {
        construireGalerie();
        construireAlbums();
        return;
      }
      construireGalerie();
      dessinerFamille();
      construireAlbums();
      dessinerSouvenirs(window.SouvenirsPublies || []);
      observerApparitions();
    });
  }

  function construireGalerie() {
    var zoneFiltres = $('#filtres');
    var grille      = $('#grille');
    if (!zoneFiltres || !grille) return;

    /* réinitialisation (utile après l'ajout de nouvelles photos) */
    zoneFiltres.innerHTML = '';
    grille.innerHTML = '';

    /* --- filtres --- */
    var comptes = {};
    galerie.liste.forEach(function (p) { comptes[p.cat] = (comptes[p.cat] || 0) + 1; });

    var tout = document.createElement('button');
    tout.className = 'filtre actif';
    tout.type = 'button';
    tout.dataset.cat = 'tout';
    tout.innerHTML = 'Tout <span class="compte">' + galerie.liste.length + '</span>';
    zoneFiltres.appendChild(tout);

    CATS.forEach(function (c) {
      if (!comptes[c.id]) return;                  // catégorie vide non affichée
      var b = document.createElement('button');
      b.className = 'filtre';
      b.type = 'button';
      b.dataset.cat = c.id;
      b.innerHTML = c.nom + ' <span class="compte">' + comptes[c.id] + '</span>';
      zoneFiltres.appendChild(b);
    });

    /* --- filtre « Vidéos » (Étape 13) ---
       Les vidéos ont leur propre affichage dans la même grille :
       image d'aperçu + pastille ▶, lecture au clic dans le lecteur.
       Ce filtre n'existe que s'il y a au moins une vidéo. */
    var videos = window.VIDEOS || [];
    if (videos.length) {
      var boutonVideos = document.createElement('button');
      boutonVideos.className = 'filtre';
      boutonVideos.type = 'button';
      boutonVideos.dataset.cat = 'videos';
      boutonVideos.innerHTML = 'Vidéos <span class="compte">' + videos.length + '</span>';
      zoneFiltres.appendChild(boutonVideos);
    }

    zoneFiltres.addEventListener('click', function (e) {
      var b = e.target.closest('.filtre');
      if (!b) return;
      $$('.filtre', zoneFiltres).forEach(function (x) { x.classList.remove('actif'); });
      b.classList.add('actif');
      appliquerFiltre(b.dataset.cat);
    });

    /* --- grille --- */
    grille.addEventListener('click', function (e) {
      var v = e.target.closest('.vignette');
      if (!v) return;
      /* vignette vidéo → lecteur vidéo (jamais la visionneuse photos) */
      if (v.dataset.video !== undefined) {
        ouvrirVideo(parseInt(v.dataset.video, 10));
        return;
      }
      ouvrirVisionneuse(parseInt(v.dataset.index, 10));
    });

    appliquerFiltre('tout');
  }

  function appliquerFiltre(cat) {
    galerie.catActive = cat;
    reagirCherche();
  }

  /* ---------- Barre de recherche ----------
     Cherche sur les légendes, le nom des catégories et les noms
     de fichier (sans accent ni majuscule : « Josiane », « mairie »,
     « studio 9 »… reprochent tous un résultat). */
  var champRecherche = null;

  function epure(texte) {
    return (texte || '')
      .toLowerCase()
      .replace(/[àáâãä]/g, 'a').replace(/[èéêë]/g, 'e')
      .replace(/[îï]/g, 'i').replace(/[ôö]/g, 'o')
      .replace(/[ùûü]/g, 'u').replace(/ç/g, 'c');
  }

  function reactionRecherche(texte) {
    galerie.recherche = epure(texte).replace(/[-_]+/g, ' ').trim();
    var effacer = $('#cherche-effacer');
    if (effacer) effacer.hidden = !texte;
    reagirCherche();
  }

  function reagirCherche() {
    var cat = galerie.catActive || 'tout';

    /* --- mode « Vidéos » (Étape 13) : la grille montre les vidéos,
       pas les photos. La visionneuse, le film et le téléchargement
       restent réservés aux photos. --- */
    if (cat === 'videos') {
      afficherVideos();
      return;
    }

    var base = cat === 'tout'
      ? galerie.liste.slice()
      : galerie.liste.filter(function (p) { return p.cat === cat; });

    if (galerie.recherche) {
      base = base.filter(function (p) {
        var nomFichier = p.src.split('/').pop() || '';
        nomFichier = nomFichier.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
        var champs = [p.legende || '', nomCategorie(p.cat), nomFichier];
        for (var i = 0; i < champs.length; i++) {
          if (epure(champs[i]).indexOf(galerie.recherche) !== -1) return true;
        }
        return false;
      });
    }

    galerie.affichees = base;
    galerie.enCours = 0;
    $('#grille').innerHTML = '';
    ajouterLot();
  }

  /* ---------- Mode « Vidéos » dans la galerie (Étape 13) ----------
     La grille affiche les images d'aperçu des vidéos avec une
     pastille ▶ : aucun fichier vidéo ne se télécharge tant que
     l'invité n'a pas cliqué (forfait mobile préservé). */
  function afficherVideos() {
    var grille = $('#grille');
    var vide   = $('#galerie-vide');
    if (!grille) return;

    /* on garde l'index d'origine : la recherche peut trier la liste,
       le lecteur doit ouvrir la bonne vidéo dans window.VIDEOS */
    var liste = (window.VIDEOS || []).map(function (v, i) { return { v: v, i: i }; });

    if (galerie.recherche) {
      liste = liste.filter(function (o) {
        var fichier = (o.v.src || '').split('/').pop().replace(/\.[a-z0-9]+$/i, '');
        var champs = [o.v.titre || '', o.v.texte || '', fichier];
        for (var i = 0; i < champs.length; i++) {
          if (epure(champs[i]).indexOf(galerie.recherche) !== -1) return true;
        }
        return false;
      });
    }

    galerie.affichees = [];   /* rien pour la visionneuse ni le film */
    galerie.enCours = 0;
    grille.innerHTML = '';
    var ancien = $('#bouton-plus');
    if (ancien) ancien.remove();

    if (!liste.length) {
      if (vide) vide.hidden = false;
      var texteVide = $('#galerie-vide-texte');
      var noteVide  = $('#galerie-vide-note');
      if (texteVide && galerie.recherche) {
        texteVide.textContent = 'Aucune vidéo ne correspond à « ' + $('#cherche').value + ' ».';
        if (noteVide) noteVide.hidden = true;
      } else if (texteVide) {
        texteVide.textContent = 'Aucune vidéo pour le moment.';
        if (noteVide) noteVide.hidden = true;
      }
      return;
    }
    if (vide) vide.hidden = true;

    liste.forEach(function (o) {
      grille.appendChild(creerVignetteVideo(o.v, o.i));
    });
    observerApparitions();
  }

  function creerVignetteVideo(video, index) {
    var b = document.createElement('button');
    b.className = 'vignette video-vignette apparait';
    b.type = 'button';
    b.dataset.video = index;
    b.setAttribute('aria-label', 'Lire la vidéo : ' + (video.titre || 'Notre invitation'));

    var img = document.createElement('img');
    img.src = video.poster || '';
    img.alt = video.titre || '';
    img.loading = 'lazy';
    img.decoding = 'async';
    b.appendChild(img);

    var pastille = document.createElement('span');
    pastille.className = 'video-lecture';
    pastille.setAttribute('aria-hidden', 'true');
    pastille.textContent = '\u25B6';
    b.appendChild(pastille);

    if (video.titre) {
      var et = document.createElement('span');
      et.className = 'etiquette';
      et.textContent = video.titre;
      b.appendChild(et);
    }
    return b;
  }

  function initRecherche() {
    champRecherche = $('#cherche');
    if (!champRecherche) return;
    var retard = null;
    champRecherche.addEventListener('input', function () {
      clearTimeout(retard);
      retard = setTimeout(function () { reactionRecherche(champRecherche.value); }, 140);
    });
    var effacer = $('#cherche-effacer');
    if (effacer) {
      effacer.addEventListener('click', function () {
        champRecherche.value = '';
        reactionRecherche('');
        champRecherche.focus();
      });
    }
  }

  function ajouterLot() {
    var grille = $('#grille');
    var vide   = $('#galerie-vide');
    var suite  = galerie.affichees.slice(galerie.enCours, galerie.enCours + galerie.pas);

    if (!galerie.affichees.length) {
      vide.hidden = false;
      var texteVide = $('#galerie-vide-texte');
      var noteVide  = $('#galerie-vide-note');
      if (texteVide && galerie.recherche) {
        texteVide.textContent = 'Aucune photo ne correspond à « ' + $('#cherche').value + ' » dans cette catégorie.';
        noteVide.hidden = true;
      } else if (texteVide && noteVide) {
        texteVide.textContent = 'Aucune photo n\'est encore rangée dans cette catégorie.';
        noteVide.hidden = false;
      }
      return;
    }
    vide.hidden = true;

    suite.forEach(function (photo, i) {
      grille.appendChild(creerVignette(photo, galerie.enCours + i));
    });
    galerie.enCours += suite.length;

    // les nouvelles vignettes doivent elles aussi être observées,
    // sinon elles restent invisibles (opacity: 0) après un changement de filtre
    observerApparitions();

    var ancien = $('#bouton-plus');
    if (ancien) ancien.remove();
    if (galerie.enCours < galerie.affichees.length) {
      var b = document.createElement('button');
      b.id = 'bouton-plus';
      b.className = 'filtre';
      b.type = 'button';
      b.style.margin = '26px auto 0';
      b.textContent = 'Afficher plus de souvenirs (' + (galerie.affichees.length - galerie.enCours) + ' restantes)';
      b.addEventListener('click', ajouterLot);
      grille.parentNode.appendChild(b);
    }
  }

  function creerVignette(photo, index) {
    var b = document.createElement('button');
    b.className = 'vignette apparait';
    b.type = 'button';
    b.dataset.index = index;
    b.setAttribute('aria-label', 'Agrandir : ' + (photo.legende || nomCategorie(photo.cat)));

    var img = document.createElement('img');
    poserPhoto(img, photo.src, { sizes: '(max-width: 680px) 46vw, 240px' });
    img.alt = photo.legende || nomCategorie(photo.cat);
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', function () {
      // image absente : on retire la vignette plutôt que d'afficher un carré cassé
      b.remove();
      galerie.liste = galerie.liste.filter(function (p) { return p !== photo; });
    });

    var loupe = document.createElement('span');
    loupe.className = 'loupe';
    loupe.textContent = '🔍';

    b.appendChild(img);
    b.appendChild(loupe);
    if (photo.legende) {
      var et = document.createElement('span');
      et.className = 'etiquette';
      et.textContent = photo.legende;
      b.appendChild(et);
    }
    return b;
  }

  /* ==========================================================
     8. VISIONNEUSE
     ========================================================== */
  var vis = {
    boite:     $('#visionneuse'),
    image:     $('#vision-image'),
    legende:   $('#vision-legende'),
    compteur:  $('#vision-compteur'),
    fermer:    $('#vision-fermer'),
    precedent: $('#vision-precedent'),
    suivant:   $('#vision-suivant'),
    index: 0
  };

  function ouvrirVisionneuse(i, depuisListeComplete) {
    // Normal : on navigue dans la catégorie affichée.
    // depuisListeComplete = true quand on part d'une autre section
    // (ex. Famille & invités) : on navigue alors dans tout l'album.
    var source = depuisListeComplete ? galerie.liste : galerie.affichees;
    if (!source.length) return;
    remettreImage();   /* nouvelle photo : on repart d'un zoom neutre */
    vis.index = (i + source.length) % source.length;
    var p = source[vis.index];
    /* visionneuse plein écran : le navigateur choisit la taille
       selon la largeur réelle de l'écran (sizes: 100vw) */
    poserPhoto(vis.image, p.src, { pleineEcran: true, sizes: '100vw' });
    vis.image.alt = p.legende || nomCategorie(p.cat);
    vis.legende.textContent = p.legende || nomCategorie(p.cat);
    vis.compteur.textContent = (vis.index + 1) + ' / ' + source.length;

    /* J'aime (Étape 3) : le bouton suit la photo affichée.
       Les photos ajoutées depuis cet appareil vivent en mémoire
       locale (data:) : elles n'ont pas de compteur partagé. */
    var zoneJaime = $('#vision-jaime');
    if (zoneJaime && window.Jaimes) {
      var locale = p.src.indexOf('data:') === 0;
      Jaimes.placer(zoneJaime, locale ? null : 'photo:' + p.src, p.legende || nomCategorie(p.cat));
      zoneJaime.hidden = locale;
    }

    vis.boite.classList.add('ouverte');
    document.body.style.overflow = 'hidden';
    vis.fermer.focus();
  }

  function fermerVisionneuse() {
    vis.boite.classList.remove('ouverte');
    document.body.style.overflow = '';
    remettreImage();
  }
  function allerA(delta) { ouvrirVisionneuse(vis.index + delta); }

  /* ---------- Gestes au doigt (Étape 2) ----------
     Trois gestes, tous gérés par les Pointer Events (tactile,
     souris et stylet au même endroit) :
       • un doigt qui glisse à droite/gauche → photo précédente/suivante ;
       • deux doigts qui s'écartent         → loupe (zoom 1× → 4×),
         on déplace ensuite la loupe au doigt ;
       • double appui                       → zoom 2,5× au point touché.
     Quand la loupe est ouverte, le glisser déplace l'image au lieu
     de changer de photo (sinon on ne pourrait jamais se déplacer). */
  var geste = {
    pointeurs: new Map(),   /* id → {x, y} : les doigts posés */
    depart: null,           /* état mémorisé au début du geste */
    bouge: false,           /* le doigt a bougé ≠ simple appui */
    zoom: 1, tx: 0, ty: 0,  /* transformation courante de l'image */
    dernierAppui: 0, xAppui: 0, yAppui: 0,
    ignoreClic: false       /* un glisser ne doit pas fermer la fenêtre */
  };

  /* centre de l'image sans la transformation (origine = centre CSS) */
  function centreImage() {
    var r = vis.image.getBoundingClientRect();
    return { x: r.left + r.width / 2 - geste.tx, y: r.top + r.height / 2 - geste.ty };
  }

  function appliquerTransform(resistance) {
    var d = resistance || 1;
    vis.image.classList.toggle('zoome', geste.zoom > 1.01);
    vis.image.style.transform =
      'translate(' + Math.round(geste.tx * d) + 'px,' + Math.round(geste.ty) + 'px) scale(' +
      (geste.zoom * (d < 1 ? d : 1)).toFixed(4) + ')';
  }

  /* on ne laisse jamais l'image sortir de son cadre : sinon on
     verrait le fond noir à travers les coins. */
  function bornerZoom() {
    if (geste.zoom <= 1.001) { geste.zoom = 1; geste.tx = 0; geste.ty = 0; return; }
    var r = vis.image.getBoundingClientRect();
    var l = r.width / geste.zoom, h = r.height / geste.zoom;
    var maxX = (l * geste.zoom - l) / 2, maxY = (h * geste.zoom - h) / 2;
    geste.tx = Math.max(-maxX, Math.min(maxX, geste.tx));
    geste.ty = Math.max(-maxY, Math.min(maxY, geste.ty));
  }

  function remettreImage() {
    geste.zoom = 1; geste.tx = 0; geste.ty = 0;
    geste.pointeurs.clear(); geste.depart = null;
    if (vis.image) {
      vis.image.style.transform = '';
      vis.image.classList.remove('zoome');
    }
  }

  function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function debuterGeste(e) {
    if (!vis.boite || !vis.boite.classList.contains('ouverte')) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    geste.pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    geste.bouge = false;
    geste.ignoreClic = false;

    if (geste.pointeurs.size === 1) {
      var p = { x: e.clientX, y: e.clientY };
      geste.depart = { mode: 'doigt', x: p.x, y: p.y, t: Date.now(),
                       zoom: geste.zoom, tx: geste.tx, ty: geste.ty };
    } else if (geste.pointeurs.size === 2) {
      var pts = Array.from(geste.pointeurs.values());
      geste.depart = { mode: 'pince', dist: distance(pts[0], pts[1]),
                       milieu: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
                       zoom: geste.zoom, tx: geste.tx, ty: geste.ty };
    } else {
      geste.depart = null;   /* 3 doigts : on n'interprète rien */
    }
    if (geste.depart) vis.boite.classList.add('geste');
  }

  function poursuivreGeste(e) {
    if (!geste.depart || !geste.pointeurs.has(e.pointerId)) return;
    geste.pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    var pts = Array.from(geste.pointeurs.values());

    if (geste.depart.mode === 'pince' && pts.length >= 2) {
      var d = distance(pts[0], pts[1]);
      if (d < 10) return;
      var m = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      var z0 = geste.depart.zoom || 1;
      var z1 = Math.max(1, Math.min(4, geste.depart.zoom * (d / geste.depart.dist)));
      var c = centreImage();
      /* on garde sous les doigts le point qui était entre eux */
      var localX = (geste.depart.milieu.x - c.x - geste.depart.tx) / z0;
      var localY = (geste.depart.milieu.y - c.y - geste.depart.ty) / z0;
      geste.zoom = z1;
      geste.tx = m.x - c.x - z1 * localX;
      geste.ty = m.y - c.y - z1 * localY;
      geste.bouge = true;
      appliquerTransform();
      return;
    }

    if (geste.depart.mode !== 'doigt' || pts.length !== 1) return;
    var dx = e.clientX - geste.depart.x, dy = e.clientY - geste.depart.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) geste.bouge = true;
    if (!geste.bouge) return;

    if (geste.zoom > 1) {
      /* loupe ouverte : on promène l'image */
      geste.tx = geste.depart.tx + dx;
      geste.ty = geste.depart.ty + dy;
      bornerZoom();
      appliquerTransform();
    } else {
      /* pas de loupe : l'image suit le doigt, avec une légère
         résistance quand elle arrive au bout de sa course */
      geste.tx = dx;
      var r = vis.image.getBoundingClientRect();
      var large = Math.max(40, r.width * 0.35);
      geste.tx = Math.abs(dx) > large ? Math.sign(dx) * (large + (Math.abs(dx) - large) * 0.35) : dx;
      geste.ty = 0;
      appliquerTransform(1 - Math.min(0.18, Math.abs(dx) / 1400));
    }
  }

  function finirGeste(e) {
    if (!geste.pointeurs.has(e.pointerId)) return;
    geste.pointeurs.delete(e.pointerId);
    var restants = geste.pointeurs.size;

    if (geste.depart && geste.depart.mode === 'doigt' && restants === 0) {
      var dx = e.clientX - geste.depart.x;
      var dt = Math.max(1, Date.now() - geste.depart.t);
      var vitesse = Math.abs(dx) / dt;

      if (geste.bouge) {
        if (geste.zoom > 1) {
          /* loupe ouverte : on remet l'image dans son cadre */
          bornerZoom();
          appliquerTransform();
        } else if (Math.abs(dx) > 60 || vitesse > 0.45) {
          /* glissement franc : on change de photo */
          geste.ignoreClic = true;
          remettreImage();
          allerA(dx < 0 ? 1 : -1);
        } else {
          /* glissement trop court : on revient tranquillement */
          remettreImage();
        }
      } else {
        /* appui sans déplacement : un second appui rapide ouvre
           la loupe au point touché, ou la referme si elle est déjà
           ouverte (z0 > 1 → zoomerAuPoint revient à 1×) */
        var maintenant = Date.now();
        var doubleAppui = maintenant - geste.dernierAppui < 320 &&
          Math.hypot(e.clientX - geste.xAppui, e.clientY - geste.yAppui) < 30;
        if (doubleAppui) {
          zoomerAuPoint(e.clientX, e.clientY);   /* le zoom est déjà posé */
          geste.dernierAppui = 0;
        } else {
          geste.dernierAppui = maintenant;
          geste.xAppui = e.clientX; geste.yAppui = e.clientY;
          if (geste.zoom > 1) { bornerZoom(); appliquerTransform(); }
          else { geste.tx = 0; geste.ty = 0; vis.image.style.transform = ''; vis.image.classList.remove('zoome'); }
        }
      }
    }

    if (restants === 0) {
      geste.depart = null;
      geste.bouge = false;
      if (vis.boite) vis.boite.classList.remove('geste');
      /* si la loupe est restée ouverte, on borne pour rester dedans */
      if (geste.zoom > 1) { bornerZoom(); appliquerTransform(); }
    } else if (restants === 1 && geste.depart && geste.depart.mode === 'pince') {
      /* un seul doigt relevé : on reprend en glisser normal */
      var reste = Array.from(geste.pointeurs.values())[0];
      geste.depart = { mode: 'doigt', x: reste.x, y: reste.y, t: Date.now(),
                       zoom: geste.zoom, tx: geste.tx, ty: geste.ty };
      geste.bouge = true;
    }
  }

  function zoomerAuPoint(x, y) {
    var c = centreImage();
    var z0 = geste.zoom, z1 = z0 > 1.2 ? 1 : 2.5;
    var localX = (x - c.x - geste.tx) / z0;
    var localY = (y - c.y - geste.ty) / z0;
    geste.zoom = z1;
    geste.tx = x - c.x - z1 * localX;
    geste.ty = y - c.y - z1 * localY;
    bornerZoom();
    appliquerTransform();
    geste.ignoreClic = true;
  }

  if (vis.boite) {
    vis.fermer.addEventListener('click', fermerVisionneuse);
    vis.precedent.addEventListener('click', function () { allerA(-1); });
    vis.suivant.addEventListener('click', function () { allerA(1); });
    vis.boite.addEventListener('click', function (e) {
      if (geste.ignoreClic) { geste.ignoreClic = false; return; }
      if (e.target === vis.boite) fermerVisionneuse();
    });

    /* gestes au doigt (et à la souris) sur toute la fenêtre */
    vis.boite.addEventListener('pointerdown', debuterGeste);
    window.addEventListener('pointermove', poursuivreGeste, { passive: true });
    window.addEventListener('pointerup', finirGeste);
    window.addEventListener('pointercancel', finirGeste);
    /* la molette agrandit la photo comme une loupe */
    vis.boite.addEventListener('wheel', function (e) {
      if (!vis.boite.classList.contains('ouverte')) return;
      e.preventDefault();
      var c = centreImage();
      var z0 = geste.zoom;
      var z1 = Math.max(1, Math.min(4, z0 * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      var localX = (e.clientX - c.x - geste.tx) / z0;
      var localY = (e.clientY - c.y - geste.ty) / z0;
      geste.zoom = z1;
      geste.tx = e.clientX - c.x - z1 * localX;
      geste.ty = e.clientY - c.y - z1 * localY;
      bornerZoom();
      appliquerTransform();
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if (!vis.boite.classList.contains('ouverte')) return;
      if (e.key === 'Escape')     fermerVisionneuse();
      if (e.key === 'ArrowLeft')  allerA(-1);
      if (e.key === 'ArrowRight') allerA(1);
    });

    /* Échap ferme aussi la fenêtre du film des souvenirs
       (en plus du ✕ en haut à droite et du clic en dehors).
       Si le film est en plein écran, Échap d'abord le fait
       sortir du plein écran — un second Échap ferme la fenêtre. */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var boiteFilm = document.getElementById('film');
      if (!boiteFilm || boiteFilm.hidden) return;
      if (document.fullscreenElement) return; // le 1er Échap sort du plein écran seul
      fermerFilm();
    });
  }

  /* ==========================================================
     9. FAMILLE & INVITÉS
     ========================================================== */
  function dessinerFamille() {
    var boite = $('#famille-liste');
    if (!boite) return;
    boite.innerHTML = '';

    FAM.forEach(function (bloc, i) {
      var section = document.createElement('div');
      section.className = 'bloc-famille apparait' + (i ? ' retard-1' : '');

      var titre = document.createElement('h3');
      titre.className = 'titre-famille';
      titre.textContent = bloc.titre;

      var trouvees = galerie.liste.filter(function (p) { return p.cat === bloc.categorie; });

      var note = document.createElement('p');
      note.className = 'note-famille';
      note.textContent = bloc.texte;

      section.appendChild(titre);
      section.appendChild(note);

      var grille = document.createElement('div');
      grille.className = 'grille-album';
      grille.addEventListener('click', function (e) {
        var v = e.target.closest('.vignette');
        if (!v) return;
        var idx = galerie.liste.indexOf(galerie.liste.filter(function (p) { return p.src === v.dataset.src; })[0]);
        if (idx > -1) ouvrirVisionneuse(idx, true);
      });

      if (trouvees.length) {
        trouvees.forEach(function (p) {
          var b = document.createElement('button');
          b.className = 'vignette';
          b.type = 'button';
          b.dataset.src = p.src;
          var im = document.createElement('img');
          poserPhoto(im, p.src, { sizes: '(max-width: 680px) 46vw, 240px' });
          im.alt = p.legende || bloc.titre;
          im.loading = 'lazy'; im.decoding = 'async';
          b.appendChild(im);
          if (p.legende) {
            var et = document.createElement('span');
            et.className = 'etiquette'; et.textContent = p.legende;
            b.appendChild(et);
          }
          grille.appendChild(b);
        });
      } else {
        var vide = document.createElement('div');
        vide.className = 'galerie-vide';
        vide.style.columnSpan = 'all';
        vide.innerHTML = '<div class="grand">👨‍👩‍👧‍👦</div>' +
          '<p>Les photos de ce groupe apparaîtront ici au fil des souvenirs.</p>';
        grille.appendChild(vide);
      }
      section.appendChild(grille);
      boite.appendChild(section);
    });
  }

  /* ==========================================================
     10. LIVRE D'OR (mots confiés aux mariés, soumis à validation)
     ========================================================== */
  (function livre() {
    var form = $('#formulaire-or');
    var sortie = $('#or-reponse');
    var bouton = $('#or-envoyer');
    if (!form) return;

    var URL_API = 'https://br-falling-lab-b9lsl3j6-souvenirs.compute.c-7.eu-central-1.aws.neon.tech';

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var nom = $('#or-nom').value.trim();
      var msg = $('#or-message').value.trim();

      if (!nom || !msg) {
        sortie.className = 'reponse-livre err';
        sortie.textContent = 'Merci d\'écrire votre nom et un petit message.';
        return;
      }
      bouton.disabled = true;
      sortie.className = 'reponse-livre';
      sortie.textContent = 'Envoi en cours…';

      var d = new FormData();
      d.append('auteur', nom);
      d.append('legende', msg);
      d.append('moment', 'Livre d’or');
      fetch(URL_API + '/souvenirs', { method: 'POST', body: d }).then(function (r) {
        if (!r.ok) return r.json().then(function (x) { throw new Error(x.erreur || 'Envoi impossible.'); });
        return r.json();
      }).then(function () {
        sortie.className = 'reponse-livre ok';
        sortie.textContent = 'Merci ' + nom + ' : votre mot est bien arrivé aux mariés. Il sera partagé après leur accord.';
        form.reset();
      }).catch(function (erreur) {
        sortie.className = 'reponse-livre err';
        sortie.textContent = erreur.message || 'L\'envoi a échoué. Veuillez réessayer dans quelques instants.';
      }).then(function () {
        bouton.disabled = false;
      });
    });
  })();

  /* ==========================================================
     11. ANIMATIONS AU DÉFILEMENT
     ========================================================== */
  var observateur = null;
  if ('IntersectionObserver' in window) {
    observateur = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          observateur.unobserve(e.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  }

  function observerApparitions() {
    $$('.apparait').forEach(function (el) {
      if (observateur) observateur.observe(el); else el.classList.add('visible');
    });
  }
  function apparaitreTout() {
    $$('.apparait').forEach(function (el) { el.classList.add('visible'); });
  }

  /* ==========================================================
     12. FILM DES SOUVENIRS (montage automatique)
     ----------------------------------------------------------
     Fabrique un petit film : titre, chaque photo défilée avec un
     léger effet de zoom, générique. Montage affiché en direct ;
     possibilité d'enregistrer la vidéo (WebM/MP4 selon navigateur),
     avec la musique choisie quand le navigateur le permet.
     ========================================================== */
  var film = null;

  function initFilm() {
    film = {
      boite:       $('#film'),
      canvas:      $('#film-canvas'),
      ctx:         $('#film-canvas') ? $('#film-canvas').getContext('2d') : null,
      apercu:      $('#film-apercu'),
      info:        $('#film-info'),
      lancer:      $('#film-lancer'),
      stop:        $('#film-stop'),
      enregistrer: $('#film-enregistrer'),
      fermer:      $('#film-fermer'),
      raf: 0,
      enCours: false,
      enregistreur: null,
      url: null
    };
    if (!film.boite || !film.canvas) return;

    $('#bouton-film').addEventListener('click', function () {
      var sujet = galerie.affichees.length ? galerie.affichees : galerie.liste;
      film.canvas.hidden = false;
      film.apercu.hidden = true;
      film.lancer.hidden = false;
      film.stop.hidden = true;
      film.enregistrer.hidden = true;
      film.info.textContent = 'Le film se fabrique avec les ' + sujet.length +
        ' photo(s) affichées actuellement. Astuce : choisissez d\'abord une catégorie ci-dessus' +
        ' (ex. « Portraits des mariés ») avant de rouvrir le film — c\'est alors celle-ci qui sera filmée.';
      film.boite.hidden = false;
    });
    film.fermer.addEventListener('click', fermerFilm);
    film.boite.addEventListener('click', function (e) { if (e.target === film.boite) fermerFilm(); });
    film.lancer.addEventListener('click', lancerFilm);
    film.stop.addEventListener('click', function () { terminerMontage('Film arrêté — voici votre vidéo.'); });
    film.enregistrer.addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = film.url;
      a.download = 'film-des-souvenirs.' + (film.extension || 'webm');
      document.body.appendChild(a);
      a.click();
      a.remove();
    });

    /* agrandissement plein écran de la séance de visionnage */
    film.agrandir = $('#film-agrandir');
    if (film.agrandir) {
      film.agrandir.addEventListener('click', function () { basculerEcran(film.boite.querySelector('.film-contenu')); });
    }
    /* double-clic sur le film ou sur l'aperçu : agrandir */
    film.canvas.addEventListener('dblclick', function () { basculerEcran(film.boite.querySelector('.film-contenu')); });
    film.apercu.addEventListener('dblclick', function () {
      // l'iPhone n'accepte le plein écran que pour une vraie vidéo
      if (film.apercu.webkitEnterFullscreen) { film.apercu.webkitEnterFullscreen(); return; }
      basculerEcran(film.boite.querySelector('.film-contenu'));
    });
  }

  /* plein écran : agrandit la séance de visionnage ; Échap pour rebasculer */
  function basculerEcran(cible) {
    if (!cible) return;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else if (cible.requestFullscreen) {
        cible.requestFullscreen().catch(function () {
          floater('Votre navigateur n\'a pas autorisé l\'agrandissement. Téléchargez la vidéo pour la voir en grand.');
        });
      } else {
        floater('Ce navigateur ne permet pas le plein écran. Téléchargez la vidéo pour la voir en grand.');
      }
    } catch (err) {
      floater('Ce navigateur ne permet pas le plein écran. Téléchargez la vidéo pour la voir en grand.');
    }
  }

  function fermerFilm() {
    if (film.enCours) terminerMontage(null);
    film.boite.hidden = true;
    if (film.url) { try { URL.revokeObjectURL(film.url); } catch (e) {} film.url = null; }
    film.canvas.hidden = false;
    film.apercu.hidden = true;
    film.lancer.hidden = false;
    film.stop.hidden = true;
    film.enregistrer.hidden = true;
  }

  function chargerImagePourFilm(src) {
    return new Promise(function (resoudre, rejeter) {
      var img = new Image();
      img.onload = function () { resoudre(img); };
      img.onerror = rejeter;
      /* les photos gérées en ligne viennent d'un autre domaine :
         CORS autorisé par l'API, sinon le film ne s'enregistre pas */
      if (/^https?:\/\//i.test(src) && location.origin && src.indexOf(location.origin) !== 0) {
        img.crossOrigin = 'anonymous';
      }
      img.src = src;
    });
  }

  function dessinerCouverture(ctx, img, w, h, zoom, decalX, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    /* « contain » : la photo entière reste dans le cadre (aucun visage
       coupé, même en portrait), posée sur le fond déjà rempli. */
    var r = Math.min(w / img.width, h / img.height) * zoom;
    var dw = img.width * r, dh = img.height * r;
    ctx.drawImage(img, (w - dw) / 2 + decalX, (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  /* couleur venue du réglage du site (tombe sur une valeur sûre si absente) */
  function couleurTheme(nom, defaut) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(nom);
      return (v || '').trim() || defaut;
    } catch (e) { return defaut; }
  }

  function dessinerCarte(ctx, w, h, lignes, petitDessus) {
    var cbf = couleurTheme('--bordeaux-f', '#4A121C');
    var cb  = couleurTheme('--bordeaux', '#6B1F2A');
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, cbf);
    g.addColorStop(.55, cb);
    g.addColorStop(1, cbf);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(201,162,39,.75)';
    ctx.lineWidth = Math.max(2, w * 0.002);
    ctx.strokeRect(w * 0.06, h * 0.08, w * 0.88, h * 0.84);

    ctx.fillStyle = 'rgba(251,245,236,.96)';
    ctx.textAlign = 'center';
    var taille = Math.round(h * 0.11);
    ctx.font = taille + 'px "Playfair Display", Georgia, serif';
    lignes.forEach(function (ligne, i) {
      ctx.fillText(ligne, w / 2, h * (petitDessus ? 0.34 : 0.40) + i * taille * 1.18);
    });
    ctx.restore();
  }

  function lancerFilm() {
    if (film.enCours) return;
    var photosF = (galerie.affichees.length ? galerie.affichees : galerie.liste).slice();
    if (!photosF.length) { film.info.textContent = 'Aucune photo disponible pour faire le film.'; return; }

    film.lancer.hidden = true;
    film.enregistrer.hidden = true;
    film.apercu.hidden = true;
    film.canvas.hidden = false;
    film.stop.hidden = false;
    film.info.textContent = 'Le film se prépare…';

    var W = 1128, H = 636;
    film.canvas.width = W;
    film.canvas.height = H;
    var ctx = film.ctx;

    Promise.all(photosF.map(function (p) { return chargerImagePourFilm(p.src); }))
      .then(function (imgs) {
        // la musique choisie (s'il y en a une) accompagne le film ;
        // on attend que le lanceur de musique ait répondu pour savoir
        // si une piste sonore peut être enregistrée avec la vidéo
        var lancerMusique = Promise.resolve();
        if (lecteur && lecteur.src && lecteur.error === null && lecteur.paused) {
          lecteur.currentTime = 0;
          lecteur.volume = 0.35;
          lancerMusique = lecteur.play().then(function () {
            boutonMusique.classList.add('actif');
          }).catch(function () { /* lecture refusée : film silencieux */ });
        }
        return lancerMusique.then(function () { return imgs; });
      })
      .then(function (imgs) {
        /* --- enregistrement (quand le navigateur le permet) --- */
        try {
          if (film.canvas.captureStream && window.MediaRecorder) {
            var typeChoisi = null;
            var flux = film.canvas.captureStream(30);
            /* WebM d'abord : le plus fiable sur Chrome et Edge ;
               MP4 ensuite pour Safari. */
            var types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
            types.some(function (t) {
              if (MediaRecorder.isTypeSupported(t)) { typeChoisi = t; return true; }
              return false;
            });
            /* la musique n'est enregistrée que si elle joue réellement :
               une piste venue d'un lecteur en erreur rend le fichier vide */
            if (lecteur && lecteur.captureStream && !lecteur.paused && !lecteur.error && lecteur.readyState >= 2) {
              try {
                lecteur.captureStream().getAudioTracks().forEach(function (t) { flux.addTrack(t); });
              } catch (err) { /* musique non enregistrable : film muet, c'est indiqué */ }
            }
            if (typeChoisi) {
              film.recording = new MediaRecorder(flux, { mimeType: typeChoisi });
              film.tranches = [];
              film.recording.ondataavailable = function (e) {
                if (e.data && e.data.size) film.tranches.push(e.data);
              };
              film.recording.start(1000);
            }
          }
        } catch (err) { /* pas d'enregistrement ici ; le film reste visible */ }

        /* --- chronologie --- */
        var TITRE = 3000, PHOTO = 3400, FADE = 650, FIN = 2800;
        var totalMs = TITRE + imgs.length * PHOTO + FIN;
        var debut = performance.now();
        film.enCours = true;
        var dernierAff = -1;

        function calque(t) { return t * t * (3 - 2 * t); }   // easing doux

        function image(t) {
          ctx.fillStyle = '#2B0A0F';
          ctx.fillRect(0, 0, W, H);

          if (t < TITRE) {
            dessinerCarte(ctx, W, H, ['Bosseno Josiane', '&', 'Olakiba Armand'], false);
            return;
          }
          if (t >= totalMs - FIN) {
            var d = REG.dateMariage ? new Date(REG.dateMariage) : null;
            var texteDate = d ? 'Le ' + d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Notre mariage';
            dessinerCarte(ctx, W, H, ['Deux vies, un amour,', 'une seule histoire à écrire.', texteDate], true);
            return;
          }

          var idx = Math.floor((t - TITRE) / PHOTO);
          var dans = (t - TITRE) - idx * PHOTO;
          var img = imgs[idx];
          var prochaine = imgs[idx + 1] || null;

          if (idx !== dernierAff) {
            dernierAff = idx;
            film.info.textContent = 'Souvenir ' + (idx + 1) + ' / ' + imgs.length + '…';
          }

          /* zoom très doux (4 % max) : avec le cadrage « contain »,
             la photo entière — donc tous les visages — reste visible */
          var sensibilite = calque(Math.min(1, dans / PHOTO));
          var zoom = (idx % 2 === 0) ? 1.0 + 0.04 * sensibilite : 1.04 - 0.04 * sensibilite;
          var decalX = (idx % 2 === 0 ? -1 : 1) * W * 0.012 * sensibilite;
          dessinerCouverture(ctx, img, W, H, zoom, decalX, 1);

          if (prochaine && dans > PHOTO - FADE) {
            var fondu = calque((dans - (PHOTO - FADE)) / FADE);
            densiteCouverture(ctx, prochaine, W, H, 1.03, 0, fondu);
          }

          /* voile doré léger pour l'esthétique du film */
          ctx.save();
          ctx.fillStyle = 'rgba(74,18,28,0.08)';
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }

        function boucle() {
          if (!film.enCours) return;
          var t = performance.now() - debut;
          image(t);
          if (t >= totalMs) {
            terminerMontage('Film terminé ! Voici votre vidéo de souvenirs.');
            return;
          }
        }
        /* moteur à chronomètre (plus fiable que l'animation-rAF :
           fonctionne aussi quand le navigateur limite requestAnimationFrame) */
        film.raf = setInterval(boucle, 33);
      })
      .catch(function () {
        film.info.textContent = 'Certaines photo(s) n\'ont pas pu être lues pour le film.';
        film.lancer.hidden = false;
        film.stop.hidden = true;
      });
  }

  function densiteCouverture(ctx, img, w, h, zoom, decalX, alpha) {
    /* alias volontaire de dessinerCouverture pour un appel plus lisible au fondu */
    dessinerCouverture(ctx, img, w, h, zoom, decalX, alpha);
  }

  function terminerMontage(message) {
    if (!film.enCours) return;
    film.enCours = false;
    if (film.raf) { clearInterval(film.raf); film.raf = 0; }
    if (lecteur && !lecteur.paused) {
      lecteur.pause();
      boutonMusique.classList.remove('actif');
    }
    if (film.recording && film.recording.state !== 'inactive') {
      film.recording.onstop = function () {
        var blob = new Blob(film.tranches || [], { type: film.recording.mimeType || 'video/webm' });
        if (blob.size) {
          if (film.url) { try { URL.revokeObjectURL(film.url); } catch (e) {} }
          film.url = URL.createObjectURL(blob);
          film.extension = (film.recording.mimeType || '').indexOf('mp4') !== -1 ? 'mp4' : 'webm';
          film.canvas.hidden = true;
          film.apercu.hidden = false;
          film.apercu.src = film.url;
          film.enregistrer.hidden = false;
          film.stop.hidden = true;
          film.info.textContent = message + ' Format : ' + film.extension.toUpperCase() + '.';
        } else {
          film.lancer.hidden = false;
          film.stop.hidden = true;
          film.info.textContent = 'Le film s\'est bien affiché.' +
            ' Le navigateur n\'a pas enregistré d\'images cette fois-ci —' +
            ' réessayez en gardant cette page bien visible à l\'écran pendant tout le film.';
        }
      };
      film.recording.stop();
    } else {
      film.canvas.hidden = false;
      film.apercu.hidden = true;
      film.lancer.hidden = false;
      film.stop.hidden = true;
      film.info.textContent = 'Film terminé. ' +
        'Ce navigateur ne permet pas d\'enregistrer la vidéo : utilisez Chrome ou Edge pour exporter le fichier.';
    }
  }

  /* ---------- Réglages : harmonie de couleurs ----------
     Des palettes sobres et professionnelles uniquement.
     Le choix est conservé sur l'appareil (localStorage). */
  var THEMES = {
    /* Blanc ivoire, filets dorés, fleurs roses et dorées — l'invitation premium */
    premium: { vars: {
      '--bordeaux': '#85662E', '--bordeaux-f': '#6B511F',
      '--dore': '#C9A227', '--dore-clair': '#E6CE96',
      '--creme': '#FFFDF8', '--beige': '#FBF6EC', '--beige-foncé': '#F4EBDC',
      '--encre': '#3B3226', '--texte-doux': '#756955',
      '--rose-sakura': '#F7E1E8', '--rose-poudre': '#EEC7D1',
      '--rose-profond': '#C97E95', '--rose-ivoire': '#FFF8F9',
      '--ivoire': '#FFFDF8', '--champagne': '#F3E7D2', '--or-doux': '#C9A227',
      '--fleur-rose': '#F5CFDA', '--fleur-rouge': '#D9A55B',
      '--ombre': '0 14px 34px rgba(138, 107, 51, .10)',
      '--ombre-forte': '0 20px 50px rgba(138, 107, 51, .16)' } },
    sakura: { vars: {
      '--bordeaux': '#B85C78', '--bordeaux-f': '#8A3A56',
      '--dore': '#C8A96B', '--dore-clair': '#E4CFA8',
      '--creme': '#FFFCF8', '--beige': '#FFF1F5', '--beige-foncé': '#F8E3EA',
      '--encre': '#49343D', '--texte-doux': '#8D747E',
      '--ombre': '0 14px 34px rgba(184, 92, 120, .10)',
      '--ombre-forte': '0 20px 50px rgba(184, 92, 120, .16)' } },
    champagne: { vars: {
      '--bordeaux': '#B85C78', '--bordeaux-f': '#8A3A56',
      '--dore': '#C8A96B', '--dore-clair': '#E4CFA8',
      '--creme': '#FFF6EC', '--beige': '#E8D7C3', '--beige-foncé': '#EFD9C4',
      '--encre': '#49343D', '--texte-doux': '#8D747E',
      '--ombre': '0 14px 34px rgba(200, 169, 107, .14)',
      '--ombre-forte': '0 20px 50px rgba(200, 169, 107, .20)' } },
    ivoire: { vars: {
      '--bordeaux': '#A98B50', '--bordeaux-f': '#876B33',
      '--dore': '#C8A96B', '--dore-clair': '#E4CFA8',
      '--creme': '#FFFCF8', '--beige': '#F6EFE4', '--beige-foncé': '#EDE3D2',
      '--encre': '#493B33', '--texte-doux': '#8C7F70',
      '--ombre': '0 14px 34px rgba(200, 169, 107, .14)',
      '--ombre-forte': '0 20px 50px rgba(200, 169, 107, .20)' } },
    profond: { vars: {
      '--bordeaux': '#9E4462', '--bordeaux-f': '#7C2F4A',
      '--dore': '#C8A96B', '--dore-clair': '#E4CFA8',
      '--creme': '#FFFCF8', '--beige': '#FFF1F5', '--beige-foncé': '#F8E3EA',
      '--encre': '#49343D', '--texte-doux': '#8D747E',
      '--rose-sakura': '#F8E3EA', '--rose-poudre': '#E0B6C2',
      '--rose-profond': '#9E4462', '--rose-ivoire': '#FFF6F0',
      '--ivoire': '#FFFCF8', '--champagne': '#E8D7C3', '--or-doux': '#C8A96B',
      '--ombre': '0 14px 34px rgba(158, 68, 98, .12)',
      '--ombre-forte': '0 20px 50px rgba(158, 68, 98, .18)' } },
    /* Rouge bordeaux profond + filets dorés — la demande des mariés */
    bordeaux: { vars: {
      '--bordeaux': '#8A1B2C', '--bordeaux-f': '#5E1020',
      '--dore': '#C9A227', '--dore-clair': '#E4CFA8',
      '--creme': '#FFF9F6', '--beige': '#F9EDE9', '--beige-foncé': '#F3DCD6',
      '--encre': '#3A2328', '--texte-doux': '#8A6E72',
      '--rose-sakura': '#F3DCD6', '--rose-poudre': '#E8C4BE',
      '--rose-profond': '#8A1B2C', '--rose-ivoire': '#FFF6F3',
      '--ivoire': '#FFF9F6', '--champagne': '#F0E4D8', '--or-doux': '#C9A227',
      '--ombre': '0 14px 34px rgba(138, 27, 44, .12)',
      '--ombre-forte': '0 20px 50px rgba(138, 27, 44, .18)' } },
    /* Noir & blanc chic — élégance monochrome, photos de mariage par monsieur et madame */
    noiretblanc: { vars: {
      '--bordeaux': '#1C1C1E', '--bordeaux-f': '#0A0A0B',
      '--dore': '#A8A29A', '--dore-clair': '#CFCBC4',
      '--creme': '#FAFAF8', '--beige': '#F0EFED', '--beige-foncé': '#E4E3E1',
      '--encre': '#161618', '--texte-doux': '#6E6E73',
      '--rose-sakura': '#ECE9E4', '--rose-poudre': '#DBDAD5',
      '--rose-profond': '#1C1C1E', '--rose-ivoire': '#FAFAF8',
      '--ivoire': '#FAFAF8', '--champagne': '#E8E6E2', '--or-doux': '#A8A29A',
      '--ombre': '0 14px 34px rgba(0, 0, 0, .14)',
      '--ombre-forte': '0 20px 50px rgba(0, 0, 0, .20)' } },
    floral: { vars: {
      '--bordeaux': '#C2185B', '--bordeaux-f': '#85123D', '--dore': '#D2A257', '--dore-clair': '#EBD3A8',
      '--creme': '#FFFEFC', '--beige': '#FFF0F4', '--beige-foncé': '#F7DEE6',
      '--encre': '#452C35', '--texte-doux': '#846A76', '--rose-sakura': '#FFE0E8', '--rose-poudre': '#E9B2C1',
      '--rose-profond': '#C2185B', '--rose-ivoire': '#FFF8FA', '--ivoire': '#FFFEFC', '--champagne': '#F3E5D2', '--or-doux': '#D2A257',
      '--ombre': '0 14px 34px rgba(194, 24, 91, .11)', '--ombre-forte': '0 20px 50px rgba(194, 24, 91, .17)' } },
    pivoine: { vars: {
      '--bordeaux': '#A84368', '--bordeaux-f': '#752B49', '--dore': '#D7A6B3', '--dore-clair': '#EBD0D7',
      '--creme': '#FFFCFD', '--beige': '#F8E9EE', '--beige-foncé': '#F0DCE4',
      '--encre': '#452F38', '--texte-doux': '#846F78', '--rose-sakura': '#F8DCE5', '--rose-poudre': '#DFAFBE',
      '--rose-profond': '#A84368', '--rose-ivoire': '#FFF7F9', '--ivoire': '#FFFCFD', '--champagne': '#F0E3DF', '--or-doux': '#D7A6B3',
      '--ombre': '0 14px 34px rgba(168, 67, 104, .11)', '--ombre-forte': '0 20px 50px rgba(168, 67, 104, .17)' } },
    corail: { vars: {
      '--bordeaux': '#D4555F', '--bordeaux-f': '#A93643', '--dore': '#D9A653', '--dore-clair': '#EAD2A6',
      '--creme': '#FFFEFB', '--beige': '#FFF0EA', '--beige-foncé': '#F8DED5',
      '--encre': '#493236', '--texte-doux': '#8A7072', '--rose-sakura': '#FFD9D5', '--rose-poudre': '#EAB0AC',
      '--rose-profond': '#D4555F', '--rose-ivoire': '#FFF8F5', '--ivoire': '#FFFEFB', '--champagne': '#F2E4D4', '--or-doux': '#D9A653',
      '--ombre': '0 14px 34px rgba(212, 85, 95, .11)', '--ombre-forte': '0 20px 50px rgba(212, 85, 95, .17)' } },
    lavande: { vars: {
      '--bordeaux': '#76547D', '--bordeaux-f': '#50375A', '--dore': '#C6A5BE', '--dore-clair': '#E3CFDF',
      '--creme': '#FFFCFF', '--beige': '#F1EAF5', '--beige-foncé': '#E8DDED',
      '--encre': '#362F3B', '--texte-doux': '#776E7D', '--rose-sakura': '#F4E7F3', '--rose-poudre': '#DCC6DD',
      '--rose-profond': '#76547D', '--rose-ivoire': '#FCF8FC', '--ivoire': '#FFFCFF', '--champagne': '#EEE6ED', '--or-doux': '#C6A5BE',
      '--ombre': '0 14px 34px rgba(118, 84, 125, .11)', '--ombre-forte': '0 20px 50px rgba(118, 84, 125, .17)' } },
    sauge: { vars: {
      '--bordeaux': '#687B60', '--bordeaux-f': '#465541', '--dore': '#CBAA77', '--dore-clair': '#E4D2B0',
      '--creme': '#FFFEFA', '--beige': '#EEF1E9', '--beige-foncé': '#E1E7DA',
      '--encre': '#343A32', '--texte-doux': '#737B70', '--rose-sakura': '#F3E7E5', '--rose-poudre': '#DCC5C1',
      '--rose-profond': '#687B60', '--rose-ivoire': '#FBFCF8', '--ivoire': '#FFFEFA', '--champagne': '#EEE7D9', '--or-doux': '#CBAA77',
      '--ombre': '0 14px 34px rgba(104, 123, 96, .11)', '--ombre-forte': '0 20px 50px rgba(104, 123, 96, .17)' } },
    bleuNuit: { vars: {
      '--bordeaux': '#40516F', '--bordeaux-f': '#29354C', '--dore': '#D2B56C', '--dore-clair': '#E8D7A8',
      '--creme': '#FFFEFC', '--beige': '#EEF1F7', '--beige-foncé': '#E1E7F0',
      '--encre': '#2E3542', '--texte-doux': '#707988', '--rose-sakura': '#E9EAF2', '--rose-poudre': '#C5CBD9',
      '--rose-profond': '#40516F', '--rose-ivoire': '#F9FAFC', '--ivoire': '#FFFEFC', '--champagne': '#EEE9DC', '--or-doux': '#D2B56C',
      '--ombre': '0 14px 34px rgba(64, 81, 111, .11)', '--ombre-forte': '0 20px 50px rgba(64, 81, 111, .17)' } }
  };

  function appliquerTheme(cle) {
    var t = THEMES[cle];
    if (!t) return;
    Object.keys(t.vars).forEach(function (k) {
      document.documentElement.style.setProperty(k, t.vars[k]);
    });
    document.documentElement.setAttribute('data-theme', cle);
    garantirTextesAA();
    try { localStorage.setItem('theme-couleur', cle); } catch (e) {}
    var boutons = document.querySelectorAll('.reglage-theme');
    for (var i = 0; i < boutons.length; i++) {
      boutons[i].classList.toggle('actif', boutons[i].getAttribute('data-theme') === cle);
    }
  }

  /* ---------- Choix personnel de couleurs ----------
     Deux teintes choisies ; les nuances sombres, claires et les
     ombres sont calculées automatiquement pour garder la tenue. */
  function hexVersRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
    if (!m) return null;
    var n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function assombrir(hex, facteur) {
    var c = hexVersRgb(hex);
    if (!c) return '#4A121C';
    var f = function (v) { return Math.max(0, Math.round(v * (1 - facteur))); };
    return 'rgb(' + f(c.r) + ',' + f(c.g) + ',' + f(c.b) + ')';
  }
  function eclaircir(hex, part) {
    var c = hexVersRgb(hex);
    if (!c) return '#E6C877';
    var f = function (v) { return Math.min(255, Math.round(v + (255 - v) * part)); };
    return 'rgb(' + f(c.r) + ',' + f(c.g) + ',' + f(c.b) + ')';
  }

  function assombrirRgb(hex, facteur) {
    var c = hexVersRgb(hex);
    if (!c) return { r: 74, g: 18, b: 28 };
    var f = function (v) { return Math.max(0, Math.round(v * (1 - facteur))); };
    return { r: f(c.r), g: f(c.g), b: f(c.b) };
  }

  /* ---------- Garde-fou de contraste (WCAG AA) ----------
     Une couleur de texte trop claire sur le fond est automatiquement
     assombrie (ou éclaircie) jusqu'à 4,5:1 : aucune palette mémorisée
     ne peut rendre un texte illisible. */
  function versRgb(val) {
    var h = hexVersRgb(val);
    if (h) return h;
    var m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec((val || '').trim());
    return m ? { r: +m[1], g: +m[2], b: +m[3] } : null;
  }
  /* convertit n'importe quelle couleur lue (#rrggbb ou rgb()) en #rrggbb :
     les <input type="color"> n'acceptent que ce format */
  function versHex(val) {
    var c = versRgb(val);
    if (!c) return null;
    var h = function (v) { var s = v.toString(16); return s.length < 2 ? '0' + s : s; };
    return '#' + h(c.r) + h(c.g) + h(c.b);
  }
  function lumRgb(c) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function corrigerContraste(couleur, fond) {
    var fg = versRgb(couleur), bg = versRgb(fond);
    if (!fg || !bg) return couleur;
    var ratio = function (a, b) {
      var l1 = lumRgb(a), l2 = lumRgb(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    var c = { r: fg.r, g: fg.g, b: fg.b };
    var sombre = lumRgb(c) < lumRgb(bg); /* texte plus sombre : on assombrit encore */
    for (var i = 0; i < 40 && ratio(c, bg) < 4.5; i++) {
      var p = sombre ? 0.93 : 1.07;
      c = {
        r: Math.max(0, Math.min(255, Math.round(c.r * p))),
        g: Math.max(0, Math.min(255, Math.round(c.g * p))),
        b: Math.max(0, Math.min(255, Math.round(c.b * p)))
      };
      if (!sombre && c.r === 255 && c.g === 255 && c.b === 255) break;
      if (sombre && c.r === 0 && c.g === 0 && c.b === 0) break;
    }
    return 'rgb(' + c.r + ',' + c.g + ',' + c.b + ')';
  }
  function garantirTextesAA() {
    var rs = document.documentElement.style;
    var fond = (rs.getPropertyValue('--beige') || rs.getPropertyValue('--creme') || '#FBF6EC').trim();
    var doux = (rs.getPropertyValue('--texte-doux') || '').trim() || '#756955';
    var encre = (rs.getPropertyValue('--encre') || '').trim() || '#3B3226';
    rs.setProperty('--texte-doux', corrigerContraste(doux, fond));
    rs.setProperty('--encre', corrigerContraste(encre, fond));
    /* Le brun doré sert de texte sur le fond crème teinté par le
       dégradé du héro (#F7EFE0), plus sombre que le crème du site :
       on le pousse jusqu'à AA sur la surface claire la plus foncée.
       Il sert aussi de fond (texte blanc dessus) — l'assombrir
       n'amoindrit donc jamais le contraste. */
    var principale = (rs.getPropertyValue('--bordeaux') || '').trim() || '#85662E';
    rs.setProperty('--bordeaux', corrigerContraste(principale, '#F4EBDC'));
    /* Mode sombre : l'or des titres et l'accent doré des textes sont posés
       en variables en ligne — on les pousse jusqu'à AA sur le fond réel.
       En mode claire ces variables ne sont pas définies en ligne : le
       repli CSS (var(--bordeaux)) reprend la main, comportement inchangé. */
    var doreT = (rs.getPropertyValue('--dore-texte') || '').trim();
    if (doreT) rs.setProperty('--dore-texte', corrigerContraste(doreT, fond));
    var accentT = (rs.getPropertyValue('--bordeaux-texte') || '').trim();
    if (accentT) rs.setProperty('--bordeaux-texte', corrigerContraste(accentT, fond));
    /* on en profite pour resynchroniser les teintes des pétales */
    poserFleurs();
  }
  window.garantirTextesAA = garantirTextesAA;

  /* ---------- Pétales : les fleurs suivent l'harmonie ----------
     Les teintes des fleurs qui tombent sont dérivées de la palette
     en cours (rose poudré, or, bordeaux…) : avec « rose blanc », les
     pétales descendent en rose ; en noir & blanc, en gris, etc. */
  function poserFleurs() {
    var rs = document.documentElement.style;
    var rose = (rs.getPropertyValue('--rose-poudre') ||
                rs.getPropertyValue('--rose-sakura') ||
                rs.getPropertyValue('--champagne') || '#F5CFDA').trim();
    var dore = (rs.getPropertyValue('--dore') || '#D9A55B').trim();
    rs.setProperty('--fleur-rose', eclaircir(rose, .45));
    rs.setProperty('--fleur-rose-clair', eclaircir(rose, .7));
    rs.setProperty('--fleur-rouge', dore);
    rs.setProperty('--fleur-rouge-clair', eclaircir(dore, .45));
  }

  function appliquerPersonalise(principale, accent, choixVisiteur) {
    if (!hexVersRgb(principale) || !hexVersRgb(accent)) return false;
    var foncen  = assombrir(principale, .34);
    var accentC = eclaircir(accent, .35);
    var ombreRg = assombrirRgb(principale, .34);
    var ombre   = '0 16px 44px rgba(' + ombreRg.r + ',' + ombreRg.g + ',' + ombreRg.b + ',.12)';
    var ombreF  = '0 22px 60px rgba(' + ombreRg.r + ',' + ombreRg.g + ',' + ombreRg.b + ',.20)';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.setProperty('--bordeaux', principale);
    document.documentElement.style.setProperty('--bordeaux-f', foncen);
    document.documentElement.style.setProperty('--dore', accent);
    document.documentElement.style.setProperty('--dore-clair', accentC);
    document.documentElement.style.setProperty('--ombre', ombre);
    document.documentElement.style.setProperty('--ombre-forte', ombreF);
    try {
      localStorage.setItem('theme-couleur', 'perso');
      localStorage.setItem('theme-perso', JSON.stringify({ p: principale, a: accent }));
      /* Si c'est la personne elle-même qui a choisi (panneau de
         réglages), on garde SON choix pour ses prochaines visites :
         il doit survivre à la fermeture du navigateur et primer sur
         la palette publiée par les mariés. */
      if (choixVisiteur) {
        localStorage.setItem('theme-visiteur', JSON.stringify({ p: principale, a: accent }));
      }
    } catch (e) {}
    var boutons = document.querySelectorAll('.reglage-theme');
    for (var i = 0; i < boutons.length; i++) boutons[i].classList.remove('actif');
    poserFleurs();
    return true;
  }

  function initReglages() {
    var bouton = $('#reglages');
    var panneau = $('#panneau-reglages');
    if (!bouton || !panneau) return;
    bouton.addEventListener('click', function () { panneau.hidden = !panneau.hidden; });
    $('#reglages-fermer').addEventListener('click', function () { panneau.hidden = true; });
    /* Fermeture en cliquant n'importe où à l'extérieur du panneau :
       un clic sur le bouton ⚙ lui-même est ignoré (il refermerait
       aussitôt la boîte que ce même clic vient d'ouvrir). */
    document.addEventListener('click', function (e) {
      if (panneau.hidden) return;
      if (panneau.contains(e.target) || bouton.contains(e.target)) return;
      panneau.hidden = true;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panneau.hidden) panneau.hidden = true;
    });
    var liste = panneau.querySelectorAll('.reglage-theme');
    for (var i = 0; i < liste.length; i++) {
      liste[i].addEventListener('click', function () { choisirHarmonie(this.getAttribute('data-theme')); });
    }

    /* mode d'affichage : automatique / clair / sombre (mode-sombre.js) */
    var ms = window.modeSombre;
    var modes = panneau.querySelectorAll('.reglage-mode');
    var majModeUI = function () {
      if (!ms) return;
      for (var k = 0; k < modes.length; k++) {
        modes[k].classList.toggle('actif', modes[k].getAttribute('data-mode') === ms.lireMode());
      }
    };
    for (var m = 0; m < modes.length; m++) {
      modes[m].addEventListener('click', function () { ms.definirMode(this.getAttribute('data-mode')); });
    }
    if (ms) {
      ms.onChangement(function () {
        if (ms.estSombre()) garantirTextesAA();
        else restaurerThemeCouleur();
        majModeUI();
      });
    }
    majModeUI();

    /* choix personnel */
    var inpP = $('#couleur-principale'), inpA = $('#couleur-accent');
    if (inpP && inpA) {
      bouton.addEventListener('click', function () {
        if (!panneau.hidden) {
          // à l'ouverture : les sélecteurs montrent la tenue actuelle
          var cs = getComputedStyle(document.documentElement);
          inpP.value = versHex(cs.getPropertyValue('--bordeaux')) || '#6B1F2A';
          inpA.value = versHex(cs.getPropertyValue('--dore')) || '#C9A227';
        }
      });
      $('#couleur-appliquer').addEventListener('click', function () {
        if (window.modeSombre) window.modeSombre.definirMode('clair');
        var ok = appliquerPersonalise(inpP.value, inpA.value, true);
        if (!ok) floater('Choix impossible : ces teintes ne sont pas reconnues. Prenez plutôt une couleur franche.');
      });
      $('#couleur-reset').addEventListener('click', function () { choisirHarmonie('premium'); });
    }

    /* restauration : le mode sombre garde la main, sinon l'harmonie choisie */
    if (ms && ms.estSombre()) garantirTextesAA();
    else restaurerThemeCouleur();
  }

  /* Choix d'une harmonie : un choix de couleur explicite repasse
     en affichage clair (le visiteur veut voir sa couleur).
     Choisir une harmonie du site = abandonner sa couleur
     personnelle : on efface alors le choix enregistré. */
  function choisirHarmonie(cle) {
    if (window.modeSombre) window.modeSombre.definirMode('clair');
    try { localStorage.removeItem('theme-visiteur'); } catch (e) {}
    appliquerTheme(cle);
  }

  /* couleurs étendues publiées par les mariés (fond, surface,
     textes) : appliquées par-dessus l'harmonie choisie */
  function appliquerEtendu() {
    try {
      var ext = JSON.parse(localStorage.getItem('theme-etendu') || 'null');
      if (!ext) return;
      var r = document.documentElement.style;
      if (ext.fond)    { r.setProperty('--creme', ext.fond); r.setProperty('--blanc', ext.fond); }
      if (ext.surface) {
        r.setProperty('--beige', ext.surface);
        r.setProperty('--beige-foncé', eclaircir(ext.surface, .12));
      }
      if (ext.texte) r.setProperty('--encre', ext.texte);
      if (ext.doux)  r.setProperty('--texte-doux', ext.doux);
      garantirTextesAA();
    } catch (e) {}
  }

  function restaurerThemeCouleur() {
    /* 1) La couleur PERSONNELLE de la personne (panneau de réglages)
          gagne sur tout le reste : elle a été choisie sur son
          appareil et doit lui survivre, même après fermeture du
          navigateur. */
    try {
      var visiteur = JSON.parse(localStorage.getItem('theme-visiteur') || 'null');
      if (visiteur && appliquerPersonalise(visiteur.p, visiteur.a)) {
        appliquerEtendu();
        return;
      }
    } catch (e) {}

    /* 2) sinon la palette publiée par les mariés (ou l'harmonie
          nommée du site) */
    var sauve = null;
    try { sauve = localStorage.getItem('theme-couleur'); } catch (e) {}
    if (sauve === 'perso') {
      try {
        var perso = JSON.parse(localStorage.getItem('theme-perso') || 'null');
        if (perso && appliquerPersonalise(perso.p, perso.a)) {
          appliquerEtendu();
          return;
        }
      } catch (e) {}
    }
    appliquerTheme(THEMES[sauve] ? sauve : 'premium');
  }

  function initBoutonHaut() {
    var bouton = $('#bouton-haut');
    if (!bouton) return;
    bouton.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    window.addEventListener('scroll', function () {
      bouton.classList.toggle('visible', window.scrollY > 220);
    }, { passive: true });
    if (window.scrollY > 220) bouton.classList.add('visible');
  }

  /* ==========================================================
     13. NOUVEAUTÉS — le fil des dernières arrivées
     ----------------------------------------------------------
     Deux sources, deux rythmes : les souvenirs publiés (datés,
     venant du serveur) et les dernières photos rangées dans
     l'album. Le fil se rafraîchit tout seul pendant la visite.
     ========================================================== */
  var API = 'https://br-falling-lab-b9lsl3j6-souvenirs.compute.c-7.eu-central-1.aws.neon.tech';

  /* ---------- Compteur de visites (Étape 11) ----------
     Un simple entier anonyme, envoyé UNE SEULE FOIS par session de
     navigation. Ni nom, ni adresse IP, ni identifiant d'appareil :
     le serveur ne reçoit qu'un « oui, quelqu'un est passé ». */
  try {
    if (!sessionStorage.getItem('visite-comptee')) {
      sessionStorage.setItem('visite-comptee', '1');
      fetch(API + '/visites', { method: 'POST', cache: 'no-store' }).catch(function () {});
    }
  } catch (e) {}

  function dateDeSouvenir(s) {
    var iso = (s && (s.cree_le || s.date_prise)) || '';
    if (!iso) return null;
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  function jourMois(d) {
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }

  function dessinerFil(souvenirs) {
    var liste = $('#fil-liste');
    var vide = $('#fil-vide');
    if (!liste) return;

    var recents = (souvenirs || []).slice(0, 6);
    var photos = galerie.liste.slice(-6).reverse();
    liste.innerHTML = '';

    if (!recents.length && !photos.length) {
      if (vide) vide.hidden = false;
      return;
    }
    if (vide) vide.hidden = true;

    function groupe(titre) {
      var li = document.createElement('li');
      li.className = 'fil-groupe';
      li.textContent = titre;
      liste.appendChild(li);
    }

    /* --- les souvenirs déposés par vos proches --- */
    if (recents.length) {
      groupe('Les derniers souvenirs');
      recents.forEach(function (s) {
        var d = dateDeSouvenir(s);
        var neuf = d && (Date.now() - d.getTime()) < 3 * 86400000;

        var item = document.createElement('li');
        item.className = 'fil-entree apparait';

        var bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'fil-ouvrir';

        if (s.photo_url) {
          var img = document.createElement('img');
          img.src = API + s.photo_url;
          img.alt = s.legende || ('Souvenir de ' + (s.auteur || 'vos proches'));
          img.loading = 'lazy';
          img.decoding = 'async';
          bouton.appendChild(img);
        } else {
          var pastille = document.createElement('span');
          pastille.className = 'fil-pastille';
          pastille.setAttribute('aria-hidden', 'true');
          pastille.textContent = '♥';
          bouton.appendChild(pastille);
        }

        var texte = document.createElement('span');
        texte.className = 'fil-texte';

        var titre = document.createElement('span');
        titre.className = 'fil-titre';
        titre.textContent = (neuf ? 'Nouveau · ' : '') +
          (s.type === 'texte' ? 'Un message de ' : 'Un souvenir de ') +
          (s.auteur || 'vos proches');

        var corps = document.createElement('span');
        corps.className = 'fil-corps';
        corps.textContent = s.legende || s.moment || 'Un souvenir confié aux mariés.';

        var quand = document.createElement('span');
        quand.className = 'fil-quand';
        quand.textContent = d ? jourMois(d) : (s.moment || 'Récemment');

        texte.appendChild(titre);
        texte.appendChild(corps);
        texte.appendChild(quand);
        bouton.appendChild(texte);

        bouton.addEventListener('click', function () {
          var cible = s.type === 'texte' ? $('#mur-messages') : $('#souvenirs');
          if (cible) cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        item.appendChild(bouton);
        liste.appendChild(item);
      });
    }

    /* --- les dernières photos rangées dans l'album ---
       On regroupe par catégorie : une seule entrée (un seul titre)
       par rubrique, au lieu d'afficher « Photos de groupe » ou
       « Moments de joie » autant de fois qu'il y a de photos. */
    if (photos.length) {
      var blocs = [];
      var rangs = {};
      photos.forEach(function (p) {
        var id = p.cat || 'meilleurs';
        if (!rangs[id]) {
          rangs[id] = { cat: id, photos: [] };
          blocs.push(rangs[id]);
        }
        rangs[id].photos.push(p);
      });

      groupe('Les dernières photos de l\u2019album');
      blocs.forEach(function (bloc) {
        var item = document.createElement('li');
        item.className = 'fil-entree apparait';

        var bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'fil-ouvrir';

        /* une seule vignette (la plus récente) + un compteur :
           la largeur reste celle d'avant, rien ne déborde sur 360 px */
        var vignette = document.createElement('span');
        vignette.className = 'fil-vignettes';

        var img = document.createElement('img');
        poserPhoto(img, bloc.photos[0].src, { sizes: '76px' });
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        vignette.appendChild(img);

        if (bloc.photos.length > 1) {
          var plus = document.createElement('span');
          plus.className = 'fil-plus';
          plus.setAttribute('aria-hidden', 'true');
          plus.textContent = '+' + (bloc.photos.length - 1);
          vignette.appendChild(plus);
        }
        bouton.appendChild(vignette);

        var texte = document.createElement('span');
        texte.className = 'fil-texte';

        var titre = document.createElement('span');
        titre.className = 'fil-titre';
        titre.textContent = nomCategorie(bloc.cat);

        var corps = document.createElement('span');
        corps.className = 'fil-corps';
        corps.textContent = bloc.photos[0].legende || 'Une photo de plus dans notre album.';

        var quand = document.createElement('span');
        quand.className = 'fil-quand';
        quand.textContent = (bloc.photos.length > 1
          ? bloc.photos.length + ' photos · '
          : '') + 'Voir l\u2019album';

        texte.appendChild(titre);
        texte.appendChild(corps);
        texte.appendChild(quand);
        bouton.appendChild(texte);

        bouton.addEventListener('click', function () {
          ouvrirAlbum(bloc.cat);
        });

        item.appendChild(bouton);
        liste.appendChild(item);
      });
    }

    observerApparitions();
  }

  /* ==========================================================
     14. LES ALBUMS — une carte par catégorie, avec sa couverture
     ========================================================== */
  function selectionnerFiltre(cat) {
    $$('#filtres .filtre').forEach(function (b) {
      b.classList.toggle('actif', b.dataset.cat === cat);
    });
    appliquerFiltre(cat);
  }

  function ouvrirAlbum(cat) {
    var champ = $('#cherche');
    if (champ && champ.value) {
      champ.value = '';
      reactionRecherche('');
    }
    selectionnerFiltre(cat);
    var section = $('#galerie');
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var bouton = $('#filtres .filtre[data-cat="' + cat + '"]');
    if (bouton) setTimeout(function () { bouton.focus({ preventScroll: true }); }, 420);
  }

  function construireAlbums() {
    var boite = $('#albums-liste');
    if (!boite) return;
    boite.innerHTML = '';

    var comptes = {};
    galerie.liste.forEach(function (p) { comptes[p.cat] = (comptes[p.cat] || 0) + 1; });

    var entrees = [];
    if (galerie.liste.length) {
      entrees.push({ id: 'tout', nom: 'Tout l\u2019album', total: galerie.liste.length });
    }
    CATS.forEach(function (c) {
      if (comptes[c.id]) entrees.push({ id: c.id, nom: c.nom, total: comptes[c.id] });
    });

    entrees.forEach(function (e) {
      var carte = document.createElement('article');
      carte.className = 'carte-album apparait';

      var couverture = e.id === 'tout'
        ? galerie.liste[0]
        : galerie.liste.filter(function (p) { return p.cat === e.id; })[0];

      var cadre = document.createElement('div');
      cadre.className = 'album-couverture';
      if (couverture) {
        var img = document.createElement('img');
        poserPhoto(img, couverture.src, { sizes: '(max-width: 680px) 92vw, 300px' });
        img.alt = 'Couverture de l\u2019album ' + e.nom;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.addEventListener('error', function () { cadre.classList.add('sans-image'); });
        cadre.appendChild(img);
      } else {
        cadre.classList.add('sans-image');
      }

      var corps = document.createElement('div');
      corps.className = 'album-corps';

      var titre = document.createElement('h3');
      titre.textContent = e.nom;

      var compte = document.createElement('p');
      compte.className = 'album-compte';
      compte.textContent = e.total + (e.total > 1 ? ' photos' : ' photo');

      var ouvrir = document.createElement('button');
      ouvrir.type = 'button';
      ouvrir.className = 'album-ouvrir';
      ouvrir.textContent = 'Ouvrir l\u2019album';
      ouvrir.addEventListener('click', function () { ouvrirAlbum(e.id); });

      corps.appendChild(titre);
      corps.appendChild(compte);
      corps.appendChild(ouvrir);
      carte.appendChild(cadre);
      carte.appendChild(corps);
      boite.appendChild(carte);
    });

    observerApparitions();
  }

  /* ==========================================================
     15. LE MUR DE MESSAGES — les mots laissés par vos proches
     ========================================================== */
  function dessinerMur(souvenirs) {
    var boite = $('#mur-liste');
    var vide = $('#mur-vide');
    if (!boite) return;

    var messages = (souvenirs || []).filter(function (s) { return s.type === 'texte'; });
    boite.innerHTML = '';

    if (!messages.length) {
      boite.hidden = true;
      if (vide) vide.hidden = false;
      return;
    }
    boite.hidden = false;
    if (vide) vide.hidden = true;

    messages.forEach(function (s) {
      var carte = document.createElement('article');
      carte.className = 'mur-message apparait';

      var mot = document.createElement('p');
      mot.className = 'mur-texte';
      mot.textContent = '« ' + (s.legende || s.moment || 'Un mot pour vous.') + ' »';

      var qui = document.createElement('p');
      qui.className = 'mur-auteur';
      var details = [s.auteur || 'Un proche'];
      if (s.moment) details.push(s.moment);
      if (s.date_prise) details.push(jourMois(new Date(s.date_prise + 'T00:00:00')));
      qui.textContent = details.join(' · ');

      carte.appendChild(mot);
      carte.appendChild(qui);

      var pied = document.createElement('div');
      pied.className = 'mur-pied';
      carte.appendChild(pied);

      if (window.Jaimes && s.id) {
        Jaimes.poser('souvenir:' + s.id, pied, (s.legende || '').slice(0, 40));
      }

      boite.appendChild(carte);
    });

    observerApparitions();
  }

  /* Les deux sections partagent la même lecture : celle de
     souvenirs.js, qui affiche aussi la grille des souvenirs. */
  var souvenirsConnus = null;
  var derniereSignature = null;

  function dessinerSouvenirs(souvenirs) {
    var liste = souvenirs || [];

    /* Rien n'a bougé (un rafraîchissement sur minute, par
       exemple) : on ne touche pas à ce que l'invité est en train
       de lire. */
    var signature = liste.map(function (s) { return s.id; }).join(',') + '#' + galerie.liste.length;
    if (signature === derniereSignature) return;
    derniereSignature = signature;

    dessinerFil(liste);
    dessinerMur(liste);

    if (souvenirsConnus === null) {
      /* premier remplissage : on pose la base sans crier « nouveau » */
      if (liste.length) {
        souvenirsConnus = {};
        liste.forEach(function (s) { souvenirsConnus[s.id] = true; });
      }
      return;
    }
    var neufs = liste.filter(function (s) { return !souvenirsConnus[s.id]; });
    if (neufs.length) {
      neufs.forEach(function (s) { souvenirsConnus[s.id] = true; });
      floater('Un nouveau souvenir vient d\u2019arriver \u2665 — ' +
        (neufs[0].auteur || 'vos proches') + ' vient de nous en confier un.', 7000);
    }
  }

  function rafraichirSouvenirs() {
    if (window.SouvenirsRafraichir) {
      window.SouvenirsRafraichir();
      return;
    }
    window.fetch(API + '/souvenirs')
      .then(function (r) {
        if (!r.ok) throw new Error('réponse ' + r.status);
        return r.json();
      })
      .then(function (liste) {
        window.SouvenirsPublies = liste;
        dessinerSouvenirs(liste);
      })
      .catch(function () {
        if (!window.SouvenirsPublies) dessinerSouvenirs([]);
      });
  }

  document.addEventListener('souvenirs:maj', function () {
    dessinerSouvenirs(window.SouvenirsPublies || []);
  });

  /* ==========================================================
     16. AGENDA (.ics) ET PARTAGE (WhatsApp, partage du système)
     ========================================================== */
  /* L'heure de Brazzaville est l'UTC+1 toute l'année : on écrit
     les rendez-vous en UTC pour qu'ils tombent juste partout. */
  function brazzaville(annee, mois, jour, heure, minute) {
    return new Date(Date.UTC(annee, mois - 1, jour, heure - 1, minute || 0));
  }

  function horodatageICS(d) {
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + 'T' +
      p(d.getUTCHours()) + p(d.getUTCMinutes()) + '00Z';
  }

  function echapperICS(v) {
    return String(v)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function evenementsAgenda() {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(REG.dateMariage || '');
    var civil = m
      ? brazzaville(+m[1], +m[2], +m[3], +m[4], +m[5])
      : brazzaville(2026, 12, 12, 10, 0);

    return [
      {
        uid: 'dot-2026-12-10@album-josiane-armand',
        debut: brazzaville(2026, 12, 10, 10, 0),
        fin: brazzaville(2026, 12, 10, 13, 0),
        titre: 'La dot de Josiane et Armand',
        lieu: 'Espace Dongou Zidane, arrêt Deuxième Terre Jaune, Kintélé, Brazzaville, Congo',
        texte: 'La dot réunit nos familles à 10 h. Nous serions heureux de vous y voir.'
      },
      {
        uid: 'civil-2026-12-12@album-josiane-armand',
        debut: civil,
        fin: new Date(civil.getTime() + 3600000),
        titre: 'Mariage civil de Josiane et Armand',
        lieu: 'Mairie de Talangaï, Brazzaville, Congo',
        texte: 'Célébration du mariage civil à 10 h, en présence de nos proches.'
      },
      {
        uid: 'benediction-2026-12-12@album-josiane-armand',
        debut: brazzaville(2026, 12, 12, 12, 0),
        fin: brazzaville(2026, 12, 12, 14, 0),
        titre: 'Bénédiction nuptiale de Josiane et Armand',
        lieu: 'Église Seigneur Jésus-Christ, Brazzaville, Congo',
        texte: 'La bénédiction nuptiale aura lieu à 12 h. Venez bénir notre promesse.'
      }
    ];
  }

  function fabriquerICS() {
    var lignes = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Album Josiane et Armand//FR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Mariage de Josiane et Armand',
      'X-WR-TIMEZONE:America/Luanda'
    ];
    var maintenant = new Date();
    evenementsAgenda().forEach(function (e) {
      lignes = lignes.concat([
        'BEGIN:VEVENT',
        'UID:' + e.uid,
        'DTSTAMP:' + horodatageICS(maintenant),
        'DTSTART:' + horodatageICS(e.debut),
        'DTEND:' + horodatageICS(e.fin),
        'SUMMARY:' + echapperICS(e.titre),
        'LOCATION:' + echapperICS(e.lieu),
        'DESCRIPTION:' + echapperICS(e.texte),
        'END:VEVENT'
      ]);
    });
    lignes.push('END:VCALENDAR');
    return lignes.join('\r\n') + '\r\n';
  }

  function telecharger(nom, contenu, type) {
    var blob = new Blob([contenu], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }

  (function agendaEtPartage() {
    var note = $('#action-note');
    function dire(t) { if (note) note.textContent = t; }

    var agenda = $('#action-agenda');
    if (agenda) {
      agenda.addEventListener('click', function () {
        try {
          telecharger('mariage-josiane-armand.ics', fabriquerICS(), 'text/calendar;charset=utf-8');
          dire('Le fichier d\u2019agenda est téléchargé : ouvrez-le pour ajouter les trois rendez-vous.');
        } catch (e) {
          dire('L\u2019agenda n\u2019a pas pu être fabriqué sur ce navigateur.');
        }
      });
    }

    var lien = $('#action-whatsapp');
    if (lien) {
      var message = 'Vous êtes invités au mariage de Josiane et Armand — 10 & 12 décembre 2026 ' +
        'à Brazzaville (Kintélé & Talangaï). ' + location.href.split('#')[0];
      lien.href = 'https://wa.me/?text=' + encodeURIComponent(message);
    }

    var partage = $('#action-partager');
    if (partage) {
      partage.addEventListener('click', function () {
        var donnees = {
          title: 'Mariage de Josiane et Armand',
          text: '10 & 12 décembre 2026 à Brazzaville — notre album de mariage.',
          url: location.href.split('#')[0]
        };
        if (navigator.share) {
          navigator.share(donnees).then(function () {
            dire('Merci d\u2019avoir partagé notre invitation \u2665');
          }).catch(function () { /* annulé par l\u2019invité */ });
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(donnees.url).then(function () {
            dire('Le lien de l\u2019invitation est copié : collez-le à vos proches.');
          }).catch(function () {
            dire('Copiez le lien depuis la barre d\u2019adresse du navigateur.');
          });
        } else {
          dire('Copiez le lien depuis la barre d\u2019adresse du navigateur.');
        }
      });
    }
  })();

  /* ==========================================================
     17. TÉLÉCHARGEMENT EN ZIP (aucune bibliothèque externe)
     ----------------------------------------------------------
     Les photos sont déjà compressées : on écrit donc un ZIP
     « stocké » — en-têtes et sommaire fabriqués à la main,
     octet par octet, sans recomprimer deux fois le même fichier.
     ========================================================== */
  var TABLE_CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(octets) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < octets.length; i++) {
      c = TABLE_CRC[(c ^ octets[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function nomDeFichier(photo, index, dejaVus) {
    var src = photo.src || '';
    var nom;
    if (src.indexOf('data:') === 0) {
      nom = 'photo-' + (index + 1) + '.jpg';
    } else {
      var morceau = src.split('?')[0].split('/').pop() || '';
      var ext = (morceau.match(/\.([a-z0-9]+)$/) || [, 'jpg'])[1];
      nom = (morceau.replace(/\.[a-z0-9]+$/i, '') || 'photo')
        .replace(/[^a-z0-9_-]+/gi, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase();
      nom = (nom || 'photo') + '.' + String(ext).toLowerCase();
    }
    var base = nom, n = 2;
    while (dejaVus[nom]) {
      nom = base.replace(/(\.[^.]+)$/, '-' + n + '$1');
      n++;
    }
    dejaVus[nom] = true;
    return nom;
  }

  function fabriquerZip(fichiers) {
    var morceaux = [];
    var central = [];
    var offset = 0;
    var d = new Date();
    var heure = ((d.getHours() & 0x1F) << 11) | ((d.getMinutes() & 0x3F) << 5) | ((d.getSeconds() / 2) & 0x1F);
    var jour = (((d.getFullYear() - 1980) & 0x7F) << 9) | (((d.getMonth() + 1) & 0x0F) << 5) | (d.getDate() & 0x1F);

    fichiers.forEach(function (f) {
      var nom = new TextEncoder().encode(f.nom);
      var donnees = f.octets;
      var crc = crc32(donnees);

      var entete = new Uint8Array(30 + nom.length);
      var v = new DataView(entete.buffer);
      v.setUint32(0, 0x04034b50, true);   /* signature fichier local */
      v.setUint16(4, 20, true);           /* version minimale */
      v.setUint16(6, 0x0800, true);       /* noms en UTF-8 */
      v.setUint16(8, 0, true);            /* méthode : stockage */
      v.setUint16(10, heure, true);
      v.setUint16(12, jour, true);
      v.setUint32(14, crc, true);
      v.setUint32(18, donnees.length, true);
      v.setUint32(22, donnees.length, true);
      v.setUint16(26, nom.length, true);
      v.setUint16(28, 0, true);
      entete.set(nom, 30);
      morceaux.push(entete, donnees);

      var c = new Uint8Array(46 + nom.length);
      var vc = new DataView(c.buffer);
      vc.setUint32(0, 0x02014b50, true);  /* signature sommaire */
      vc.setUint16(4, 20, true);
      vc.setUint16(6, 20, true);
      vc.setUint16(8, 0x0800, true);
      vc.setUint16(10, 0, true);
      vc.setUint16(12, heure, true);
      vc.setUint16(14, jour, true);
      vc.setUint32(16, crc, true);
      vc.setUint32(20, donnees.length, true);
      vc.setUint32(24, donnees.length, true);
      vc.setUint16(28, nom.length, true);
      vc.setUint32(42, offset, true);     /* place de l'en-tête local */
      c.set(nom, 46);
      central.push(c);

      offset += entete.length + donnees.length;
    });

    var tailleCentral = central.reduce(function (s, x) { return s + x.length; }, 0);
    var fin = new Uint8Array(22);
    var vf = new DataView(fin.buffer);
    vf.setUint32(0, 0x06054b50, true);    /* fin de fichier */
    vf.setUint16(8, fichiers.length, true);
    vf.setUint16(10, fichiers.length, true);
    vf.setUint32(12, tailleCentral, true);
    vf.setUint32(16, offset, true);

    return new Blob(morceaux.concat(central, [fin]), { type: 'application/zip' });
  }

  (function telechargementZip() {
    var bouton = $('#bouton-zip');
    var note = $('#zip-note');
    if (!bouton) return;
    var texteDepart = bouton.textContent;
    var enCours = false;

    function dire(t) {
      if (note) { note.hidden = false; note.textContent = t; }
    }

    bouton.addEventListener('click', function () {
      if (enCours) return;
      var photos = (galerie.affichees || []).slice();
      if (!photos.length) {
        dire('Aucune photo à télécharger pour l instant : changez de catégorie d abord.');
        return;
      }
      enCours = true;
      bouton.disabled = true;
      bouton.textContent = 'Préparation\u2026';

      var fichiers = [];
      var dejaVus = {};
      var i = 0;

      function suite() {
        if (i >= photos.length) {
          var blob;
          try {
            blob = fabriquerZip(fichiers);
          } catch (e) {
            dire('Le fichier ZIP n a pas pu être fabriqué sur ce navigateur.');
            enCours = false;
            bouton.disabled = false;
            bouton.textContent = texteDepart;
            return;
          }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'album-josiane-armand-' + fichiers.length + '-photos.zip';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 8000);

          dire(fichiers.length + ' photo(s) rangée(s) dans le fichier ZIP\u2002— ' +
            'il se trouve dans vos téléchargements.');
          enCours = false;
          bouton.disabled = false;
          bouton.textContent = texteDepart;
          return;
        }

        var p = photos[i];
        var nom = nomDeFichier(p, i, dejaVus);
        dire('Préparation du ZIP : ' + (i + 1) + '/' + photos.length + '\u2026');

        window.fetch(p.src)
          .then(function (r) {
            if (!r.ok) throw new Error('réponse ' + r.status);
            return r.arrayBuffer();
          })
          .then(function (buf) {
            fichiers.push({ nom: nom, octets: new Uint8Array(buf) });
          })
          .catch(function () { /* photo injoignable : on la saute */ })
          .then(function () {
            i++;
            suite();
          });
      }

      suite();
    });
  })();

  /* ==========================================================
     18. NOTIFICATIONS — prévenir les invités des nouveautés
     ----------------------------------------------------------
     Une seule autorisation, deux effets : le navigateur peut
     afficher une notification même quand la page est fermée
     (Web Push), et la page annonce les nouveautés au fil de
     l eau pendant la visite.
     ========================================================== */
  function cleVersOctets(cle) {
    var base = String(cle).replace(/-/g, '+').replace(/_/g, '/');
    while (base.length % 4) base += '=';
    var bin = atob(base);
    var octets = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
    return octets;
  }

  function abonnerAuxNotifications() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return Promise.resolve(false);
    }
    return navigator.serviceWorker.register('./service-worker.js').then(function (reg) {
      return window.fetch(API + '/notifications/cle')
        .then(function (r) { return r.json(); })
        .then(function (rep) {
          if (!rep || !rep.cle) return false;
          return reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: cleVersOctets(rep.cle)
          }).then(function (abo) {
            var json = abo.toJSON();
            return window.fetch(API + '/notifications/abonnement', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                endpoint: json.endpoint,
                keys: json.keys,
                appareil: (navigator.userAgent || '').slice(0, 80)
              })
            }).then(function (r) { return r.ok; });
          });
        });
    }).catch(function () { return false; });
  }

  (function notifications() {
    var bouton = $('#fil-notif');
    var note = $('#fil-notif-note');
    if (!bouton) return;
    function dire(t) { if (note) note.textContent = t; }

    if (!('Notification' in window)) {
      bouton.disabled = true;
      bouton.textContent = '\u{1F514} Nouveautés affichées sur cette page';
      dire('Votre navigateur ne sait pas afficher de notifications : les nouveautés restent visibles ici.');
      return;
    }
    if (Notification.permission === 'granted') {
      bouton.disabled = true;
      bouton.textContent = '\u{1F514} Nouveautés activées';
      dire('Vous recevrez un message dès qu un nouveau souvenir sera publié.');
      abonnerAuxNotifications();
      return;
    }
    if (Notification.permission === 'denied') {
      bouton.disabled = true;
      dire('Les notifications sont bloquées pour ce site : vous pourrez les réactiver dans les réglages du navigateur.');
      return;
    }

    bouton.addEventListener('click', function () {
      bouton.disabled = true;
      Notification.requestPermission().then(function (permission) {
        if (permission === 'granted') {
          bouton.textContent = '\u{1F514} Nouveautés activées';
          dire('C est noté : vous recevrez un message dès qu un souvenir sera publié.');
          return abonnerAuxNotifications().then(function (ok) {
            if (!ok) {
              dire('Autorisation accordée, mais l abonnement n a pas pu se faire (connexion ?). Réessayez plus tard.');
              bouton.disabled = false;
            }
          });
        }
        bouton.disabled = false;
        dire('Pas de notification pour l instant : les nouveautés restent visibles sur cette page.');
      });
    });
  })();

  /* Le fil se rafraîchit tout seul, sans recharger la page. */
  setInterval(function () {
    if (document.visibilityState === 'visible') rafraichirSouvenirs();
  }, 60000);

  /* ==========================================================
     18. NOS VIDÉOS — section dédiée (Étape 12)
     ----------------------------------------------------------
     window.VIDEOS (galerie.js) décrit les vidéos : la grille
     n'affiche QUE l'image d'aperçu, la vidéo ne se télécharge
     qu'au clic de l'invité (forfait mobile préservé). La
     lecture se fait dans une fenêtre, flèches ‹ › comprises.
     ========================================================== */
  var lecteurVideo = { index: 0, ouvert: false, init: false };

  function construireVideos() {
    var grille = $('#grille-videos');
    if (!grille) return;
    var liste = window.VIDEOS || [];
    grille.innerHTML = '';
    var vide = $('#videos-vide');
    if (vide) vide.hidden = liste.length > 0;
    grille.hidden = liste.length === 0;
    if (!liste.length) return;

    liste.forEach(function (v, i) {
      var carte = document.createElement('button');
      carte.type = 'button';
      carte.className = 'video-carte';
      carte.setAttribute('aria-label', 'Lire la vidéo : ' + (v.titre || 'Notre invitation'));

      var img = document.createElement('img');
      img.src = v.poster || '';
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      carte.appendChild(img);

      var pastille = document.createElement('span');
      pastille.className = 'video-lecture';
      pastille.setAttribute('aria-hidden', 'true');
      pastille.textContent = '\u25B6';
      carte.appendChild(pastille);

      var titre = document.createElement('span');
      titre.className = 'video-titre';
      titre.textContent = v.titre || '';
      carte.appendChild(titre);

      if (v.texte) {
        var texte = document.createElement('span');
        texte.className = 'video-texte';
        texte.textContent = v.texte;
        carte.appendChild(texte);
      }

      carte.addEventListener('click', function () { ouvrirVideo(i); });
      grille.appendChild(carte);
    });
  }

  function initLecteur() {
    if (lecteurVideo.init) return;
    lecteurVideo.init = true;
    var boite = $('#lecteur-video');
    if (!boite) return;
    $('#lecteur-fermer').addEventListener('click', fermerVideo);
    /* clic en dehors du cadre vidéo → fermer (comme la visionneuse) */
    boite.addEventListener('click', function (e) {
      if (e.target === boite) fermerVideo();
    });
    document.addEventListener('keydown', function (e) {
      if (!lecteurVideo.ouvert) return;
      if (e.key === 'Escape')     fermerVideo();
      if (e.key === 'ArrowRight') ouvrirVideo(lecteurVideo.index + 1);
      if (e.key === 'ArrowLeft')  ouvrirVideo(lecteurVideo.index - 1);
    });
    /* fin de la vidéo : on laisse l'invité sur la dernière image,
       le lecteur natif propose la relecture */
  }

  function ouvrirVideo(i) {
    var liste = window.VIDEOS || [];
    if (!liste.length) return;
    initLecteur();
    var boite = $('#lecteur-video');
    var media = $('#lecteur-media');
    var legende = $('#lecteur-legende');
    if (!boite || !media) return;

    lecteurVideo.index = (i + liste.length) % liste.length;
    var v = liste[lecteurVideo.index];

    media.poster = v.poster || '';
    media.src = v.src;
    if (legende) legende.textContent = v.texte || v.titre || '';
    boite.hidden = false;
    lecteurVideo.ouvert = true;
    document.body.style.overflow = 'hidden';
    $('#lecteur-fermer').focus();
    /* lecture immédiate : le geste de l'invité l'autorise ;
       si le navigateur refuse, les commandes restent visibles */
    var p = media.play();
    if (p && p.catch) p.catch(function () {});
  }

  function fermerVideo() {
    var boite = $('#lecteur-video');
    var media = $('#lecteur-media');
    lecteurVideo.ouvert = false;
    if (boite) boite.hidden = true;
    if (media) {
      media.pause();
      /* on retire la source : le téléchargement s'arrête net,
         même si l'invité ferme au milieu de la vidéo */
      media.removeAttribute('src');
      media.load();
    }
    document.body.style.overflow = '';
  }

  /* ==========================================================
     19. DÉMARRAGE
     ========================================================== */
  initRecherche();
  initBoutonHaut();
  initReglages();
  rafraichirAlbum();
  construireVideos();
  initFilm();
  rafraichirSouvenirs();   /* fil des nouveautés + mur de messages */

  } /* fin demarrer */

  var attendre = (window.SiteContent && window.SiteContent.ready)
    ? window.SiteContent.ready
    : Promise.resolve();
  attendre.then(function () { demarrer(); });
})();
