/** Build of the public site: `npm run build:vetrina` → dist-vetrina. Separate from the studio, no offline cache. */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  base: './',
  publicDir: 'public-vetrina',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'index-name',
      enforce: 'post',
      generateBundle(_, bundle) {
        const page = bundle['vetrina.html']
        if (page) page.fileName = 'index.html'
      },
    },
  ],
  build: { outDir: 'dist-vetrina', emptyOutDir: true, rollupOptions: { input: 'vetrina.html' } },
})
