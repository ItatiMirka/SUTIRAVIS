import type { Imagen } from './detectar'
import { distancia, type Punto } from './geometria'
import type { Puntada } from './medidas'

/** Paso de la grilla y alcance de la búsqueda a cada lado de la herida, en mm. */
const PASO = 0.15
const ALCANCE = 12
/** Franja donde tiene que verse el hilo a los dos lados para aceptar una puntada. */
const CERCA = [0.7, 2.4]
/** Un hilo es una línea fina: a esta distancia, a los dos lados, ya se ve piel. */
const DELTA = 0.9
const PENDIENTES = Array.from({ length: 19 }, (_, i) => Math.tan(((i - 9) * 5 * Math.PI) / 180))
const SEPARACION_MIN = 1.8

/**
 * Propone las puntadas a partir de la foto enderezada (a `ppm` píxeles por mm) y
 * de la línea de la herida, en mm. Busca líneas finas que la cruzan. Es una
 * propuesta: la persona la corrige antes de medir.
 */
export function proponerPuntadas(img: Imagen, ppm: number, herida: Punto[]): Puntada[] {
  // La imagen se «estira» a lo largo de la herida: s avanza por ella y d se aleja hacia cada lado.
  const largos = herida.slice(1).map((p, i) => distancia(herida[i], p))
  const total = largos.reduce((s, l) => s + l, 0)
  if (total < 2) return []
  const nS = Math.floor(total / PASO) + 1
  const nD = 2 * Math.round(ALCANCE / PASO) + 1
  const mitad = (nD - 1) / 2
  const eje = Array.from({ length: nS }, (_, i) => {
    let s = i * PASO
    let k = 0
    while (k < largos.length - 1 && s > largos[k]) s -= largos[k++]
    const a = herida[k]
    const b = herida[k + 1]
    const u = { x: (b.x - a.x) / largos[k], y: (b.y - a.y) / largos[k] }
    return { p: { x: a.x + u.x * s, y: a.y + u.y * s }, n: { x: u.y, y: -u.x } }
  })
  const aMm = (iS: number, d: number): Punto => {
    const e = eje[Math.min(nS - 1, Math.max(0, Math.round(iS)))]
    return { x: e.p.x + e.n.x * d, y: e.p.y + e.n.y * d }
  }

  // Color suavizado (bloque de unos 0,25 mm) en cada nodo de la grilla.
  const color = new Float32Array(nS * nD * 3)
  const r = Math.max(1, Math.round(0.12 * ppm))
  for (let i = 0; i < nS; i++)
    for (let j = 0; j < nD; j++) {
      const p = aMm(i, (j - mitad) * PASO)
      const cx = Math.round(p.x * ppm)
      const cy = Math.round(p.y * ppm)
      let n = 0
      const o = (i * nD + j) * 3
      for (let y = Math.max(0, cy - r); y <= Math.min(img.height - 1, cy + r); y++)
        for (let x = Math.max(0, cx - r); x <= Math.min(img.width - 1, cx + r); x++) {
          const q = (y * img.width + x) * 4
          color[o] += img.data[q]
          color[o + 1] += img.data[q + 1]
          color[o + 2] += img.data[q + 2]
          n++
        }
      for (let c = 0; c < 3; c++) color[o + c] = n ? color[o + c] / n : -1
    }

  // Cuánto se destaca cada nodo respecto de la piel a los dos lados, en la dirección de la herida.
  const linea = new Float32Array(nS * nD)
  const k = Math.round(DELTA / PASO)
  for (let i = k; i < nS - k; i++)
    for (let j = 0; j < nD; j++) {
      const o = (i * nD + j) * 3
      const p = ((i - k) * nD + j) * 3
      const q = ((i + k) * nD + j) * 3
      if (color[o] < 0 || color[p] < 0 || color[q] < 0) continue
      let aa = 0
      let bb = 0
      let ab = 0
      for (let c = 0; c < 3; c++) {
        const x = color[o + c] - color[p + c]
        const y = color[o + c] - color[q + c]
        aa += x * x
        bb += y * y
        ab += x * y
      }
      if (ab > 0) linea[i * nD + j] = Math.sqrt(Math.min(aa, bb))
    }
  const en = (s: number, d: number) => {
    const i = Math.round(s)
    const j = Math.round(d / PASO) + mitad
    return i < 0 || i >= nS || j < 0 || j >= nD ? 0 : linea[i * nD + j]
  }

  // Puntaje de una recta que cruza la herida en s0: el lado donde menos se ve el hilo.
  const lado = (i: number, m: number, signo: 1 | -1) => {
    let suma = 0
    let n = 0
    for (let d = CERCA[0]; d <= CERCA[1]; d += PASO) {
      suma += en(i + (m * signo * d) / PASO, signo * d)
      n++
    }
    return suma / n
  }
  const puntajes = Array.from({ length: nS }, (_, i) => {
    let v = 0
    let m = 0
    for (const pend of PENDIENTES) {
      const x = Math.min(lado(i, pend, 1), lado(i, pend, -1))
      if (x > v) {
        v = x
        m = pend
      }
    }
    return { i, v, m }
  })
  const orden = [...puntajes].sort((a, b) => b.v - a.v)
  const mediana = orden[Math.floor(orden.length / 2)].v
  const mejor = orden[Math.min(orden.length - 1, 2)].v
  const umbral = Math.max(12, mediana * 2.5, mejor * 0.4)
  const elegidas: typeof orden = []
  for (const c of orden) {
    if (c.v < umbral) break
    if (elegidas.every((e) => Math.abs(e.i - c.i) * PASO >= SEPARACION_MIN)) elegidas.push(c)
  }

  // Sigue el hilo hacia afuera, dejándolo torcerse un poco, hasta que se pierde bajo la piel.
  const seguir = (c: { i: number; v: number; m: number }, signo: 1 | -1): Punto => {
    let s = c.i + (c.m * signo * CERCA[0]) / PASO
    let fin = { s, d: CERCA[0] }
    let perdido = 0
    for (let d = CERCA[0]; d <= ALCANCE; d += PASO) {
      let mejorV = 0
      let mejorS = s
      for (const ds of [0, -1, 1]) {
        const v = en(s + ds, signo * d)
        if (v > mejorV * 1.1) {
          mejorV = v
          mejorS = s + ds
        }
      }
      if (mejorV >= c.v * 0.45) {
        s = mejorS + c.m * signo
        fin = { s: mejorS, d }
        perdido = 0
      } else {
        s += c.m * signo
        perdido += PASO
        if (perdido > 0.6) break
      }
    }
    return aMm(fin.s, signo * fin.d)
  }
  return elegidas.sort((a, b) => a.i - b.i).map((c) => ({ a: seguir(c, 1), b: seguir(c, -1) }))
}
