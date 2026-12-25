import { html, render, useState, useEffect } from '../vendor/preact-htm.js';
import { openHost, openClient, newCode, cleanCode } from './net.js';
import * as R from './room.js';
import { GAMES } from '../games/index.js';
import { ChaseUI, ChaseRules, ChaseOptions } from '../games/chase/ui.js';
import { YukagenUI, YukagenRules, YukagenOptions } from '../games/yukagen/ui.js';
import { WordsUI, WordsRules, WordsOptions } from '../games/words/ui.js';

const UI = { chase: [ChaseUI, ChaseRules, ChaseOptions], words: [WordsUI, WordsRules, WordsOptions], yukagen: [YukagenUI, YukagenRules, YukagenOptions] };
const store = { get: k => { try { return JSON.parse(localStorage.getItem('yt:' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('yt:' + k, JSON.stringify(v)); } catch { } } };
let token = store.get('token');
if (!token) { token = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('token', token); }

const app = { screen: 'home', status: 'idle', s: null, toast: null, code: '' };
let conn = null, room = null, draw = () => { };
const set = o => { Object.assign(app, o); draw(); };
let toastTimer;
const toast = m => { clearTimeout(toastTimer); set({ toast: m }); toastTimer = setTimeout(() => set({ toast: null }), 3200); };
const VERSION = document.querySelector('meta[name=version]')?.content || '';
const urlFor = code => { const u = new URL(location.href); u.hash = ''; code ? u.searchParams.set('r', code) : u.searchParams.delete('r'); u.searchParams.delete('openExternalBrowser'); u.searchParams.delete('solo'); return u; };

// ---- ホスト ----
// 保存した部屋が古い版のもので表示できないときは、ゲームだけ捨ててロビーから再開する
const usable = r => { try { r.opt ||= {}; R.stateFor(r, r.hostId, '', new Set()); } catch { r.state = null; if (!GAMES[r.gameId]) r.gameId = 'chase'; } return r; };
// solo のときは通信せず、この端末だけでコンピュータと遊ぶ
function host(name, saved, solo = false) {
  const links = new Map(); // playerId -> link
  let code = saved?.code || newCode();
  room = saved ? usable(saved.room) : R.createRoom(token, name);
  if (solo && !saved) { R.addBot(room); R.addBot(room); }
  const on = () => new Set([room.hostId, ...links.keys(), ...room.players.filter(p => p.bot).map(p => p.id)]);
  let botTimer = 0, over = false;
  // 再開中は、古い控えで上書きしないよう、部屋番号を取り直せるまで進行も保存もしない
  let live = !saved || solo;
  const bots = () => {
    if (botTimer || over || !live || !R.botMove(room, on())) return;
    botTimer = setTimeout(() => { botTimer = 0; if (over) return; const m = R.botMove(room, on()); if (m) run(m[0], { t: 'act', a: m[1] }, e => console.error('bot', e)); }, room.gameId === 'chase' ? 900 : 700);
  };
  const sync = () => {
    if (over) return;
    if (live) store.set(solo ? 'solo' : 'host', { code, room, at: Date.now() });
    const c = on();
    for (const [pid, l] of links) l.send({ t: 'state', s: R.stateFor(room, pid, code, c) });
    set({ screen: 'room', solo, s: R.stateFor(room, room.hostId, code, c) });
    bots();
  };
  const run = (pid, m, fail) => {
    if (!live) return fail('部屋を再開しています。少し待ってください');
    try { R.command(room, pid, m, on()); if (m.t === 'kick') { links.get(m.id)?.send({ t: 'bye', msg: 'ホストが部屋から外しました' }); links.get(m.id)?.close(); links.delete(m.id); } sync(); }
    catch (e) { if (!(e instanceof R.RuleError)) console.error(e); fail(e instanceof R.RuleError ? e.message : '操作できませんでした'); }
  };
  if (solo) {
    conn = { send: m => run(room.hostId, m, toast), leave: () => { over = true; store.set('solo', null); } };
    const u = urlFor(null); u.searchParams.set('solo', '1'); history.replaceState(null, '', u);
    app.status = 'on'; return sync();
  }
  const net = openHost({
    code, resume: !!saved,
    onCode: c => { code = c; if (!live) { const s = store.get('host'); if (s?.code === c) room = usable(s.room); live = true; } history.replaceState(null, '', urlFor(c)); sync(); },
    onStatus: status => set({ status }),
    onDrop: l => { if (links.get(l.pid) === l) { links.delete(l.pid); sync(); } },
    onMessage: (l, m) => {
      if (m.t === 'hello') {
        if (m.v !== VERSION) { l.send({ t: 'bye', msg: 'ホストとページの版が違います。どちらも再読み込みしてから、もう一度入ってください' }); return l.close(); }
        if (m.token === token) { l.send({ t: 'bye', msg: 'このブラウザはすでにホストとして参加しています' }); return l.close(); }
        try {
          const pid = R.join(room, m.token, m.name), old = links.get(pid);
          l.pid = pid; links.set(pid, l);
          if (old && old !== l) { old.send({ t: 'bye', msg: '別の画面で開かれたため、こちらは切断しました' }); old.close(); }
          sync();
        } catch (e) { l.send({ t: 'bye', msg: e.message }); l.close(); }
      } else if (l.pid && links.get(l.pid) === l) run(l.pid, m, msg => l.send({ t: 'err', msg }));
    },
  });
  conn = { send: m => run(room.hostId, m, toast), leave: () => { over = true; for (const l of links.values()) l.send({ t: 'bye', msg: 'ホストが部屋を閉じました' }); net.close(); store.set('host', null); } };
  set({ screen: 'room', status: saved ? 'resuming' : 'connecting', code });
  if (saved) sync();
}

// ---- 参加者 ----
function join(code, name) {
  const net = openClient({
    code, hello: () => ({ token, name, v: VERSION }),
    onStatus: status => set({ status }),
    onMessage: m => {
      if (m.t === 'state') { store.set('joined', code); set({ s: m.s }); }
      else if (m.t === 'err') toast(m.msg);
      else if (m.t === 'bye') { net.close(); conn = null; store.set('joined', null); set({ screen: 'bye', bye: m.msg, s: null }); }
    },
  });
  conn = { send: m => { if (!net.send(m)) toast('再接続しています。少し待ってください'); }, leave: () => { net.close(); store.set('joined', null); } };
  history.replaceState(null, '', urlFor(code));
  set({ screen: 'room', status: 'connecting', code, s: null });
}
const leave = () => { conn?.leave(); conn = null; room = null; history.replaceState(null, '', urlFor(null)); set({ screen: 'home', s: null, status: 'idle', code: '' }); };

// ---- 画面 ----
function NameForm({ code }) {
  const [name, setName] = useState(store.get('name') || '');
  const [c, setC] = useState(code || '');
  const ok = name.trim(), h = store.get('host'), old = !code && h && Date.now() - h.at < 864e5 ? h : null;
  const go = fn => { if (!ok) return toast('名前を入れてください'); store.set('name', name.trim()); fn(); };
  const enter = e => { e.preventDefault(); if (cleanCode(c).length !== 5) return toast('部屋コードは5文字です'); go(() => join(cleanCode(c), name.trim())); };
  return html`<form class="entry" onSubmit=${enter}>
    <label>あなたの名前<input value=${name} maxlength="10" autocomplete="nickname" placeholder="例：ひろ" onInput=${e => setName(e.target.value)} /></label>
    ${old && html`<button type="button" class="btn" onClick=${() => host(null, old)}>自分の部屋 ${old.code} を再開</button>`}
    ${code ? html`<button class="btn main">部屋 ${code} に参加</button><button type="button" class="link" onClick=${leave}>トップに戻る</button>`
      : html`<button type="button" class="btn main" onClick=${() => go(() => host(name.trim()))}>部屋をつくる</button>
      <button type="button" class="btn" onClick=${() => { store.set('name', name.trim()); host(name.trim() || 'あなた', null, true); }}>ひとりで試す（相手はコンピュータ）</button>
      <div class="or">友だちの部屋に入る</div>
      <div class="codeRow"><input aria-label="部屋コード" value=${c} maxlength="5" autocapitalize="characters" autocomplete="off" placeholder="コード" onInput=${e => setC(e.target.value)} /><button class="btn">参加</button></div>`}
  </form>`;
}
function Home({ code }) {
  return html`<main class="home">
    <header><h1>よりあい卓</h1><p>${code ? '友だちの部屋に招待されています。' : '部屋をつくってリンクを送るだけ。登録なしで、離れた友だちと遊べます。'}</p></header>
    <${NameForm} code=${code} />
    <section class="shelf">${Object.entries(GAMES).map(([id, g]) => html`<${GameBox} id=${id} g=${g} />`)}</section>
  </main>`;
}
const ART = {
  chase: html`<svg viewBox="0 0 120 70"><path d="M8 58 40 40 62 52 112 18" class="a"/><path d="M8 18 40 40 70 14 112 18" class="b"/><g class="n"><circle cx="8" cy="58" r="6"/><circle cx="40" cy="40" r="6"/><circle cx="62" cy="52" r="6"/><circle cx="70" cy="14" r="6"/><circle cx="8" cy="18" r="6"/></g><circle cx="112" cy="18" r="7" class="q"/></svg>`,
  words: html`<svg viewBox="0 0 120 70"><g transform="rotate(-9 34 38)"><rect x="12" y="16" width="44" height="44" rx="5"/><path d="M20 30h28M20 40h18" class="l"/></g><g transform="rotate(7 84 36)"><rect x="62" y="14" width="44" height="44" rx="5"/><path d="M70 28h28M70 38h18" class="l"/></g><path d="M22 60 98 12" class="x"/></svg>`,
  yukagen: html`<svg viewBox="0 0 120 70"><path d="M14 40h92q-3 24-22 24H36Q17 64 14 40Z" class="tub"/><path d="M34 30q-7-7 0-13t0-13M60 30q-7-7 0-13t0-13M86 30q-7-7 0-13t0-13" class="st"/><path d="M10 40h100" class="rim"/></svg>`,
};
const GameBox = ({ id, g, on, pick }) => html`<${pick ? 'button' : 'div'} class=${`box ${id} ${on ? 'on' : ''}`} onClick=${pick} aria-pressed=${pick ? String(!!on) : undefined}>
  <span class="art" aria-hidden="true">${ART[id]}</span>
  <b>${g.name}</b><span class="tag">${g.tag}</span><small>${g.logic.meta.min}〜${g.logic.meta.max}人・${g.time}</small></${pick ? 'button' : 'div'}>`;

const STATUS = { connecting: '接続しています…', resuming: '部屋を再開しています…', taken: '部屋を再開しています…（最大1分ほど。別のタブで開いていれば閉じてください）', offline: '接続サーバーを待っています。参加ずみの人とは遊べます', lost: '接続が切れました。つなぎ直しています…', noroom: 'ホストが見つかりません。コードと、ホストの画面が開いているかを確認してください', unsupported: 'このブラウザでは通信できません。SafariかChromeで開いてください' };
const Bar = () => STATUS[app.status] ? html`<div class="bar" role="status">${STATUS[app.status]}</div>` : null;

async function share(code) {
  const u = urlFor(code); u.searchParams.set('openExternalBrowser', '1'); // LINEから標準ブラウザで開かせる
  const text = `よりあい卓で遊ぼう！ 部屋コード：${code}`;
  try { if (navigator.share) return await navigator.share({ title: 'よりあい卓', text, url: u.href }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text}\n${u.href}`); toast('招待リンクをコピーしました'); } catch { prompt('このリンクを送ってください', u.href); }
}
function Lobby({ s }) {
  const isHost = s.you === s.host, g = GAMES[s.gameId], [, Rules, Options] = UI[s.gameId], n = s.players.filter(p => p.on).length;
  const { min, max } = g.logic.meta, why = n < min ? `あと${min - n}人で始められます` : n > max ? `${max}人までのゲームです` : null;
  return html`<main class="lobby">
    ${app.solo ? html`<section class="invite"><div><strong class="soloT">ひとりで試す</strong><small>コンピュータが相手をします。通信はしません</small></div></section>` : html`<section class="invite"><div><small>部屋コード</small><strong>${s.code}</strong></div><button class="btn main" onClick=${() => share(s.code)}>招待を送る</button></section>`}
    <section><h2>集まった人 <small>${n}人</small></h2><ul class="people">${s.players.map(p => html`<li class=${p.on ? '' : 'off'} key=${p.id}>${p.name}${p.id === s.host && html`<i>ホスト</i>`}${p.id === s.you && html`<i>自分</i>`}${p.bot && html`<i>コンピュータ</i>`}${!p.on && html`<i>切断中</i>`}${isHost && p.id !== s.host && html`<button class="link" aria-label=${p.name + 'を外す'} onClick=${() => conn.send({ t: 'kick', id: p.id })}>外す</button>`}</li>`)}</ul>${isHost && html`<button class="btn" onClick=${() => conn.send({ t: 'bot' })}>コンピュータを追加</button>`}</section>
    <section><h2>遊ぶゲーム</h2><div class="shelf">${Object.entries(GAMES).map(([id, x]) => html`<${GameBox} id=${id} g=${x} on=${id === s.gameId} pick=${() => isHost ? conn.send({ t: 'pick', id }) : toast('ゲームはホストが選びます')} />`)}</div>
      <${Options} s=${s} disabled=${!isHost} set=${opt => conn.send({ t: 'opt', opt })} />
      <details class="rules"><summary>${g.name}の遊び方</summary><${Rules} /></details></section>
    <footer class="go">${isHost ? html`<button class="btn main big" disabled=${!!why} onClick=${() => conn.send({ t: 'start' })}>${why || `${g.name}を始める`}</button>${!app.solo && html`<p>ホストの画面を閉じると全員が止まります。ゲーム中は開いたままにしてください。</p>`}` : html`<p>ホストが始めるのを待っています</p>`}
      <button class="link" onClick=${() => confirm(app.solo ? 'トップに戻りますか？' : isHost ? '部屋を閉じますか？ 全員が退出します' : '部屋を出ますか？') && leave()}>${app.solo ? 'トップに戻る' : isHost ? '部屋を閉じる' : '部屋を出る'}</button></footer>
  </main>`;
}
function Play({ s }) {
  const [Game, Rules] = UI[s.gameId], [menu, setMenu] = useState(false), isHost = s.you === s.host;
  const ctx = { s, v: s.view, me: s.you, isHost, name: id => s.players.find(p => p.id === id)?.name || '退出した人', on: id => !!s.players.find(p => p.id === id)?.on, act: a => conn.send({ t: 'act', a }), send: m => conn.send(m), toast };
  return html`<div class=${'play ' + s.gameId}><button class="menuBtn" onClick=${() => setMenu(true)}>メニュー</button><${Game} ...${ctx} />
    ${menu && html`<div class="sheetBg" onClick=${e => e.target === e.currentTarget && setMenu(false)}><div class="sheet" role="dialog" aria-label="メニュー">
      <div class="row"><b>${app.solo ? 'ひとりで試す' : `部屋 ${s.code}`}</b><button class="btn" onClick=${() => setMenu(false)}>閉じる</button></div>
      <ul class="people">${s.players.map(p => html`<li class=${p.on ? '' : 'off'}>${p.name}${!p.on && html`<i>切断中</i>`}</li>`)}</ul>
      ${!app.solo && html`<button class="btn" onClick=${() => share(s.code)}>招待を送る</button>`}
      ${isHost && html`<button class="btn" onClick=${() => { if (confirm('ゲームを中止してロビーに戻りますか？')) { setMenu(false); conn.send({ t: 'lobby' }); } }}>中止してロビーへ</button>`}
      <h3>遊び方</h3><${Rules} /></div></div>`}</div>`;
}
function App() {
  const [, bump] = useState(0); draw = () => bump(n => n + 1);
  const code = cleanCode(new URLSearchParams(location.search).get('r')), v = app.s?.view;
  // 場面が変わったら先頭から見せる（下のボタンを押したまま、結果が画面の外に出るのを防ぐ）
  const scene = [app.screen, v && app.s.gameId, v?.phase, v?.stage, v?.history?.length].join();
  useEffect(() => scrollTo(0, 0), [scene]);
  const body = app.screen === 'home' ? html`<${Home} code=${code.length === 5 ? code : ''} />`
    : app.screen === 'bye' ? html`<main class="home"><header><h1>退出しました</h1><p>${app.bye}</p></header><button class="btn main" onClick=${leave}>トップに戻る</button></main>`
      : !app.s ? html`<main class="home"><header><h1>${app.code}</h1><p>部屋につないでいます。</p></header><button class="btn" onClick=${leave}>やめる</button></main>`
        : app.s.view ? html`<${Play} s=${app.s} />` : html`<${Lobby} s=${app.s} />`;
  return html`${app.screen === 'room' && html`<${Bar} />`}${body}${app.toast && html`<div class="toast" role="alert">${app.toast}</div>`}`;
}

// 画面を消灯させない（ホストが止まると全員が止まるため）
let lock = null;
const keepAwake = () => { if (document.visibilityState === 'visible' && (!lock || lock.released)) navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => { }); };
document.addEventListener('visibilitychange', () => app.screen === 'room' && keepAwake());
document.addEventListener('click', () => app.screen === 'room' && keepAwake());
addEventListener('pageshow', e => e.persisted && location.reload());

render(html`<${App} />`, document.getElementById('app'));
// 再読み込みからの復帰
const here = cleanCode(new URLSearchParams(location.search).get('r')), saved = store.get('host');
if (here && saved?.code === here && Date.now() - saved.at < 864e5) host(null, saved);
else if (new URLSearchParams(location.search).has('solo') && store.get('solo')) host(null, store.get('solo'), true);
else if (here && store.get('joined') === here && store.get('name')) join(here, store.get('name'));
