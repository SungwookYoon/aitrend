/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        notion: {
          bg: '#FFFFFF',
          fg: '#37352F',
          sub: '#787774',
          border: '#EBECED',
          hover: '#F7F6F3',
          accent: '#2E7CD8',
          softbg: '#F1EFEC',
        },
      },
      fontFamily: {
        sans: [
          'Pretendard',
          '-apple-system',
          'BlinkMacSystemFont',
          'system-ui',
          'sans-serif',
        ],
      },
      boxShadow: {
        notion: '0 1px 2px rgba(15,15,15,0.06)',
      },
      keyframes: {
        'progress-slide': {
          '0%': { transform: 'translateX(-40%)' },
          '100%': { transform: 'translateX(280%)' },
        },
        'shimmer': {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        'progress-slide': 'progress-slide 1.4s ease-in-out infinite',
        'shimmer': 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
