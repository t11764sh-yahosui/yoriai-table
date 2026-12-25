// ゲーム一覧。新しいゲームは logic.js・bot.js・ui.js を作って、ここと js/app.js の UI に足す。
import * as chase from './chase/logic.js';
import * as words from './words/logic.js';
import * as yukagen from './yukagen/logic.js';
import { bot as chaseBot } from './chase/bot.js';
import { bot as wordsBot } from './words/bot.js';
import { bot as yukagenBot } from './yukagen/bot.js';
export const GAMES = {
  chase: { logic: chase, bot: chaseBot, name: '怪盗と終電', tag: '見えない怪盗を、街じゅうで追いつめる', time: '30〜45分' },
  words: { logic: words, bot: wordsBot, name: 'カブリナシ', tag: 'ヒントがかぶったら消える、協力ことば当て', time: '20分' },
  yukagen: { logic: yukagen, bot: yukagenBot, name: '湯かげんトーク', tag: '秘密の温度を、たとえ話だけで並べる', time: '15分' },
};
