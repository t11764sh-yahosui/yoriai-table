import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import * as R from '../js/room.js'; import { GAMES } from '../games/index.js'; import { norm } from '../games/words/logic.js'; import * as Y from '../games/yukagen/logic.js';
let seed = 7; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], tok = i => 'token-' + String(i).padStart(20, '0');
const junk = () => pick([null, undefined, -1, 0, 1, 5, 99, 1e9, NaN, '', 'あ', '__proto__', 'constructor', {}, [], true, 'x'.repeat(400)]);
const human = (id, v, me) => {
  if (id === 'chase') return v.moves?.length ? { type: 'thief', ...pick(v.moves), smoke: rnd() < .3, double: rnd() < .2 } : v.pieceMoves ? (i => ({ type: 'cop', piece: i, ...pick(v.pieceMoves[i] || []) }))(Math.floor(rnd() * v.pieces.length)) : null;
  if (id === 'words') return pick([{ type: 'write', clues: Array.from({ length: v.per }, () => pick(['あか', 'アカ', 'みず', 'そら', 'やま'])) }, { type: 'toggle', i: 0, out: rnd() < .5 }, { type: 'open' }, { type: 'guess', text: 'ねこ' }, { type: 'pass' }, { type: 'judge', ok: rnd() < .5 }, { type: 'next' }, { type: 'force' }, { type: 'unwrite' }, { type: 'swap' }]);
  const m = v.cards.find(c => c.by === me && !c.text); return pick([m && { type: 'write', id: m.id, text: 'たとえ' }, { type: 'move', id: pick(v.line), before: pick([null, ...v.line]) }, { type: 'ready', on: true }, { type: 'next' }, { type: 'force' }, { type: 'swap' }]);
};
for (const id of Object.keys(GAMES)) test(`${id}：でたらめな操作・切断・再接続・途中参加でも壊れず、最後は必ず終えられる`, () => {
  let finished = 0;
  for (let run = 0; run < 60; run++) {
    const room = R.createRoom(tok(0), 'ホスト'), on = new Set(['p1']), sys = [];
    const conn = () => new Set([...on, ...room.players.filter(p => p.bot).map(p => p.id)]);
    const go = (pid, m) => { const before = JSON.stringify(room.state); try { R.command(room, pid, m, conn()); return true; } catch (e) { if (!(e instanceof R.RuleError)) sys.push([e.stack, JSON.stringify(m)]); if (m.t === 'act') assert.equal(JSON.stringify(room.state), before, '失敗した操作は何も変えない'); return false; } };
    go('p1', { t: 'pick', id }); for (let i = 1; i <= 2 + run % 3; i++) on.add(R.join(room, tok(i), 'ひと')); if (run % 2) go('p1', { t: 'bot' });
    go('p1', { t: 'opt', opt: { per: 1 + run % 2, pieces: 3 + run % 3, total: 5 } }); assert.ok(go('p1', { t: 'start' }));
    for (let k = 0; k < 260 && room.state; k++) {
      const r = rnd();
      if (r < .04) { const p = pick(room.players); if (p.id !== 'p1' && !p.bot) on.has(p.id) ? on.delete(p.id) : on.add(p.id); }
      else if (r < .05 && room.players.length < 8) on.add(R.join(room, tok(20 + k), 'あとから'));
      else if (r < .15) go(pick([...on]), { t: 'act', a: { type: pick(['thief', 'cop', 'write', 'move', 'toggle', 'guess', 'judge', 'ready', 'force', 'next', junk()]), to: junk(), kind: junk(), piece: junk(), id: junk(), before: junk(), text: junk(), clues: junk(), i: junk(), on: junk() } });
      else if (r < .45) { const m = R.botMove(room, conn()); if (m) assert.ok(go(m[0], { t: 'act', a: m[1] }), 'コンピュータは反則しない'); }
      else { const p = pick([...on]), a = human(id, GAMES[id].logic.view(room.state, p), p); if (a) go(p, { t: 'act', a }); }
      for (const p of room.players) R.stateFor(room, p.id, 'ABCDE', conn());
    }
    assert.deepEqual(sys, []);
    // 全員が戻ってくれば、どんな途中状態からでも終わりまで行ける
    for (const p of room.players) if (!p.bot) on.add(p.id);
    for (let k = 0; k < 4000 && !GAMES[id].logic.isOver(room.state); k++) { const p = pick(room.players).id, a = human(id, GAMES[id].logic.view(room.state, p), p); if (a && !['move', 'unwrite'].includes(a.type)) go(p, { t: 'act', a }); const m = R.botMove(room, conn()); if (m) go(m[0], { t: 'act', a: m[1] }); }
    if (GAMES[id].logic.isOver(room.state)) finished++;
    assert.deepEqual(sys, []);
  }
  assert.equal(finished, 60);
});
test('ホスト以外は部屋を操作できず、合言葉なしでは席を取れない', () => {
  const room = R.createRoom(tok(0), 'a'), p = R.join(room, tok(1), 'a'); R.addBot(room);
  assert.equal(room.players[1].name, 'a2');
  for (const t of ['start', 'pick', 'opt', 'kick', 'lobby', 'bot']) assert.throws(() => R.command(room, p, { t, id: 'chase' }, new Set(['p1', p])), R.RuleError);
  for (const t of [null, undefined, '', 'short', {}]) assert.throws(() => R.join(room, t, 'x'), R.RuleError);
});
test('4人以上は1枚か2枚を選べて、3人以下は増えていく', () => {
  for (let n = 4; n <= 8; n++) for (const per of [1, 2]) { const ps = Array.from({ length: n }, (_, i) => 'p' + i), s = Y.setup(ps, { per }); assert.equal(s.cards.length, n * per); assert.deepEqual([1, 2, 3].map(k => Y.perPlayer(n, k, per)), [per, per, per]); }
  assert.deepEqual([1, 2, 3].map(k => Y.perPlayer(3, k)), [2, 3, 3]); assert.deepEqual([1, 2, 3].map(k => Y.perPlayer(2, k)), [2, 3, 4]);
});
test('長音のある別の言葉は区別し、書き方の違いは同じとみなす', () => {
  assert.notEqual(norm('ビール'), norm('ビル')); assert.equal(norm('ラーメン'), norm('らーめん')); assert.equal(norm('ラ-メン'), norm('ラーメン')); assert.equal(norm('ﾗｰﾒﾝ'), norm('らーめん')); assert.notEqual(norm('♥'), ''); assert.notEqual(norm('！'), '');
});
test('index.html の版番号が最新', () => { execFileSync(process.execPath, [fileURLToPath(new URL('../tools/stamp.mjs', import.meta.url)), '--check']); });
