// 湯かげんトーク：ルール本体。画面や通信には依存しない。
import { TOPICS } from './topics.js';
import { must, shuffle, rint } from '../../js/util.js';

export const meta = { min: 2, max: 8 };
export const STAGES = 3, LIVES = 3;

// 1人あたりの湯札の枚数。4人以上は部屋で選んだ1枚か2枚、3人以下は 2→3→4 と増える（場の合計は10枚まで）
export const perPlayer = (n, stage, per = 1) => n >= 4 ? (per === 2 ? 2 : 1) : Math.min(stage + 1, Math.floor(10 / n));

export function setup(players, opt = {}, rng = Math.random) {
  must(players.length >= meta.min && players.length <= meta.max, '2〜8人で遊べます');
  const s = { per: opt.per === 2 ? 2 : 1, order: shuffle(rng, players), stage: 0, lives: LIVES, deck: shuffle(rng, TOPICS.map((_, i) => i)), history: [], phase: '' };
  return deal(s, rng);
}
function deal(s, rng = Math.random) {
  s.stage++; s.topic = s.deck.pop(); s.phase = 'talk'; s.ready = []; s.line = []; s.wrong = [];
  const per = perPlayer(s.order.length, s.stage, s.per), used = new Set();
  s.cards = s.order.flatMap(by => Array.from({ length: per }, () => { let n; do n = 1 + rint(rng, 100); while (used.has(n)); used.add(n); return { by, n, text: null }; }));
  s.cards = shuffle(rng, s.cards).map((c, i) => ({ id: s.stage * 100 + i, ...c })); // 札の番号から数字の大小を推測できないようにする
  return s;
}

// 並べ直さずに残せる最多の札（最長増加部分列）を求め、それ以外を「まちがい」とする
export function misplaced(nums) {
  const best = nums.map(() => [1, -1]); let end = -1;
  nums.forEach((n, i) => { for (let j = 0; j < i; j++) if (nums[j] < n && best[j][0] + 1 > best[i][0]) best[i] = [best[j][0] + 1, j]; if (end < 0 || best[i][0] > best[end][0]) end = i; });
  const keep = new Set(); for (let i = end; i >= 0; i = best[i][1]) keep.add(i);
  return nums.map((_, i) => i).filter(i => !keep.has(i));
}
function open(s) {
  const nums = s.line.map(id => s.cards.find(c => c.id === id).n);
  s.wrong = misplaced(nums).map(i => s.line[i]);
  s.lives = Math.max(0, s.lives - s.wrong.length);
  s.history.push({ q: TOPICS[s.topic].q, wrong: s.wrong.length, total: s.line.length });
  s.phase = 'result';
}
const tryOpen = (s, ctx) => { if (s.cards.every(c => c.text) && s.order.every(p => s.ready.includes(p) || (ctx.connected && !ctx.connected.has(p)))) open(s); };

export function act(s, pid, a, ctx = {}) {
  must(s.order.includes(pid), '次のゲームから参加できます');
  if (a.type === 'next') {
    must(s.phase === 'result', 'まだ進めません');
    if (s.lives <= 0 || s.stage >= STAGES) s.phase = 'end'; else deal(s);
    return;
  }
  must(s.phase === 'talk', 'いまは変更できません');
  switch (a.type) {
    case 'write': {
      const c = s.cards.find(c => c.id === a.id && c.by === pid); must(c, '自分の札だけ書けます');
      const t = String(a.text ?? '').trim();
      must(t && t.length <= 24, '24文字までで書いてください'); must(!/\p{Nd}/u.test(t), '数字は書けません。ことばで伝えてください');
      if (!c.text) s.line.push(c.id);
      c.text = t; s.ready = []; return;
    }
    case 'move': {
      must(s.line.includes(a.id) && a.id !== a.before, '動かせません');
      const rest = s.line.filter(i => i !== a.id), at = a.before == null ? rest.length : rest.indexOf(a.before);
      must(at >= 0, '動かせません'); rest.splice(at, 0, a.id); s.line = rest; s.ready = []; return;
    }
    case 'swap':
      must(s.cards.every(c => !c.text), '札を出したあとはお題を変えられません');
      s.deck.unshift(s.topic); s.topic = s.deck.pop(); return;
    case 'ready':
      must(s.cards.every(c => c.text), 'まだ書いていない札があります');
      s.ready = s.ready.filter(p => p !== pid); if (a.on) s.ready.push(pid);
      return tryOpen(s, ctx);
    case 'force': // ホスト用：切断した人の、書かれていない札を外す
      must(ctx.host === pid, 'ホストだけが使えます');
      s.cards = s.cards.filter(c => c.text || !ctx.connected || ctx.connected.has(c.by));
      must(s.cards.length, 'まだ札がありません');
      return tryOpen(s, ctx);
  }
  must(false, '不明な操作です');
}

export function view(s, pid) {
  const { deck, cards, topic, ...pub } = s, open = s.phase !== 'talk', t = TOPICS[topic];
  return structuredClone({
    ...pub, role: s.order.includes(pid) ? 'play' : 'watch', topic: { q: t.q, low: t.low, high: t.high },
    cards: cards.map(c => ({ id: c.id, by: c.by, text: c.text, n: open || c.by === pid ? c.n : null })),
  });
}
export const isOver = s => s.phase === 'end';
