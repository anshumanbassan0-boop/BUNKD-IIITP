import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "SF Pro Text", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "Inter", "SF Pro Display", "-apple-system", "system-ui", "sans-serif"],
      },
      colors: {
        bg: {
          primary: "#07070B",
          secondary: "#0E0E16",
          card: "#13131F",
          elevated: "#1A1A2B",
        },
        neon: {
          purple: "#9D4EDD",
          violet: "#7B2CBF",
          electric: "#B5179E",
          green: "#00F5A0",
          cyan: "#00D9F5",
          amber: "#FFB703",
          red: "#FF3B5C",
        },
      },
      boxShadow: {
        glow: "0 0 32px -8px rgba(157, 78, 221, 0.45)",
        "glow-green": "0 0 28px -8px rgba(0, 245, 160, 0.4)",
        "glow-red": "0 0 28px -8px rgba(255, 59, 92, 0.4)",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        float: "float 6s ease-in-out infinite",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
