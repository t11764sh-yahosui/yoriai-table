import { html, useState, useEffect } from '../../vendor/preact-htm.js';

const OUT = { ok: ['正解！', 'ok'], ng: ['ざんねん', 'ng'], pass: ['パス', 'pass'] };

function Write({ v, act, name }) {
  const [t, setT] = useState(['', '']);
  const sent = v.mine;
  if (sent) return html`<div class="cards">${sent.map(c => html`<div class="card">${c}</div>`)}</div><p>送りました。ほかの人を待っています。</p><button class="btn" onClick=${() => { setT([...sent, '']); act({ type: 'unwrite' }); }}>書き直す</button>`;
  const list = t.slice(0, v.per);
  return html`<form onSubmit=${e => { e.preventDefault(); act({ type: 'write', clues: list.map(x => x.trim()) }); }}>
    <p>${name(v.guesser)}に伝わるヒントを${v.per === 2 ? '2つ、それぞれ' : ''}1語で。ほかの人と同じ言葉は消えます。</p>
    ${list.map((x, i) => html`<input class="clue" aria-label=${`ヒント${i + 1}`} value=${x} maxlength="20" autocomplete="off" placeholder="ヒント" onInput=${e => setT(o => o.map((y, j) => j === i ? e.target.value : y))} />`)}
    <button class="btn main big" disabled=${list.some(x => !x.trim())}>ヒントを出す</button>
    ${!v.done.length && html`<button type="button" class="link" onClick=${() => act({ type: 'swap' })}>お題が難しいので変える</button>`}</form>`;
}
function Guess({ v, act }) {
  const [g, setG] = useState('');
  return html`<form onSubmit=${e => { e.preventDefault(); act({ type: 'guess', text: g }); }}><input class="clue" aria-label="答え" value=${g} maxlength="30" autocomplete="off" placeholder="答えは？" onInput=${e => setG(e.target.value)} />
    <button class="btn main big" disabled=${!g.trim()}>答える</button><button type="button" class="link" onClick=${() => act({ type: 'pass' })}>わからないのでパス</button></form>`;
}
const Cards = ({ v, name, toggle }) => html`<div class="cards">${v.cards.map((c, i) => html`<${toggle ? 'button' : 'div'} key=${i} class=${`card ${c.out ? 'out' : ''}`} aria-pressed=${toggle ? String(c.out) : undefined} onClick=${toggle && (() => toggle(i, !c.out))}><span>${c.text}</span><small>${name(c.by)}${c.out ? `・${c.why}` : ''}</small></${toggle ? 'button' : 'div'}>`)}</div>`;

export function WordsUI({ v, isHost, name, on, act, send }) {
  const G = v.role === 'guesser', H = v.role === 'hinter', gn = name(v.guesser);
  if (v.phase === 'end') {
    const r = v.score / v.total, msg = r === 1 ? '全問正解。心が通じ合っています。' : r >= .7 ? '見事な連携です。' : r >= .4 ? 'なかなかの息の合い方。次はもっといけます。' : 'かぶりすぎました。もう一度どうぞ。';
    return html`<main class="words"><div class="final"><small>${v.total}問中</small><strong>${v.score}</strong><p>${msg}</p></div>
      <ol class="hist">${v.history.map(h => html`<li class=${h.outcome}><b>${h.topic}</b><span>${name(h.guesser)}：${h.outcome === 'pass' ? 'パス' : h.guess}</span></li>`)}</ol>
      ${isHost ? html`<div class="row"><button class="btn main" onClick=${() => send({ t: 'start' })}>もう一度</button><button class="btn" onClick=${() => send({ t: 'lobby' })}>ロビーへ</button></div>` : html`<p>ホストが次を決めるのを待っています。</p>`}</main>`;
  }
  const wait = v.phase === 'write' ? v.order.filter(p => p !== v.guesser && !v.done.includes(p)) : v.phase === 'guess' ? [v.guesser] : [];
  const stuck = isHost && (v.phase === 'write' ? v.done.length > 0 && wait.some(p => !on(p)) : v.phase === 'guess' ? !on(v.guesser) : ['check', 'judge'].includes(v.phase) && v.order.every(p => p === v.guesser || !on(p)));
  return html`<main class="words" key=${v.history.length}>
    <div class="score"><span>正解 <b>${v.score}</b></span><span>${v.history.length + (v.phase === 'result' ? 0 : 1)}問目・残り ${v.left}</span></div>
    <div class=${`topic ${G && !v.topic ? 'hidden' : ''}`}>${v.topic ? html`<small>お題</small><strong>${v.topic[0]}</strong>${v.topic[0] !== v.topic[1] && html`<small>${v.topic[1]}</small>`}` : html`<small>${G ? 'あなたが回答者' : `回答者は${gn}`}</small><strong>？</strong>`}</div>
    ${v.phase === 'write' && (H ? html`<${Write} v=${v} act=${act} name=${name} />` : html`<p>みんながヒントを書いています。${G ? 'お題は見えません。' : ''}</p>`)}
    ${v.phase === 'write' && html`<ul class="people">${v.order.filter(p => p !== v.guesser).map(p => html`<li class=${v.done.includes(p) ? 'ok' : ''}>${name(p)}<i>${v.done.includes(p) ? '出した' : on(p) ? '考え中' : '切断中'}</i></li>`)}</ul>`}
    ${v.phase === 'check' && (H ? html`<p>意味や読みが同じヒントは、タップして消してください。相談してOKなら公開します。</p><${Cards} v=${v} name=${name} toggle=${(i, out) => act({ type: 'toggle', i, out })} /><button class="btn main big" onClick=${() => act({ type: 'open' })}>${gn}に公開する</button>` : html`<p>ヒントのかぶりを確認しています。</p>`)}
    ${(v.phase === 'guess' || v.phase === 'judge') && html`${v.cards.some(c => !c.out) ? null : html`<p>ヒントが全部消えてしまいました。</p>`}<${Cards} v=${v} name=${name} />${!H && v.outCount > 0 && html`<p>かぶりなどで${v.outCount}枚が消えました。</p>`}`}
    ${v.phase === 'guess' && (G ? html`<${Guess} v=${v} act=${act} />` : html`<p>${gn}が考えています。</p>`)}
    ${v.phase === 'judge' && html`<p class="said">${gn}の答え<b>${v.guess}</b></p>${H ? html`<p>お題と同じ意味なら正解にしてください。</p><div class="row"><button class="btn main" onClick=${() => act({ type: 'judge', ok: true })}>正解にする</button><button class="btn" onClick=${() => act({ type: 'judge', ok: false })}>不正解</button></div>` : html`<p>ヒント役が判定しています。</p>`}`}
    ${v.phase === 'result' && html`<div class=${`stamp ${OUT[v.outcome][1]}`}>${OUT[v.outcome][0]}</div>${v.guess && html`<p class="said">${gn}の答え<b>${v.guess}</b></p>`}${v.lost && html`<p>不正解のため、残りのお題が1つ減りました。</p>`}<${Cards} v=${v} name=${name} />${v.role !== 'watch' && html`<button class="btn main big" onClick=${() => act({ type: 'next' })}>${v.left ? '次のお題へ' : '結果を見る'}</button>`}`}
    ${v.role === 'watch' && html`<p>観戦中です。次のゲームから参加できます。</p>`}
    ${stuck && html`<button class="btn" onClick=${() => act({ type: 'force' })}>切断した人を待たずに進める</button>`}
  </main>`;
}
export const WordsOptions = ({ s, set, disabled }) => html`<div class="options"><label>お題の数<select disabled=${disabled} value=${s.opt.total || 10} onChange=${e => set({ total: +e.target.value })}><option value="5">5問</option><option value="10">10問</option><option value="13">13問</option></select></label></div>`;
export const WordsRules = () => html`<div><p>全員で協力して、正解数を伸ばすゲームです。回答者は毎回交代します。</p>
  <ul><li>回答者以外の全員にお題が見えます。相談せずに、ヒントを1語ずつ書きます。3人で遊ぶときは1人2つ書きます。</li>
  <li>同じヒントはすべて消えます。ひらがなとカタカナの違いは自動で見つけます。「犬」と「いぬ」のような同じ言葉は、公開前に手で消してください。</li>
  <li>お題そのもの、読みだけ変えたもの、造語や外国語への直訳は使えません。</li>
  <li>回答者は残ったヒントから1回だけ答えます。パスなら次へ進み、不正解だと残りのお題も1つ減ります。</li></ul></div>`;
