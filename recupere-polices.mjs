/* Télécharge les polices Google Fonts en local (self-hosting) :
   - récupère le CSS avec un navigateur réel (woff2) ;
   - ne garde que les sous-ensembles latin et latin-ext ;
   - télécharge les .woff2 dans ./polices/ ;
   - écrit ./polices.css avec des chemins locaux. */
import fs from 'node:fs';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const URL_CSS = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;1,400&family=Inter:wght@300;400;600;700&display=swap';
const DOSSIER = path.join(process.cwd(), 'polices');
fs.mkdirSync(DOSSIER, { recursive: true });

const css = await (await fetch(URL_CSS, { headers: { 'User-Agent': UA } })).text();
const blocs = css.match(/\/\*[^*]*\*\/\s*@font-face\s*\{[^}]*\}/g) || [];
console.log('blocs @font-face trouves :', blocs.length);

const gardes = [];
for (const bloc of blocs) {
  const sousEnsemble = (bloc.match(/\/\*\s*([\w-]+)\s*\*\//) || [])[1] || '';
  if (!['latin', 'latin-ext'].includes(sousEnsemble)) continue;
  const famille = (bloc.match(/font-family:\s*'([^']+)'/) || [])[1];
  const style = (bloc.match(/font-style:\s*(\w+)/) || [])[1];
  const poids = (bloc.match(/font-weight:\s*(\d+)/) || [])[1];
  const url = (bloc.match(/url\((https:[^)]+\.woff2)\)/) || [])[1];
  if (!famille || !url) continue;

  const nom = `${famille.toLowerCase().replace(/\s+/g, '-')}-${poids}${style === 'italic' ? '-italique' : ''}-${sousEnsemble}.woff2`;
  const fichier = path.join(DOSSIER, nom);
  if (!fs.existsSync(fichier)) {
    const octets = Buffer.from(await (await fetch(url, { headers: { 'User-Agent': UA } })).arrayBuffer());
    fs.writeFileSync(fichier, octets);
  }
  const poidsFichier = fs.statSync(fichier).size;
  console.log('  ok', nom, Math.round(poidsFichier / 1024) + ' Ko');

  const unicodeRange = (bloc.match(/unicode-range:\s*([^;]+);/) || [])[1];
  gardes.push(
    `@font-face {\n` +
    `  font-family: '${famille}';\n` +
    `  font-style: ${style};\n` +
    `  font-weight: ${poids};\n` +
    `  font-display: swap;\n` +
    `  src: url('polices/${nom}') format('woff2');\n` +
    (unicodeRange ? `  unicode-range: ${unicodeRange};\n` : '') +
    `}`
  );
}

fs.writeFileSync(path.join(process.cwd(), 'polices.css'), gardes.join('\n\n') + '\n');
console.log('polices.css ecrit :', gardes.length, 'declarations');
