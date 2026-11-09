import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // the Markdown it checks lives in ../docs, shared with the other ports
  server: { fs: { allow: ['..'] } },
})
