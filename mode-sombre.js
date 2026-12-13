/* ==========================================================
   MODE D'AFFICHAGE — automatique / clair / sombre
   ----------------------------------------------------------
   - « auto » (défaut) : suit le réglage du téléphone ou de
     l'ordinateur (prefers-color-scheme), comme les
     applications natives ;
   - le choix manuel (« clair » ou « sombre ») l'emporte et
     reste en mémoire sur l'appareil (localStorage) ;
   - aperçu direct : ?couleur=sombre | clair | auto.
   La palette sombre est posée en variables en ligne sur
   <html> — la même mécanique que les harmonies de script.js,
   donc le garde-fou de contraste (garantirTextesAA) lit ces
   valeurs et les corrige si besoin.
   Fichier partagé par index.html et livre.html.
   ========================================================== */
(function () {
  'use strict';

  var CLE = 'theme-mode';              /* auto | clair | sombre */
  var META_CLAIR = '#FFFDF8';
  var META_SOMBRE = '#191512';

  /* Brun espresso + or : identité blanc & or conservée.
     Contrastes vérifiés AA sur le fond sombre :
       texte crème   ~13:1   texte doux    ~7:1
       or des titres ~10:1   accent doré   ~9:1
     Les boutons gardent leur fond brun doré et leur texte blanc. */
  var PALETTE_SOMBRE = {
    '--ivoire':          '#1E1915',
    '--champagne':       '#332A20',
    '--creme':           '#191512',
    '--blanc':           '#191512',
    '--beige':           '#221C17',
    '--beige-foncé':     '#2C251D',
    '--encre':           '#F2E9DB',
    '--texte-doux':      '#B6A78F',
    '--doux':            '#B6A78F',   /* alias du livre */
    '--or':              '#C9A227',
    '--dore':            '#C9A227',
    '--dore-clair':      '#E6CE96',
    '--dore-texte':      '#E3C47F',   /* or clair : titres sur fond sombre */
    '--or-doux':         '#C9A227',
    '--fleur-rouge':     '#8A6A3E',
    '--rose-sakura':     '#3B2E33',
    '--rose-poudre':     '#58434B',
    '--rose-profond':    '#C97E95',
    '--rose-ivoire':     '#241E21',
    '--bordeaux':        '#85662E',   /* fond des boutons : texte blanc dessus */
    '--bordeaux-f':      '#6B511F',
    '--bordeaux-texte':  '#E0BE72',   /* accent des textes (remplace --bordeaux
                                         en couleur de texte) */
    '--sur-or':          '#191512',   /* texte sur les surfaces or (restent claires) */
    '--ombre':      '0 14px 34px rgba(0, 0, 0, .45)',
    '--ombre-forte':'0 20px 50px rgba(0, 0, 0, .60)',
    '--ombre-page': '0 24px 60px rgba(0, 0, 0, .55)'
  };

  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var ecouteurs = [];

  function lireMode() {
    try { return localStorage.getItem(CLE) || 'auto'; } catch (e) { return 'auto'; }
  }

  function estSombre() {
    var m = lireMode();
    if (m === 'sombre') return true;
    if (m === 'clair') return false;
    return !!(mq && mq.matches);
  }

  function majMeta(couleur) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', couleur);
  }

  function appliquer() {
    var r = document.documentElement;
    var cles = Object.keys(PALETTE_SOMBRE);
    var i;
    if (estSombre()) {
      for (i = 0; i < cles.length; i++) r.style.setProperty(cles[i], PALETTE_SOMBRE[cles[i]]);
      r.setAttribute('data-theme', 'sombre');
      r.style.background = META_SOMBRE;   /* fond au-delà du contenu (overscroll) */
      r.style.color = '#F2E9DB';
      r.style.colorScheme = 'dark';       /* barres de défilement, champs de saisie */
      majMeta(META_SOMBRE);
    } else {
      for (i = 0; i < cles.length; i++) r.style.removeProperty(cles[i]);
      if (r.getAttribute('data-theme') === 'sombre') r.removeAttribute('data-theme');
      r.style.removeProperty('background');  /* reliquat de l'éclairage anti-flash */
      r.style.removeProperty('color');
      r.style.colorScheme = 'light';
      majMeta(META_CLAIR);
    }
  }

  function notifier() {
    for (var i = 0; i < ecouteurs.length; i++) {
      try { ecouteurs[i](); } catch (e) {}
    }
  }

  function definirMode(mode) {
    if (mode !== 'auto' && mode !== 'clair' && mode !== 'sombre') return;
    try { localStorage.setItem(CLE, mode); } catch (e) {}
    appliquer();
    notifier();
  }

  function onChangement(fonction) {
    if (typeof fonction === 'function') ecouteurs.push(fonction);
  }

  /* aperçu direct depuis l'adresse : ?couleur=sombre */
  try {
    var param = new URLSearchParams(window.location.search).get('couleur');
    if (param === 'sombre' || param === 'clair' || param === 'auto') {
      try { localStorage.setItem(CLE, param); } catch (e) {}
    }
  } catch (e) {}

  /* réglage du navigateur qui change pendant la visite */
  if (mq) {
    var surChangement = function () { appliquer(); notifier(); };
    if (mq.addEventListener) mq.addEventListener('change', surChangement);
    else if (mq.addListener) mq.addListener(surChangement);
  }

  appliquer();

  window.modeSombre = {
    lireMode: lireMode,
    definirMode: definirMode,
    estSombre: estSombre,
    onChangement: onChangement,
    appliquer: appliquer
  };
})();
