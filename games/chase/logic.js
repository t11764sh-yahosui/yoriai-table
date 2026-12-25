// 怪盗と終電：ルール本体。画面や通信には依存しない。
import MAP from './map.js';
import { must, shuffle, rint } from '../../js/util.js';

export const ROUNDS = 14;
export const REVEAL = [4, 8, 12];
export const KINDS = ['bike', 'tram', 'metro', 'ferry'];
export const START_TICKETS = { bike: 8, tram: 6, metro: 3 };
export const PIECES = [
  { name: '赤', color: '#ff6b5e' }, { name: '緑', color: '#4fd08a' }, { name: '青', color: '#5ea8ff' },
  { name: '桃', color: '#ff9ad5' }, { name: '橙', color: '#ffa53d' },
];

export const ADJ = MAP.nodes.map(() => []);
for (const kind of KINDS) for (const [a, b] of MAP.edges[kind]) { ADJ[a].push({ to: b, kind }); ADJ[b].push({ to: a, kind }); }

export function distances(from) {
  const d = Array(MAP.nodes.length).fill(Infinity); d[from] = 0;
  const q = [from]; for (const x of q) for (const e of ADJ[x]) if (e.kind !== 'ferry' && d[e.to] === Infinity) { d[e.to] = d[x] + 1; q.push(e.to); }
  return d;
}

export const meta = { min: 2, max: 6 };

export function setup(players, opt = {}, rng = Math.random) {
  must(players.length >= 2 && players.length <= 6, '2〜6人で遊べます');
  const thief = players.includes(opt.thief) ? opt.thief : players[rint(rng, players.length)];
  const cops = shuffle(rng, players.filter(p => p !== thief));
  const n = Math.min(5, Math.max(cops.length, [3, 4, 5].includes(opt.pieces) ? opt.pieces : 4));
  const all = shuffle(rng, MAP.nodes.map((_, i) => i));
  // 刑事は互いに2区間以上、怪盗は全刑事から3区間以上離して始める
  const pos = [];
  for (const s of all) { if (pos.length === n) break; const d = distances(s); if (pos.every(p => d[p] >= 2)) pos.push(s); }
  const ds = pos.map(distances);
  const start = all.find(s => ds.every(d => d[s] >= 3)) ?? all.find(s => !pos.includes(s));
  return {
    round: 1, phase: 'thief', thief, double: false,
    thiefPos: start, path: [start],
    t: { smoke: n, double: 2, bike: 0, tram: 0, metro: 0 },
    pieces: pos.map((p, i) => ({ owner: cops[i % cops.length], pos: p, t: { ...START_TICKETS }, moved: false, trail: [p] })),
    log: [], cands: MAP.nodes.map((_, i) => i).filter(i => !pos.includes(i)), result: null,
  };
}

// 怪盗は普通の切符を無制限に使える。煙幕だけ枚数制限（舟は煙幕が必要）
export function thiefMoves(s) {
  const busy = s.pieces.map(p => p.pos);
  return ADJ[s.thiefPos].filter(e => !busy.includes(e.to) && (e.kind !== 'ferry' || s.t.smoke > 0));
}
export function pieceMoves(s, i) {
  const p = s.pieces[i];
  return ADJ[p.pos].filter(e => e.kind !== 'ferry' && p.t[e.kind] > 0 && !s.pieces.some(q => q !== p && q.pos === e.to));
}

const end = (s, winner, reason) => { s.phase = 'end'; s.result = { winner, reason }; };

function startThief(s) {
  s.phase = 'thief';
  if (!thiefMoves(s).length) end(s, 'cops', '怪盗は逃げ道をふさがれた');
}
function nextRound(s) {
  if (s.round >= ROUNDS) return end(s, 'thief', '終電が出発。怪盗は夜の街へ消えた');
  s.round++; s.pieces.forEach(p => p.moved = false); startThief(s);
}

export function act(s, pid, a, ctx = {}) {
  must(s.phase !== 'end', 'ゲームは終わっています');
  if (a.type === 'thief') {
    must(pid === s.thief && s.phase === 'thief', 'いまは怪盗の番ではありません');
    const e = thiefMoves(s).find(e => e.to === a.to && e.kind === a.kind);
    must(e, 'そこへは移動できません');
    const smoke = !!a.smoke || e.kind === 'ferry';
    must(!smoke || s.t.smoke > 0, '煙幕切符がありません');
    if (a.double) { must(!s.double, '二段跳びは続けて使えません'); must(s.t.double > 0, '二段跳びがありません'); must(s.round < ROUNDS, '最終ラウンドでは使えません'); s.t.double--; }
    if (smoke) s.t.smoke--;
    s.thiefPos = e.to; s.path.push(e.to);
    const kind = smoke ? 'smoke' : e.kind;
    const reveal = REVEAL.includes(s.round);
    const busy = s.pieces.map(p => p.pos), next = new Set();
    for (const c of s.cands) for (const x of ADJ[c]) if (!busy.includes(x.to) && (smoke || x.kind === kind)) next.add(x.to);
    s.cands = reveal ? [e.to] : [...next];
    s.log.push({ round: s.round, kind, at: reveal ? e.to : null, double: !!a.double });
    if (a.double) {
      s.double = true; s.round++;
      if (!thiefMoves(s).length) end(s, 'cops', '怪盗は逃げ道をふさがれた');
      return;
    }
    s.double = false; s.phase = 'cops';
    if (!s.pieces.some((_, i) => pieceMoves(s, i).length)) nextRound(s);
    return;
  }
  if (a.type === 'cop') {
    must(s.phase === 'cops' && pid !== s.thief, 'いまは刑事の番ではありません');
    const p = Number.isInteger(a.piece) && s.pieces[a.piece]; must(p, 'コマがありません');
    must(p.owner === pid || (s.pieces.some(q => q.owner === pid) && ctx.connected && !ctx.connected.has(p.owner)), '自分のコマだけ動かせます');
    must(!p.moved, 'このコマは移動ずみです');
    const e = pieceMoves(s, a.piece).find(e => e.to === a.to && e.kind === a.kind);
    must(e, 'そこへは移動できません');
    p.t[e.kind]--; s.t[e.kind]++; p.pos = e.to; p.trail.push(e.to); p.moved = true;
    if (p.pos === s.thiefPos) return end(s, 'cops', `${PIECES[a.piece].name}の刑事が${p.pos + 1}番駅で怪盗を確保`);
    s.cands = s.cands.filter(c => c !== p.pos);
    if (!s.pieces.some((q, i) => !q.moved && pieceMoves(s, i).length)) nextRound(s);
    return;
  }
  must(false, '不明な操作です');
}

// その人に見せてよい情報だけを返す
export function view(s, pid) {
  const { thiefPos, path, ...pub } = s;
  const me = pid === s.thief, over = s.phase === 'end';
  const last = [...s.log].reverse().find(l => l.at !== null);
  return structuredClone({
    ...pub, role: me ? 'thief' : s.pieces.some(p => p.owner === pid) ? 'cop' : 'watch',
    lastSeen: last ? { round: last.round, at: last.at } : null,
    ...(me || over ? { thiefPos, path } : {}),
    moves: me && s.phase === 'thief' ? thiefMoves(s) : null,
    pieceMoves: s.phase === 'cops' ? s.pieces.map((p, i) => p.moved ? [] : pieceMoves(s, i)) : null,
  });
}
export const isOver = s => s.phase === 'end';
