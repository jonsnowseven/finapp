/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Accent; the values live in globals.css and switch with the theme.
        brand: {
          200: 'rgb(var(--brand-200) / <alpha-value>)',
          300: 'rgb(var(--brand-300) / <alpha-value>)',
          400: 'rgb(var(--brand-400) / <alpha-value>)',
          500: 'rgb(var(--brand-500) / <alpha-value>)',
          600: 'rgb(var(--brand-600) / <alpha-value>)',
          700: 'rgb(var(--brand-700) / <alpha-value>)',
        },
        // Dark surfaces (petrol).
        void: '#0c2a2e',          // page
        surface: '#12353a',       // cards
        'surface-2': '#071d20',   // inputs, bars
        'surface-3': '#1d5355',   // hover
        line: '#2f5558',
        'line-2': '#5f8583',
        ink: '#eaf1e4',
        'ink-muted': '#a5bdb6',
        'ink-faint': '#8fa9a5',
        gain: '#9fe8cf',
        loss: '#ff9b85',
        info: '#9ccbe8',
        // The pages use Tailwind's own greys, indigo, red and green for the light
        // theme; these remap them to the same palette. 400/500 switch by theme.
        gray: {
          50: '#f3f7ee', 100: '#e6ede2', 200: '#d3dfd3', 300: '#b9cbc0',
          400: 'rgb(var(--gray-400) / <alpha-value>)', 500: 'rgb(var(--gray-500) / <alpha-value>)',
          600: '#35555a', 700: '#234449', 800: '#16363b', 900: '#0c2a2e',
        },
        indigo: { 50: '#e2f3ea', 100: '#d6eee2', 500: '#14806f', 600: '#0f6b5c', 700: '#0b5347' },
        red: { 500: '#c2402a', 600: '#a93422', 700: '#8c2a1b' },
        green: { 600: '#0f6b5c', 700: '#0b5347' },
      },
      fontFamily: {
        sans: ['var(--font-mono)', 'ui-monospace', 'monospace'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      // Square corners everywhere; rounded-full is kept for dots.
      borderRadius: { sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0', '2xl': '0' },
    },
  },
  plugins: [],
}
