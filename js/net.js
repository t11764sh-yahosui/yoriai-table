// 通信層。ホストのブラウザがゲームを進行し、参加者は WebRTC（PeerJS）で直接つながる。
// PeerJS の無料中継サーバーは「お互いを見つける」ためだけに使う。
const PREFIX = 'yoriai-table-v1-';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint32Array(5))].map(n => ALPHA[n % ALPHA.length]).join('');
export const cleanCode = c => String(c || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const port = local && new URLSearchParams(location.search).get('peerport');
const makePeer = id => {
  const opt = port ? { host: location.hostname, port: +port, path: '/', secure: false } : {};
  return id ? new window.Peer(id, opt) : new window.Peer(opt);
};
const parse = (d, max = 5000) => { try { return typeof d === 'string' && d.length < max ? JSON.parse(d) : null; } catch { return null; } };

export function openHost({ code, resume, onCode, onStatus, onMessage, onDrop }) {
  let peer, closed = false, timer, opened = false;
  const conns = new Set();
  const start = () => {
    clearTimeout(timer); if (closed) return;
    const p = peer = makePeer(PREFIX + code);
    const again = ms => { if (peer !== p || closed) return; clearTimeout(timer); timer = setTimeout(() => { p.destroy(); start(); }, ms); };
    p.on('open', () => { clearTimeout(timer); opened = true; onCode(code); onStatus('on'); });
    p.on('disconnected', () => { if (peer !== p || closed) return; onStatus('offline'); setTimeout(() => { if (peer === p && !closed && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
    p.on('error', e => {
      if (peer !== p || closed) return;
      if (e.type === 'unavailable-id') {
        if (resume || opened) { onStatus('taken'); again(4000); } else { code = newCode(); again(0); }
      } else if (e.type === 'browser-incompatible') onStatus('unsupported');
      // 中継サーバーだけが切れたとき。参加ずみの人との接続は生きているので、作り直さずにつなぎ直す
      else if (opened && !p.destroyed && p.disconnected) { onStatus('offline'); clearTimeout(timer); timer = setTimeout(() => { if (peer === p && !closed && !p.destroyed && p.disconnected) p.reconnect(); }, 4000); }
      else if (p.destroyed || p.disconnected || !p.open) { onStatus('offline'); again(4000); }
    });
    p.on('connection', c => {
      const link = { last: Date.now(), send: m => { if (c.open) try { c.send(JSON.stringify(m)); } catch { } }, close: () => setTimeout(() => c.close(), 300) };
      const drop = () => { if (conns.delete(link)) onDrop(link); };
      link.drop = () => { drop(); c.close(); };
      conns.add(link);
      c.on('data', d => { link.last = Date.now(); const m = parse(d); if (!m) return; if (m.t === 'ping') link.send({ t: 'pong' }); else onMessage(link, m); });
      c.on('close', drop); c.on('error', drop);
    });
  };
  start();
  const beat = setInterval(() => { for (const l of [...conns]) if (Date.now() - l.last > 20000) l.drop(); }, 4000);
  const wake = () => { if (document.visibilityState !== 'visible' || closed) return; for (const l of conns) l.last = Date.now(); if (peer.destroyed) start(); else if (peer.disconnected) peer.reconnect(); };
  const bye = () => peer.destroy();
  document.addEventListener('visibilitychange', wake); addEventListener('pagehide', bye);
  return { close() { closed = true; clearInterval(beat); clearTimeout(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('pagehide', bye); setTimeout(() => peer.destroy(), 400); } };
}

export function openClient({ code, hello, onStatus, onMessage }) {
  let peer, conn, closed = false, timer, guard, last = 0, tries = 0;
  const send = m => { if (conn?.open) { conn.send(JSON.stringify(m)); return true; } return false; };
  const retry = why => {
    if (closed) return; onStatus(why); clearTimeout(guard); clearTimeout(timer);
    const old = peer; peer = conn = null; old?.destroy();
    timer = setTimeout(start, Math.min(6000, 700 * 1.6 ** tries++));
  };
  const start = () => {
    clearTimeout(timer); if (closed) return;
    const p = peer = makePeer();
    guard = setTimeout(() => peer === p && retry('lost'), 15000);
    p.on('error', e => {
      if (peer !== p || conn?.open) return;
      if (e.type === 'browser-incompatible') { closed = true; clearTimeout(guard); return onStatus('unsupported'); }
      retry(e.type === 'peer-unavailable' ? 'noroom' : 'lost');
    });
    p.on('open', () => {
      if (peer !== p || conn) return;
      const c = conn = p.connect(PREFIX + code, { reliable: true });
      c.on('open', () => { if (peer !== p) return; clearTimeout(guard); last = Date.now(); tries = 0; send({ t: 'hello', ...hello() }); });
      c.on('data', d => { if (peer !== p) return; last = Date.now(); const m = parse(d, 1e6); if (!m || m.t === 'pong') return; if (m.t === 'state') onStatus('on'); onMessage(m); });
      c.on('close', () => peer === p && retry('lost')); c.on('error', () => peer === p && retry('lost'));
    });
  };
  start();
  const beat = setInterval(() => { if (!conn?.open) return; if (Date.now() - last > 14000) return retry('lost'); send({ t: 'ping' }); }, 4000);
  // スマホで別アプリから戻ったとき、切れていれば早めに気づく
  const wake = () => { if (document.visibilityState !== 'visible' || !conn?.open) return; last = Date.now() - 9000; send({ t: 'ping' }); };
  document.addEventListener('visibilitychange', wake);
  return { send, close() { closed = true; clearInterval(beat); clearTimeout(timer); clearTimeout(guard); document.removeEventListener('visibilitychange', wake); peer?.destroy(); } };
}
