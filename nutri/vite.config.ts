import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O app é publicado em /nutri/ do mesmo Worker (pasta public/nutri)
export default defineConfig({
  base: '/nutri/',
  plugins: [react()],
  build: {
    outDir: '../public/nutri',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
  },
});
