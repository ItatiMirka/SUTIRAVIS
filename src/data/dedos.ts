import type { Dedo } from '../content/schema'

/** Color y letra de cada dedo en los marcadores de la toma (3D y leyenda). */
export const COLOR_DEDO: Record<Dedo, string> = {
  pulgar: '#d9480f',
  indice: '#1c7ed6',
  medio: '#7048e8',
  anular: '#e67700',
  menique: '#2b8a3e',
  palma: '#c2255c',
}

export const LETRA_DEDO: Record<Dedo, string> = {
  pulgar: 'P',
  indice: 'I',
  medio: 'M',
  anular: 'A',
  menique: 'Me',
  palma: 'Pa',
}
