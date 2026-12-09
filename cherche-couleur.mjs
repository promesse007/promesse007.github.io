/* Cherche la teinte « brun doré » qui garde AA 4,5:1 même sur le
   fond crème teinté par le dégradé radial du héro (#F7EFE0). */
function lum(hex) {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const c = v.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
const FONDS = {
  'dégradé héro #F7EFE0': '#F7EFE0',
  'crème du site #FFFDF8': '#FFFDF8',
  'blanc': '#FFFFFF',
  'beige carte #F7F1E6': '#F7F1E6'
};

const candidats = ['#8A6B33', '#87682F', '#85662E', '#83652D', '#81632C', '#7E6229', '#7C6028'];
console.log('couleur   ' + Object.keys(FONDS).map(k => k.padEnd(24)).join('') + '  blanc dessus');
for (const c of candidats) {
  const r = Object.values(FONDS).map(f => ratio(c, f).toFixed(2).padEnd(24)).join('');
  console.log(c + '  ' + r + '  ' + ratio(c, '#FFFFFF').toFixed(2));
}
console.log('\nseuil requis : 4,5 sur le dégradé du héro');
