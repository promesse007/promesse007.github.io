/* ==========================================================
   contrôle-accessibilite.js — audit d'accessibilité du site
   ----------------------------------------------------------
   Rien n'est déclaré dans index.html : ce fichier est chargé
   à la demande, uniquement lors des contrôles (localement et
   sur le site en ligne, pour l'audit avant/après).

   Il mesure, sur la page réellement affichée :
     • le texte plus petit que 12 px ;
     • le contraste réel du texte (WCAG AA) — le fond est
       recomposé à travers toutes les couches : couleurs
       semi-transparentes, dégradés (chaque arrêt testé) et
       opacité des parents, pour ne pas faire de faux positif ;
     • les cibles tactiles plus petites que 44 px ;
     • les images sans texte de remplacement ;
     • les boutons sans nom accessible.
   Utilisation :  await window.controleAccessibilite()
   ========================================================== */
(function (globale) {
  'use strict';

  var PETIT_TEXTE = 12;      /* px */
  var CIBLE_MINI = 44;       /* px */
  var AA_TEXTE = 4.5;
  var AA_GRAND = 3;          /* ≥ 18,66 px ou ≥ 14 px en gras */

  function rgbDe(c) {
    var m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    var p = m[1].split(',').map(parseFloat);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function rgbVersCss(c) {
    return 'rgba(' + Math.round(c.r) + ', ' + Math.round(c.g) + ', ' + Math.round(c.b) + ', ' + c.a + ')';
  }
  /* pose c (avec sa transparence) au-dessus de dessous */
  function superposer(dessous, dessus) {
    if (dessus.a >= 1) return dessus;
    var a = dessus.a + dessous.a * (1 - dessus.a);
    if (a <= 0) return { r: 255, g: 255, b: 255, a: 1 };
    return {
      r: (dessus.r * dessus.a + dessous.r * dessous.a * (1 - dessus.a)) / a,
      g: (dessus.g * dessus.a + dessous.g * dessous.a * (1 - dessus.a)) / a,
      b: (dessus.b * dessus.a + dessous.b * dessous.a * (1 - dessus.a)) / a,
      a: a
    };
  }
  function teinte(v) {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  function luminance(c) {
    return 0.2126 * teinte(c.r) + 0.7152 * teinte(c.g) + 0.0722 * teinte(c.b);
  }
  function ratio(a, b) {
    var l1 = luminance(a), l2 = luminance(b);
    var haut = Math.max(l1, l2) + 0.05, bas = Math.min(l1, l2) + 0.05;
    return haut / bas;
  }

  /* Toutes les couleurs de fond possibles derrière un élément.
     Le fond est recomposé couche par couche (couleurs semi-transparentes,
     dégradés, opacité des parents) et surtout : dès qu'une couche est
     opaque, tout ce qui est dessous disparaît — sinon on mesurerait du
     texte contre un fond qu'il ne voit plus (faux positifs). */
  function fondsPossibles(el) {
    var chaine = [], e = el;
    while (e && e.nodeType === 1) { chaine.push(e); e = e.parentElement; }
    chaine.reverse();   /* racine → élément */

    var candidats = [];
    var courant = { r: 255, g: 255, b: 255, a: 1 };   /* fond du document */

    function poser(couleur, opacite) {
      var c = { r: couleur.r, g: couleur.g, b: couleur.b, a: couleur.a * opacite };
      if (c.a >= 0.999) { courant = { r: c.r, g: c.g, b: c.b, a: 1 }; candidats = []; }
      else {
        /* couche translucide : les fonds déjà relevés restent visibles à
           travers elle — on les recompose tous avec cette couche, sinon on
           mesurerait du texte contre un fond qu'elle recouvre déjà. */
        candidats = candidats.map(function (x) { return superposer(x, c); });
        courant = superposer(courant, c);
      }
    }
    function poserArret(arr, opacite) {
      candidats.push(superposer(courant, { r: arr.r, g: arr.g, b: arr.b, a: arr.a * opacite }));
    }
    function appliquerImage(css, opacite) {
      if (!css || css === 'none') return false;
      if (css.indexOf('url(') >= 0) { candidats.push(courant); return true; }  /* photo : non mesurable */
      var arrets = (css.match(/rgba?\([^)]+\)/g) || []).map(rgbDe).filter(Boolean);
      if (!arrets.length) return false;
      candidats = [];                                   /* le dégradé recouvre le dessous */
      arrets.forEach(function (a) { poserArret(a, opacite); });
      courant = superposer(courant, { r: arrets[0].r, g: arrets[0].g, b: arrets[0].b, a: arrets[0].a * opacite });
      return true;
    }

    chaine.forEach(function (n) {
      var cs = getComputedStyle(n);
      var op = parseFloat(cs.opacity);
      if (!(op > 0)) op = 1;

      var bg = rgbDe(cs.backgroundColor);
      if (bg && bg.a > 0) poser(bg, op);
      appliquerImage(cs.backgroundImage, op);

      /* NB : on ne lit PAS les ::before/::after — un filet décoratif de
         1 px (séparateurs) serait alors pris pour un aplat plein et
         fausserait la mesure. Limite assumée de l'outil. */
      candidats.push(courant);
    });

    if (!candidats.length) candidats.push(courant);
    return candidats;
  }

  function visible(el) {
    if (!el || !el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    var e = el;
    while (e && e.nodeType === 1) {
      var c = getComputedStyle(e);
      if (c.display === 'none' || c.visibility === 'hidden') return false;
      if (parseFloat(c.opacity) < 0.05) return false;
      e = e.parentElement;
    }
    return true;
  }

  function feuille(el) {
    /* le texte doit être porté par cet élément-là, pas par un enfant */
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    }
    return false;
  }

  function nomDe(el) {
    return (el.getAttribute('aria-label') || el.textContent || el.title || el.placeholder || '').trim();
  }

  function controleAccessibilite(racine) {
    racine = racine || document;
    var win = racine.defaultView || window;
    var petitsTextes = [], contrastes = [], cibles = [], imagesSansAlt = [], boutonsSansNom = [];

    var tous = [];
    try {
      tous = Array.prototype.slice.call(racine.querySelectorAll('*'));
    } catch (e) { tous = []; }

    tous.forEach(function (el) {
      if (!visible(el)) return;

      /* contenu décoratif masqué aux lecteurs d'écran (ornements,
         icônes 📷 🔍 ✿) : exempté de la mesure de contraste, comme
         le prévoit WCAG — il ne porte aucune information. */
      var decoratif = !!(el.closest && el.closest('[aria-hidden="true"]'));

      /* --- texte --- */
      if (!decoratif && feuille(el)) {
        var cs = win.getComputedStyle(el);
        var taille = parseFloat(cs.fontSize);
        var texte = el.textContent.trim();
        if (taille && taille < PETIT_TEXTE) {
          petitsTextes.push({ texte: texte.slice(0, 30), taille: taille, balise: el.tagName + '.' + String(el.className).slice(0, 24) });
        }

        var op = parseFloat(cs.opacity);
        /* WCAG 1.4.3 : un composant inactif (désactivé) est exempté
           de l'exigence de contraste — son état transitoire n'informe pas. */
        var inactif = !!el.disabled;
        if (inactif) {
          /* rien : on ne mesure pas le contraste d'un bouton désactivé */
        } else if (op < 0.95 && op > 0) {
          contrastes.push({ texte: texte.slice(0, 30), raison: 'opacité ' + op, ratio: null });
        } else {
          var fg = rgbDe(cs.color) || { r: 0, g: 0, b: 0, a: 1 };
          if (fg.a < 1) fg = { r: fg.r, g: fg.g, b: fg.b, a: fg.a * op };
          var seuil = (taille >= 18.66 || (taille >= 14 && parseInt(cs.fontWeight, 10) >= 700)) ? AA_GRAND : AA_TEXTE;
          var fonds = fondsPossibles(el);
          var pire = null, pireFond = null;
          fonds.forEach(function (f) {
            var r = ratio(fg, f);
            if (pire === null || r < pire) { pire = r; pireFond = f; }
          });
          if (pire !== null && pire < seuil) {
            contrastes.push({
              texte: texte.slice(0, 30), ratio: +pire.toFixed(2), seuil: seuil,
              taille: taille, couleur: rgbVersCss(fg), fond: rgbVersCss(pireFond)
            });
          }
        }
      }

      /* --- cibles tactiles --- */
      var balise = el.tagName;
      var interactif = balise === 'A' || balise === 'BUTTON' || balise === 'SELECT' ||
        balise === 'INPUT' || balise === 'TEXTAREA' || el.getAttribute('role') === 'button' ||
        el.hasAttribute('onclick');
      if (interactif && !el.disabled) {
        var r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          var l = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28);
          if (r.height < CIBLE_MINI || r.width < CIBLE_MINI) {
            cibles.push({ nom: l || balise, largeur: Math.round(r.width), hauteur: Math.round(r.height) });
          }
          if ((balise === 'BUTTON' || balise === 'A') && !nomDe(el)) boutonsSansNom.push(el.outerHTML.slice(0, 60));
        }
      }

      /* --- images --- */
      if (balise === 'IMG' && !el.hasAttribute('alt')) imagesSansAlt.push(el.getAttribute('src') || '(sans src)');
    });

    return {
      page: location.pathname,
      textePetit: { nb: petitsTextes.length, details: petitsTextes.slice(0, 30) },
      contraste: { nb: contrastes.length, details: contrastes.slice(0, 50) },
      cibles: { nb: cibles.length, details: cibles.slice(0, 30) },
      imagesSansAlt: { nb: imagesSansAlt.length, details: imagesSansAlt.slice(0, 10) },
      boutonsSansNom: { nb: boutonsSansNom.length, details: boutonsSansNom.slice(0, 10) },
      total: petitsTextes.length + contrastes.length + imagesSansAlt.length + boutonsSansNom.length
    };
  }

  globale.controleAccessibilite = controleAccessibilite;
})(typeof window !== 'undefined' ? window : this);
