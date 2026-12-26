import plugin from 'tailwindcss/plugin';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        panel: 'var(--panel)',
        well: 'var(--well)',
        line: 'var(--line)',
        hair: 'var(--hair)',
        accent: {
          DEFAULT: 'var(--accent)',
          ink: 'var(--on-accent)',
          text: 'var(--accent-text)',
        },
        gold: { DEFAULT: 'var(--gold)', line: 'var(--gold-line)' },
        ink: 'var(--text)',
        muted: 'var(--text-secondary)',
        positive: 'var(--positive)',
        negative: 'var(--negative)',
      },
      fontFamily: {
        head: 'var(--font-head)',
        ui: 'var(--font-ui)',
      },
      borderRadius: {
        ui: 'var(--radius-ui)',
        icon: 'var(--radius-icon)',
        pill: 'var(--radius-pill)',
      },
      // PC layout: same breakpoint as useIsWide()
      screens: { wide: '1024px' },
    },
  },
  plugins: [
    // `stone:` = only in the Rune stone look
    plugin(({ addVariant }) => addVariant('stone', ':root[data-look="runestone"] &')),
  ],
};
