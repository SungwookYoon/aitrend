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
    },
  },
  plugins: [],
};
