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
          '20%': { transform: 'translateX(-6px)' },
          '40%': { transform: 'translateX(6px)' },
          '60%': { transform: 'translateX(-4px)' },
          '80%': { transform: 'translateX(4px)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.94) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        tileJump: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      animation: {
        shake: 'shake 0.42s cubic-bezier(.36,.07,.19,.97) both',
        'pop-in': 'popIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'tile-jump': 'tileJump 0.35s ease-in-out',
      },
    },
  },
  plugins: [],
};
