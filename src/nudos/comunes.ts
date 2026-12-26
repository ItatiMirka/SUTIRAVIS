import type { Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { modeloAguja, pasada, V } from './geometria'
import type { Lazada } from './anudar'
import type { Herida, Pasada } from './motor'

// Medidas, agujas y atajos que comparten los guiones de todas las técnicas.

/** Aguja de ejemplo para piel: 3/8 de círculo, 13 mm, cortante reversa. */
export const AGUJA_PIEL: ParametrosAguja = {
  forma: '3/8',
  largoMm: 13,
  diametroMm: 0.45,
  punta: 'cortante_reversa',
  cuerpo: 'triangular',
  union: 'engarzada',
}

/** Aguja más grande para los colchoneros (mordidas lejanas): 3/8, 19 mm. */
export const AGUJA_COLCHONERO: ParametrosAguja = { ...AGUJA_PIEL, largoMm: 19, diametroMm: 0.55 }

export const APERTURA = 1.6
export const BORDE = APERTURA / 2
export const ABAJO = V(0, -1, 0)

/** Pasada de borde a borde en x, de derecha (+z) a izquierda (−z) si sentido = 1, a `d` mm del borde. */
export function deBordeABorde(x: number, d: number, profundidad = d + BORDE, sentido: 1 | -1 = 1): Pasada {
  const z = (BORDE + d) * sentido
  return pasada(V(x, 0, z), V(x, 0, -z), ABAJO, profundidad)
}

/** Hilo apoyado sobre la superficie entre dos puntos por los que entra y sale. */
export function porEncima(a: Vector3, b: Vector3): Vector3[] {
  const d = b.clone().sub(a)
  const l = d.length()
  return [0.5 / l, 0.25, 0.5, 0.75, 1 - 0.5 / l].map((k) => a.clone().addScaledVector(d, k).setY(0.2))
}

/** Lazadas de un nudo: la primera puede ser doble; las demás alternan el sentido. */
export function lazadas(n: number, primeraDoble: boolean, prefijo = 'lazada'): Lazada[] {
  return Array.from({ length: n }, (_, i) => ({
    vueltas: (i === 0 && primeraDoble ? 2 : 1) as 1 | 2,
    sentido: (i % 2 === 0 ? 1 : -1) as 1 | -1,
    paso: `${prefijo}-${i + 1}`,
  }))
}

export const HERIDA_CORTA: Herida = { desde: -11, hasta: 11, apertura: APERTURA }
export const HERIDA_LARGA: Herida = { desde: -17, hasta: 17, apertura: APERTURA }

/** Media circunferencia de 11 mm: para mordidas cortas y profundas. */
export const AGUJA_CORTA: ParametrosAguja = { ...AGUJA_PIEL, forma: '1/2', largoMm: 11, diametroMm: 0.4 }
/** Media circunferencia de 10 mm y punta cónica: tejidos blandos que se desgarran con un filo. */
export const AGUJA_INTESTINO: ParametrosAguja = { forma: '1/2', largoMm: 10, diametroMm: 0.35, punta: 'conica', cuerpo: 'redondo', union: 'engarzada' }
/** 3/8 de 16 mm: mordidas lejanas de unos 7 mm. */
export const AGUJA_MEDIANA: ParametrosAguja = { ...AGUJA_PIEL, largoMm: 16, diametroMm: 0.5 }

/**
 * Pasada que sigue la curva de la aguja: el arco sale de su radio (un poco más
 * cerrado, por el giro de muñeca) y de la distancia entre la entrada y la salida.
 */
export function arcoDe(aguja: ParametrosAguja, a: Vector3, b: Vector3, hacia: Vector3, k = 0.85): Pasada {
  const c = a.distanceTo(b) / 2
  const R = Math.max(modeloAguja(aguja).radio * k, c * 1.005)
  return pasada(a, b, hacia, R - Math.sqrt(R * R - c * c))
}

export const RITMO_CORTO = { cargar: 1.6, entrar: 1.6, atravesar: 1.9, soltar: 1.2, extraer: 1.6, tirar: 1.5 }
