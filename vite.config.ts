/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

const METRICAS = '"https://odml.pa.googleapis.com/v1/log"'
/**
 * MediaPipe manda a Google estadísticas de uso (versión, sistema, tiempos) cada
 * minuto y no trae cómo apagarlo. Aquí se le quita la dirección, porque la web
 * promete que la práctica no sale del dispositivo. Si una versión nueva cambia esa
 * dirección, la construcción falla en vez de volver a mandarlas sin aviso.
 */
const sinMetricas = (): Plugin => ({
  name: 'mediapipe-sin-metricas',
  transform(codigo, id) {
    // drei trae otra copia, más vieja, que no se usa y no llega a la web.
    if (!id.includes('@mediapipe/tasks-vision/vision_bundle') || id.includes('@react-three')) return
    if (!codigo.includes(METRICAS)) this.error('MediaPipe cambió la dirección de sus métricas: revisar vite.config.ts')
    return { code: codigo.replaceAll(METRICAS, '"data:,"'), map: null }
  },
})

// BASE_PATH lo define el despliegue según la dirección de GitHub Pages: '/' en la raíz o /SUTURAVIS/.
// En local y en Cloudflare Pages la web vive en la raíz: '/'.
// El motor 3D se separa solo, porque los visores se cargan con import() diferido.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss(), sinMetricas()],
  // En desarrollo, sin esto se usaría una copia ya empaquetada que no pasa por el cambio.
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
  // El modelo de la mano va dentro del código, para que funcione también donde la página no puede descargar archivos.
  build: { assetsInlineLimit: (archivo) => (archivo.endsWith('.glb') ? true : undefined) },
  test: {
    environment: 'node',
    // Las pruebas de fotos y de nudos calculan varios segundos y comparten procesador:
    // con el límite normal (5 s) fallaban a veces en GitHub por tiempo, no por un error.
    testTimeout: 20_000,
  },
})
