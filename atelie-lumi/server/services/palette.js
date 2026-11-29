// PALETA DE CORES: detecta as cores principais da PEÇA numa foto (ignorando o fundo)
// e dá nomes em português, para preencher as cores do produto automaticamente.
import sharp from 'sharp';

// Cores nomeadas usadas no varejo de moda brasileiro.
export const NAMED_COLORS = [
  ['Branco', '#FFFFFF'], ['Off-white', '#F5F1E8'], ['Creme', '#F3E5C8'], ['Bege', '#D9C3A5'], ['Nude', '#E3BFA6'],
  ['Areia', '#CDB891'], ['Caramelo', '#B5703A'], ['Marrom', '#6B4226'], ['Chocolate', '#4A2C1D'], ['Café', '#3B2A22'],
  ['Preto', '#111111'], ['Grafite', '#3D3D3F'], ['Cinza', '#8E8E8E'], ['Cinza claro', '#C9C9C9'], ['Mescla', '#A9A9A9'],
  ['Rosa bebê', '#F6CFDA'], ['Rosa claro', '#F4B6C8'], ['Rosa', '#E98AAA'], ['Rosa chiclete', '#F25C9A'], ['Pink', '#E0218A'],
  ['Rosé', '#D8A1A6'], ['Rosa antigo', '#C28B93'], ['Salmão', '#F49B85'], ['Pêssego', '#F8C3A0'], ['Coral', '#F27A63'],
  ['Vermelho', '#C81E2B'], ['Vinho', '#6E1A2D'], ['Marsala', '#8B3A45'], ['Terracota', '#C0643F'], ['Laranja', '#F08A24'],
  ['Mostarda', '#D4A017'], ['Amarelo', '#F5D33C'], ['Amarelo manteiga', '#F7E7A1'], ['Verde menta', '#BFE6D2'], ['Verde água', '#8FD3C1'],
  ['Verde sálvia', '#A8B99A'], ['Verde oliva', '#6B7340'], ['Verde militar', '#4B5320'], ['Verde', '#3E9A5B'], ['Verde esmeralda', '#0F7A5A'],
  ['Azul bebê', '#BFD7EF'], ['Azul serenity', '#9CB6DD'], ['Azul claro', '#7FB2E5'], ['Azul', '#2F6DB5'], ['Azul royal', '#2442A8'],
  ['Azul marinho', '#1C2B4A'], ['Jeans claro', '#9DB4CC'], ['Jeans', '#4F6D8F'], ['Lilás', '#C8A2C8'], ['Lavanda', '#D9CCF0'],
  ['Roxo', '#6A3D9A'], ['Uva', '#5B2A55'], ['Dourado', '#C9A44C'], ['Prata', '#BFC2C7'],
];

const toLab = ([r, g, b]) => {
  const f = (c) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const [R, G, B] = [f(r), f(g), f(b)];
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const g3 = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * g3(Y) - 16, 500 * (g3(X) - g3(Y)), 200 * (g3(Y) - g3(Z))];
};
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const NAMED_LAB = NAMED_COLORS.map(([name, hex]) => ({ name, hex, lab: toLab(hexToRgb(hex)) }));

export function nameColor(hex) {
  const lab = toLab(hexToRgb(hex));
  return NAMED_LAB.reduce((best, c) => (dist(lab, c.lab) < dist(lab, best.lab) ? c : best)).name;
}

export async function extractPalette(buf, { count = 4 } = {}) {
  const S = 80;
  const { data, info } = await sharp(buf).rotate().resize(S, S, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const px = [];
  const border = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (data[i + 3] < 128) continue; // transparente (foto sem fundo)
    const rgb = [data[i], data[i + 1], data[i + 2]];
    const edge = x < 3 || y < 3 || x >= W - 3 || y >= H - 3;
    (edge ? border : px).push(rgb);
    if (!edge) {
      // peso maior para o centro (onde a peça costuma estar)
      const cx = Math.abs(x / W - 0.5), cy = Math.abs(y / H - 0.5);
      if (cx < 0.25 && cy < 0.3) px.push(rgb);
    }
  }
  // fundo = média das bordas; remove pixels parecidos com o fundo
  let pts = px.map(toLab);
  if (border.length) {
    const bgLab = toLab(border.reduce((a, c) => a.map((v, k) => v + c[k] / border.length), [0, 0, 0]));
    const filtered = pts.filter((l) => dist(l, bgLab) > 12);
    if (filtered.length > pts.length * 0.08) pts = filtered;
  }
  if (!pts.length) return [];
  // k-means em Lab (inicialização determinística por farthest-point)
  const k = Math.min(count + 2, pts.length);
  const cents = [pts[Math.floor(pts.length / 2)]];
  while (cents.length < k) cents.push(pts.reduce((best, p) => (Math.min(...cents.map((c) => dist(p, c))) > Math.min(...cents.map((c) => dist(best, c))) ? p : best)));
  let assign = new Array(pts.length).fill(0);
  for (let it = 0; it < 12; it++) {
    assign = pts.map((p) => cents.reduce((bi, c, ci) => (dist(p, c) < dist(p, cents[bi]) ? ci : bi), 0));
    for (let ci = 0; ci < k; ci++) {
      const mine = pts.filter((_, i) => assign[i] === ci);
      if (mine.length) cents[ci] = mine.reduce((a, p) => a.map((v, j) => v + p[j] / mine.length), [0, 0, 0]);
    }
  }
  // volta para RGB usando a média dos pixels originais de cada grupo
  const groups = cents.map((c, ci) => ({ lab: c, n: assign.filter((a) => a === ci).length }));
  const labToRgb = ([L, a, b]) => {
    const fy = (L + 16) / 116, fx = a / 500 + fy, fz = fy - b / 200;
    const g3 = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
    const [X, Y, Z] = [g3(fx) * 0.95047, g3(fy), g3(fz) * 1.08883];
    const lin = [X * 3.2406 + Y * -1.5372 + Z * -0.4986, X * -0.9689 + Y * 1.8758 + Z * 0.0415, X * 0.0557 + Y * -0.204 + Z * 1.057];
    return lin.map((c) => 255 * Math.min(1, Math.max(0, c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c)));
  };
  const total = groups.reduce((a, g) => a + g.n, 0);
  const merged = [];
  for (const g of groups.filter((x) => x.n).sort((a, b) => b.n - a.n)) {
    const near = merged.find((m) => dist(m.lab, g.lab) < 10);
    if (near) near.n += g.n; else merged.push({ ...g });
  }
  return merged.slice(0, count).map((g) => {
    const hex = rgbToHex(labToRgb(g.lab));
    return { hex, name: nameColor(hex), percent: Math.round((g.n / total) * 100) };
  });
}
