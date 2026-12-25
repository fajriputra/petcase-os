import type { Config } from 'tailwindcss';

/**
 * Token desain & sistem animasi Pawsnora.
 * Palet hangat-klinis: kertas tulang (paper), tinta hijau gelap (ink/forest), dan aksen tanah liat (clay).
 * Animasi menggunakan kurva spring halus (cubic-bezier(0.22, 1, 0.36, 1)) untuk nuansa mobile app yang responsif.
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
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(4px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'slide-up': {
          '0%': { opacity: '0.5', transform: 'translateY(100%)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'sheet-up': {
          '0%': { opacity: '0.4', transform: 'translateY(28px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0.5', transform: 'translateX(36px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'slide-in-left': {
          '0%': { opacity: '0.5', transform: 'translateX(-24px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'page-enter': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'nav-pop': {
          '0%': { transform: 'scale(0.84)' },
          '60%': { transform: 'scale(1.1)' },
          '100%': { transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'progress-bar': {
          '0%': { transform: 'translateX(-100%) scaleX(0.35)' },
          '50%': { transform: 'translateX(0%) scaleX(0.75)' },
          '100%': { transform: 'translateX(100%) scaleX(0.35)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 320ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 200ms ease-out both',
        'scale-in': 'scale-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-up': 'slide-up 300ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'sheet-up': 'sheet-up 300ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-in-right': 'slide-in-right 280ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-in-left': 'slide-in-left 260ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'page-enter': 'page-enter 280ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'nav-pop': 'nav-pop 320ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
        shimmer: 'shimmer 1.6s linear infinite',
        'progress-bar': 'progress-bar 1.1s cubic-bezier(0.22, 1, 0.36, 1) infinite',
      },
    },
  },
  plugins: [],
};

export default config;
