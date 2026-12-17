/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { DEFAULT: '#0D9488', hover: '#0F766E', soft: '#CCFBF1', tint: '#F0FDFA' },
        prot: '#3B82F6',
        carb: '#F59E0B',
        fat: '#8B5CF6',
        alert: '#EF4444',
      },
      boxShadow: { card: '0 1px 2px rgba(15,23,42,.04), 0 1px 3px rgba(15,23,42,.06)' },
    },
  },
  plugins: [],
};
