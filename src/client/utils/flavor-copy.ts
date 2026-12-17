import type { DifficultyLevel } from '../../shared/schema';
import type { Lang } from './i18n';

/**
 * 将 YYYY-MM-DD 格式化为真实期号：中文 20261213期，国际模式 #20261213
 */
export function formatIssueLabel(dateStr: string, lang: Lang = 'zh'): string {
  const compact = dateStr.replace(/-/g, '');
  return lang === 'en' ? `#${compact}` : `${compact}期`;
}

export interface VerdictCopy {
  badge: string;
  headline: string;
  subline: string;
  tone: 'perfect' | 'win' | 'clutch' | 'near' | 'mid' | 'wipe';
}

function pickSeeded<T>(list: readonly T[], seedNum: number): T {
  return list[Math.abs(seedNum) % list.length];
}

/**
 * P5R 式多梯度结算评语引擎（支持中/英双语）：严格按通关/失误/解开组数分层
 */
export function getVerdictCopy(params: {
  status: 'won' | 'lost';
  mistakesLeft: number;
  maxMistakes: number;
  solvedCount: number;
  guessCount: number;
  hintsUsed: number;
  seedNum: number;
  lang?: Lang;
}): VerdictCopy {
  const {
    status,
    mistakesLeft,
    maxMistakes,
    solvedCount,
    guessCount,
    hintsUsed,
    seedNum,
    lang = 'zh',
  } = params;

  if (lang === 'en') {
    if (status === 'won') {
      if (mistakesLeft === maxMistakes && hintsUsed === 0) {
        return pickSeeded(
          [
            {
              badge: 'PERFECT CLEAR',
              headline: 'Flawless Sweep! God-Tier Radar',
              subline: 'Zero mistakes, zero hints—every single red herring dodged cleanly.',
              tone: 'perfect',
            },
            {
              badge: 'S+ RANK',
              headline: 'Untouched! Instant 4-for-4 Read',
              subline: 'Locked onto every hidden link on the first shot.',
              tone: 'perfect',
            },
          ],
          seedNum,
        );
      }
      if (mistakesLeft === maxMistakes) {
        return {
          badge: 'CLEAN WIN',
          headline: 'Zero Mistakes! Smooth Deduction',
          subline: 'Used a hint wisely and swept the board without losing a heart.',
          tone: 'perfect',
        };
      }
      if (mistakesLeft === 1) {
        return pickSeeded(
          [
            {
              badge: 'CLUTCH!!',
              headline: 'Last-Heart Comeback! Pure Protagonist Armor',
              subline: 'One slip away from defeat, yet you pulled the truth back at the buzzer.',
              tone: 'clutch',
            },
            {
              badge: 'LAST STAND',
              headline: 'Clutch Clear on 1 HP!',
              subline: 'Heart-pounding finish—definitely worthy of a share poster.',
              tone: 'clutch',
            },
          ],
          seedNum,
        );
      }
      return pickSeeded(
        [
          {
            badge: 'CLEAR!',
            headline: 'All 4 Links Cracked!',
            subline: 'A few bumps along the way, but your otaku intuition came through.',
            tone: 'win',
          },
          {
            badge: 'MISSION COMPLETE',
            headline: 'Board Cleared! Solid Read',
            subline: 'Drop your visual poster in the group chat and compare picks.',
            tone: 'win',
          },
        ],
        seedNum,
      );
    }

    if (guessCount === 0) {
      return {
        badge: 'SPOILER',
        headline: 'Peeked Straight at the Answers',
        subline: 'Studying today’s twists—take a swing at tomorrow’s board first!',
        tone: 'wipe',
      };
    }
    if (solvedCount === 3) {
      return pickSeeded(
        [
          {
            badge: 'SO CLOSE',
            headline: 'Heartbreaker! Just One Group Short',
            subline: '3/4 cleared before the final trap got you—so close to victory.',
            tone: 'near',
          },
          {
            badge: '3/4 CLEAR',
            headline: 'Right at the Finish Line!',
            subline: 'Almost had the whole board—come back tomorrow for revenge.',
            tone: 'near',
          },
        ],
        seedNum,
      );
    }
    if (solvedCount >= 1) {
      return {
        badge: `${solvedCount}/4 CLEAR`,
        headline: 'Halfway There, Trapped Mid-Run',
        subline: 'You cracked part of the puzzle, but the remaining links were sneaky.',
        tone: 'mid',
      };
    }
    return pickSeeded(
      [
        {
          badge: 'WIPEOUT',
          headline: 'Total Wipeout! Zero Wavelength Today',
          subline: '0/4 solved—time to binge a couple episodes and recharge.',
          tone: 'wipe',
        },
        {
          badge: '0/4 MISS',
          headline: 'Completely Outplayed by the Board',
          subline: 'Not a single group fell—check the reveal below for the plot twists.',
          tone: 'wipe',
        },
      ],
      seedNum,
    );
  }

  // --- 中文 P5R 文案 ---
  if (status === 'won') {
    if (mistakesLeft === maxMistakes && hintsUsed === 0) {
      return pickSeeded(
        [
          {
            badge: 'PERFECT CLEAR',
            headline: '无伤一穿四！神之眼认证',
            subline: '零失误零提示全破，动画监督看了都要给你递脚本。',
            tone: 'perfect',
          },
          {
            badge: 'FLAWLESS',
            headline: '满血速通！二次元雷达爆表',
            subline: '陷阱全被你一眼看穿，这盘简直是降维打击。',
            tone: 'perfect',
          },
          {
            badge: 'S+ RANK',
            headline: '一击必杀！全暗线零错破译',
            subline: '每一组都踩在正确答案的正中心，今天你是天选老饕。',
            tone: 'perfect',
          },
        ],
        seedNum,
      );
    }

    if (mistakesLeft === maxMistakes) {
      return pickSeeded(
        [
          {
            badge: 'CLEAN WIN',
            headline: '思路极顺！零失误优雅收网',
            subline: '善用线索稳稳推进，一滴血都没掉就拿下全组。',
            tone: 'perfect',
          },
          {
            badge: 'NO MISS',
            headline: '稳如老狗！全场零失误通关',
            subline: '借了点提示的光，但推理节奏拿捏得死死的。',
            tone: 'perfect',
          },
        ],
        seedNum,
      );
    }

    if (mistakesLeft === 1) {
      return pickSeeded(
        [
          {
            badge: 'CLUTCH!!',
            headline: '丝血反杀！！主角光环拉满',
            subline: '就在快要翻车的前一秒极限锁血，这波节目效果拉满。',
            tone: 'clutch',
          },
          {
            badge: 'LAST STAND',
            headline: '绝境翻盘！最后一口气拿下了',
            subline: '心脏差点停跳，但最后一轮硬是把真相拽了回来。',
            tone: 'clutch',
          },
        ],
        seedNum,
      );
    }

    return pickSeeded(
      [
        {
          badge: 'CLEAR!',
          headline: '暗线全破！漂亮拿下今日份',
          subline: '虽然中途踩了点小坑，但还是稳稳看穿了所有关联。',
          tone: 'win',
        },
        {
          badge: 'MISSION COMPLETE',
          headline: '顺利通关！老二次元的底气',
          subline: '有点波折才够味，快把战绩图甩进群里对对答案。',
          tone: 'win',
        },
      ],
      seedNum,
    );
  }

  if (guessCount === 0) {
    return {
      badge: 'SPOILER',
      headline: '直接翻开了标准答案',
      subline: '先偷看一眼今天的脑洞，明天记得先蒙两组再说！',
      tone: 'wipe',
    };
  }

  if (solvedCount === 3) {
    return pickSeeded(
      [
        {
          badge: 'SO CLOSE',
          headline: '真·惜败！就差最后一组收官',
          subline: '3/4 倒在终点线前，今天这套压轴陷阱确实阴险。',
          tone: 'near',
        },
        {
          badge: '3/4 CLEAR',
          headline: '一步之遥！只差临门一脚',
          subline: '已经破译了大半盘面，明天一定连本带利赢回来。',
          tone: 'near',
        },
      ],
      seedNum,
    );
  }

  if (solvedCount >= 1) {
    return pickSeeded(
      [
        {
          badge: `${solvedCount}/4 CLEAR`,
          headline: '摸到了半边真相，但陷阱太深',
          subline: '解开了部分暗线，剩下的几张牌确实容易让人走神。',
          tone: 'mid',
        },
        {
          badge: 'HALFWAY',
          headline: '半程折戟！线索断在半路上了',
          subline: '不妨点开下面的答案看看，说不定会拍大腿“原来如此”！',
          tone: 'mid',
        },
      ],
      seedNum,
    );
  }

  return pickSeeded(
    [
      {
        badge: 'WIPEOUT',
        headline: '全军覆没！今天脑电波完全没对上',
        subline: '一组都没拆出来…先去补两集番回回血，明日再战！',
        tone: 'wipe',
      },
      {
        badge: '0/4 MISS',
        headline: '颗粒无收！被 16 宫格狠狠拿捏了',
        subline: '乱拳没能打死老师傅，看看下面的揭晓找找手感吧。',
        tone: 'wipe',
      },
    ],
    seedNum,
  );
}

const ONE_AWAY_NORMAL = {
  zh: [
    '差一个！！3 张全对，有 1 个内鬼混进来了！',
    'ONE AWAY!! 你离真相只差一根呆毛的距离！',
    '就差临门一脚！快排查一下是不是踩到诱导陷阱了！',
    '3/4 命中！把那个格格不入的家伙揪出来！',
  ],
  en: [
    'ONE AWAY!! 3 right, 1 impostor sneaked in!',
    'SO CLOSE! Swap out the lone red herring!',
    '3/4 MATCH! One tile doesn’t belong here!',
  ],
};

const ONE_AWAY_STREAK = {
  zh: [
    '又双叒差一个！！这个内鬼到底藏在哪里啊！',
    '连续 ONE AWAY！血压上来了，深呼吸再换一张！',
  ],
  en: [
    'ONE AWAY AGAIN!! Where is that impostor hiding?!',
    'Back-to-back 3/4! Deep breath and swap one tile!',
  ],
};

const TWO_TWO_LINES = {
  zh: [
    '2 + 2 对半开！你同时摸到了两条暗线的边！',
    '刚好两张一组、两张另一组，试着把它们拆开！',
  ],
  en: [
    '2 + 2 Split! You’ve got half of two different groups.',
    'Two from one group, two from another—try splitting them!',
  ],
};

const FOUR_DODGE_LINES = {
  zh: [
    '四组各抽一张…某种意义上也是天选避雷针！',
    '完美避开所有正确答案！换个脑洞再试一次～',
    '4 张牌来自 4 个不同世界，这命中率也是没谁了！',
  ],
  en: [
    'One from each of the 4 groups… impressive dodge!',
    '4 tiles from 4 completely different worlds—try a fresh angle!',
  ],
};

const DUPLICATE_LINES = {
  zh: [
    '这组你刚试过啦，不扣心，换个思路试试！',
    '一模一样的组合已经交过了，再换张牌吧～',
  ],
  en: [
    'Already tried that exact combo—no heart lost!',
    'Duplicate guess! Swap at least one tile.',
  ],
};

const SOLVE_BY_LEVEL: Record<Lang, Record<DifficultyLevel, readonly string[]>> = {
  zh: {
    0: ['轻松拿下入门组！热身完毕～', '直球暗线秒破！继续保持手感！'],
    1: ['漂亮！进阶暗线精准命中！', '嗅觉很敏锐，这一组稳稳收入囊中！'],
    2: ['老饕水准！这条暗线都被你揪出来了！', '厉害！连这组进阶题都难不倒你！'],
    3: ['神了！！最硬核的紫色压轴组直接破译！', '居然把最阴险的硬核陷阱先拆了，狠人！'],
  },
  en: {
    0: ['Clean warm-up! Group cracked!', 'Easy read—nice start!'],
    1: ['Nice catch! Tricky link solved!', 'Sharp instincts—group locked in!'],
    2: ['Deep cut knowledge! Nailed it!', 'Veteran read—group cleared!'],
    3: ['Unreal!! You cracked the Purple Expert group!', 'Sniped the hardest trap group!'],
  },
};

function randomFrom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const FlavorToast = {
  oneAway: (isConsecutive: boolean, lang: Lang = 'zh') =>
    randomFrom(isConsecutive ? ONE_AWAY_STREAK[lang] : ONE_AWAY_NORMAL[lang]),
  twoTwo: (lang: Lang = 'zh') => randomFrom(TWO_TWO_LINES[lang]),
  fourDodge: (lang: Lang = 'zh') => randomFrom(FOUR_DODGE_LINES[lang]),
  duplicate: (lang: Lang = 'zh') => randomFrom(DUPLICATE_LINES[lang]),
  solvedGroup: (level: DifficultyLevel, category: string, lang: Lang = 'zh') =>
    lang === 'en'
      ? `${randomFrom(SOLVE_BY_LEVEL.en[level])} — ${category}`
      : `${randomFrom(SOLVE_BY_LEVEL.zh[level])}「${category}」`,
  normalMiss: (lang: Lang = 'zh') =>
    lang === 'en'
      ? 'Not quite—look closer for the hidden connection!'
      : '不对哦，再仔细琢磨一下它们之间的暗线～',
  hintApplied: (lang: Lang = 'zh') =>
    lang === 'en'
      ? 'Highlighted 2 tiles from the same group—find the other 2!'
      : '已为你锁定同一暗线的 2 张牌，试着找出剩下 2 张！',
};
