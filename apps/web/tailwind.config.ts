import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/templates/**/*.{js,ts,jsx,tsx,mdx}',
    './src/hooks/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#0A1020',
        sidebar: {
          DEFAULT: '#151F35',
          hover: '#1B2942',
          active: '#3985FF',
        },
        card: '#1B2942',
        brand: {
          DEFAULT: '#3985FF',
          hover: '#2563EB',
        },
        volt: '#D1F568',
        ink: {
          primary: '#CDB4DB',
          muted: '#8996AD',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'monospace'],
      },
    },
  },
  corePlugins: {
    container: false,
  },
  plugins: [],
};

export default config;
