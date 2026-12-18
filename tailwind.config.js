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
          '"Dela Gothic One"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Noto Sans SC"',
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
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-7px)' },
          '40%': { transform: 'translateX(7px)' },
          '60%': { transform: 'translateX(-5px)' },
          '80%': { transform: 'translateX(4px)' },
        },
        rejectNudge: {
          '0%, 100%': { transform: 'translateX(0) scale(1)' },
          '18%': { transform: 'translateX(-6px) rotate(-1.6deg) scale(0.96)' },
          '42%': { transform: 'translateX(6px) rotate(1.4deg) scale(0.98)' },
          '68%': { transform: 'translateX(-4px) rotate(-0.8deg) scale(0.99)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.92) translateY(8px)' },
          '65%': { opacity: '1', transform: 'scale(1.015) translateY(-1px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        tileSelect: {
          '0%': { transform: 'scale(0.93) translateY(1px)' },
          '52%': { transform: 'scale(1.045) translateY(-6px)' },
          '100%': { transform: 'scale(1.02) translateY(-4px)' },
        },
        tileSheen: {
          '0%': { transform: 'translateX(-140%) skewX(-22deg)', opacity: '0' },
          '25%': { opacity: '0.55' },
          '100%': { transform: 'translateX(220%) skewX(-22deg)', opacity: '0' },
        },
        badgePop: {
          '0%': { opacity: '0', transform: 'scale(0.25) rotate(-18deg)' },
          '65%': { opacity: '1', transform: 'scale(1.22) rotate(6deg)' },
          '100%': { opacity: '1', transform: 'scale(1) rotate(0deg)' },
        },
        readyBump: {
          '0%, 100%': { transform: 'scale(1)' },
          '40%': { transform: 'scale(1.08)' },
        },
        shufflePop: {
          '0%': { opacity: '0.72', transform: 'scale(0.92) rotate(-1deg)' },
          '100%': { opacity: '1', transform: 'scale(1) rotate(0deg)' },
        },
        tileJump: {
          '0%, 100%': { transform: 'translateY(-4px) scale(1.02)' },
          '45%': { transform: 'translateY(-15px) scale(1.06)' },
        },
        heartBreak: {
          '0%': { transform: 'scale(1)' },
          '30%': { transform: 'scale(1.35) rotate(-14deg)' },
          '65%': { transform: 'scale(0.7) rotate(10deg)' },
          '100%': { transform: 'scale(0.75) rotate(0deg)' },
        },
      },
      animation: {
        shake: 'shake 0.44s cubic-bezier(.36,.07,.19,.97) both',
        'reject-nudge': 'rejectNudge 0.36s cubic-bezier(.36,.07,.19,.97) both',
        'pop-in': 'popIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'tile-select': 'tileSelect 0.26s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'tile-sheen': 'tileSheen 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'badge-pop': 'badgePop 0.28s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
        'ready-bump': 'readyBump 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'shuffle-pop': 'shufflePop 0.24s cubic-bezier(0.22, 1, 0.36, 1) both',
        'tile-jump': 'tileJump 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
        'heart-break': 'heartBreak 0.42s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
