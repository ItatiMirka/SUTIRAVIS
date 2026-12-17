/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// BASE_PATH lo define el despliegue (por ejemplo /SUTURAVIS/ en GitHub Pages).
// En local y en Cloudflare Pages la web vive en la raíz: '/'.
// El motor 3D se separa solo, porque los visores se cargan con import() diferido.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'node',
  },
})
