import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // No source maps + stripped license/comment blocks: the browser only ever gets minified JS.
  build: { outDir: 'dist', sourcemap: false, minify: 'esbuild' },
  esbuild: { legalComments: 'none' },
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false },
    },
  },
});
