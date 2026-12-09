/* Vérification : chaque fichier contient bien la bonne photo.
   On échantillonne une grille 3×3 de la moyenne RVB :
   armand = tenue BLEUE au centre ; studio-23 = tenue MARRON à gauche. */
import sharp from "sharp";

for (const f of ["images/portraits/armand.webp", "images/galerie/studio-23.webp"]) {
  const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: L, height: H, channels: C } = info;
  const moy = (x0, y0, x1, y1) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * L + x) * C;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
    return [r, g, b].map((v) => Math.round(v / n));
  };
  console.log(`${f}  —  ${L} × ${H}`);
  for (let j = 0; j < 3; j++) {
    const ligne = [];
    for (let i = 0; i < 3; i++) {
      const c = moy(Math.floor((i * L) / 3), Math.floor((j * H) / 3),
                    Math.floor(((i + 1) * L) / 3), Math.floor(((j + 1) * H) / 3));
      const teinte = (c[2] - c[0] > 30) ? "bleu" : (c[0] - c[2] > 20 ? "chaud" : "violet");
      ligne.push(`rgb(${c[0]},${c[1]},${c[2]})${teinte}`.padEnd(24));
    }
    console.log("  " + ligne.join(""));
  }
  const centre = moy(Math.floor(L / 3), Math.floor(H / 3), Math.floor((2 * L) / 3), Math.floor((2 * H) / 3));
  const estBleu = centre[2] - centre[0] > 30;
  console.log(`  centre = rgb(${centre.join(",")}) → ${estBleu ? "TENUE BLEUE = armand ✓" : "TENUE CHAUDE = studio-23 ✓"}\n`);
}
