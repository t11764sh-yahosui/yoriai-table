import { html, useState } from '../../vendor/preact-htm.js';
import { STAGES, LIVES, perPlayer } from './logic.js';

function Mine({ c, act }) {
  const [t, setT] = useState(c.text || ''), [edit, setEdit] = useState(!c.text);
  return html`<form class="mine" onSubmit=${e => { e.preventDefault(); act({ type: 'write', id: c.id, text: t }); setEdit(false); }}>
    <strong aria-label="あなたの温度">${c.n}<small>℃</small></strong>
    ${edit || !c.text ? html`<input aria-label=${`${c.n}度のたとえ`} value=${t} maxlength="24" autocomplete="off" placeholder="たとえると？" onInput=${e => setT(e.target.value)} /><button class="btn main" disabled=${!t.trim()}>出す</button>`
      : html`<span>${c.text}</span><button type="button" class="link" onClick=${() => setEdit(true)}>書き直す</button>`}</form>`;
}

export function YukagenUI({ v, me, isHost, name, on, act, send }) {
  const [sel, setSel] = useState(null);
  const end = v.phase === 'end', talk = v.phase === 'talk', play = v.role === 'play';
  const again = isHost ? html`<div class="row"><button class="btn main" onClick=${() => send({ t: 'start' })}>もう一度</button><button class="btn" onClick=${() => send({ t: 'lobby' })}>ロビーへ</button></div>` : html`<p>ホストが次を決めるのを待っています。</p>`;
  if (end) return html`<main class="yu"><div class="final"><small>${v.lives > 0 ? '湯あがり' : 'のぼせてしまいました'}</small><strong>${v.lives > 0 ? '完走！' : '湯冷まし'}</strong><p>${v.lives > 0 ? `手ぬぐいを${v.lives}枚残して、${STAGES}つの湯を回りきりました。` : `${v.stage}つ目の湯で、手ぬぐいがなくなりました。`}</p></div>
    <ol class="hist">${v.history.map(h => html`<li><b>${h.q}</b><span>${h.wrong ? `${h.wrong}枚まちがい` : 'ぴったり'}</span></li>`)}</ol>${again}</main>`;
  const card = id => v.cards.find(c => c.id === id), mine = v.cards.filter(c => c.by === me), left = v.cards.filter(c => !c.text), all = !left.length;
  const ready = v.ready.includes(me), pick = talk && play && sel != null && v.line.includes(sel) ? sel : null;
  const put = before => { act({ type: 'move', id: pick, before }); setSel(null); };
  const slot = (before, i) => pick != null && before !== pick && v.line[i - 1] !== pick ? html`<li class="slot"><button onClick=${() => put(before)}>ここに入れる</button></li>` : null;
  const stuck = isHost && talk && v.order.some(p => !on(p)) && (left.some(c => !on(c.by)) || all && v.order.every(p => !on(p) || v.ready.includes(p)));
  return html`<main class="yu" key=${v.stage}>
    <div class="score"><span>${v.stage}つ目の湯 <small>/ ${STAGES}</small></span><span class="lives" role="img" aria-label=${`残りの手ぬぐい${v.lives}枚`}>${Array.from({ length: LIVES }, (_, i) => html`<i class=${i < v.lives ? '' : 'gone'} />`)}</span></div>
    <div class="noren"><small>お題</small><strong>${v.topic.q}</strong></div>
    ${talk && play && html`<section class="hand"><p>あなたの温度を、数字を使わずお題にそってたとえてください。</p>${mine.map(c => html`<${Mine} key=${c.id} c=${c} act=${act} />`)}
      ${left.length === v.cards.length && html`<button class="link" onClick=${() => act({ type: 'swap' })}>お題を変える</button>`}</section>`}
    ${v.phase === 'result' && html`<div class="verdict"><strong>${v.wrong.length ? `${v.wrong.length}枚まちがい` : 'ぴったり！'}</strong><p>${v.wrong.length ? '赤い札の順番がずれていました。その枚数だけ手ぬぐいを失います。' : '全部の札が低い順に並びました。'}</p></div>`}
    <section class="bath"><p class="edge">1℃　${v.topic.low}</p>
      ${v.line.length ? html`<ol>${v.line.map((id, i) => { const c = card(id), T = talk && play ? 'button' : 'div'; return html`${slot(id, i)}<li key=${id}><${T} class=${`fuda ${pick === id ? 'on' : ''} ${v.wrong.includes(id) ? 'bad' : ''} ${c.by === me ? 'me' : ''}`} aria-pressed=${talk && play ? String(pick === id) : undefined} onClick=${talk && play && (() => setSel(pick === id ? null : id))}>
        <span>${c.text}</span><small>${name(c.by)}${v.wrong.includes(id) ? '・ずれ' : ''}</small>${c.n != null && html`<b>${c.n}</b>`}</${T}></li>`; })}${slot(null, v.line.length)}</ol>` : html`<p class="empty">まだ札がありません</p>`}
      <p class="edge">100℃　${v.topic.high}</p></section>
    ${talk && html`<p>${left.length ? `あと${left.length}枚：${[...new Set(left.map(c => c.by))].map(p => name(p) + (on(p) ? '' : '（切断中）')).join('、')}` : pick != null ? '入れる場所を選んでください。' : '札をタップして、上から低い順になるよう全員で並べます。'}</p>`}
    ${talk && play && all && html`<button class=${`btn big ${ready ? '' : 'main'}`} onClick=${() => { setSel(null); act({ type: 'ready', on: !ready }); }}>${ready ? '確認を取り消す' : 'この順番でいい'}</button><p>確認ずみ ${v.ready.length} / ${v.order.length}人。全員そろうと温度を開きます。並べ直すと確認はやり直しです。</p>`}
    ${stuck && html`<button class="btn" onClick=${() => act({ type: 'force' })}>切断した人を待たずに進める</button>`}
    ${v.phase === 'result' && play && html`<button class="btn main big" onClick=${() => act({ type: 'next' })}>${v.lives <= 0 || v.stage >= STAGES ? '結果を見る' : '次の湯へ'}</button>`}
    ${!play && html`<p>観戦中です。次のゲームから参加できます。</p>`}
  </main>`;
}
export const YukagenOptions = ({ s, set, disabled }) => {
  const n = s.players.filter(p => p.on).length;
  return html`<div class="options"><label>1人の札（4人以上のとき）<select disabled=${disabled} value=${s.opt.per === 2 ? 2 : 1} onChange=${e => set({ per: +e.target.value })}><option value="1">1枚（標準）</option><option value="2">2枚（むずかしい）</option></select></label></div>
    ${n >= 2 && n <= 3 && html`<p class="note">${n}人のときは、1人 ${Array.from({ length: STAGES }, (_, i) => perPlayer(n, i + 1)).join('枚 → ')}枚です。</p>`}`;
};
export const YukagenRules = () => html`<div><p>配られた秘密の温度（1〜100℃）を、数字を言わずにたとえ、全員で低い順に並べる協力ゲームです。</p>
  <ul><li>お題にそって、自分の温度にちょうど合うものを札に書きます。1℃と100℃がどんなものかは、湯船の上下に書いてあります。</li>
  <li>札は湯船に並びます。札をタップし、入れたい場所を選ぶと動かせます。だれの札でも、だれでも動かせます。</li>
  <li>話し合いは自由ですが、数字や「半分より上」のように温度そのものを伝える言い方は禁止です。</li>
  <li>全員が「この順番でいい」を押すと温度が開きます。正しい順にするために抜くべき札の数だけ、手ぬぐいを失います。手ぬぐいは${LIVES}枚です。</li>
  <li>湯は${STAGES}つ。4人以上なら1人の札は毎回1枚か2枚で、始める前に選べます。2〜3人のときは進むほど増えます。手ぬぐいを残して回りきれば成功です。</li></ul></div>`;
