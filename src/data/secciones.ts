import type { FichaHilo } from '../content/schema'

/** Pestañas y textos fijos de los módulos 2 y 3. */
export const PESTANAS_HILOS = [
  { a: '/hilos', texto: 'Fichas de hilos' },
  { a: '/hilos/comparar', texto: 'Comparar hilos' },
]

export const PESTANAS_EVALUADOR = [
  { a: '/evaluador', texto: 'Evaluar una herida' },
  { a: '/evaluador/reglas', texto: 'Reglas y casos de prueba' },
]

export const TEXTO_ESTRUCTURA: Record<FichaHilo['estructura'], string> = {
  monofilamento:
    'Un solo filamento liso. Pasa por el tejido con poco roce y no da refugio a las bacterias, pero tiene más memoria y el nudo se corre con más facilidad.',
  trenzado:
    'Muchos filamentos finos trenzados. Es flexible y anuda muy bien, pero roza más al pasar y sus espacios llevan líquido y bacterias a lo largo del hilo (capilaridad).',
  torcido:
    'Hebras de colágeno retorcidas y pulidas hasta formar un hilo. Se maneja como un monofilamento, pero es un material natural que el tejido digiere.',
}

export const PESTANAS_INSTRUMENTAL = [
  { a: '/instrumental', texto: 'Fichas de instrumentos' },
  { a: '/instrumental/reconocer', texto: 'Reconócelo' },
]

export const PESTANAS_NUDOS = [
  { a: '/nudos-y-suturas', texto: 'Animaciones' },
  { a: '/nudos-y-suturas/practicar', texto: 'Practicar con cámara' },
  { a: '/nudos-y-suturas/medir', texto: 'Medir con foto' },
  { a: '/nudos-y-suturas/revision', texto: 'Revisión cuadro a cuadro' },
]
