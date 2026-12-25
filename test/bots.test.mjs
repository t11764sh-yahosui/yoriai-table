import test from 'node:test'; import assert from 'node:assert/strict';
import { GAMES } from '../games/index.js'; import { TOPICS } from '../games/words/topics.js'; import { HINTS } from '../games/words/hints.js'; import { norm } from '../games/words/logic.js';
test('全お題に、答えを含まない連想語が6つある', () => {
  assert.equal(HINTS.size, TOPICS.length);
  for (const [w, y] of TOPICS) { const h = HINTS.get(w); assert.ok(h?.length === 6, w); assert.equal(new Set(h.map(norm)).size, 6, w); for (const x of h) assert.ok(![norm(w), norm(y)].includes(norm(x)) && !x.includes(w) && x.length <= 20, `${w}:${x}`); }
});
for (const [id, { logic: L, bot }] of Object.entries(GAMES)) test(`${id}：コンピュータだけで、毎回最後まで反則なしに進む`, () => {
  for (let i = 0; i < 40; i++) for (const n of [L.meta.min, 4, L.meta.max]) {
    const ps = Array.from({ length: n }, (_, k) => 'p' + k), s = L.setup(ps, {}); let g = 0;
    while (!L.isOver(s) && g++ < 2000) {
      const p = ps.find(p => (ps.a = bot(L.view(s, p), p, { humans: new Set() })));
      if (p) L.act(s, p, ps.a, {}); else { assert.equal(s.phase, 'result'); L.act(s, ps[0], { type: 'next' }); }
    }
    assert.ok(L.isOver(s));
  }
});
