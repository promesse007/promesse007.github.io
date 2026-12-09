/* ==========================================================
   Étape 2 — Étalonnage : luminance moyenne des 47 photos
   ----------------------------------------------------------
   Mesure la luminance (0-255) et l'écart type de chaque
   original WebP. On cherche les valeurs aberrantes :
     • très sombre  (< 70)  → photo sous-exposée
     • très claire  (> 200) → photo surexposée
     • désaturée anormalement (écart type très faible)

   Aucune modification ici : on ne mesure que pour décider.

   node etalonnage-analyse.mjs
   ========================================================== */
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";

const RACINE = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

async function lister(dossier) {
  const sortie = [];
  for (const e of await fs.readdir(dossier, { withFileTypes: true })) {
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) sortie.push(...(await lister(p)));
    else if (e.name.toLowerCase().endsWith(".webp") && !/-(400|800|1200)\.webp$/i.test(e.name)) sortie.push(p);
  }
  return sortie;
}

const fichiers = (await lister(path.join(RACINE, "images"))).sort();
const resultats = [];

for (const f of fichiers) {
  const { data, info } = await sharp(f).greyscale().removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  let somme = 0;
  for (let i = 0; i < n; i++) somme += data[i];
  const moy = somme / n;
  let varSomme = 0;
  for (let i = 0; i < n; i++) varSomme += (data[i] - moy) ** 2;
  const ecart = Math.sqrt(varSomme / n);
  resultats.push({ f: path.relative(RACINE, f).split(path.sep).join("/"), moy, ecart });
}

resultats.sort((a, b) => a.moy - b.moy);

console.log("photos analysées :", resultats.length);
console.log("");
console.log("les 6 plus sombres :");
for (const r of resultats.slice(0, 6)) console.log(`  ${r.moy.toFixed(1).padStart(6)}  σ ${r.ecart.toFixed(1).padStart(5)}  ${r.f}`);
console.log("les 6 plus claires :");
for (const r of resultats.slice(-6)) console.log(`  ${r.moy.toFixed(1).padStart(6)}  σ ${r.ecart.toFixed(1).padStart(5)}  ${r.f}`);

const moys = resultats.map((r) => r.moy).sort((a, b) => a - b);
const mediane = moys[Math.floor(moys.length / 2)];
const q1 = moys[Math.floor(moys.length * 0.25)];
const q3 = moys[Math.floor(moys.length * 0.75)];
const iqr = q3 - q1;
console.log("");
console.log(`médiane ${mediane.toFixed(1)} | Q1 ${q1.toFixed(1)} | Q3 ${q3.toFixed(1)} | IQR ${iqr.toFixed(1)}`);
console.log(`bornes de normalité (Q1 − 1,5×IQR / Q3 + 1,5×IQR) : ${(q1 - 1.5 * iqr).toFixed(1)} / ${(q3 + 1.5 * iqr).toFixed(1)}`);

const aberrantes = resultats.filter((r) => r.moy < q1 - 1.5 * iqr || r.moy > q3 + 1.5 * iqr);
console.log("");
console.log("valeurs aberrantes (règle de Tukey) :", aberrantes.length);
for (const r of aberrantes) console.log(`  ${r.moy.toFixed(1)}  ${r.f}`);

const peuContrastees = resultats.filter((r) => r.ecart < 35);
console.log("");
console.log("photos au contraste très faible (σ < 35) :", peuContrastees.length);
for (const r of peuContrastees) console.log(`  σ ${r.ecart.toFixed(1)}  moy ${r.moy.toFixed(1)}  ${r.f}`);
