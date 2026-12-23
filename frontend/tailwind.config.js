/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef4ff',
          100: '#dbe6ff',
          200: '#bed0ff',
          300: '#94b1ff',
          400: '#6a8cff',
          500: '#4868f5',
          600: '#3348db',
          700: '#2a39b0',
          800: '#26338b',
          900: '#232f6e',
        },
      },
    },
  },
  plugins: [],
};
