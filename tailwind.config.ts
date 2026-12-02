import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        marca: { 50: "#effcfc", 100: "#d3f4f5", 200: "#a8e7ea", 500: "#14a3aa", 600: "#099299", 700: "#07757b", 800: "#065d62" },
      },
    },
  },
  plugins: [],
} satisfies Config;
