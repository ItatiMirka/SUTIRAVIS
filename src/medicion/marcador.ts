import type { Punto } from './geometria'

/**
 * La tarjeta que se imprime, se recorta y se apoya sobre la piel de práctica,
 * con la sutura dentro de la ventana. Todas las medidas en milímetros, con el
 * origen en la esquina superior izquierda de la tarjeta.
 */
export const TARJETA = {
  ancho: 120,
  alto: 90,
  ventana: { x: 20, y: 20, ancho: 80, alto: 50 },
  /** Lado de cada marca y separación hasta el borde de la tarjeta. */
  marca: 14,
  margen: 3,
} as const

/** Largo de la línea que se mide con regla para comprobar la impresión. */
export const LINEA_CONTROL_MM = 100

/** Patrones de 4 × 4 de las marcas 0 a 3 (diccionario ArUco 4X4_50), por filas; 1 = blanco. */
export const CODIGOS = [0b1011010100110010, 0b0000111110011010, 0b0011001100101101, 0b1001100101000110]

const { ancho, alto, marca, margen } = TARJETA
/** Esquina superior izquierda de cada marca: arriba izquierda, arriba derecha, abajo derecha, abajo izquierda. */
export const ORIGENES: Punto[] = [
  { x: margen, y: margen },
  { x: ancho - margen - marca, y: margen },
  { x: ancho - margen - marca, y: alto - margen - marca },
  { x: margen, y: alto - margen - marca },
]

/** Las cuatro esquinas de una marca en la tarjeta, en sentido horario desde la superior izquierda. */
export function esquinasMarca(id: number): Punto[] {
  const o = ORIGENES[id]
  return [
    { x: o.x, y: o.y },
    { x: o.x + marca, y: o.y },
    { x: o.x + marca, y: o.y + marca },
    { x: o.x, y: o.y + marca },
  ]
}

/** Celdas blancas de una marca, en unidades de celda (la marca mide 6 × 6 con su borde negro). */
export function celdasBlancas(id: number): Punto[] {
  const celdas: Punto[] = []
  for (let i = 0; i < 16; i++) {
    if ((CODIGOS[id] >> (15 - i)) & 1) celdas.push({ x: 1 + (i % 4), y: 1 + Math.floor(i / 4) })
  }
  return celdas
}
