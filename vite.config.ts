import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the site from /<repo-name>/, so production builds use that base path.
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/take-home-salary-calculator/" : "/",
  plugins: [react()],
  server: { port: 5199 },
}));
