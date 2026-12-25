// 簡易AIどうしで対戦させ、勝率の偏りを見る： node tools/simulate.mjs 300
import * as G from '../games/chase/logic.js';
import MAP from '../games/chase/map.js';
const D = MAP.nodes.map((_, i) => G.distances(i));
export function play(pieces, act = G.act) {
  const s = G.setup(['t', 'a'], { thief: 't', pieces });
  let guard = 0;
  while (s.phase !== 'end' && guard++ < 500) {
    if (s.phase === 'thief') {
      const near = p => s.pieces.map(q => D[q.pos][p]).sort((a, b) => a - b);
      const ms = G.thiefMoves(s).map(m => { const n = near(m.to); return [Math.min(n[0], 3) * 4 + n[1] + n[2] * .5 + G.ADJ[m.to].length * .25 + Math.random() * 2, m, n[0]]; }).sort((a, b) => b[0] - a[0]);
      const [, m, d] = ms[0];
      const justSeen = G.REVEAL.includes(s.round - 1);
      act(s, 't', { type: 'thief', to: m.to, kind: m.kind, smoke: s.t.smoke > 0 && (justSeen || m.kind === 'ferry'), double: !s.double && s.t.double > 0 && s.round < G.ROUNDS && d <= 1 });
    } else {
      const taken = [];
      for (let i = 0; i < s.pieces.length && s.phase === 'cops'; i++) {
        const ms = G.pieceMoves(s, i); if (s.pieces[i].moved || !ms.length) continue;
        const goals = s.cands.length ? s.cands : [0];
        let target = goals.map(c => [D[s.pieces[i].pos][c] + taken.filter(t => D[t][c] < 2).length * 2 + Math.random(), c]).sort((a, b) => a[0] - b[0])[0][1];
        taken.push(target);
        const m = ms.map(m => [D[m.to][target] + goals.reduce((x, c) => x + D[m.to][c], 0) / goals.length * .5 + (3 - Math.min(3, s.pieces[i].t[m.kind])) * .3 + Math.random() * .3, m]).sort((a, b) => a[0] - b[0])[0][1];
        act(s, 'a', { type: 'cop', piece: i, to: m.to, kind: m.kind });
      }
    }
  }
  return s;
}
if (process.argv[1].endsWith('simulate.mjs')) {
  const n = +process.argv[2] || 300;
  for (const k of [3, 4, 5]) { let w = 0, r = 0; for (let i = 0; i < n; i++) { const s = play(k); if (s.result.winner === 'thief') w++; else r += s.round; } console.log(`刑事${k}コマ: 怪盗の勝率 ${(w / n * 100).toFixed(0)}%  確保の平均ラウンド ${(r / (n - w)).toFixed(1)}`); }
}
