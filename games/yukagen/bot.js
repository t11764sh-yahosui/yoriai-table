import { TOPICS } from './topics.js';
// 自分の画面に見える情報だけで次の一手を決める。することがなければ null
export function bot(v, pid, { humans }) {
  if (v.phase !== 'talk') return null;
  const mine = v.cards.find(c => c.by === pid && !c.text);
  if (mine) {
    // 人がお題を変えられるよう、だれか1人が書き終えるまで待つ
    const people = v.order.filter(p => humans.has(p));
    if (people.length && !people.some(p => v.cards.filter(c => c.by === p).every(c => c.text))) return null;
    const { ex } = TOPICS.find(t => t.q === v.topic.q), at = i => 4 + i * 13.3;
    const used = v.cards.map(c => c.text || '');
    const pool = ex.map((text, i) => [Math.abs(at(i) - mine.n), i, text]).filter(([, , t]) => !used.some(u => u.startsWith(t)));
    const [d, i, t] = (pool.length ? pool : ex.map((t, i) => [Math.abs(at(i) - mine.n), i, t])).sort((a, b) => a[0] - b[0])[0];
    return { type: 'write', id: mine.id, text: d < 4 ? t : `${t}より${d > 14 ? 'だいぶ' : '少し'}${mine.n > at(i) ? '上' : '下'}` };
  }
  return v.cards.every(c => c.text) && !v.ready.includes(pid) ? { type: 'ready', on: true } : null;
}
