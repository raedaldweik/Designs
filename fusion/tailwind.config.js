/** @type {import('tailwindcss').Config} */
// Font sizes are rem-based so the whole interface scales up slightly in Arabic
// (Tajawal reads smaller than Manrope at the same nominal size).
const px = (n) => `${n / 16}rem`;
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontSize: Object.fromEntries(
        [10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 28, 32].map((n) => [n, [px(n), { lineHeight: '1.45' }]]),
      ),
      colors: {
        ink: { DEFAULT: '#0a1628', md: '#1e293b', dim: '#475569', faint: '#7a8699' },
        lapis: { DEFAULT: '#1f4b8f', hi: '#3b6fb5', lo: '#12305f' },
        gold: { DEFAULT: '#b8852e', ink: '#7a5618' },
      },
    },
  },
  plugins: [],
};
