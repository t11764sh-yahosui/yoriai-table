import { TOPICS } from './topics.js';
import { HINTS } from './hints.js';
import { norm } from './logic.js';
const pick = a => a[Math.floor(Math.random() * a.length)];

// 自分の画面に見える情報だけで次の一手を決める。することがなければ null
export function bot(v, pid, { humans }) {
  const people = v.order.filter(p => p !== v.guesser && humans.has(p));
  if (v.role === 'hinter') {
    // 人のヒント役がいれば、お題の変更・確認・判定はその人に任せる
    if (v.phase === 'write' && !v.mine && people.every(p => v.done.includes(p))) {
      const pool = [...HINTS.get(v.topic[0])], clues = [];
      while (clues.length < v.per) clues.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      return { type: 'write', clues };
    }
    if (people.length) return null;
    if (v.phase === 'check') return { type: 'open' };
    if (v.phase === 'judge') return { type: 'judge', ok: false };
  }
  if (v.role === 'guesser' && v.phase === 'guess') {
    const clues = v.cards.map(c => norm(c.text));
    const score = ([word, yomi]) => clues.reduce((s, c) => {
      const hs = HINTS.get(word).map(norm);
      return s + (hs.includes(c) ? 3 : hs.some(h => h.length > 1 && c.length > 1 && (h.includes(c) || c.includes(h))) ? 1.5 : [word, yomi].some(w => c.length > 1 && norm(w).includes(c)) ? 1 : 0);
    }, 0);
    const all = TOPICS.map(t => [score(t), t[0]]), best = Math.max(...all.map(a => a[0]));
    return best > 0 ? { type: 'guess', text: pick(all.filter(a => a[0] === best))[1] } : { type: 'pass' };
  }
  return null;
}
