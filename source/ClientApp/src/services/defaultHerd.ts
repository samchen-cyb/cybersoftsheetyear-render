import type { HerdQuestion } from './IGameClient';

// 羊群心理學預設 5 題（與 Server/Game/DefaultHerd.cs 相同）。沒有標準答案，選到最多人選的就得分。
export const DEFAULT_HERD: HerdQuestion[] = [
  { id: 'h01', text: '尾牙最想抽到哪一種獎品？', options: ['現金紅包', '特休假', '最新手機', '出國機票'] },
  { id: 'h02', text: '午餐便當的主菜，你會選？', options: ['排骨', '雞腿', '魚排', '素食'] },
  { id: 'h03', text: '冬天進補，你站哪一邊？', options: ['羊肉爐', '薑母鴨'] },
  { id: 'h04', text: '手搖飲的甜度？', options: ['全糖', '半糖', '微糖', '無糖'] },
  { id: 'h05', text: '開會開到一半，你最常在？', options: ['認真做筆記', '默默點頭', '偷回訊息', '想晚餐吃什麼'] },
];
