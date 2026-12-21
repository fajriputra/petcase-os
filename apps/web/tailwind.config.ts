import type { Config } from 'tailwindcss';

/**
 * Token desain PetCare OS.
 * Palet hangat-klinis: kertas tulang (paper), tinta hijau gelap (ink/forest), dan satu warna aksen tanah liat (clay).
 * Sengaja tanpa gradien ungu/biru, tanpa kaca (glassmorphism), dan tanpa bayangan tebal — pemisahan memakai garis tipis.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: '#F5F2EA',
          deep: '#ECE7DB',
        },
        ink: {
          DEFAULT: '#17211D',
          soft: '#47524C',
          mute: '#6E7A73',
        },
        line: {
          DEFAULT: '#DDD7C8',
          strong: '#C4BDAA',
        },
        forest: {
          50: '#EAF3EF',
          100: '#D0E5DC',
          200: '#A6CDBF',
          500: '#1E8069',
          600: '#14705C',
          700: '#0F5C4B',
          800: '#0B4538',
          900: '#0A2F27',
          950: '#06201A',
        },
        clay: {
          50: '#FBF0EA',
          500: '#C8501F',
          600: '#A94218',
        },
        danger: {
          50: '#FEF3F2',
          100: '#FEE4E2',
          500: '#D92D20',
          600: '#B42318',
        },
        warn: {
          50: '#FFF8E6',
          600: '#9A5B05',
        },
        ok: {
          50: '#EAF6EE',
          600: '#0E7A43',
        },
      },
      fontFamily: {
        sans: [
          '"Segoe UI Variable Text"',
          '"Segoe UI"',
          'system-ui',
          '-apple-system',
          'Roboto',
          '"Helvetica Neue"',
          'sans-serif',
        ],
        display: ['"Iowan Old Style"', '"Palatino Linotype"', 'Palatino', 'Georgia', 'serif'],
        mono: ['ui-monospace', '"Cascadia Code"', '"SF Mono"', 'Consolas', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '6px',
        md: '8px',
        lg: '12px',
        xl: '14px',
        '2xl': '18px',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0.6', transform: 'translateY(100%)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0.6', transform: 'translateX(28px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 240ms ease-out both',
        'fade-in': 'fade-in 180ms ease-out both',
        'slide-up': 'slide-up 260ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-in-right': 'slide-in-right 240ms cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [],
};

export default config;
