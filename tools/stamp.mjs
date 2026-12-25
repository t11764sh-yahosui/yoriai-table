// index.html に版番号を書き込む。更新直後に、ブラウザに残った古いファイルと新しいファイルが混ざって
// 動かなくなるのを防ぐ。js / css / ゲームを変えたら、公開前に npm run stamp を実行する
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const files = ['js', 'games', 'vendor'].flatMap(d => readdirSync(new URL(d + '/', root), { recursive: true }).map(f => `${d}/${f}`.replaceAll('\\', '/'))).filter(f => f.endsWith('.js')).sort();
const h = createHash('sha256'); for (const f of [...files, 'style.css']) h.update(f).update(readFileSync(new URL(f, root), 'utf8').replaceAll('\r\n', '\n'));
const v = h.digest('hex').slice(0, 8), mods = files.filter(f => f !== 'vendor/peerjs.min.js');
const old = readFileSync(new URL('index.html', root), 'utf8');
const html = old
  .replace(/<!-- stamp -->[^]*<!-- \/stamp -->/, `<!-- stamp -->\n<meta name="version" content="${v}">\n<link rel="stylesheet" href="style.css?v=${v}">\n<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(mods.map(f => ['./' + f, `./${f}?v=${v}`])) })}</script>\n<!-- /stamp -->`)
  .replace(/<!-- scripts -->[^]*<!-- \/scripts -->/, `<!-- scripts -->\n<script src="vendor/peerjs.min.js?v=${v}"></script>\n<script type="module" src="js/app.js?v=${v}"></script>\n<!-- /scripts -->`);
if (process.argv.includes('--check')) { if (html !== old) { console.error('index.html の版番号が古い。npm run stamp を実行してください'); process.exit(1); } }
else { writeFileSync(new URL('index.html', root), html); console.log('version', v); }
