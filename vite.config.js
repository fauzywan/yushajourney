import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base: "./" agar hasil build siap dipasang di Netlify maupun GitHub Pages (subpath)
export default defineConfig({
  base: "./",
  plugins: [react()],
});
