/* ============================================================
   test-fonctions.mjs — fonctions de l'Étape 3 (côté API)
   ------------------------------------------------------------
   1. « J'aime » : compteur partagé, cible contrôlée, retrait,
      limitation des gestes.
   2. Notifications : clé publique, abonnement, désabonnement,
      garde admin sur l'envoi.
   3. Propreté : les lignes de test sont supprimées à la fin.

   Lancement : node test-fonctions.mjs
   Nécessite .env (DATABASE_URL, ADMIN_SECRET, VAPID_*).
   ============================================================ */
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:8642';
let echecs = 0;
const ok = (m) => console.log('OK   ' + m);
const fail = (m) => { console.log('FAIL ' + m); echecs++; };

if (!fs.existsSync('.env')) { console.log('.env absent : tests ignorés.'); process.exit(1); }
const env = {};
for (const ligne of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = ligne.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) { env[m[1]] = m[2].replace(/^"|"$/g, ''); process.env[m[1]] = env[m[1]]; }
}
if (!env.DATABASE_URL || !env.ADMIN_SECRET) {
  console.log('DATABASE_URL ou ADMIN_SECRET absent : tests ignorés.');
  process.exit(1);
}

const api = await import('./api/souvenirs.ts');
const app = api.default;
const appel = (chemin, options = {}) => app.fetch(new Request(BASE + chemin, options));

const CIBLE = 'photo:etape3-test.webp';

/* ================= 1. J'AIME ================= */
let r = await appel('/jaimes');
if (r.status === 200) ok('GET /jaimes -> 200');
else fail('GET /jaimes -> ' + r.status);
const avant = await r.json();

r = await appel('/jaimes', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ cible: CIBLE, action: 'ajouter' })
});
let rep = r.status === 200 ? await r.json() : {};
if (r.status === 200 && rep.total >= 1) ok('premier j\'aime -> 200, total ' + rep.total);
else fail('premier j\'aime -> ' + r.status + ' ' + JSON.stringify(rep));

const depart = Number(rep.total || 0);

r = await appel('/jaimes', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ cible: CIBLE, action: 'ajouter' })
});
rep = await r.json();
if (rep.total === depart + 1) ok('deuxième j\'aime -> total ' + rep.total);
else fail('incrément : ' + rep.total + ' (attendu ' + (depart + 1) + ')');

r = await appel('/jaimes', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ cible: CIBLE, action: 'retirer' })
});
rep = await r.json();
if (rep.total === depart) ok('retrait du j\'aime -> total ' + rep.total);
else fail('retrait : ' + rep.total);

r = await appel('/jaimes', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ cible: '../../etc/passwd', action: 'ajouter' })
});
if (r.status === 400) ok('cible parasite -> 400');
else fail('cible parasite -> ' + r.status);

r = await appel('/jaimes', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ cible: 'souvenir:123e4567-e89b-42d3-a456-426614174000' })
});
if (r.status === 200) ok('cible souvenir (uuid) acceptée -> 200');
else fail('cible uuid -> ' + r.status);

/* limitation des gestes : 60 par minute puis 429 */
let statuses = [];
for (let i = 0; i < 62; i++) {
  const rr = await appel('/jaimes', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.77' },
    body: JSON.stringify({ cible: CIBLE, action: 'ajouter' })
  });
  statuses.push(rr.status);
  if (rr.status === 429) break;
}
if (statuses.includes(429)) ok('gestes répétés -> 429 après la limite (' + statuses.length + ' appels)');
else fail('aucune limitation des j\'aime (' + statuses[statuses.length - 1] + ')');

/* ================= 2. NOTIFICATIONS ================= */
r = await appel('/notifications/cle');
if (r.status === 200) ok('GET /notifications/cle -> 200');
else fail('clé -> ' + r.status);
const cle = await r.json();
if (env.VAPID_PUBLIC_KEY && cle.cle === env.VAPID_PUBLIC_KEY) ok('la clé publique correspond à celle de .env');
else fail('clé inattendue : ' + String(cle.cle).slice(0, 20) + '…');

const ABONNEMENT = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/etape3-test-abonnement',
  keys: {
    p256dh: 'BKCxkE7nQ0o2mJ0lQ4p0f2V2m1n3p5q7r9t1v3x5z7b2d4f6h8j0l2n4p6r8t0v2x4z6',
    auth: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
  },
  appareil: 'test-etape3'
};

/* De vrais invités peuvent s'abonner depuis le site : on mesure le
   total AVANT de créer notre abonnement de test, puis on exige que
   l'envoi les couvre tous (les vrais abonnés ne sont jamais touchés). */
let abonnementsAvant = -1;
try {
  const { Client } = await import('pg');
  const cliAvant = new Client({ connectionString: env.DATABASE_URL });
  await cliAvant.connect();
  abonnementsAvant = Number((await cliAvant.query('select count(*)::int as n from push_abonnements')).rows[0].n);
  await cliAvant.end();
} catch { abonnementsAvant = -1; }

r = await appel('/notifications/abonnement', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(ABONNEMENT)
});
if (r.status === 201) ok('abonnement -> 201');
else fail('abonnement -> ' + r.status + ' ' + (await r.text()).slice(0, 80));

r = await appel('/notifications/abonnement', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ endpoint: 'http://insecure.example.com/push' })
});
if (r.status === 400) ok('endpoint non https -> 400');
else fail('endpoint non https -> ' + r.status);

r = await appel('/admin/notifier', { method: 'POST' });
if (r.status === 401) ok('POST /admin/notifier sans jeton -> 401');
else fail('/admin/notifier sans jeton -> ' + r.status);

r = await appel('/admin/notifier', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Cle': env.ADMIN_SECRET },
  body: JSON.stringify({ titre: 'Test étape 3', message: 'Ceci est un essai.' })
});
const notif = r.status === 200 ? await r.json() : {};
if (r.status === 200 && abonnementsAvant >= 0 && notif.total === abonnementsAvant + 1) {
  ok('envoi à tous les abonnés -> 200 (' + notif.envoyes + ' envoyée(s), ' +
     notif.erreurs + ' erreur(s), ' + notif.total + ' abonnement(s) dont ' +
     abonnementsAvant + ' réel(s) — le point d\'extrémité du test est fictif)');
} else {
  fail('envoi -> ' + r.status + ' ' + JSON.stringify(notif) +
       ' (attendu : ' + (abonnementsAvant + 1) + ' abonnement(s))');
}

r = await appel('/admin/notifier', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Cle': env.ADMIN_SECRET },
  body: JSON.stringify({ titre: 'Sans message' })
});
if (r.status === 400) ok('notification sans message -> 400');
else fail('notification sans message -> ' + r.status);

r = await appel('/notifications/abonnement', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ endpoint: ABONNEMENT.endpoint, retirer: true })
});
if (r.status === 200) ok('désabonnement -> 200');
else fail('désabonnement -> ' + r.status);

/* ================= 3. ÉTAPE 11 : robot + compteur de visites ===== */
const ADMIN = { 'X-Admin-Cle': env.ADMIN_SECRET };

/* a) la catégorie proposée par le robot accompagne le souvenir.
   Le site envoie un FormData (avec photo) : on reproduit tel quel. */
const depotForm = (legende, categorie) => {
  const d = new FormData();
  d.append('auteur', 'Test Étape 11');
  d.append('legende', legende);
  d.append('categorie', categorie);
  return d;
};

r = await appel('/souvenirs', {
  method: 'POST', body: depotForm('Souvenir de test — robot', 'joie')
});
const depot = r.status === 201 ? await r.json() : {};
if (r.status === 201) ok('dépôt avec catégorie du robot -> 201');
else fail('dépôt -> ' + r.status + ' ' + JSON.stringify(await r.json().catch(() => ({}))));

/* b) une valeur inconnue est ignorée : jamais de rangement inventé */
r = await appel('/souvenirs', {
  method: 'POST', body: depotForm('Souvenir de test — catégorie parasite', '<script>invente</script>')
});
const depot2 = r.status === 201 ? await r.json() : {};
if (r.status === 201) ok('dépôt avec catégorie parasite -> 201 (valeur ignorée)');
else fail('dépôt parasite -> ' + r.status + ' ' + JSON.stringify(depot2));

/* c) le souvenir retrouvé en modération porte bien la catégorie */
r = await appel('/admin/souvenirs', { headers: ADMIN });
const liste = r.status === 200 ? await r.json() : [];
const s1 = liste.find((x) => x.id === depot.id);
const s2 = liste.find((x) => x.id === depot2.id);
if (r.status === 200 && s1 && s1.categorie === 'joie') ok('GET /admin/souvenirs -> catégorie « joie » conservée');
else fail('catégorie du robot perdue : ' + JSON.stringify(s1 && s1.categorie));
if (s2 && !s2.categorie) ok('catégorie inconnue -> ignorée (vide)');
else fail('catégorie parasite enregistrée : ' + JSON.stringify(s2 && s2.categorie));

/* d) compteur de visites : total anonyme, lecture protégée.
   On note le total d'avant pour le remettre comme avant à la fin :
   le site ne compte que de vraies visites, pas nos essais. */
let visitesAvant = null;
try {
  const { Client } = await import('pg');
  const cliV = new Client({ connectionString: env.DATABASE_URL });
  await cliV.connect();
  const av = await cliV.query(`select total, dernier_le from compteur_visites where id = true`);
  visitesAvant = av.rows[0] || null;
  await cliV.end();
} catch { visitesAvant = null; }

r = await appel('/visites', { method: 'POST' });
if (r.status === 200) ok('POST /visites -> 200 (une visite comptée)');
else fail('POST /visites -> ' + r.status);

r = await appel('/admin/visites');
if (r.status === 401) ok('GET /admin/visites sans jeton -> 401');
else fail('GET /admin/visites sans jeton -> ' + r.status);

r = await appel('/admin/visites', { headers: ADMIN });
const vis = r.status === 200 ? await r.json() : {};
if (r.status === 200 && Number(vis.total) >= 1) {
  ok('GET /admin/visites -> 200, total ' + vis.total + ' (anonyme : ni nom, ni adresse IP)');
} else {
  fail('GET /admin/visites -> ' + r.status + ' ' + JSON.stringify(vis));
}

/* ================= 4. PROPRETÉ ================= */
try {
  const { Client } = await import('pg');
  const client = new Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  const restes = await client.query(`select endpoint from push_abonnements where endpoint = $1`, [ABONNEMENT.endpoint]);
  if (restes.rows.length === 0) ok('abonnement de test supprimé de la base');
  else fail('abonnement de test encore présent');

  const UUID_TEST = 'souvenir:123e4567-e89b-42d3-a456-426614174000';
  await client.query(`delete from jaimes where cible like 'etape3-test%' or cible in ($1, $2)`, [CIBLE, UUID_TEST]);
  const jaimes = await client.query(`select cible from jaimes where cible like 'etape3-test%' or cible in ($1, $2)`, [CIBLE, UUID_TEST]);
  if (jaimes.rows.length === 0) ok('lignes de j\'aime de test supprimées');
  else fail('lignes de test restantes : ' + jaimes.rows.length);

  const total = await client.query(`select count(*)::int as n from jaimes`);
  const totalFinal = total.rows[0].n;
  if (totalFinal >= Object.keys(avant).length) ok('les vrais compteurs sont intacts (' + totalFinal + ' cibles)');
  else fail('des compteurs ont disparu');

  /* souvenirs créés par les tests Étape 11 : supprimés (ce ne sont
     que des lignes de test, aucune donnée d'invité réel) */
  await client.query(`delete from souvenirs where auteur = 'Test Étape 11'`);
  const reste = await client.query(`select count(*)::int as n from souvenirs where auteur = 'Test Étape 11'`);
  if (reste.rows[0].n === 0) ok('souvenirs de test Étape 11 supprimés');
  else fail('souvenirs de test restants : ' + reste.rows[0].n);

  /* le compteur de visites retrouve exactement sa valeur d'avant */
  if (visitesAvant) {
    await client.query(`update compteur_visites set total = $1, dernier_le = $2 where id = true`,
                       [visitesAvant.total, visitesAvant.dernier_le]);
    const apres = await client.query(`select total from compteur_visites where id = true`);
    if (String(apres.rows[0].total) === String(visitesAvant.total)) {
      ok('compteur de visites remis à sa valeur d\'avant (' + apres.rows[0].total + ')');
    } else {
      fail('compteur de visites non restauré : ' + apres.rows[0].total);
    }
  } else {
    fail('valeur initiale du compteur inconnue (restauration impossible)');
  }
  await client.end();
} catch (e) {
  fail('nettoyage impossible : ' + e.message);
}

console.log('\n' + (echecs ? echecs + ' échec(s).' : 'Tout est vert.'));
process.exit(echecs ? 1 : 0);
