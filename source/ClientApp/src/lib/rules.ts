import type { CountLevel, GameId } from '../services/IGameClient';

interface Rule { host: string[]; phone: string; scoring: string }

/** Rules shown on the host rules card (long) and on phones (short). */
const RULES: Record<GameId, Rule> = {
  count: {
    host: ['羊群會從兩邊用不同速度跳過中間的木柵欄', '往右跑的羊 +1，往左跑的羊 −1，黃金羊 +2', '用手機的按鍵邊看邊加減，羊跑完後 10 秒內送出總數', '最接近正確答案的前 10 名得分'],
    phone: '看大螢幕：往右 +1、往左 −1、黃金羊 +2，數完送出總數。',
    scoring: '最接近的前 10 名得分',
  },
  herd: {
    host: ['每題沒有標準答案，選你覺得「最多人會選」的那一個', '選到全場最多人選的答案，跟對羊群就得分', '每題 8 秒，兩個答案一樣多人選時都算多數'],
    phone: '別選你自己最愛的，選你覺得全場最多人會選的那一個！',
    scoring: '每跟對羊群一題得 20 分',
  },
  race: {
    host: ['用力搖手機，讓你的羊往前衝', '最先衝過終點彩帶的前 10 名得分', '限時 30 秒', '先在手機上按「允許偵測搖晃」'],
    phone: '先按下面的按鈕允許偵測搖晃，開始後用力搖手機，讓你的羊衝向終點。',
    scoring: '前 10 名抵達者得分',
  },
  shear: {
    host: ['全場一起剪大綿羊的毛', '狂點手機上的大剪刀，剪越多撮越前面', '限時 20 秒'],
    phone: '開始後狂點大剪刀，20 秒內剪最多撮的前 10 名得分。',
    scoring: '剪最多的前 10 名得分',
  },
  circle: {
    host: ['在手機畫面上一筆畫出一個圓', '系統依圓的平滑度、是否畫滿一圈打分數（滿分 100）', '30 秒內可以重畫，取最高分'],
    phone: '手指不離開螢幕，一筆畫出最圓的圓。可以重畫，取最高分。',
    scoring: '最圓的前 10 名得分',
  },
};

/** 數羊 關卡一: no golden sheep yet */
const COUNT_ONE: Rule = {
  host: ['羊群會從兩邊用不同速度跳過中間的木柵欄', '往右跑的羊 +1，往左跑的羊 −1', '用手機的按鍵邊看邊加減，羊跑完後 10 秒內送出總數', '最接近正確答案的前 10 名得分'],
  phone: '看大螢幕：往右 +1、往左 −1，數完送出總數。',
  scoring: '最接近的前 10 名得分',
};

export const rulesOf = (game: GameId, level: CountLevel): Rule => (game === 'count' && level === 1 ? COUNT_ONE : RULES[game]);
