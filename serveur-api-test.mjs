/* serveur-api-test.mjs — lance l'API des souvenirs en local avec un
   mot de passe de test (jamais celui du site), pour vérifier les
   boutons de administration.html dans le navigateur.
   Usage : node serveur-api-test.mjs   (http://127.0.0.1:8756) */
import fs from 'node:fs';
import http from 'node:http';
import { randomBytes, pbkdf2Sync } from 'node:crypto';

for (const ligne of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = ligne.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}

/* mot de passe de test : empreinte fabriquée ici, jamais celle du site */
const SEL = randomBytes(16).toString('hex');
const MDP = 'MotDePasseDeTest-2026!';
const EMPREINTE = pbkdf2Sync(MDP, SEL, 120000, 32, 'sha256').toString('hex');
process.env.ADMIN_MDP_PBKDF2 = `${SEL}:${EMPREINTE}:120000`;

const api = await import('./api/souvenirs.ts');
const app = api.default;

const PORT = 8756;
const serveur = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const corps = Buffer.concat(chunks);
  const url = `http://127.0.0.1:${PORT}${req.url}`;
  const entetes = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (k === 'host' || k === 'connection') continue;
    entetes[k] = Array.isArray(v) ? v.join(', ') : v;
  }
  if (!entetes['x-forwarded-for']) entetes['x-forwarded-for'] = '127.0.0.1';
  try {
    const r = await app.fetch(new Request(url, {
      method: req.method,
      headers: entetes,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : corps,
    }));
    const t = await r.text();
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(t);
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('erreur locale : ' + e);
  }
});
serveur.listen(PORT, '127.0.0.1', () => {
  console.log(`API de test sur http://127.0.0.1:${PORT} — mot de passe : ${MDP}`);
});
