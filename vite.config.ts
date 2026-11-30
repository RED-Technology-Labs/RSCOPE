import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({ root: 'ui', build: { outDir: '../dist', emptyOutDir: true }, plugins: [tailwindcss()], clearScreen: false })
