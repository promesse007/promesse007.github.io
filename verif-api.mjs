/* Contrôle rapide de l'API déployée : / , /jaimes , /notifications/cle */
const base = 'https://br-falling-lab-b9lsl3j6-souvenirs.compute.c-7.eu-central-1.aws.neon.tech';
const routes = ['/', '/jaimes', '/notifications/cle'];

const resultats = await Promise.all(routes.map(async (p) => {
  try {
    const r = await fetch(base + p);
    const t = await r.text();
    return p + ' -> ' + r.status + ' : ' + t.slice(0, 140);
  } catch (e) {
    return p + ' -> ERREUR ' + e;
  }
}));
console.log(resultats.join('\n'));
