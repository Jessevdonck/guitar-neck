import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Relatieve paden: werkt zowel op https://user.github.io/guitar-neck/
  // als op een eigen domein of lokale preview.
  base: './',
})
