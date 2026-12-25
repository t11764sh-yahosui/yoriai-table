import { html, useState, useEffect, useRef, useMemo } from '../../vendor/preact-htm.js';
import MAP from './map.js';
import { ROUNDS, REVEAL, PIECES, START_TICKETS } from './logic.js';

const K = { bike: ['自', '自転車'], tram: ['電', '路面電車'], metro: ['地', '地下鉄'], ferry: ['舟', '渡し舟'], smoke: ['煙', '煙幕'] };
const Tk = ({ k, n }) => html`<span class=${'tk ' + k} title=${K[k][1]}><b>${K[k][0]}</b>${n !== undefined && html`<i>${n}</i>`}</span>`;
const N = MAP.nodes, no = i => i + 1;
const has = kind => new Set(MAP.edges[kind].flat());
const TRAM = has('tram'), METRO = has('metro'), PIER = has('ferry');
const smooth = p => { let d = `M${p[0]}`; for (let i = 1; i < p.length - 1; i++) d += `Q${p[i]} ${(p[i][0] + p[i + 1][0]) / 2},${(p[i][1] + p[i + 1][1]) / 2}`; return d + `L${p.at(-1)}`; };
const ctrl = (a, b, off) => { const [x, y] = N[a], [u, v] = N[b], l = Math.hypot(u - x, v - y); return [(x + u) / 2 - (v - y) / l * off, (y + v) / 2 + (u - x) / l * off]; };
// 停まらない駅の上を線が通ると紛らわしいので、ほかの駅からいちばん離れる曲がり具合を選ぶ
const bend = (a, b, offs) => {
  const clear = off => { const c = ctrl(a, b, off); let min = 60; for (let t = .1; t < .95; t += .05) { const q = [0, 1].map(k => (1 - t) ** 2 * N[a][k] + 2 * t * (1 - t) * c[k] + t * t * N[b][k]); N.forEach((n, i) => { if (i !== a && i !== b) min = Math.min(min, Math.hypot(n[0] - q[0], n[1] - q[1])); }); } return min - Math.abs(off) * .08; };
  const c = ctrl(a, b, offs.map(o => [clear(o), o]).sort((p, q) => q[0] - p[0])[0][1]); return `M${N[a]}Q${c} ${N[b]}`;
};
const span = m => [-1, 1].flatMap(s => [1, 1.6, 2.4, 3.4, 4.6].map(k => s * m * k));
const Base = html`<g class="base">
  <path class="river" d=${smooth([[-1500, 300], ...MAP.river, [2500, 1250]])} />
  ${MAP.edges.bike.map(([a, b]) => html`<path class="e bike" d=${`M${N[a]}L${N[b]}`} />`)}
  ${MAP.edges.metro.map(([a, b]) => html`<path class="e metro" d=${bend(a, b, span(34))} />`)}
  ${MAP.edges.tram.map(([a, b]) => html`<path class="e tram" d=${bend(a, b, span(22))} />`)}
  ${MAP.edges.ferry.map(([a, b]) => html`<path class="e ferry" d=${bend(a, b, [20])} />`)}
  ${N.map(([x, y], i) => html`<g transform=${`translate(${x} ${y})`} class=${`st ${TRAM.has(i) ? 't' : ''}`}>
    ${METRO.has(i) && html`<rect class="mm" x="-29" y="-29" width="58" height="58" rx="11" />`}
    ${PIER.has(i) && html`<path class="pier" d="M-31 14Q-16 38 0 32Q16 38 31 14" />`}
    <circle r="21" /><text dy="7">${no(i)}</text></g>`)}
</g>`;

// 指1本で移動、2本で拡大縮小。動かさなければタップ
function Board({ v, targets, sel, onTap, focus, showCands }) {
  const ref = useRef(), ptr = useRef(new Map()), moved = useRef(false);
  const [cam, setCam] = useState(null);
  const size = () => { const r = ref.current.getBoundingClientRect(); return [r.width || 1, r.height || 1, r]; };
  const fit = () => { const [w, h] = size(), s = Math.min(w / MAP.w, h / MAP.h); return { s, x: (w - MAP.w * s) / 2, y: (h - MAP.h * s) / 2 }; };
  const clamp = c => {
    const [w, h] = size(), min = fit().s, s = Math.max(min, Math.min(min * 6, c.s));
    const lim = (o, view, full) => full <= view ? (view - full) / 2 : Math.max(view - full, Math.min(0, o));
    return { s, x: lim(c.x, w, MAP.w * s), y: lim(c.y, h, MAP.h * s) };
  };
  const center = (i, s) => { const [w, h] = size(); return clamp({ s, x: w / 2 - N[i][0] * s, y: h / 2 - N[i][1] * s }); };
  const near = () => Math.max(fit().s, .72);
  useEffect(() => {
    const go = () => setCam(c => c ? clamp(c) : focus != null ? center(focus, near()) : fit());
    const ob = new ResizeObserver(go); ob.observe(ref.current); return () => ob.disconnect();
  }, []);
  useEffect(() => { if (cam && focus != null) setCam(c => center(focus, Math.max(c.s, fit().s))); }, [focus]);
  const zoom = (f, cx, cy) => setCam(c => { const min = fit().s, s = Math.max(min, Math.min(min * 6, c.s * f)), k = s / c.s; return clamp({ s, x: cx - (cx - c.x) * k, y: cy - (cy - c.y) * k }); });
  const down = e => {
    // 最初に board 自身で捕まえる。途中で駅の印が描き変わっても、指を離したことを取りこぼさない
    if (e.isPrimary) { ptr.current.clear(); moved.current = false; } ref.current.setPointerCapture?.(e.pointerId); ptr.current.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY]); };
  const move = e => {
    const p = ptr.current.get(e.pointerId); if (!p) return;
    const all = [...ptr.current.values()], [, , r] = size();
    if (all.length === 1) {
      if (!moved.current && Math.hypot(e.clientX - p[2], e.clientY - p[3]) < 8) return;
      if (!moved.current) moved.current = true;
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; setCam(c => clamp({ ...c, x: c.x + dx, y: c.y + dy }));
    } else if (all.length === 2) {
      moved.current = true; const o = all.find(q => q !== p);
      const d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
      zoom(d1 / (d0 || 1), (e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top);
    }
    p[0] = e.clientX; p[1] = e.clientY;
  };
  const up = e => ptr.current.delete(e.pointerId);
  const tap = e => {
    if (moved.current || !cam) return; const [, , r] = size(), x = (e.clientX - r.left - cam.x) / cam.s, y = (e.clientY - r.top - cam.y) / cam.s;
    let best = [Math.max(34, 24 / cam.s), -1]; N.forEach((n, i) => { const d = Math.hypot(n[0] - x, n[1] - y); if (d < best[0]) best = [d, i]; }); if (best[1] >= 0) onTap(best[1]);
  };
  const c = cam || { s: .3, x: 0, y: 0 }, cands = new Set(showCands ? v.cands : []);
  return html`<div class="board" ref=${ref} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up} onClick=${tap}
      onWheel=${e => { e.preventDefault(); const [, , r] = size(); zoom(e.deltaY < 0 ? 1.15 : .87, e.clientX - r.left, e.clientY - r.top); }}>
    <svg width="100%" height="100%" role="img" aria-label="汐見市の路線図"><g transform=${`translate(${c.x} ${c.y}) scale(${c.s})`}>
      ${Base}
      ${[...cands].map(i => html`<circle class="cand" cx=${N[i][0]} cy=${N[i][1]} r="33" />`)}
      ${v.path && html`<path class="path" d=${'M' + v.path.map(i => N[i]).join('L')} />`}
      ${v.lastSeen && html`<g class="seen" transform=${`translate(${N[v.lastSeen.at]})`}><circle r="36" /><text y="-44">${v.lastSeen.round}R目撃</text></g>`}
      ${[...targets].map(i => html`<circle class=${`target ${sel === i ? 'sel' : ''}`} cx=${N[i][0]} cy=${N[i][1]} r="29" />`)}
      ${v.pieces.map((p, i) => html`<g class=${`cop ${v.active === i ? 'active' : ''}`} transform=${`translate(${N[p.pos]})`}><circle r="28" fill=${PIECES[i].color} /><text dy="8">${no(p.pos)}</text><path d="M-21 -20Q0 -50 21 -20Z" fill=${PIECES[i].color} /><path d="M-31 -19H31" stroke=${PIECES[i].color} /></g>`)}
      ${v.thiefPos !== undefined && html`<g class="thief" transform=${`translate(${N[v.thiefPos]})`}><circle r="29" /><path d="M-24 -7Q0 -16 24 -7Q22 11 9 9Q0 3 -9 9Q-22 11 -24 -7Z" /><circle class="eye" cx="-11" cy="0" r="3.6" /><circle class="eye" cx="11" cy="0" r="3.6" /></g>`}
    </g></svg>
    <div class="zoom" onClick=${e => e.stopPropagation()} onPointerDown=${e => e.stopPropagation()}><button aria-label="拡大" onClick=${() => { const [w, h] = size(); zoom(1.4, w / 2, h / 2); }}>＋</button><button aria-label="縮小" onClick=${() => { const [w, h] = size(); zoom(.7, w / 2, h / 2); }}>−</button><button onClick=${() => setCam(fit())}>全体</button></div>
  </div>`;
}

const Track = ({ v }) => html`<ol class="track" aria-label="怪盗の移動記録">${Array.from({ length: ROUNDS }, (_, i) => {
  const r = i + 1, l = v.log.find(l => l.round === r);
  return html`<li class=${`${REVEAL.includes(r) ? 'rev' : ''} ${r === v.round && v.phase !== 'end' ? 'now' : ''} ${l ? l.kind : ''}`} aria-label=${`${r}ラウンド ${l ? K[l.kind][1] : ''}`}><small>${r}</small><b>${l ? K[l.kind][0] : REVEAL.includes(r) ? '見' : ''}</b>${l?.at != null && html`<em>${no(l.at)}</em>`}</li>`;
})}</ol>`;

export function ChaseUI({ v, me, isHost, name, on, act, send }) {
  const [piece, setPiece] = useState(null), [picked, setSel] = useState(null), [smoke, setSmoke] = useState(false), [dbl, setDbl] = useState(false), [cands, setCands] = useState(false);
  const thiefTurn = v.phase === 'thief', copTurn = v.phase === 'cops', imThief = v.role === 'thief';
  const mine = i => v.role === 'cop' && (v.pieces[i].owner === me || !on(v.pieces[i].owner));
  const usable = copTurn && v.role === 'cop' ? v.pieces.map((p, i) => i).filter(i => mine(i) && !v.pieces[i].moved && v.pieceMoves[i].length) : [];
  const active = usable.includes(piece) ? piece : usable[0] ?? null;
  const moves = imThief && thiefTurn ? v.moves : active != null ? v.pieceMoves[active] : [];
  const sel = picked && moves.find(m => m.to === picked.to && m.kind === picked.kind) || null; // 仲間が先に入った駅は選択から外す
  const targets = new Set(moves.map(m => m.to));
  useEffect(() => { setSel(null); setSmoke(false); setDbl(false); }, [v.round, v.phase, active, v.log.length]);
  const myFirst = v.pieces.findIndex(p => p.owner === me);
  const focus = v.phase === 'end' ? v.thiefPos : imThief ? v.thiefPos : active != null ? v.pieces[active].pos : copTurn && v.lastSeen?.round === v.round ? v.lastSeen.at : myFirst >= 0 ? v.pieces[myFirst].pos : null;
  const tap = i => { const own = usable.find(u => v.pieces[u].pos === i); if (own !== undefined) return setPiece(own); const m = moves.filter(m => m.to === i); if (m.length) setSel(sel?.to === i && m.length > 1 ? m[(m.findIndex(x => x.kind === sel.kind) + 1) % m.length] : m[0]); };
  const go = () => { act(imThief ? { type: 'thief', ...sel, smoke: smoke || sel.kind === 'ferry', double: dbl } : { type: 'cop', piece: active, ...sel }); setSel(null); };
  const waiting = copTurn ? [...new Set(v.pieces.filter((p, i) => !p.moved && v.pieceMoves[i].length).map(p => name(p.owner)))].join('、') : name(v.thief);
  const title = v.phase === 'end' ? (v.result.winner === 'thief' ? '怪盗の逃げ切り！' : '刑事チームの勝ち！')
    : imThief ? (thiefTurn ? (v.double ? 'もう1回動けます' : 'あなたの番。どこへ逃げる？') : '刑事が動いています') : active != null ? `${PIECES[active].name}の刑事を動かす` : thiefTurn ? '怪盗が移動先を考えています' : `${waiting}の番です`;
  return html`
    <${Track} v=${v} />
    <${Board} v=${{ ...v, active }} targets=${targets} sel=${sel?.to} onTap=${tap} focus=${focus} showCands=${cands && v.phase !== 'end'} />
    <section class="panel" aria-live="polite">
      <div class="row"><h2>${title}</h2>${v.phase !== 'end' && html`<button class=${`chip ${cands ? 'on' : ''}`} aria-pressed=${String(cands)} onClick=${() => setCands(!cands)}>候補 ${v.cands.length}</button>`}</div>
      ${v.role === 'watch' && v.phase !== 'end' && html`<p>観戦中です。次のゲームから参加できます。</p>`}
      ${v.phase === 'end' ? html`<p>${v.result.reason}。白い線が怪盗（${name(v.thief)}）の足取りです。</p>${isHost ? html`<div class="row"><button class="btn main" onClick=${() => send({ t: 'start' })}>もう一度</button><button class="btn" onClick=${() => send({ t: 'lobby' })}>ロビーへ</button></div>` : html`<p>ホストが次を決めるのを待っています。</p>`}`
      : html`
        <div class="pieces">${v.pieces.map((p, i) => html`<button class=${`pc ${i === active ? 'on' : ''} ${p.moved ? 'done' : ''}`} style=${`--c:${PIECES[i].color}`} disabled=${!usable.includes(i)} onClick=${() => setPiece(i)}><span>${PIECES[i].name}・${p.owner === me ? '自分' : name(p.owner)}</span><small>${no(p.pos)}番${p.moved ? ' 済' : ''}</small><span class="tks">${['bike', 'tram', 'metro'].map(k => html`<${Tk} k=${k} n=${p.t[k]} />`)}</span></button>`)}</div>
        ${(imThief || !moves.length) && html`<p class="stock">怪盗の残り <${Tk} k="smoke" n=${v.t.smoke} /> 二段跳び${v.t.double}回</p>`}
        ${moves.length > 0 && html`<div class="moves">${moves.map(m => html`<button class=${`mv ${sel?.to === m.to && sel?.kind === m.kind ? 'on' : ''}`} onClick=${() => setSel(m)}><${Tk} k=${m.kind} />${no(m.to)}</button>`)}</div>
          ${imThief && html`<div class="row opts"><label><input type="checkbox" checked=${smoke || sel?.kind === 'ferry'} disabled=${!v.t.smoke || sel?.kind === 'ferry'} onChange=${e => setSmoke(e.target.checked)} />煙幕で手段を隠す</label><label><input type="checkbox" checked=${dbl} disabled=${!v.t.double || v.double || v.round >= ROUNDS} onChange=${e => setDbl(e.target.checked)} />二段跳び</label></div>`}
          <button class="btn main big" disabled=${!sel} onClick=${go}>${sel ? `${no(sel.to)}番へ ${K[sel.kind][1]}で移動` : '地図の光る駅か、上の番号を選ぶ'}</button>`}`}
    </section>`;
}

export function ChaseOptions({ s, set, disabled }) {
  const o = s.opt;
  return html`<div class="options"><label>怪盗役<select disabled=${disabled} value=${s.players.some(p => p.id === o.thief) ? o.thief : ''} onChange=${e => set({ thief: e.target.value || null })}><option value="">おまかせ</option>${s.players.map(p => html`<option value=${p.id}>${p.name}</option>`)}</select></label>
    <label>刑事のコマ<select disabled=${disabled} value=${o.pieces || 4} onChange=${e => set({ pieces: +e.target.value })}><option value="3">3つ（怪盗が有利）</option><option value="4">4つ（標準）</option><option value="5">5つ（刑事が有利）</option></select></label></div>`;
}
export const ChaseRules = () => html`<div>
  <p>1人が怪盗、残りは刑事チーム。怪盗の居場所は、刑事には見えません。${ROUNDS}ラウンドで終電が出るまでに同じ駅へ入れば刑事の勝ち、逃げ切れば怪盗の勝ちです。</p>
  <ul><li>毎ラウンド、怪盗が1駅ぶん動き、つづいて刑事の全コマが好きな順に動きます。刑事が何人でも、コマは分担して全部動かします。</li>
  <li><${Tk} k="bike" />自転車は細い線、<${Tk} k="tram" />路面電車は黄色、<${Tk} k="metro" />地下鉄は赤い線を進みます。刑事の切符は各コマ ${START_TICKETS.bike}・${START_TICKETS.tram}・${START_TICKETS.metro} 枚です。怪盗に枚数制限はありません。</li>
  <li>刑事には、怪盗が使った乗り物だけが上の記録に出ます。${REVEAL.join('・')}ラウンドには居場所も見つかります。</li>
  <li><${Tk} k="smoke" />煙幕は乗り物を隠します。水色の点線の<${Tk} k="ferry" />渡し舟は怪盗専用で、煙幕を1枚使います。</li>
  <li>二段跳びは2ラウンドぶんを続けて動く技で、2回まで。刑事が挟まるのは2回目のあとです。</li>
  <li>刑事どうしは同じ駅に入れません。怪盗も刑事のいる駅には入れず、逃げ道がなくなれば負けです。</li>
  <li>「候補」を押すと、記録から考えて怪盗がいる可能性のある駅が光ります。</li></ul></div>`;
