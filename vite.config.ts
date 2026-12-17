import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative base so the built site works from any folder or GitHub Pages path.
  base: './',
  plugins: [react(), tailwindcss()],
})
