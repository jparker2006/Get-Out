import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1f2933",
        panel: "#f5f7f8",
        line: "#d8dee3",
        signal: "#2f6f5e",
        amber: "#b56b2b"
      }
    }
  },
  plugins: []
};

export default config;
