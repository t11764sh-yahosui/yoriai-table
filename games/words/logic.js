// カブリナシ：ルール本体。画面や通信には依存しない。
import { TOPICS } from './topics.js';
import { must, shuffle } from '../../js/util.js';

export const meta = { min: 3, max: 8 };

// 表記ゆれを吸収する：全角半角・大小文字・カタカナ・記号・空白。長音は残す（ビルとビールは別の言葉）
const fold = w => String(w).normalize('NFKC').toLowerCase().replace(/([ぁ-ゖァ-ヶ])[-−‐―〜~]/g, '$1ー')
  .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s・･\-~〜、。.,!！?？「」'"]/g, '');

export const norm = w => fold(w) || String(w);

const perPlayer = s => s.order.length === 3 ? 2 : 1;
const hinters = s => s.order.filter(p => p !== s.order[s.guesser]);

export function setup(players, opt = {}, rng = Math.random) {
  must(players.length >= 3 && players.length <= 8, '3〜8人で遊べます');
  const total = [5, 10, 13].includes(opt.total) ? opt.total : 10;
  const s = { order: shuffle(rng, players), guesser: -1, deck: shuffle(rng, TOPICS.map((_, i) => i)), left: total, total, score: 0, history: [], phase: '' };
  return deal(s);
}
function deal(s) {
  if (s.left <= 0) { s.phase = 'end'; return s; }
  s.left--; s.guesser = (s.guesser + 1) % s.order.length;
  s.topic = s.deck.pop(); s.phase = 'write'; s.clues = {}; s.cards = []; s.guess = null; s.outcome = null; s.ready = [];
  return s;
}
function toCheck(s) {
  const [word, yomi] = TOPICS[s.topic];
  s.cards = hinters(s).flatMap(p => (s.clues[p] || []).map(text => ({ by: p, text, out: false, why: null })));
  const ban = [norm(word), norm(yomi)];
  for (const c of s.cards) {
    if (ban.includes(norm(c.text))) { c.out = true; c.why = 'お題そのもの'; }
    else if (s.cards.some(d => d !== c && norm(d.text) === norm(c.text))) { c.out = true; c.why = 'かぶり'; }
  }
  s.phase = 'check';
}
function finish(s, outcome) {
  s.outcome = outcome;
  if (outcome === 'ok') s.score++;
  s.lost = outcome === 'ng' && s.left > 0; if (s.lost) s.left--;
  s.history.push({ topic: TOPICS[s.topic][0], outcome, guess: s.guess, guesser: s.order[s.guesser] });
  s.phase = 'result';
}

export function act(s, pid, a, ctx = {}) {
  const guesser = s.order[s.guesser], isHinter = s.order.includes(pid) && pid !== guesser;
  switch (a.type) {
    case 'write': {
      must(s.phase === 'write' && isHinter, 'いまはヒントを書けません');
      must(Array.isArray(a.clues) && a.clues.length === perPlayer(s), 'ヒントの数が違います');
      const clues = a.clues.map(c => String(c).trim());
      must(clues.every(c => c && c.length <= 20 && !/\s/.test(c)), 'ヒントは空白なしの1語（20文字まで）で書いてください');
      s.clues[pid] = clues;
      if (hinters(s).every(p => s.clues[p])) toCheck(s);
      return;
    }
    case 'unwrite': must(s.phase === 'write' && isHinter, 'もう直せません'); delete s.clues[pid]; return;
    case 'swap':
      must(s.phase === 'write' && isHinter && !Object.keys(s.clues).length, 'ヒントが出たあとはお題を変えられません');
      s.deck.unshift(s.topic); s.topic = s.deck.pop(); return;
    case 'toggle': {
      must(s.phase === 'check' && isHinter, 'いまは変更できません');
      const c = Number.isInteger(a.i) && s.cards[a.i]; must(c, 'カードがありません'); c.out = !!a.out; c.why = c.out ? '手動で除外' : null; return;
    }
    case 'open': must(s.phase === 'check' && isHinter, 'いまは公開できません'); s.phase = 'guess'; return;
    case 'guess': {
      must(s.phase === 'guess' && pid === guesser, '回答者だけが答えられます');
      const g = String(a.text || '').trim(); must(g && g.length <= 30, '答えを入力してください');
      s.guess = g;
      if (TOPICS[s.topic].some(w => norm(w) === norm(g))) finish(s, 'ok'); else s.phase = 'judge';
      return;
    }
    case 'pass': must(s.phase === 'guess' && pid === guesser, '回答者だけがパスできます'); return finish(s, 'pass');
    case 'judge': must(s.phase === 'judge' && isHinter, 'ヒント役が判定します'); return finish(s, a.ok ? 'ok' : 'ng');
    case 'next': must(s.phase === 'result' && s.order.includes(pid), 'まだ進めません'); deal(s); return;
    case 'force': // ホスト用：接続が切れた人を待たずに進める
      must(ctx.host === pid, 'ホストだけが使えます');
      if (s.phase === 'write') { must(hinters(s).every(p => s.clues[p] || !ctx.connected?.has(p)), 'まだ書いている人がいます'); return toCheck(s); }
      if (s.phase === 'check') { s.phase = 'guess'; return; }
      if (s.phase === 'guess') return finish(s, 'pass');
      if (s.phase === 'judge') return finish(s, 'ng');
  }
  must(false, '不明な操作です');
}

export function view(s, pid) {
  const guesser = s.order[s.guesser], isHinter = s.order.includes(pid) && pid !== guesser;
  const open = s.phase === 'result' || s.phase === 'end';
  const v = {
    phase: s.phase, order: s.order, guesser, left: s.left, total: s.total, score: s.score, history: s.history,
    role: pid === guesser ? 'guesser' : isHinter ? 'hinter' : 'watch', per: perPlayer(s),
    done: Object.keys(s.clues), guess: s.guess, outcome: s.outcome, lost: s.lost,
    topic: isHinter || open ? TOPICS[s.topic] : null, mine: s.clues[pid] || null, cards: [],
  };
  if (s.phase === 'check' && isHinter || open) v.cards = s.cards;
  else if (s.phase === 'guess' || s.phase === 'judge') v.cards = isHinter ? s.cards : s.cards.filter(c => !c.out);
  v.outCount = ['guess', 'judge', 'result'].includes(s.phase) ? s.cards.filter(c => c.out).length : 0;
  return structuredClone(v);
}
export const isOver = s => s.phase === 'end';
