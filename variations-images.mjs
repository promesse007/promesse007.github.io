/* ==========================================================
   Étape 2 — Génère les variantes légères des photos
   ----------------------------------------------------------
   Pour chaque photo WebP du dossier images, crée :
     <nom>-400.webp   (largeur 400 px)  — téléphone
     <nom>-800.webp   (largeur 800 px)  — tablette / écran 2x
   L'original (1280 px au plus) sert de 3ᵉ entrée srcset.
   Écrit aussi tailles-images.js : largeur/hauteur de chaque
   photo, pour éviter les sauts de mise en page (CLS).

   Réexécutable à volonté : node variations-images.mjs
   ========================================================== */
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";

const RACINE = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const LARGEURS = [400, 800];
const QUALITE = 78;

async function listerWebp(dossier) {
  const sortie = [];
  for (const entree of await fs.readdir(dossier, { withFileTypes: true })) {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) sortie.push(...(await listerWebp(chemin)));
    else if (entree.name.toLowerCase().endsWith(".webp")) sortie.push(chemin);
  }
  return sortie;
}

const originaux = (await listerWebp(path.join(RACINE, "images")))
  .filter((p) => !/-(400|800|1200)\.webp$/i.test(p))   /* ignore nos propres variantes */
  .sort();
const tailles = {};
let faits = 0, epargnes = 0, koApres = 0;

/* Écrit via un fichier temporaire puis renomme : sur Windows,
   réécrire un WebP à la main échoue parfois (verrou d'antivirus). */
async function ecrire(cible, usine) {
  const temp = cible + ".en-cours";
  try { await fs.unlink(temp); } catch (e) { /* pas encore là */ }
  await usine(temp);
  await fs.rename(temp, cible);
}

for (const fichier of originaux) {
  const meta = await sharp(fichier).metadata();
  const relatif = path.relative(RACINE, fichier).split(path.sep).join("/");
  const variantes = [];

  for (const largeur of LARGEURS) {
    /* inutile d'agrandir : la variante serait plus lourde que l'original */
    if (meta.width <= largeur * 1.15) { epargnes++; continue; }
    const cible = fichier.replace(/\.webp$/i, `-${largeur}.webp`);
    if (!(await fs.stat(cible).then(() => true).catch(() => false))) {
      await ecrire(cible, (dest) =>
        sharp(fichier)
          .resize({ width: largeur, withoutEnlargement: true })
          .webp({ quality: QUALITE, effort: 4 })
          .toFile(dest)
      );
      koApres += (await fs.stat(cible)).size / 1024;
      faits++;
    }
    variantes.push(largeur);
  }

  /* [largeur, hauteur, variantes réellement présentes] — le script du
     site ne construit un srcset qu'à partir de ces largeurs, donc
     jamais de lien cassé vers une variante absente. */
  tailles[relatif] = [meta.width, meta.height, variantes];
}

/* Manifeste des dimensions — utilisé par script.js pour poser
   width/height sur chaque <img> (page stable pendant le chargement). */
const manifeste =
  "/* Généré par variations-images.mjs — ne pas modifier à la main.\n" +
  "   clé = chemin de l'image, valeur = [largeur, hauteur] en pixels. */\n" +
  "window.TAILLES_IMAGES = " + JSON.stringify(tailles, null, 0) + ";\n";
await fs.writeFile(path.join(RACINE, "tailles-images.js"), manifeste, "utf8");

console.log(`variantes créées : ${faits} (skipped: ${epargnes} trop petites)`);
console.log(`poids des variantes : ${koApres.toFixed(0)} Ko`);
console.log(`manifeste : ${Object.keys(tailles).length} images → tailles-images.js`);
