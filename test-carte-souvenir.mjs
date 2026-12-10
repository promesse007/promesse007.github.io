/* test-carte-souvenir.mjs — insère un souvenir de test publié dans la
   base (pour vérifier l'affichage de la carte + son j'aime), puis le
   supprime. Usage : node test-carte-souvenir.mjs inserer|supprimer <id> */
import fs from 'node:fs';
import pg from 'pg';

const env = fs.readFileSync('.env', 'utf8');
function lire(cle) {
  const l = env.split(/\r?\n/).find((x) => x.startsWith(cle + '='));
  return l ? l.slice(cle.length + 1).trim().replace(/^["']|["']$/g, '') : '';
}

const client = new pg.Client({ connectionString: lire('DATABASE_URL_UNPOOLED') || lire('DATABASE_URL') });
await client.connect();

const action = process.argv[2];
try {
  if (action === 'inserer') {
    const r = await client.query(
      `insert into souvenirs (auteur, type, legende, moment, date_prise, statut)
       values ($1, $2, $3, $4, $5, $6) returning id`,
      ['Test Étape 3', 'texte', 'Message de test — à supprimer', 'Test navigation', '2026-12-10', 'publie']
    );
    console.log('id=' + r.rows[0].id);
  } else if (action === 'supprimer') {
    const id = process.argv[3];
    if (!/^[0-9a-f-]{36}$/i.test(id || '')) throw new Error('id invalide');
    await client.query('delete from souvenirs where id = $1 and auteur = $2', [id, 'Test Étape 3']);
    console.log('supprimé (si la ligne existait)');
  } else {
    throw new Error('action attendue : inserer | supprimer <id>');
  }
} finally {
  await client.end();
}
