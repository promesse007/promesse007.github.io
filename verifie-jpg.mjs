/* Dimensions des originaux .jpg des deux photos à recadrer. */
import sharp from "sharp";
for (const f of ["images/portraits/armand.jpg", "images/galerie/studio-23.jpg"]) {
  const m = await sharp(f).metadata();
  console.log(f, "→", m.width + " x " + m.height, "| format", m.format);
}
