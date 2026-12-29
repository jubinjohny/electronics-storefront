import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    // The development server needs source modules, never account data or archived service files.
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/.data/**',
        '**/legacy/**',
        '**/server/**',
        '**/*.sqlite*',
      ],
    },
  },
})
