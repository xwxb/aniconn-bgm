/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/client/**/*.{ts,tsx}', './src/shared/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Noto Sans SC"',
          '"Microsoft YaHei"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        display: [
          '"Archivo Black"',
          '"Smiley Sans Oblique"',
          '"Noto Sans SC"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
        ],
      },
      colors: {
        bgm: {
          pink: '#F09199',
          'pink-dark': '#D86C76',
          ink: '#18181B',
          paper: '#FAF8F5',
        },
      },
      keyframes: {
        shake: {
          '0%, 100%': { transform: 'translateX(0) scale(1, 1)' },
          '18%': { transform: 'translateX(-8px) scale(1.03, 0.97)' },
          '38%': { transform: 'translateX(8px) scale(0.98, 1.02)' },
          '58%': { transform: 'translateX(-5px) scale(1.01, 0.99)' },
          '78%': { transform: 'translateX(4px)' },
        },
        rejectNudge: {
          '0%, 100%': { transform: 'translateX(0) scale(1, 1)' },
          '18%': { transform: 'translateX(-6px) rotate(-1.8deg) scale(1.04, 0.94)' },
          '44%': { transform: 'translateX(6px) rotate(1.5deg) scale(0.97, 1.02)' },
          '72%': { transform: 'translateX(-3px) rotate(-0.7deg) scale(1.01, 0.99)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.92) translateY(8px)' },
          '65%': { opacity: '1', transform: 'scale(1.015) translateY(-1px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        // 真实挤压拉伸（Squash & Stretch）：蓄力压扁 → 纵拉跃起 → 过冲回弹 → 落稳
        tileSelect: {
          '0%': { transform: 'scale(1.05, 0.91) translateY(2px)' },
          '42%': { transform: 'scale(0.96, 1.07) translateY(-7px)' },
          '74%': { transform: 'scale(1.03, 0.98) translateY(-3px)' },
          '100%': { transform: 'scale(1.02, 1.02) translateY(-5px)' },
        },
        tileSheen: {
          '0%': { transform: 'translateX(-140%) skewX(-22deg)', opacity: '0' },
          '25%': { opacity: '0.6' },
          '100%': { transform: 'translateX(220%) skewX(-22deg)', opacity: '0' },
        },
        hitFlash: {
          '0%': { opacity: '0.9' },
          '100%': { opacity: '0' },
        },
        badgePop: {
          '0%': { opacity: '0', transform: 'scale(0.25) rotate(-20deg)' },
          '62%': { opacity: '1', transform: 'scale(1.24) rotate(7deg)' },
          '100%': { opacity: '1', transform: 'scale(1) rotate(0deg)' },
        },
        readyBump: {
          '0%, 100%': { transform: 'scale(1, 1)' },
          '38%': { transform: 'scale(1.08, 0.95)' },
          '70%': { transform: 'scale(0.98, 1.04)' },
        },
        shufflePop: {
          '0%': { opacity: '0.7', transform: 'scale(1.04, 0.92) rotate(-1.2deg)' },
          '60%': { opacity: '1', transform: 'scale(0.98, 1.03) rotate(0.5deg)' },
          '100%': { opacity: '1', transform: 'scale(1, 1) rotate(0deg)' },
        },
        cardDeal: {
          '0%': { opacity: '0', transform: 'translateY(14px) scale(0.92, 1.06)' },
          '68%': { opacity: '1', transform: 'translateY(-2px) scale(1.02, 0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1, 1)' },
        },
        tileJump: {
          '0%': { transform: 'translateY(-4px) scale(1.06, 0.92)' },
          '42%': { transform: 'translateY(-18px) scale(0.95, 1.09)' },
          '78%': { transform: 'translateY(-2px) scale(1.04, 0.96)' },
          '100%': { transform: 'translateY(-4px) scale(1.02, 1.02)' },
        },
        bannerSlam: {
          '0%': { opacity: '0', transform: 'translateY(-12px) scale(0.95, 1.08)' },
          '58%': { opacity: '1', transform: 'translateY(2px) scale(1.03, 0.95)' },
          '82%': { opacity: '1', transform: 'translateY(-1px) scale(0.995, 1.01)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1, 1)' },
        },
        boardThump: {
          '0%, 100%': { transform: 'translateY(0)' },
          '35%': { transform: 'translateY(3.5px)' },
          '70%': { transform: 'translateY(-1px)' },
        },
        boardShake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-4px)' },
          '45%': { transform: 'translateX(4px)' },
          '70%': { transform: 'translateX(-2.5px)' },
          '88%': { transform: 'translateX(2px)' },
        },
        heartBreak: {
          '0%': { transform: 'scale(1)' },
          '28%': { transform: 'scale(1.42) rotate(-16deg)' },
          '65%': { transform: 'scale(0.68) rotate(12deg)' },
          '100%': { transform: 'scale(0.75) rotate(0deg)' },
        },
      },
      animation: {
        shake: 'shake 0.44s cubic-bezier(.36,.07,.19,.97) both',
        'reject-nudge': 'rejectNudge 0.36s cubic-bezier(.36,.07,.19,.97) both',
        'pop-in': 'popIn 0.3s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'tile-select': 'tileSelect 0.3s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'tile-sheen': 'tileSheen 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'hit-flash': 'hitFlash 0.24s ease-out forwards',
        'badge-pop': 'badgePop 0.28s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
        'ready-bump': 'readyBump 0.32s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'shuffle-pop': 'shufflePop 0.26s cubic-bezier(0.22, 1, 0.36, 1) both',
        'card-deal': 'cardDeal 0.32s cubic-bezier(0.22, 1, 0.36, 1) both',
        'tile-jump': 'tileJump 0.42s cubic-bezier(0.22, 1, 0.36, 1)',
        'banner-slam': 'bannerSlam 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'board-thump': 'boardThump 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
        'board-shake': 'boardShake 0.26s cubic-bezier(.36,.07,.19,.97)',
        'heart-break': 'heartBreak 0.44s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
