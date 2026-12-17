/** @type {import('tailwindcss').Config} */
// Identidade visual do Corpus Connect (portal da Clínica Corpus):
// azul-marinho, azul da marca, detalhes em bege; Montserrat (títulos) + Inter (texto).
// A escala "teal" usada nos componentes passa a ser o azul Corpus, e "slate" ganha o tom marinho.
const azul = {
  50: '#EAF1FD', 100: '#D6E4FB', 200: '#B9D0F7', 300: '#8EB6F2', 400: '#4F8EEB',
  500: '#2F7BF0', 600: '#1F5FD6', 700: '#174BB0', 800: '#102C68', 900: '#0A1F4D', 950: '#06163A',
};
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Montserrat Variable"', 'Montserrat', '"Inter Variable"', 'sans-serif'],
      },
      colors: {
        brand: { DEFAULT: '#1F5FD6', hover: '#174BB0', soft: '#D6E4FB', tint: '#EAF1FD' },
        corpus: { esc: '#0A1F4D', esc2: '#102C68', esc3: '#06163A', azul: '#1F5FD6', azul2: '#2F7BF0', bege: '#E2C59A', bege2: '#B98C4E', fundo: '#F4F7FC' },
        teal: azul,
        slate: {
          50: '#F4F7FC', 100: '#EAEFF7', 200: '#DCE3EF', 300: '#C3CDDE', 400: '#8E9BB5', 500: '#6B7A98',
          600: '#4A5A7A', 700: '#34446A', 800: '#1C2D57', 900: '#0A1F4D', 950: '#06163A',
        },
        prot: '#3B82F6',
        carb: '#F59E0B',
        fat: '#8B5CF6',
        alert: '#B4261E',
      },
      borderRadius: { xl: '14px', '2xl': '16px' },
      boxShadow: { card: '0 1px 2px rgba(10,31,77,.05), 0 10px 28px -16px rgba(10,31,77,.22)' },
    },
  },
  plugins: [],
};
