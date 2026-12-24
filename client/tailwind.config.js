/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f5ff',
          100: '#e0ecff',
          200: '#c2daff',
          300: '#99bfff',
          400: '#5291f7',
          500: '#1665d8',
          600: '#0d52b9', // Vibrant logo cobalt blue
          700: '#093f93',
          800: '#052968',
          900: '#00194b', // Primary logo navy
          950: '#001033',
        },
        nexus: {
          navy: '#101526',
          surface: '#191F35',
          purple: '#292052',
          violet: '#7157DB',
          teal: '#36C8AE',
          bg: '#F4F6FB',
          danger: '#DC4545',
          warning: '#E9A23B',
          success: '#16A58A',
        },
      },
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        subtle: '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.02)',
        card: '0 2px 8px -2px rgba(0, 0, 0, 0.05), 0 1px 4px -1px rgba(0, 0, 0, 0.03)',
      },
    },
  },
  plugins: [],
};
