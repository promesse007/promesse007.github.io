/* fabrique-jeton-test.mjs — fabrique un jeton admin valide à partir
   d'ADMIN_SECRET (.env), sans toucher au mot de passe ni à la base,
   puis vérifie que l'API locale accepte. Usage : node fabrique-jeton-test.mjs */
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const env = fs.readFileSync('.env', 'utf8');
const ligne = env.split(/\r?\n/).find((l) => l.startsWith('ADMIN_SECRET='));
const secret = ligne.slice('ADMIN_SECRET='.length).trim().replace(/^["']|["']$/g, '');

const expire = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
const sig = createHash('sha256').update(`${secret}|jeton|${expire}`).digest('hex');
const jeton = `${expire}.${sig}`;

for (let i = 0; i < 20; i++) {
  try {
    const r = await fetch('http://127.0.0.1:8756/admin/souvenirs', {
      headers: { 'X-Admin-Jeton': jeton },
    });
    console.log('statut local:', r.status);
    console.log('JETON=' + jeton);
    process.exit(r.status === 200 ? 0 : 1);
  } catch {
    await new Promise((res) => setTimeout(res, 500));
  }
}
console.log('serveur local injoignable');
process.exit(1);
