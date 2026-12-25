import test from 'node:test'; import assert from 'node:assert/strict';
import * as Y from '../games/yukagen/logic.js';
test('まちがいの数は、最小限どける枚数', () => {
  assert.deepEqual(Y.misplaced([1, 2, 3]), []); assert.equal(Y.misplaced([90, 1, 2, 3]).length, 1); assert.equal(Y.misplaced([3, 2, 1]).length, 2); assert.deepEqual(Y.misplaced([]), []);
});
test('他人の数字は開くまで見えず、数字は書けない。動かすと全員の確認が取り消される', () => {
  const s = Y.setup(['a', 'b', 'c', 'd']), of = p => s.cards.find(c => c.by === p);
  assert.ok(Y.view(s, 'a').cards.every(c => (c.n !== null) === (c.by === 'a'))); assert.ok(!('deck' in Y.view(s, 'a')));
  assert.throws(() => Y.act(s, 'a', { type: 'write', id: of('a').id, text: '５０くらい' })); assert.throws(() => Y.act(s, 'a', { type: 'write', id: of('b').id, text: 'x' }));
  for (const p of 'abcd') Y.act(s, p, { type: 'write', id: of(p).id, text: 'ことば' + p });
  Y.act(s, 'a', { type: 'ready', on: true }); assert.equal(s.ready.length, 1);
  for (const c of [...s.cards].sort((x, y) => x.n - y.n)) Y.act(s, 'b', { type: 'move', id: c.id, before: null });
  assert.equal(s.ready.length, 0); for (const p of 'abcd') Y.act(s, p, { type: 'ready', on: true });
  assert.equal(s.phase, 'result'); assert.equal(s.lives, Y.LIVES); assert.ok(Y.view(s, 'a').cards.every(c => c.n));
});
test('切断した人の未記入の札は、ホストが外して進められる', () => {
  const s = Y.setup(['a', 'b', 'c', 'd']), on = { connected: new Set(['a', 'b', 'c']), host: 'a' };
  for (const p of 'abc') { Y.act(s, p, { type: 'write', id: s.cards.find(c => c.by === p).id, text: 'x' + p }, on); }
  assert.throws(() => Y.act(s, 'b', { type: 'force' }, on)); Y.act(s, 'a', { type: 'force' }, on);
  for (const p of 'abc') Y.act(s, p, { type: 'ready', on: true }, on); assert.equal(s.phase, 'result');
});
