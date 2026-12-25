// ゲーム一覧。新しいゲームは logic.js（setup / act / view / isOver / meta）と ui.js を作って1行足す。
import * as chase from './chase/logic.js';
import * as words from './words/logic.js';
export const GAMES = {
  chase: { logic: chase, name: '怪盗と終電', kana: 'かいとうとしゅうでん', tag: '見えない怪盗を、街じゅうで追いつめる', time: '30〜45分' },
  words: { logic: words, name: 'カブリナシ', kana: 'かぶりなし', tag: 'ヒントがかぶったら消える、協力ことば当て', time: '20分' },
};
