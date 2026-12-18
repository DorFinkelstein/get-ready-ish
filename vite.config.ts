import { defineConfig } from "vite";

// base "./" keeps every asset path relative, so the build works on GitHub Pages
// under /<repo-name>/ without extra configuration.
export default defineConfig({
  base: "./",
  build: { target: "es2020" },
});
