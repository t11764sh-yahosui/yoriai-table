// コンピュータどうしで対戦させ、勝率の偏りを見る： node tools/simulate.mjs 300
import * as G from '../games/chase/logic.js';
import { bot } from '../games/chase/bot.js';
export function play(pieces, act = G.act) {
  const s = G.setup(['t', 'a'], { thief: 't', pieces });
  for (let guard = 0; s.phase !== 'end' && guard < 500; guard++) { const p = s.phase === 'thief' ? 't' : 'a'; act(s, p, bot(G.view(s, p), p)); }
  return s;
}
if (process.argv[1].endsWith('simulate.mjs')) {
  const n = +process.argv[2] || 300;
  for (const k of [3, 4, 5]) { let w = 0, r = 0; for (let i = 0; i < n; i++) { const s = play(k); if (s.result.winner === 'thief') w++; else r += s.round; } console.log(`刑事${k}コマ: 怪盗の勝率 ${(w / n * 100).toFixed(0)}%  確保の平均ラウンド ${(r / (n - w)).toFixed(1)}`); }
}
