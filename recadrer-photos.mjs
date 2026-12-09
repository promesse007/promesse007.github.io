/* ==========================================================
   Étape 2 — Recadrage des deux photos mal cadrées
   ----------------------------------------------------------
   Recadre DEPUIS L'ORIGINAL .jpg (intact, jamais modifié)
   pour ne comprimer qu'une seule fois :

   • armand.webp      → format 3/4 exact, recentré sur le marié
                        (le cadre .cadre-photo est en aspect-ratio
                        3/4 : le fichier et le cadre coïncident,
                        donc plus de pixels morts ni de cadrage
                        caché par object-fit: cover)
   • studio-23.webp   → on ne retire que le vide du haut ;
                        le filigrane du photographe (bas à gauche)
                        reste donc intact.

   Les variantes -400/-800 sont supprimées ici, puis
   variations-images.mjs les régénère avec les bonnes tailles.

   node recadrer-photos.mjs
   ========================================================== */
import sharp from "sharp";
import fs from "node:fs/promises";

const TRAVAUX = [
  {
    source: "images/portraits/armand.jpg",
    cible: "images/portraits/armand.webp",
    variantes: ["images/portraits/armand-400.webp", "images/portraits/armand-800.webp"],
    /* sujet mesuré x 286→589 sur 854 : centre 437,5.
       fenêtre 596 (= 794 × 3/4) centrée → 139 → 735,
       marges gauche 147 / droite 146 : sujet parfaitement centré. */
    extraction: { left: 139, top: 0, width: 596, height: 794 },
    note: "format 3/4 du cadre, marié centré"
  },
  {
    source: "images/galerie/studio-23.jpg",
    cible: "images/galerie/studio-23.webp",
    variantes: ["images/galerie/studio-23-400.webp", "images/galerie/studio-23-800.webp"],
    /* sujet y 155→1279 : on retire 75 px de vide en haut
       (tête du marié dégagée de 80 px). Bas et gauche intacts
       → le filigrane FEROL'D PHOTOGRAPHY est conservé. */
    extraction: { left: 0, top: 75, width: 1072, height: 1205 },
    note: "vide du haut retiré, filigrane conservé"
  }
];

const ko = (n) => (n / 1024).toFixed(1) + " Ko";

for (const t of TRAVAUX) {
  const avant = (await fs.stat(t.cible)).size;

  /* Écriture via fichier temporaire puis renomme : sur Windows,
     réécrire un WebP à la main échoue parfois (verrou d'antivirus). */
  const temp = t.cible + ".en-cours";
  await fs.rm(temp, { force: true });
  await sharp(t.source)
    .extract(t.extraction)
    .webp({ quality: 78, effort: 5 })   /* même qualité que toutes les autres photos du site */
    .toFile(temp);
  await fs.rename(temp, t.cible);

  /* Les anciennes variantes ne correspondent plus au nouveau
     cadrage : on les supprime, variations-images.mjs les refait. */
  for (const v of t.variantes) await fs.rm(v, { force: true });

  const m = await sharp(t.cible).metadata();
  const apres = (await fs.stat(t.cible)).size;
  console.log(`${t.cible}`);
  console.log(`  ${t.note}`);
  console.log(`  ${m.width} × ${m.height}  (ratio ${(m.width / m.height).toFixed(4)})`);
  console.log(`  ${ko(avant)} → ${ko(apres)}   variantes supprimées : ${t.variantes.length}`);
  console.log("");
}
console.log("OK — lancer ensuite : node variations-images.mjs");
