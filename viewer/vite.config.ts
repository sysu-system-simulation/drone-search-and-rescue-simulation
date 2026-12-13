import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

// Builds one self-contained dist/index.html (scripts, styles and figures inlined by
// scripts/inline-build.mjs) that opens straight from disk, no server needed.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    assetsInlineLimit: 50 * 1024 * 1024, // inline matlab/figures/*.png as data URLs
    cssCodeSplit: false,
    chunkSizeWarningLimit: 4096,
  },
  server: {
    // the viewer reads ../matlab (results, figures, README)
    fs: { allow: [path.resolve(import.meta.dirname, '..')] },
  },
});
