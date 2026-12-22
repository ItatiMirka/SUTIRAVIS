import { ajustarHomografia, aplicar, distancia, type Punto } from './geometria'
import type { Imagen } from './detectar'
import { CODIGOS } from './marcador'

/** Celdas de la marca: 4 × 4 de código más el borde negro. */
const CELDAS = 6
/** Lado mínimo de una marca en la imagen reducida, en píxeles. */
const LADO_MIN = 14

/** Lee 4 × 4 celdas girando el código `giros` cuartos de vuelta. */
function leer(bits: number[], giros: number): number {
  let v = 0
  for (let f = 0; f < 4; f++)
    for (let c = 0; c < 4; c++) {
      let [y, x] = [f, c]
      for (let g = 0; g < giros; g++) [y, x] = [x, 3 - y]
      v = (v << 1) | bits[y * 4 + x]
    }
  return v
}

function bitsDistintos(a: number, b: number): number {
  let x = a ^ b
  let n = 0
  while (x) {
    n += x & 1
    x >>= 1
  }
  return n
}

/** Las cuatro esquinas de una mancha con forma de cuadrilátero, en sentido horario. */
function esquinasDe(ps: Punto[]): Punto[] | null {
  const lejosDe = (q: Punto) => ps.reduce((m, p) => (distancia(p, q) > distancia(m, q) ? p : m), ps[0])
  const centro = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length }
  const a = lejosDe(centro)
  const c = lejosDe(a)
  const lado = (p: Punto) => (c.x - a.x) * (p.y - a.y) - (c.y - a.y) * (p.x - a.x)
  let b = a
  let d = a
  for (const p of ps) {
    if (lado(p) < lado(b)) b = p
    if (lado(p) > lado(d)) d = p
  }
  const q = [a, b, c, d]
  const lados = q.map((p, i) => distancia(p, q[(i + 1) % 4]))
  return Math.min(...lados) < LADO_MIN || Math.max(...lados) > 1.8 * Math.min(...lados) ? null : q
}

/**
 * Busca las marcas de la tarjeta en una imagen reducida. Devuelve las esquinas
 * aproximadas de cada una, en sentido horario desde la superior izquierda.
 */
export function buscarMarcas(img: Imagen): Map<number, Punto[]> {
  const { width: w, height: h } = img
  const g = new Float32Array(w * h)
  const suma = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let fila = 0
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      const v = 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]
      g[y * w + x] = v
      fila += v
      suma[(y + 1) * (w + 1) + x + 1] = suma[y * (w + 1) + x + 1] + fila
    }
  }
  // Oscuro respecto de su entorno: así no importan las sombras suaves.
  const r = Math.round(Math.max(w, h) / 12)
  const oscuro = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      const s = suma[y1 * (w + 1) + x1] - suma[y0 * (w + 1) + x1] - suma[y1 * (w + 1) + x0] + suma[y0 * (w + 1) + x0]
      if (g[y * w + x] < (0.72 * s) / ((x1 - x0) * (y1 - y0))) oscuro[y * w + x] = 1
    }
  }

  const halladas = new Map<number, { esquinas: Punto[]; errores: number }>()
  const pila: number[] = []
  for (let i0 = 0; i0 < w * h; i0++) {
    if (oscuro[i0] !== 1) continue
    // Mancha conectada; se guardan solo los píxeles del contorno.
    const contorno: Punto[] = []
    let [xa, xb, ya, yb] = [w, 0, h, 0]
    pila.push(i0)
    oscuro[i0] = 2
    while (pila.length) {
      const i = pila.pop()!
      const x = i % w
      const y = (i - x) / w
      xa = Math.min(xa, x)
      xb = Math.max(xb, x)
      ya = Math.min(ya, y)
      yb = Math.max(yb, y)
      let borde = false
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const j = ny * w + nx
        if (oscuro[j] === 0) borde = true
        else if (oscuro[j] === 1) {
          oscuro[j] = 2
          pila.push(j)
        }
      }
      if (borde) contorno.push({ x, y })
    }
    const [an, al] = [xb - xa, yb - ya]
    if (an < LADO_MIN || al < LADO_MIN || an > w / 3 || al > h / 2 || an > 2.2 * al || al > 2.2 * an) continue
    const q = esquinasDe(contorno)
    const H = q && ajustarHomografia([{ x: 0, y: 0 }, { x: CELDAS, y: 0 }, { x: CELDAS, y: CELDAS }, { x: 0, y: CELDAS }], q)
    if (!q || !H) continue
    const celdas: number[] = []
    for (let f = 0; f < CELDAS; f++)
      for (let c = 0; c < CELDAS; c++) {
        let s = 0
        for (const [u, v] of [[0.35, 0.35], [0.65, 0.35], [0.5, 0.5], [0.35, 0.65], [0.65, 0.65]]) {
          const p = aplicar(H, { x: c + u, y: f + v })
          s += g[Math.min(h - 1, Math.max(0, Math.round(p.y))) * w + Math.min(w - 1, Math.max(0, Math.round(p.x)))]
        }
        celdas.push(s / 5)
      }
    const corte = (Math.min(...celdas) + Math.max(...celdas)) / 2
    const blanca = (f: number, c: number) => (celdas[f * CELDAS + c] > corte ? 1 : 0)
    let errorBorde = 0
    const bits: number[] = []
    for (let f = 0; f < CELDAS; f++)
      for (let c = 0; c < CELDAS; c++) {
        if (f === 0 || c === 0 || f === CELDAS - 1 || c === CELDAS - 1) errorBorde += blanca(f, c)
        else bits.push(blanca(f, c))
      }
    if (errorBorde > 1) continue
    for (let giros = 0; giros < 4; giros++) {
      const v = leer(bits, giros)
      CODIGOS.forEach((codigo, id) => {
        const errores = bitsDistintos(v, codigo)
        if (errores > 1 || errores >= (halladas.get(id)?.errores ?? 2)) return
        halladas.set(id, { esquinas: q.map((_, k) => q[(k + giros) % 4]), errores })
      })
    }
  }
  return new Map([...halladas].map(([id, m]) => [id, m.esquinas]))
}
