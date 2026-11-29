import { resolve } from "node:path";
import { defineConfig } from "vite";

// Relative base keeps the built extension working when hosted in a subpath
// (for example https://<user>.github.io/<repo>/).
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(import.meta.dirname, "background.html"),
        action: resolve(import.meta.dirname, "index.html"),
        form: resolve(import.meta.dirname, "form.html"),
        hp: resolve(import.meta.dirname, "hp.html"),
        details: resolve(import.meta.dirname, "details.html"),
        overlay: resolve(import.meta.dirname, "overlay.html"),
      },
    },
  },
});
