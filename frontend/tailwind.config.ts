import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Màu chủ đạo kết hợp #010002 & #fefcfa
        primary: {
          50: '#fefcfa',
          100: '#f4f0ea',
          200: '#e6e0d8',
          400: '#78716c',
          500: '#57534e',
          600: '#010002',
          700: '#010002',
          900: '#010002',
        },
        // Màu trạng thái tin cậy câu hỏi
        trust: {
          green: '#16a34a',
          yellow: '#ca8a04',
          red: '#dc2626',
        },
        // Semantic tokens cho hệ màu #fefcfa & #010002
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        subtle: 'var(--bg-subtle)',
        ink: 'var(--text-primary)',
        'ink-muted': 'var(--text-secondary)',
        line: 'var(--border-subtle)',
        accent: 'var(--accent)',
        'accent-ink': 'var(--accent-ink)',
        'accent-hover': 'var(--accent-hover)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
    },
  },
  plugins: [],
}

export default config
