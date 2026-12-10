/* ============================================================
   jaimes.js — le « J'aime » partagé de l'album
   Bosseno Josiane & Olakiba Armand
   ------------------------------------------------------------
   Un compteur anonyme, visible par tous les invités :
   • le serveur garde seulement « combien de fois » une cible a
     été aimée (photo:… ou souvenir:…) — ni compte, ni appareil ;
   • cet appareil se souvient de SES propres j'aime pour ne pas
     compter deux fois ni perdre le geste si le réseau manque ;
   • si l'API est injoignable, le bouton reste utilisable : le
     compteur retombe sur ce que cet appareil a aimé.

   Utilisation :  Jaimes.poser('photo:images/x.webp', conteneur)
                  Jaimes.placer(conteneur, cible)   (visionneuse)
   ============================================================ */
(function () {
  'use strict';

  var URL_API = 'https://br-falling-lab-b9lsl3j6-souvenirs.compute.c-7.eu-central-1.aws.neon.tech';
  var CLE_MEMOIRE = 'jaimes-choix';

  var compteurs = {};     /* cible -> nombre affiché */
  var mesChoix = {};      /* cible -> true : aimé depuis cet appareil */
  var boutons = [];       /* { element, nombre, cible } */
  var promesseCompteurs = null;

  try {
    mesChoix = JSON.parse(window.localStorage.getItem(CLE_MEMOIRE) || '{}') || {};
  } catch (e) { mesChoix = {}; }

  function memoriser() {
    try { window.localStorage.setItem(CLE_MEMOIRE, JSON.stringify(mesChoix)); }
    catch (e) { /* mode privé : on continue sans mémoire */ }
  }

  function nombreDe(cible) {
    if (compteurs[cible] !== undefined) return compteurs[cible];
    return mesChoix[cible] ? 1 : 0;
  }

  function rafraichir() {
    boutons.forEach(function (b) {
      var n = nombreDe(b.cible);
      var aime = !!mesChoix[b.cible];
      b.nombre.textContent = n > 0 ? String(n) : '';
      b.element.classList.toggle('actif', aime);
      b.element.setAttribute('aria-pressed', aime ? 'true' : 'false');
      b.element.setAttribute('aria-label',
        (aime ? 'Retirer votre j\u2019aime' : 'J\u2019aime') +
        (b.description ? ' : ' + b.description : '') +
        (n > 0 ? ' — ' + n + ' invité(s) ont aimé' : ''));
    });
  }

  function chargerCompteurs() {
    if (promesseCompteurs) return promesseCompteurs;
    promesseCompteurs = window.fetch(URL_API + '/jaimes')
      .then(function (r) {
        if (!r.ok) throw new Error('réponse ' + r.status);
        return r.json();
      })
      .then(function (obj) {
        Object.keys(obj || {}).forEach(function (c) { compteurs[c] = obj[c]; });
        rafraichir();
        return compteurs;
      })
      .catch(function () {
        /* API injoignable : on affiche au moins ce que cet appareil a aimé */
        Object.keys(mesChoix).forEach(function (c) {
          if (compteurs[c] === undefined) compteurs[c] = 1;
        });
        rafraichir();
        return compteurs;
      });
    return promesseCompteurs;
  }

  function basculer(cible) {
    var aime = !mesChoix[cible];
    var avant = nombreDe(cible);

    if (aime) mesChoix[cible] = true; else delete mesChoix[cible];
    memoriser();
    compteurs[cible] = Math.max(0, avant + (aime ? 1 : -1));
    rafraichir();

    window.fetch(URL_API + '/jaimes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cible: cible, action: aime ? 'ajouter' : 'retirer' })
    }).then(function (r) {
      if (!r.ok) throw new Error('réponse ' + r.status);
      return r.json();
    }).then(function (rep) {
      if (typeof rep.total === 'number') { compteurs[cible] = rep.total; rafraichir(); }
    }).catch(function () {
      /* sans réseau : le choix reste enregistré sur cet appareil */
    });
  }

  function poser(cible, element, description) {
    if (!cible || !element) return null;

    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'jaime';

    var coeur = document.createElement('span');
    coeur.className = 'jaime-coeur';
    coeur.setAttribute('aria-hidden', 'true');
    coeur.textContent = '\u2665';

    var nombre = document.createElement('span');
    nombre.className = 'jaime-nombre';

    b.appendChild(coeur);
    b.appendChild(nombre);
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      basculer(cible);
    });

    element.appendChild(b);
    boutons.push({ element: b, nombre: nombre, cible: cible, description: description || '' });
    rafraichir();
    chargerCompteurs();
    return b;
  }

  /* Vide un conteneur (et oublie ses boutons) avant d'y poser un autre
     j'aime : la visionneuse change de photo à chaque flèche. */
  function placer(conteneur, cible, description) {
    if (!conteneur) return null;
    var reste = [];
    boutons.forEach(function (b) {
      if (conteneur.contains(b.element)) {
        if (b.element.parentNode) b.element.parentNode.removeChild(b.element);
      } else {
        reste.push(b);
      }
    });
    boutons = reste;
    if (!cible) return null;
    return poser(cible, conteneur, description);
  }

  window.Jaimes = { poser: poser, placer: placer, rafraichir: chargerCompteurs };
})();
