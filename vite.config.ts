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
  // El modelo de la mano va dentro del código, para que funcione también donde la página no puede descargar archivos.
  build: { assetsInlineLimit: (archivo) => (archivo.endsWith('.glb') ? true : undefined) },
  test: {
    environment: 'node',
    // Las pruebas de fotos y de nudos calculan varios segundos y comparten procesador:
    // con el límite normal (5 s) fallaban a veces en GitHub por tiempo, no por un error.
    testTimeout: 20_000,
  },
})
