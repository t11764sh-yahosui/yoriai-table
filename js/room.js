// 部屋の状態（ホスト側）。名簿、ゲームの開始と終了、各人に見せる情報の切り分けを受け持つ。
import { GAMES } from '../games/index.js';
import { RuleError, must } from './util.js';

export const MAX = 10;
const clip = n => String(n || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 10) || 'ななし';

export function createRoom(token, name) {
  return { seq: 1, hostId: 'p1', players: [{ id: 'p1', token, name: clip(name) }], gameId: 'chase', opt: {}, state: null };
}
export function join(room, token, name) {
  must(typeof token === 'string' && token.length >= 16 && token.length <= 64, '参加できません');
  let p = room.players.find(p => p.token === token);
  if (!p) {
    must(room.players.length < MAX, '部屋が満員です');
    p = { id: 'p' + ++room.seq, token }; room.players.push(p);
  }
  let n = clip(name), k = 2; const base = n;
  while (room.players.some(q => q !== p && q.name === n)) n = base.slice(0, 8) + k++;
  p.name = n; return p.id;
}
const BOT_NAMES = ['ゲンマイ', 'コンブ', 'ヤカン', 'ザブトン', 'ホウキ', 'タライ', 'チャヅケ', 'ノレン', 'ゲタ'];
export function addBot(room) {
  must(room.players.length < MAX, '部屋が満員です');
  const name = BOT_NAMES.find(n => !room.players.some(p => p.name === n)) || 'ロボ' + room.seq;
  room.players.push({ id: 'p' + ++room.seq, token: null, name, bot: true });
}
// コンピュータの次の一手。ホストの端末で動くが、渡すのはその席から見える情報だけ
export function botMove(room, connected) {
  if (!room.state) return null;
  const { logic, bot } = GAMES[room.gameId], humans = new Set(room.players.filter(p => !p.bot && connected.has(p.id)).map(p => p.id));
  for (const p of room.players) if (p.bot) { const a = bot(logic.view(room.state, p.id), p.id, { humans }); if (a) return [p.id, a]; }
  return null;
}
export function command(room, pid, m, connected) {
  if (m.t === 'act') {
    must(room.state, 'ゲームは始まっていません');
    // 途中で失敗しても元の状態を壊さないよう、写しに適用してから差し替える
    const next = structuredClone(room.state);
    GAMES[room.gameId].logic.act(next, pid, m.a || {}, { connected, host: room.hostId });
    room.state = next; return;
  }
  must(pid === room.hostId, 'ホストだけが操作できます');
  if (m.t === 'pick') { must(!room.state && GAMES[m.id], '選べません'); room.gameId = m.id; }
  else if (m.t === 'opt') { must(!room.state, '変更できません'); room.opt[room.gameId] = { ...room.opt[room.gameId], ...m.opt }; }
  else if (m.t === 'start') { const l = GAMES[room.gameId].logic; must(!room.state || l.isOver(room.state), 'ゲーム中です'); room.state = l.setup(room.players.filter(p => connected.has(p.id)).map(p => p.id), room.opt[room.gameId]); }
  else if (m.t === 'bot') { must(!room.state, 'ゲーム中は追加できません'); addBot(room); }
  else if (m.t === 'lobby') room.state = null;
  else if (m.t === 'kick') { must(!room.state && m.id !== room.hostId, 'いまは外せません'); room.players = room.players.filter(p => p.id !== m.id); }
  else must(false, '不明な操作です');
}
export function stateFor(room, pid, code, connected) {
  return {
    code, you: pid, host: room.hostId, gameId: room.gameId, opt: room.opt[room.gameId] || {},
    players: room.players.map(p => ({ id: p.id, name: p.name, on: connected.has(p.id), bot: !!p.bot })),
    view: room.state ? GAMES[room.gameId].logic.view(room.state, pid) : null,
  };
}
export { RuleError };
