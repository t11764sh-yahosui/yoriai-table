// 追跡ゲームの街「汐見市」を生成して games/chase/map.js に書き出す（架空の街。乱数の種は固定）
import { writeFileSync } from 'node:fs';
let s = Number(process.argv[2] || 41);
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const COLS = 8, ROWS = 12, W = 1000, H = 1400;
// 川：左上から右下へ蛇行
const river = [[-60, 420], [130, 455], [300, 560], [420, 700], [600, 760], [760, 850], [880, 990], [1060, 1050]];
const nodes = [];
const at = (c, r) => r * COLS + c;
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  let x = 70 + c * (W - 140) / (COLS - 1) + (rnd() - .5) * 46 + (r % 2 ? 18 : -18);
  let y = 75 + r * (H - 150) / (ROWS - 1) + (rnd() - .5) * 46;
  nodes.push([x, y]);
}
const segPt = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); const q = [a[0] + t * dx, a[1] + t * dy]; return [Math.hypot(p[0] - q[0], p[1] - q[1]), q]; };
// 川に近すぎる駅は岸へ押し出す
for (let k = 0; k < 12; k++) for (const n of nodes) {
  let best = [1e9]; for (let i = 1; i < river.length; i++) { const d = segPt(n, river[i - 1], river[i]); if (d[0] < best[0]) best = d; }
  if (best[0] < 50) { const [d, q] = best, dx = n[0] - q[0], dy = n[1] - q[1], l = Math.hypot(dx, dy) || 1; n[0] += dx / l * 9; n[1] += dy / l * 9; }
  n[0] = Math.max(45, Math.min(W - 45, n[0])); n[1] = Math.max(45, Math.min(H - 45, n[1]));
}
// 駅どうしの重なりを解消
for (let k = 0; k < 40; k++) for (let i = 0; i < nodes.length; i++) for (let j = 0; j < i; j++) {
  const a = nodes[i], b = nodes[j], dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy); if (d < 74) { const m = (74 - d) / 2 / (d || 1); a[0] += dx * m; a[1] += dy * m; b[0] -= dx * m; b[1] -= dy * m; }
}
const ccw = (a, b, c) => (c[1] - a[1]) * (b[0] - a[0]) > (b[1] - a[1]) * (c[0] - a[0]);
const cross = (a, b, c, d) => ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
const crossesRiver = (a, b) => river.some((p, i) => i && cross(a, b, river[i - 1], p));
const key = (a, b) => a < b ? a + '-' + b : b + '-' + a;
const bike = new Map();
const bridges = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const i = at(c, r), cand = [];
  if (c + 1 < COLS) cand.push([at(c + 1, r), .84]);
  if (r + 1 < ROWS) cand.push([at(c, r + 1), .8]);
  const dc = r % 2 ? 1 : -1; if (r + 1 < ROWS && c + dc >= 0 && c + dc < COLS) cand.push([at(c + dc, r + 1), .3]);
  for (const [j, p] of cand) {
    if (crossesRiver(nodes[i], nodes[j])) { bridges.push([i, j]); continue; }
    if (rnd() < p) bike.set(key(i, j), [i, j]);
  }
}
// 橋は4本だけ
bridges.sort((a, b) => nodes[a[0]][0] - nodes[b[0]][0]);
for (const f of [.06, .36, .66, .94]) { const b = bridges[Math.floor(f * bridges.length)]; bike.set(key(...b), b); }
// 線路（列,行）の並び。隣どうしが1区間
const T = L => L.map(([c, r]) => at(c, r));
const tramLines = [
  [[0, 1], [2, 1], [4, 1], [6, 1], [7, 3], [6, 5], [7, 7]],
  [[0, 3], [2, 3], [4, 3], [6, 3], [6, 5]],
  [[1, 5], [2, 3], [2, 1], [3, 0]],
  [[4, 1], [4, 3], [4, 5], [4, 7], [3, 9], [3, 11]],
  [[0, 6], [2, 7], [4, 7], [6, 8], [7, 10]],
  [[0, 6], [0, 8], [1, 10], [3, 11], [5, 11], [7, 10]],
  [[0, 8], [2, 9], [4, 9], [6, 10], [5, 11]],
  [[1, 5], [0, 6]], [[0, 3], [1, 5], [2, 7], [2, 9], [1, 10]],
].map(T);
const metroLines = [
  [[0, 1], [2, 3], [4, 5], [6, 8], [5, 11]],
  [[6, 1], [6, 5], [4, 7], [2, 9], [0, 8]],
  [[2, 3], [6, 1]], [[2, 9], [5, 11]],
].map(T);
const uniq = L => { const m = new Map(); for (const l of L) for (let i = 1; i < l.length; i++) m.set(key(l[i - 1], l[i]), [l[i - 1], l[i]]); return [...m.values()]; };
const tram = uniq(tramLines), metro = uniq(metroLines);
// 舟着き場：川の近くの駅を上流から順に
const near = f => { const k = f * (river.length - 1), i = Math.floor(k), t = k - i, p = [river[i][0] + (river[i + 1][0] - river[i][0]) * t, river[i][1] + (river[i + 1][1] - river[i][1]) * t]; return nodes.map((n, j) => [Math.hypot(n[0] - p[0], n[1] - p[1]), j]).sort((a, b) => a[0] - b[0])[0][1]; };
const piers = [...new Set([.18, .42, .62, .86].map(near))];
const ferry = piers.slice(1).map((p, i) => [piers[i], p]);
// 連結でない／行き止まりの駅を直す
const deg = i => [...bike.values()].filter(e => e.includes(i)).length;
const isOk = (i, j) => i !== j && !crossesRiver(nodes[i], nodes[j]) && !bike.has(key(i, j)) && ![...bike.values()].some(([a, b]) => ![a, b].includes(i) && ![a, b].includes(j) && cross(nodes[i], nodes[j], nodes[a], nodes[b]));
const nearest = (i, ok) => nodes.map((n, j) => [Math.hypot(n[0] - nodes[i][0], n[1] - nodes[i][1]), j]).filter(([, j]) => isOk(i, j) && ok(j)).sort((a, b) => a[0] - b[0])[0]?.[1];
for (let i = 0; i < nodes.length; i++) while (deg(i) < 2) { const j = nearest(i, () => true); if (j === undefined) break; bike.set(key(i, j), [i, j]); }
for (; ;) {
  const seen = new Set([0]), q = [0]; while (q.length) { const x = q.pop(); for (const [a, b] of bike.values()) { const y = a === x ? b : b === x ? a : -1; if (y >= 0 && !seen.has(y)) { seen.add(y); q.push(y); } } }
  if (seen.size === nodes.length) break;
  let fixed = false; for (let i = 0; i < nodes.length && !fixed; i++) if (!seen.has(i)) { const j = nearest(i, x => seen.has(x)); if (j !== undefined) { bike.set(key(i, j), [i, j]); fixed = true; } }
  if (!fixed) throw new Error('地図がつながらない。種を変えてください');
}
const out = { w: W, h: H, river, nodes: nodes.map(n => n.map(Math.round)), edges: { bike: [...bike.values()], tram, metro, ferry } };
writeFileSync(new URL('../games/chase/map.js', import.meta.url), '// tools/make-map.mjs で自動生成。駅番号は配列の位置 + 1\nexport default ' + JSON.stringify(out) + ';\n');
console.log(nodes.length, '駅', Object.fromEntries(Object.entries(out.edges).map(([k, v]) => [k, v.length])));
