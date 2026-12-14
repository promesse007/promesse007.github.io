/* ============================================================
   test-securite.mjs — vérifications de sécurité de l'album
   ------------------------------------------------------------
   1. Aucun hash de mot de passe, aucune clé secrète dans les
      fichiers publics du site.
   2. L'API refuse tout accès admin sans jeton valide, limite
      les essais et vérifie le mot de passe côté serveur.
   3. Le changement de mot de passe fonctionne (aller-retour,
      la valeur d'origine est restaurée à la fin).

   Lancement : node test-securite.mjs
   Nécessite .env (DATABASE_URL, ADMIN_SECRET) pour la partie 2.
   ============================================================ */
import fs from 'node:fs';
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';

const BASE = 'http://127.0.0.1:8642';
let echecs = 0;
const ok = (m) => console.log('OK   ' + m);
const fail = (m) => { console.log('FAIL ' + m); echecs++; };

/* ---------- 1. Fichiers publics ---------- */
const PUBLICS = [
  'index.html', 'administration.html', 'studio.html', 'livre.html',
  'script.js', 'site-content.js', 'galerie.js', 'livre-data.js',
  'livre.js', 'souvenirs.js', 'intelligence.js', 'service-worker.js',
  'style.css', 'livre.css', 'manifest.webmanifest'
];

for (const disparu of ['acces-config.js', 'acces-admin.js']) {
  if (fs.existsSync(disparu)) fail(disparu + ' existe encore (hash public)');
  else ok(disparu + ' supprimé du site');
}

const INTERDITS = [
  [/window\.ACCES_ADMIN/, 'objet ACCES_ADMIN'],
  [/\bEMPREINTE\s*\(/, 'fonction EMPREINTE'],
  [/acces-config/, 'référence à acces-config'],
  [/acces-admin/, 'référence à acces-admin'],
  [/\bX-Admin-Cle\b/, 'ancien en-tête X-Admin-Cle'],
  [/localStorage\.(?:setItem|getItem)\(\s*['"]cle-moderation-souvenirs/, 'clé de modération lue ou écrite dans le navigateur'],
  [/\b[0-9a-f]{64}\b/i, 'chaîne hexadécimale de 64 caractères (hash ou clé)']
];

let bytesLus = 0;
for (const fichier of PUBLICS) {
  if (!fs.existsSync(fichier)) continue;
  const texte = fs.readFileSync(fichier, 'utf8');
  bytesLus += texte.length;
  for (const [motif, nom] of INTERDITS) {
    const trouve = texte.match(motif);
    if (trouve) fail(fichier + ' contient ' + nom + ' : ' + trouve[0].slice(0, 40));
  }
}
ok('aucun hash ni clé dans ' + PUBLICS.length + ' fichiers publics (' + bytesLus + ' caractères)');

const admin = fs.readFileSync('administration.html', 'utf8');
if (admin.includes('X-Admin-Jeton')) ok('administration.html s\'authentifie par jeton');
else fail('administration.html sans en-tête X-Admin-Jeton');
if (admin.includes('window.jetonAdmin')) ok('le cadenas fournit le jeton à toute la page');
else fail('fonction jetonAdmin absente');
if (!/<script[^>]+src="acces-/.test(admin)) ok('administration.html ne charge aucun script de hash');
else fail('administration.html charge encore un script de hash');

/* ---------- 2 & 3. Côté serveur ---------- */
if (!fs.existsSync('.env')) {
  console.log('\n.env absent : tests serveur ignorés.');
  process.exit(echecs ? 1 : 0);
}

const env = {};
for (const ligne of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = ligne.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^"|"$/g, '');
  if (m) process.env[m[1]] = env[m[1]];
}
if (!env.ADMIN_SECRET || !env.DATABASE_URL) {
  console.log('\nADMIN_SECRET ou DATABASE_URL absent : tests serveur ignorés.');
  process.exit(echecs ? 1 : 0);
}

/* Mot de passe de test : empreinte fabriquée ici, jamais celle du site. */
const SEL_TEST = randomBytes(16).toString('hex');
const MDP_TEST = 'MotDePasseDeTest-2026!';
const EMPREINTE_TEST = pbkdf2Sync(MDP_TEST, SEL_TEST, 120000, 32, 'sha256').toString('hex');
process.env.ADMIN_MDP_PBKDF2 = `${SEL_TEST}:${EMPREINTE_TEST}:120000`;
process.env.ADMIN_ESSAIS_MAX = '3';
process.env.ADMIN_FENETRE_ESSAIS_MS = '2500';

const api = await import('./api/souvenirs.ts');
const app = api.default;
const appel = (chemin, options = {}) =>
  app.fetch(new Request(BASE + chemin, options));

const ip = (n) => ({ 'x-forwarded-for': `203.0.113.${n}` });

/* --- le mot de passe de test doit être celui de la base ---
   Le serveur lit admin_config d'abord (l'admin a changé son mot
   de passe depuis l'administration, la ligne existe donc). On
   sauvegarde la vraie ligne, on pose l'empreinte de test, puis
   le bloc finally en fin de fichier remet la ligne réelle. */
let ligneOriginale = null;
{
  const { Client } = await import('pg');
  const client = new Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  const avant = await client.query('select mdp_pbkdf2 from admin_config where id = true');
  ligneOriginale = avant.rows.length ? avant.rows[0].mdp_pbkdf2 : null;
  await client.query(
    `insert into admin_config (id, mdp_pbkdf2, maj_le)
     values (true, $1, now())
     on conflict (id) do update set mdp_pbkdf2 = excluded.mdp_pbkdf2, maj_le = now()`,
    [`${SEL_TEST}:${EMPREINTE_TEST}:120000`]
  );
  await client.end();
  ok('mot de passe de test en base (ligne réelle sauvegardée)');
}

/* --- garde des routes admin --- */
let r = await appel('/admin/souvenirs');
if (r.status === 401) ok('GET /admin/souvenirs sans entête -> 401');
else fail('sans entête -> ' + r.status);

r = await appel('/admin/souvenirs', { headers: { 'X-Admin-Jeton': '1700000000.fausse' } });
if (r.status === 401) ok('jeton faux -> 401');
else fail('jeton faux -> ' + r.status);

r = await appel('/admin/souvenirs', { headers: { 'X-Admin-Cle': 'x'.repeat(64) } });
if (r.status === 401) ok('ancienne clé fausse -> 401');
else fail('ancienne clé fausse -> ' + r.status);

r = await appel('/admin/souvenirs', { headers: { 'X-Admin-Cle': env.ADMIN_SECRET } });
if (r.status === 200) ok('secours X-Admin-Cle (secret d\'env) -> 200');
else fail('secours -> ' + r.status);

for (const chemin of ['/admin/confirmations', '/admin/contenu', '/admin/session']) {
  const rr = await appel(chemin);
  if (rr.status !== 401) fail(chemin + ' sans entête -> ' + rr.status + ' (401 attendu)');
}
ok('toutes les routes /admin répondent 401 sans jeton');

r = await appel('/admin/notifier', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ titre: 'x', message: 'y' })
});
if (r.status === 401) ok('POST /admin/notifier sans jeton -> 401');
else fail('POST /admin/notifier sans jeton -> ' + r.status);

r = await appel('/confirmations', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ nom: 'Test', presence: 'oui' })
});
if (r.status === 404 || r.status === 405) ok('POST /confirmations -> ' + r.status + ' (formulaire retiré)');
else fail('POST /confirmations -> ' + r.status);

/* --- vérification du mot de passe côté serveur --- */
r = await appel('/admin/connexion', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...ip(10) },
  body: JSON.stringify({ mdp: 'mauvais-mot-de-passe' })
});
if (r.status === 401) ok('mauvais mot de passe -> 401');
else fail('mauvais mot de passe -> ' + r.status);

r = await appel('/admin/connexion', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...ip(11) },
  body: JSON.stringify({ mdp: MDP_TEST })
});
const connexion = r.status === 200 ? await r.json() : {};
if (r.status === 200 && connexion.jeton) ok('bon mot de passe -> 200 + jeton');
else fail('bon mot de passe -> ' + r.status);

const jeton = connexion.jeton || '';
r = await appel('/admin/session', { headers: { 'X-Admin-Jeton': jeton } });
if (r.status === 200) ok('jeton accepté par /admin/session -> 200');
else fail('jeton -> ' + r.status);

const expire = Math.floor(Date.now() / 1000) - 60;
const sig = createHash('sha256').update(`${env.ADMIN_SECRET}|jeton|${expire}`).digest('hex');
r = await appel('/admin/session', { headers: { 'X-Admin-Jeton': `${expire}.${sig}` } });
if (r.status === 401) ok('jeton expiré (même bien signé) -> 401');
else fail('jeton expiré -> ' + r.status);

r = await appel('/admin/session', { headers: { 'X-Admin-Jeton': jeton + 'x' } });
if (r.status === 401) ok('jeton altéré -> 401');
else fail('jeton altéré -> ' + r.status);

/* --- limitation des essais --- */
const essais = [];
for (let i = 0; i < 4; i++) {
  essais.push((await appel('/admin/connexion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...ip(12) },
    body: JSON.stringify({ mdp: 'faux-' + i })
  })).status);
}
if (essais[3] === 429) ok('3 essais faux -> 429 au 4ᵉ (' + essais.join(',') + ')');
else fail('limitation : ' + essais.join(','));

r = await appel('/admin/connexion', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...ip(12) },
  body: JSON.stringify({ mdp: MDP_TEST })
});
if (r.status === 429) ok('même le bon mot de passe est refusé pendant le blocage');
else fail('blocage contourné -> ' + r.status);

await new Promise((d) => setTimeout(d, 2700));
r = await appel('/admin/connexion', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...ip(12) },
  body: JSON.stringify({ mdp: MDP_TEST })
});
if (r.status === 200) ok('après expiration du blocage : le bon mot de passe passe');
else fail('après expiration -> ' + r.status);

/* --- changement de mot de passe (aller-retour, puis restauration) ---
   ligneOriginale (la vraie ligne de l'admin) a été sauvegardée au
   début : le bloc finally ci-dessous la remet exactement en place. */
try {
  const entetes = { 'Content-Type': 'application/json', 'X-Admin-Jeton': jeton, ...ip(13) };

  r = await appel('/admin/mot-de-passe', {
    method: 'POST', headers: entetes,
    body: JSON.stringify({ ancien: 'faux', nouveau: 'NouveauMotDePasse-2026' })
  });
  if (r.status === 401) ok('changement avec le mauvais mot de passe actuel -> 401');
  else fail('mauvais mot de passe actuel -> ' + r.status);

  r = await appel('/admin/mot-de-passe', {
    method: 'POST', headers: entetes,
    body: JSON.stringify({ ancien: MDP_TEST, nouveau: 'court' })
  });
  if (r.status === 400) ok('nouveau mot de passe trop court -> 400');
  else fail('mot de passe court -> ' + r.status);

  r = await appel('/admin/mot-de-passe', {
    method: 'POST', headers: entetes,
    body: JSON.stringify({ ancien: MDP_TEST, nouveau: 'NouveauMotDePasse-2026' })
  });
  if (r.status === 200) ok('changement valide -> 200 (enregistré en base)');
  else fail('changement valide -> ' + r.status);

  r = await appel('/admin/connexion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...ip(14) },
    body: JSON.stringify({ mdp: 'NouveauMotDePasse-2026' })
  });
  if (r.status === 200) ok('le nouveau mot de passe ouvre la porte');
  else fail('nouveau mot de passe -> ' + r.status);

  r = await appel('/admin/connexion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...ip(15) },
    body: JSON.stringify({ mdp: MDP_TEST })
  });
  if (r.status === 401) ok('l\'ancien mot de passe est refusé après le changement');
  else fail('ancien mot de passe toujours accepté -> ' + r.status);
} finally {
  /* Restauration : on remet la table dans son état d'origine. */
  try {
    const { Client } = await import('pg');
    const client = new Client({ connectionString: env.DATABASE_URL });
    await client.connect();
    if (ligneOriginale === null) {
      await client.query('delete from admin_config where id = true');
    } else {
      await client.query('update admin_config set mdp_pbkdf2 = $1 where id = true', [ligneOriginale]);
    }
    const apres = await client.query('select mdp_pbkdf2 from admin_config where id = true');
    const etat = apres.rows.length ? apres.rows[0].mdp_pbkdf2 : null;
    if (etat === ligneOriginale) ok('table admin_config restaurée à son état d\'origine');
    else fail('restauration incomplète : ' + String(etat).slice(0, 20));
    await client.end();
  } catch (e) {
    fail('restauration impossible : ' + e.message);
  }
}

console.log('\n' + (echecs ? echecs + ' échec(s).' : 'Tout est vert.'));
process.exit(echecs ? 1 : 0);
