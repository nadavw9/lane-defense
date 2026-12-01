// The game's road for icons and launch screens (moved out of render-app-icons.mjs, 2026-12-01).
export const GRASS = '#7ED957';

// The lane: vertical road with yellow edges, white lane dashes, the breach line near the
// bottom, grass and round trees on the verges, a soft vignette. `w`×`h` any size.
export function roadSVG(w, h, { radius = 0, vignette = true } = {}) {
  const u = Math.min(w, h) / 512;                     // drawn on a 512 grid, scaled
  const cx = w / 2, half = 186 * u;
  const dashes = [-1, 1].map(k => Array.from({ length: Math.ceil(h / (90 * u)) + 1 }, (_, i) =>
    `<rect x="${cx + k * 62 * u - 5 * u}" y="${-40 * u + i * 90 * u}" width="${10 * u}" height="${48 * u}" rx="${4 * u}" fill="#FFFFFF" opacity=".85"/>`).join('')).join('');
  const hy = h - 102 * u;
  const hazard = Array.from({ length: 12 }, (_, i) =>
    `<rect x="${cx - half + i * 31 * u}" y="${hy}" width="${31 * u}" height="${26 * u}" fill="${i % 2 ? '#FFFFFF' : '#FF3D3D'}"/>`).join('');
  const treeRows = Math.ceil(h / (120 * u));
  const trees = Array.from({ length: treeRows * 2 }, (_, i) => {
    const left = i % 2 === 0, row = Math.floor(i / 2);
    const x = left ? cx - half - 50 * u + (row % 2) * 14 * u : cx + half + 50 * u - (row % 2) * 14 * u;
    const y = 70 * u + row * 120 * u + (left ? 0 : 55 * u);
    return `<circle cx="${x}" cy="${y}" r="${30 * u}" fill="#2FA84F"/><circle cx="${x - 8 * u}" cy="${y - 9 * u}" r="${15 * u}" fill="#5FD27A"/>`;
  }).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><clipPath id="c"><rect width="${w}" height="${h}" rx="${radius}"/></clipPath>
      <radialGradient id="v" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient></defs>
    <g clip-path="url(#c)"><rect width="${w}" height="${h}" fill="${GRASS}"/>
      <rect x="${cx - half - 14 * u}" y="0" width="${(half + 14 * u) * 2}" height="${h}" fill="#E9E3D2"/>
      <rect x="${cx - half}" y="0" width="${half * 2}" height="${h}" fill="#4A4E62"/>
      <rect x="${cx - half}" y="0" width="${8 * u}" height="${h}" fill="#FFD42A"/><rect x="${cx + half - 8 * u}" y="0" width="${8 * u}" height="${h}" fill="#FFD42A"/>
      ${dashes}${hazard}${trees}
      ${vignette ? `<rect width="${w}" height="${h}" fill="url(#v)"/>` : ''}</g></svg>`);
}
