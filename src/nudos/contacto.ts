import { Vector3 } from 'three'
import { ESCALA_MANO, articular, matrizMano, posicion, type Lado, type Mano } from './mano'

// Volumen de la mano para que el hilo no la atraviese: cada falange y cada hueso
// de la palma es una cápsula (un tubo de puntas redondas) con el grosor medido
// sobre el modelo 3D.

/** Hueso, articulación siguiente, hasta dónde llega (1 = la articulación) y radios en mm al comienzo y al final. */
type Hueso = [a: string, b: string, hasta: number, ra: number, rb: number]

const dedo = (n: string, palma: number, r: [number, number, number, number]): Hueso[] => [
  [`${n}-metacarpal`, `${n}-phalanx-proximal`, 1, palma, palma * 0.85],
  [`${n}-phalanx-proximal`, `${n}-phalanx-intermediate`, 1, r[0], r[1]],
  [`${n}-phalanx-intermediate`, `${n}-phalanx-distal`, 1, r[1], r[2]],
  [`${n}-phalanx-distal`, `${n}-tip`, 1.35, r[2], r[3]],
]

const HUESOS: Hueso[] = [
  ['thumb-metacarpal', 'thumb-phalanx-proximal', 1, 13, 11.5],
  ['thumb-phalanx-proximal', 'thumb-phalanx-distal', 1, 11, 9.8],
  ['thumb-phalanx-distal', 'thumb-tip', 1.15, 9.8, 8],
  ...dedo('index-finger', 14, [10.5, 8.4, 7.7, 6.6]),
  ...dedo('middle-finger', 14, [10.5, 8.6, 7.8, 6.7]),
  ...dedo('ring-finger', 13.5, [9.8, 8.2, 7.2, 6.4]),
  ...dedo('pinky-finger', 12.5, [8.8, 7.2, 6.4, 5.7]),
]

export interface Capsula {
  a: Vector3
  b: Vector3
  ra: number
  rb: number
  hueso: string
}

/** Las cápsulas de una mano, ya en la escena. */
export function capsulas(m: Mano, lado: Lado): Capsula[] {
  const art = articular(m.gesto)
  const M = matrizMano(m, lado)
  return HUESOS.map(([a, b, hasta, ra, rb]) => {
    const pa = posicion(a)
    const pb = pa.clone().lerp(posicion(b), hasta)
    return { a: pa.applyMatrix4(art[a]).applyMatrix4(M), b: pb.applyMatrix4(art[a]).applyMatrix4(M), ra: ra * ESCALA_MANO, rb: rb * ESCALA_MANO, hueso: a }
  })
}

/**
 * Apoya un hilo sobre la superficie de las manos: los puntos que quedarían dentro
 * de un dedo salen por el lado más cercano y arrastran un poco a sus vecinos.
 * `peso` 0 deja el punto donde está (el hilo entre dos yemas o dentro del puño).
 *
 * El recorrido del guion ya rodea los dedos por el lado correcto; esto solo
 * corrige lo que falta para que el hilo toque la piel en vez de hundirse.
 */
export function apoyar(p: Vector3[], peso: number[], caps: Capsula[], radio: number, vueltas = 10): Vector3[] {
  const n = p.length
  const des = new Float64Array(n * 3)
  const tmp = new Float64Array(n * 3)
  const cerca = caps.filter((c) => {
    const r = Math.max(c.ra, c.rb) + radio + 1.5
    const [x0, x1, y0, y1, z0, z1] = [Math.min(c.a.x, c.b.x) - r, Math.max(c.a.x, c.b.x) + r, Math.min(c.a.y, c.b.y) - r, Math.max(c.a.y, c.b.y) + r, Math.min(c.a.z, c.b.z) - r, Math.max(c.a.z, c.b.z) + r]
    return p.some((q) => q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1 && q.z > z0 && q.z < z1)
  }).map((c) => ({ c, d: c.b.clone().sub(c.a), l2: c.b.distanceToSquared(c.a) }))
  if (!cerca.length) return p
  const empujar = () => {
    let toca = false
    for (const { c, d, l2 } of cerca) {
      const max = Math.max(c.ra, c.rb) + radio
      for (let i = 0; i < n; i++) {
        if (peso[i] === 0) continue
        const x = p[i].x + des[3 * i] - c.a.x
        const y = p[i].y + des[3 * i + 1] - c.a.y
        const z = p[i].z + des[3 * i + 2] - c.a.z
        const f = Math.min(1, Math.max(0, (x * d.x + y * d.y + z * d.z) / l2))
        const ex = x - f * d.x
        const ey = y - f * d.y
        const ez = z - f * d.z
        const e2 = ex * ex + ey * ey + ez * ez
        if (e2 >= max * max) continue
        const e = Math.sqrt(e2) || 1e-6
        const falta = c.ra + (c.rb - c.ra) * f + radio - e
        if (falta <= 0) continue
        toca = true
        const k = (falta * peso[i]) / e
        des[3 * i] += ex * k
        des[3 * i + 1] += ey * k
        des[3 * i + 2] += ez * k
      }
    }
    return toca
  }
  for (let v = 0; v < vueltas; v++) {
    if (!empujar()) break
    // El desvío se reparte entre los vecinos: el hilo hace una curva, no un pico.
    for (let s = 0; s < 2; s++) {
      tmp.set(des)
      for (let i = 1; i < n - 1; i++) {
        if (peso[i] === 0) continue
        for (let k = 0; k < 3; k++) des[3 * i + k] = tmp[3 * i + k] * 0.5 + (tmp[3 * (i - 1) + k] + tmp[3 * (i + 1) + k]) * 0.25
      }
    }
  }
  empujar()
  empujar()
  return p.map((q, i) => new Vector3(q.x + des[3 * i], q.y + des[3 * i + 1], q.z + des[3 * i + 2]))
}
