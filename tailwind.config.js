/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/app/**/*.{js,jsx,ts,tsx}", "./src/components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        brand: {
          0:    '#f7fdff',
          50:   '#f0fafe',
          100:  '#e1f6fd',
          200:  '#c4ecfb',
          300:  '#94d8f4',
          400:  '#73cdf1',
          500:  '#53c1ed',
          600:  '#32b6ea',
          700:  '#16a8e3',
          800:  '#1390c2',
          850:  '#1078a2',
          900:  '#0c6081',
          925:  '#094861',
          950:  '#063040',
          975:  '#031820',
        },
      },
    },
  },
  plugins: [],
};
