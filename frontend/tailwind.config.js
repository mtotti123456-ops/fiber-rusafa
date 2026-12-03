/** @type {import('tailwindcss').Config} */
module.exports = {
    // `overline` is a Tailwind utility; without this an app's own eyebrow-label class draws a line above the text.
    blocklist: ["overline"],
    darkMode: ["class"],
    content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],
  theme: {
    extend: {
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      },
      colors: {
        slate: { 50: '#0a110c', 100: '#111a14', 200: '#1c2a21', 300: '#2a3b2f', 400: '#6b7f71', 500: '#93a698', 600: '#b3c4b7', 700: '#cddbd0', 800: '#e2ece4', 900: '#f1f8f2' },
        sky: { 50: '#08210c', 100: '#0c2e12', 200: '#8aff73', 500: '#39ff14', 600: '#39ff14', 700: '#5cff3d', 800: '#8aff73' },
        red: { 50: '#2a0b0b', 100: '#3a1010', 300: '#fca5a5', 400: '#f87171', 600: '#dc2626', 700: '#ef4444', 800: '#fca5a5', 900: '#fecaca' },
        green: { 50: '#08210c', 600: '#39ff14', 700: '#5cff3d', 800: '#8aff73', 900: '#b5ffa6' },
        amber: { 50: '#261a05', 300: '#fcd34d', 700: '#fbbf24', 800: '#fcd34d', 900: '#fde68a', 950: '#fef3c7' },
        indigo: { 50: '#08210c', 800: '#8aff73' },
        purple: { 50: '#1a0f26', 800: '#d8b4fe' },
        orange: { 50: '#261405', 800: '#fdba74' },
        neon: '#39ff14',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))'
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))'
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))'
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))'
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))'
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))'
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))'
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))'
        }
      },
      keyframes: {
        'accordion-down': {
          from: {
            height: '0'
          },
          to: {
            height: 'var(--radix-accordion-content-height)'
          }
        },
        'accordion-up': {
          from: {
            height: 'var(--radix-accordion-content-height)'
          },
          to: {
            height: '0'
          }
        }
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out'
      }
    }
  },
  plugins: [require("tailwindcss-animate")],
};