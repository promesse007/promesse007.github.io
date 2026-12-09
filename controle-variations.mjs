/* Contrôle de couverture : chaque photo d'origine a ses variantes ? */
import fs from "node:fs";
import path from "node:path";

const VARIANTE = /-(400|800|1200)\.webp$/i;

function walk(d) {
  let r = [];
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) r = r.concat(walk(p));
    else if (/\.webp$/i.test(f.name)) r.push(p.split(path.sep).join("/"));
  }
  return r;
}

const all = walk("images");
const orig = all.filter((p) => !VARIANTE.test(p));
const variantes = all.filter((p) => VARIANTE.test(p));

console.log("fichiers webp :", all.length, "| originaux :", orig.length, "| variantes :", variantes.length);

const sans400 = orig.filter((p) => !fs.existsSync(p.replace(/\.webp$/, "-400.webp")));
const sans800 = orig.filter((p) => !fs.existsSync(p.replace(/\.webp$/, "-800.webp")));
console.log("originaux sans variante 400 :", sans400.length, sans400.slice(0, 10));
console.log("originaux sans variante 800 :", sans800.length, "(normal si l'image est étroite)");
console.log("  ->", sans800.slice(0, 12).map((p) => p.split("/").pop()).join(", "));

const orphelins = variantes.filter((p) => !fs.existsSync(p.replace(VARIANTE, ".webp")));
console.log("variantes orphelines :", orphelins.length, orphelins.slice(0, 10));

const poids = variantes.reduce((s, p) => s + fs.statSync(p).size, 0);
const originauxPoids = orig.reduce((s, p) => s + fs.statSync(p).size, 0);
console.log("poids variantes :", Math.round(poids / 1024), "Ko | originaux :", Math.round(originauxPoids / 1024), "Ko");

/* contrôle du manifeste */
global.window = {};
await import("./tailles-images.js");
const t = window.TAILLES_IMAGES || {};
const cles = Object.keys(t);
console.log("manifeste :", cles.length, "entrées | variantes dedans :", cles.filter((k) => VARIANTE.test(k)).length);
const sansTaille = orig.filter((p) => !t[p]);
console.log("originaux absents du manifeste :", sansTaille.length, sansTaille.slice(0, 10));

/* le srcset ne doit référencer que des fichiers réellement présents */
const manquantes = [];
for (const p of orig) {
  for (const l of [400, 800]) {
    const v = p.replace(/\.webp$/, `-${l}.webp`);
    if (!fs.existsSync(v)) continue;
    manquantes.push(v);
  }
}
console.log("variantes prêtes à servir :", manquantes.length);
