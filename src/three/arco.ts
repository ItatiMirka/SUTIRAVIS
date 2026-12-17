import type { Fraccion } from '../content/schema'

// Cálculos del arco de la aguja, sin Three.js: se pueden usar en la interfaz
// sin descargar el motor 3D.

const FRACCION_A_VUELTA: Record<Fraccion, number> = {
  '1/4': 1 / 4,
  '3/8': 3 / 8,
  '1/2': 1 / 2,
  '5/8': 5 / 8,
}

export interface MedidasArco {
  /** Ángulo central del arco, en radianes. */
  anguloRad: number
  /** Radio de curvatura, en mm. */
  radioMm: number
  /** Longitud de la aguja medida sobre la curva, en mm. */
  longitudArcoMm: number
  /** Altura de la curva sobre la cuerda (flecha), en mm. */
  flechaMm: number
}

/** Calcula el arco a partir de la fracción de círculo y la cuerda. */
export function medidasArco(fraccion: Fraccion, cuerdaMm: number): MedidasArco {
  const anguloRad = 2 * Math.PI * FRACCION_A_VUELTA[fraccion]
  const radioMm = cuerdaMm / (2 * Math.sin(anguloRad / 2))
  return {
    anguloRad,
    radioMm,
    longitudArcoMm: radioMm * anguloRad,
    flechaMm: radioMm * (1 - Math.cos(anguloRad / 2)),
  }
}
