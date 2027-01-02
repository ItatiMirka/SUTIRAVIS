/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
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

/**
 * GitHub Pages solo conoce archivos: sin esto, abrir /hilos responde «404, no encontrada» aunque
 * 404.html muestre la página, y los buscadores y las vistas previas de enlaces la rechazan.
 * Deja una copia de index.html por cada ruta fija de src/router.tsx: hilos.html para /hilos y
 * hilos/index.html para /hilos/.
 */
const unaPaginaPorRuta = (): Plugin => {
  let base = '/'
  return {
    name: 'una-pagina-por-ruta',
    apply: 'build',
    configResolved(c) {
      base = c.base
    },
    writeBundle({ dir }) {
      // Con base relativa (vista previa incrustada) las copias no encontrarían sus archivos.
      if (!dir || !base.startsWith('/')) return
      const codigo = readFileSync(join(import.meta.dirname, 'src/router.tsx'), 'utf8')
      const rutas = [...codigo.matchAll(/\bpath: '\/?(\w[\w/-]*)'/g)].map((m) => m[1])
      if (rutas.length === 0) this.error('No se encontraron rutas en src/router.tsx: revisar vite.config.ts')
      for (const ruta of rutas) {
        for (const copia of [`${ruta}.html`, `${ruta}/index.html`]) {
          const destino = join(dir, copia)
          mkdirSync(dirname(destino), { recursive: true })
          copyFileSync(join(dir, 'index.html'), destino)
        }
      }
    },
  }
}

// BASE_PATH lo define el despliegue según la dirección de GitHub Pages: '/' en la raíz o /SUTURAVIS/.
// En local y en Cloudflare Pages la web vive en la raíz: '/'.
// El motor 3D se separa solo, porque los visores se cargan con import() diferido.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss(), sinMetricas(), unaPaginaPorRuta()],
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
