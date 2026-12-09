/* Mesure Étape 2 : poids réellement servi (variantes) vs anciens originaux.
   Liste fournie par le navigateur (currentSrc, src) après défilement complet. */
import fs from "node:fs";

const PAIRES = [
  ["images/galerie/studio-02-400.webp", "images/galerie/studio-02.webp"],
  ["images/galerie/studio-42.webp", "images/galerie/studio-42.webp"],
  ["images/portraits/josiane.webp", "images/portraits/josiane.webp"],
  ["images/portraits/armand.webp", "images/portraits/armand.webp"],
  ["images/portraits/armand-400.webp", "images/portraits/armand.webp"],
  ["images/portraits/josiane-400.webp", "images/portraits/josiane.webp"],
  ["images/galerie/studio-01-400.webp", "images/galerie/studio-01.webp"],
  ["images/galerie/studio-02-400.webp", "images/galerie/studio-02.webp"],
  ["images/galerie/studio-03-400.webp", "images/galerie/studio-03.webp"],
  ["images/galerie/studio-04-400.webp", "images/galerie/studio-04.webp"],
  ["images/galerie/studio-05-400.webp", "images/galerie/studio-05.webp"],
  ["images/galerie/studio-06-400.webp", "images/galerie/studio-06.webp"],
  ["images/galerie/studio-07-400.webp", "images/galerie/studio-07.webp"],
  ["images/galerie/studio-08-400.webp", "images/galerie/studio-08.webp"],
  ["images/galerie/studio-09-400.webp", "images/galerie/studio-09.webp"],
  ["images/galerie/studio-10-400.webp", "images/galerie/studio-10.webp"],
  ["images/galerie/studio-11-400.webp", "images/galerie/studio-11.webp"],
  ["images/galerie/studio-12-400.webp", "images/galerie/studio-12.webp"],
  ["images/galerie/studio-13-400.webp", "images/galerie/studio-13.webp"],
  ["images/galerie/studio-14-400.webp", "images/galerie/studio-14.webp"],
  ["images/galerie/studio-15-400.webp", "images/galerie/studio-15.webp"],
  ["images/galerie/studio-17-400.webp", "images/galerie/studio-17.webp"],
  ["images/galerie/studio-18-400.webp", "images/galerie/studio-18.webp"],
  ["images/galerie/studio-19-400.webp", "images/galerie/studio-19.webp"],
  ["images/galerie/studio-21-400.webp", "images/galerie/studio-21.webp"],
  ["images/galerie/studio-37-400.webp", "images/galerie/studio-37.webp"],
  ["images/galerie/studio-22-400.webp", "images/galerie/studio-22.webp"],
  ["images/galerie/studio-23-400.webp", "images/galerie/studio-23.webp"],
  ["images/galerie/studio-24-400.webp", "images/galerie/studio-24.webp"],
  ["images/galerie/studio-25-400.webp", "images/galerie/studio-25.webp"],
  ["images/galerie/studio-26-400.webp", "images/galerie/studio-26.webp"],
  ["images/galerie/studio-27-400.webp", "images/galerie/studio-27.webp"],
  ["images/galerie/studio-28-400.webp", "images/galerie/studio-28.webp"],
  ["images/galerie/studio-31-400.webp", "images/galerie/studio-31.webp"],
  ["images/galerie/studio-32-400.webp", "images/galerie/studio-32.webp"],
  ["images/galerie/studio-33-400.webp", "images/galerie/studio-33.webp"],
  ["images/galerie/studio-16-400.webp", "images/galerie/studio-16.webp"],
  ["images/galerie/studio-34-400.webp", "images/galerie/studio-34.webp"],
  ["images/galerie/studio-39-400.webp", "images/galerie/studio-39.webp"],
  ["images/galerie/studio-20-400.webp", "images/galerie/studio-20.webp"],
  ["images/galerie/studio-40-400.webp", "images/galerie/studio-40.webp"],
  ["images/galerie/studio-41-400.webp", "images/galerie/studio-41.webp"],
  ["images/galerie/studio-43-400.webp", "images/galerie/studio-43.webp"],
];

let servi = 0, avant = 0, manquantes = 0;
for (const [s, o] of PAIRES) {
  if (!fs.existsSync(s) || !fs.existsSync(o)) { manquantes++; continue; }
  servi += fs.statSync(s).size;
  avant += fs.statSync(o).size;
}
const ko = (n) => Math.round(n / 1024);
console.log("images mesurées :", PAIRES.length, "| fichiers manquants :", manquantes);
console.log("avant (toujours l'original) :", ko(avant), "Ko");
console.log("après (variantes srcset)    :", ko(servi), "Ko");
console.log("gain :", ko(avant - servi), "Ko  (-" + Math.round((100 * (avant - servi)) / avant) + " %)");
