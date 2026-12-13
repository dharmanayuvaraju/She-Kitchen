import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        turmeric: "#E8A317",
        chilli: "#C8102E",
        curry: "#2F5D3A",
        cream: "#FBF6EE",
        cocoa: "#2B1D14",
        brand: {
          50: "#FDF2F4",
          100: "#FCE4E8",
          500: "#C8102E",
          600: "#B00E28",
          700: "#8E0B20",
        },
      },
      fontFamily: {
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        warm: "0 8px 30px -8px rgba(43, 29, 20, 0.08)",
      },
    },
  },
  plugins: [],
};
export default config;
