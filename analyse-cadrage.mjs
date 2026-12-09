/* Analyse de cadrage — Étape 2
   ----------------------------------------------------------
   Pour deux photos, mesure la boîte occupée par le sujet
   (pixels "non fond violet") afin de choisir un recadrage
   qui recentre le sujet sans couper ni le visage ni le
   filigrane du photographe.

   node analyse-cadrage.mjs
   ---------------------------------------------------------- */
import sharp from "sharp";

const CIBLES = [
  "images/portraits/armand.webp",
  "images/galerie/studio-23.webp"
];

/* Le fond des deux prises de studio est violet : on le reconnaît
   à sa teinte (bleu+rouge dominants, vert bas). */
function estFond(r, g, b) {
  return b > 90 && r > 60 && g < r * 0.85 && g < b * 0.75 && (b - g) > 55;
}

for (const fichier of CIBLES) {
  const { data, info } = await sharp(fichier)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width: L, height: H, channels: C } = info;
  const cols = new Array(L).fill(0);
  const rows = new Array(H).fill(0);
  let minC = L, maxC = 0, minR = H, maxR = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < L; x++) {
      const i = (y * L + x) * C;
      if (!estFond(data[i], data[i + 1], data[i + 2])) {
        cols[x]++; rows[y]++;
        if (x < minC) minC = x;
        if (x > maxC) maxC = x;
        if (y < minR) minR = y;
        if (y > maxR) maxR = y;
      }
    }
  }

  /* on ignore les poussières isolées : colonne/ligne retenue
     seulement si au moins 1,5 % du côté y porte du sujet */
  const seuilC = H * 0.015, seuilR = L * 0.015;
  let g = -1, d = -1, h = -1, b = -1;
  for (let x = 0; x < L; x++) if (cols[x] > seuilC) { g = x; break; }
  for (let x = L - 1; x >= 0; x--) if (cols[x] > seuilC) { d = x; break; }
  for (let y = 0; y < H; y++) if (rows[y] > seuilR) { h = y; break; }
  for (let y = H - 1; y >= 0; y--) if (rows[y] > seuilR) { b = y; break; }

  const centreSujet = ((g + d) / 2 / L * 100).toFixed(1);
  console.log(`${fichier}`);
  console.log(`  image      : ${L} x ${H}`);
  console.log(`  sujet (x)  : ${g} → ${d}   (vide gauche ${g}, vide droite ${L - 1 - d})`);
  console.log(`  sujet (y)  : ${h} → ${b}   (vide haut  ${h}, vide bas  ${H - 1 - b})`);
  console.log(`  centre sujet à ${centreSujet} % de la largeur (50 = centré)`);
  console.log(`  boîte brute : x ${minC}→${maxC}, y ${minR}→${maxR} (poussières comprises)`);
  console.log("");
}
