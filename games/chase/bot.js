import { ADJ, REVEAL, ROUNDS, distances } from './logic.js';
import MAP from './map.js';
const D = MAP.nodes.map((_, i) => distances(i));
const top = a => a.sort((x, y) => y[0] - x[0])[0]?.[1];

// 自分の画面に見える情報だけで次の一手を決める。することがなければ null
export function bot(v, pid) {
  if (v.role === 'thief' && v.phase === 'thief') {
    const near = p => v.pieces.map(q => D[q.pos][p]).sort((a, b) => a - b);
    const m = top(v.moves.map(m => { const n = near(m.to); return [Math.min(n[0], 3) * 4 + n[1] + n[2] * .5 + ADJ[m.to].length * .25 + Math.random() * 2, m]; }));
    return { type: 'thief', to: m.to, kind: m.kind, smoke: v.t.smoke > 0 && (REVEAL.includes(v.round - 1) || m.kind === 'ferry'), double: !v.double && v.t.double > 0 && v.round < ROUNDS && near(m.to)[0] <= 1 };
  }
  if (v.role === 'cop' && v.phase === 'cops') {
    const i = v.pieces.findIndex((p, i) => p.owner === pid && !p.moved && v.pieceMoves[i].length);
    if (i < 0) return null;
    const goals = v.cands.length ? v.cands : [0], others = v.pieces.filter((_, j) => j !== i).map(p => p.pos);
    // 仲間がすでに近くにいる候補は任せ、手薄なところへ向かう
    const target = top(goals.map(c => [-D[v.pieces[i].pos][c] - others.filter(o => D[o][c] < 2).length * 2 - Math.random(), c]));
    return { type: 'cop', piece: i, ...top(v.pieceMoves[i].map(m => [-D[m.to][target] - goals.reduce((x, c) => x + D[m.to][c], 0) / goals.length * .5 + Math.min(3, v.pieces[i].t[m.kind]) * .3 + Math.random() * .3, { to: m.to, kind: m.kind }])) };
  }
  return null;
}
