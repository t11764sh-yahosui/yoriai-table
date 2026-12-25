import test from 'node:test'; import assert from 'node:assert/strict';
import * as W from '../games/words/logic.js'; import { TOPICS } from '../games/words/topics.js';
const P = ['a', 'b', 'c', 'd'];
const start = (ps = P, o) => { const s = W.setup(ps, o); s.topic = TOPICS.findIndex(t => t[0] === '犬'); const g = s.order[s.guesser]; return [s, g, s.order.filter(p => p !== g)]; };
test('表記ゆれの同一判定', () => { assert.equal(W.norm('ワンワン！'), W.norm('わんわん')); assert.equal(W.norm('ＡＢＣ'), W.norm('abc')); assert.notEqual(W.norm('ねこ'), W.norm('いぬ')); });
test('かぶりは消え、回答者にはお題も消えたヒントも見えない', () => {
  const [s, g, h] = start();
  W.act(s, h[0], { type: 'write', clues: ['ワンワン'] }); assert.equal(W.view(s, g).topic, null);
  assert.equal(W.view(s, h[1]).mine, null); assert.ok(!JSON.stringify(W.view(s, h[1])).includes('ワンワン'));
  W.act(s, h[1], { type: 'write', clues: ['わんわん'] }); W.act(s, h[2], { type: 'write', clues: ['散歩'] });
  assert.equal(s.phase, 'check'); assert.deepEqual(W.view(s, g).cards, []);
  W.act(s, h[0], { type: 'open' }); const v = W.view(s, g);
  assert.deepEqual(v.cards.map(c => c.text), ['散歩']); assert.ok(!JSON.stringify(v).includes('犬') && !JSON.stringify(v).includes('ワンワン'));
  W.act(s, g, { type: 'guess', text: 'イヌ' }); assert.equal(s.outcome, 'ok'); assert.equal(s.score, 1);
});
test('お題そのものは無効。不正解は残りが1つ減る', () => {
  const [s, g, h] = start(); const left = s.left;
  W.act(s, h[0], { type: 'write', clues: ['いぬ'] }); W.act(s, h[1], { type: 'write', clues: ['鼻'] }); W.act(s, h[2], { type: 'write', clues: ['番'] });
  assert.ok(s.cards[0].out); W.act(s, h[0], { type: 'open' }); W.act(s, g, { type: 'guess', text: '猫' });
  assert.throws(() => W.act(s, g, { type: 'judge', ok: true })); W.act(s, h[0], { type: 'judge', ok: false }); assert.equal(s.left, left - 1);
});
test('3人なら1人2つ。全問で必ず終わる', () => {
  const [s] = start(['a', 'b', 'c'], { total: 5 }); let n = 0;
  while (s.phase !== 'end') { const g = s.order[s.guesser], h = s.order.filter(p => p !== g); for (const p of h) W.act(s, p, { type: 'write', clues: ['一' + p, '二' + p] }); W.act(s, h[0], { type: 'open' }); W.act(s, g, { type: 'pass' }); W.act(s, g, { type: 'next' }); n++; }
  assert.equal(n, 5);
});
