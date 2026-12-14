/* migration-etape11.js — applique la migration 004 (Étape 11) :
   souvenirs.categorie + table compteur_visites.
   Même méthode que init-neon.js : lit DATABASE_URL dans .env. */
const fs = require('fs');
/* .env peut entourer la valeur de guillemets (deploy-api.ps1 les retire
   aussi) : on les enlève avant d'ouvrir la connexion. */
const url = ((fs.readFileSync(__dirname + '/.env', 'utf8').match(/DATABASE_URL=(.*)/) || [])[1] || '')
  .trim().replace(/^["']|["']$/g, '');
if (!url) { console.error('DATABASE_URL absent de .env'); process.exit(1); }
const { neon } = require('@neondatabase/serverless');
const db = neon(url);

(async () => {
  await db`alter table souvenirs add column if not exists categorie text`;
  await db`
    create table if not exists compteur_visites (
      id boolean primary key default true,
      total bigint not null default 0,
      dernier_le timestamptz not null default now()
    )`;

  const col = await db`
    select column_name from information_schema.columns
     where table_name = 'souvenirs' and column_name = 'categorie'`;
  const tab = await db`
    select count(*)::int as n from information_schema.tables
     where table_name = 'compteur_visites'`;

  if (!col.length || !tab[0].n) throw new Error('migration incomplète');

  /* preuve de vie : on insère la ligne compteur si elle n'existe pas */
  await db`
    insert into compteur_visites (id, total) values (true, 0)
    on conflict (id) do nothing`;
  const lit = await db`select total from compteur_visites where id = true`;

  console.log('OK souvenirs.categorie ✓ | compteur_visites ✓ | total actuel =', lit[0].total);
})().catch((e) => { console.error('ERREUR:', e.message); process.exit(1); });
