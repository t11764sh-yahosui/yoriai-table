import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../games/chase/logic.js'; import MAP from '../games/chase/map.js'; import { play } from '../tools/simulate.mjs';
test('地図は全駅つながり、番号が重ならない', () => {
  assert.ok(G.distances(0).every(Number.isFinite));
  for (const [i, a] of MAP.nodes.entries()) for (const b of MAP.nodes.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 55);
});
test('200ゲームを最後まで進め、毎手ルールの整合を確認', () => {
  for (let i = 0; i < 200; i++) {
    const s = play(3 + i % 3, (s, p, a) => {
      G.act(s, p, a);
      if (s.phase !== 'end') {
        assert.ok(s.cands.includes(s.thiefPos), '候補に本当の位置が含まれる');
        const v = G.view(s, 'a'); assert.ok(!('thiefPos' in v) && !('path' in v) && v.moves === null, '刑事に居場所が漏れない');
      }
      assert.equal(new Set(s.pieces.map(q => q.pos)).size, s.pieces.length);
      for (const q of s.pieces) for (const n of Object.values(q.t)) assert.ok(n >= 0);
      assert.ok(s.round <= G.ROUNDS && s.t.smoke >= 0 && s.t.double >= 0);
    });
    assert.equal(s.phase, 'end'); assert.ok(s.result.winner);
  }
});
test('反則手と他人のコマは拒否。切断した人のコマは仲間が動かせる', () => {
  const s = G.setup(['t', 'a', 'b'], { thief: 't' });
  assert.throws(() => G.act(s, 'a', { type: 'thief', to: 0, kind: 'bike' }));
  assert.throws(() => G.act(s, 't', { type: 'thief', to: s.thiefPos, kind: 'bike' }));
  G.act(s, 't', { type: 'thief', ...G.thiefMoves(s)[0] });
  const i = s.pieces.findIndex((p, i) => p.owner === 'b' && G.pieceMoves(s, i).length), m = { type: 'cop', piece: i, ...G.pieceMoves(s, i)[0] };
  assert.throws(() => G.act(s, 'a', m, { connected: new Set(['t', 'a', 'b']) }));
  G.act(s, 'a', m, { connected: new Set(['t', 'a']) });
});
