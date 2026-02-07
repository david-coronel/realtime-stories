/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Cormorant Garamond"', 'serif'],
        body: ['"Inter"', 'ui-sans-serif', 'system-ui']
      },
      colors: {
        background: '#080d14',
        accent: '#f0d084',
        muted: '#3a4655',
        generated: '#8a93a5'
      },
      boxShadow: {
        glow: '0 0 40px rgba(240, 208, 132, 0.35)'
      }
    }
  },
  plugins: []
};
