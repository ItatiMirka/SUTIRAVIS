export interface Punto {
  x: number
  y: number
}

/** Matriz de 3 × 3 por filas, con h[8] = 1. */
export type Homografia = number[]

/** Resuelve A·x = b por eliminación de Gauss con pivote. Devuelve null si no hay solución única. */
function resolver(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((f, i) => [...f, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let f = c + 1; f < n; f++) if (Math.abs(M[f][c]) > Math.abs(M[p][c])) p = f
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let f = 0; f < n; f++) {
      if (f === c) continue
      const k = M[f][c] / M[c][c]
      for (let j = c; j <= n; j++) M[f][j] -= k * M[c][j]
    }
  }
  return M.map((f, i) => f[n] / f[i])
}

/** Centra y escala los puntos para que el ajuste sea estable. */
function normalizar(ps: Punto[]) {
  const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length
  const cy = ps.reduce((s, p) => s + p.y, 0) / ps.length
  const d = ps.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / ps.length || 1
  const k = Math.SQRT2 / d
  return { ps: ps.map((p) => ({ x: (p.x - cx) * k, y: (p.y - cy) * k })), T: [k, 0, -k * cx, 0, k, -k * cy, 0, 0, 1], Tinv: [1 / k, 0, cx, 0, 1 / k, cy, 0, 0, 1] }
}

function multiplicar(a: number[], b: number[]): number[] {
  const r = new Array<number>(9)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]
  return r
}

/** Homografía por mínimos cuadrados que lleva `de` a `a` (4 puntos o más). */
export function ajustarHomografia(de: Punto[], a: Punto[]): Homografia | null {
  if (de.length < 4 || de.length !== a.length) return null
  const N = normalizar(de)
  const M = normalizar(a)
  const AtA = Array.from({ length: 8 }, () => new Array<number>(8).fill(0))
  const Atb = new Array<number>(8).fill(0)
  N.ps.forEach((p, i) => {
    const q = M.ps[i]
    const filas: [number[], number][] = [
      [[p.x, p.y, 1, 0, 0, 0, -q.x * p.x, -q.x * p.y], q.x],
      [[0, 0, 0, p.x, p.y, 1, -q.y * p.x, -q.y * p.y], q.y],
    ]
    for (const [f, b] of filas)
      for (let r = 0; r < 8; r++) {
        Atb[r] += f[r] * b
        for (let c = 0; c < 8; c++) AtA[r][c] += f[r] * f[c]
      }
  })
  const h = resolver(AtA, Atb)
  if (!h) return null
  const H = multiplicar(multiplicar(M.Tinv, [...h, 1]), N.T)
  return H.map((v) => v / H[8])
}

export function aplicar(H: Homografia, p: Punto): Punto {
  const w = H[6] * p.x + H[7] * p.y + H[8]
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / w, y: (H[3] * p.x + H[4] * p.y + H[5]) / w }
}

/** Cuánto estira la homografía en un punto: valores singulares mayor y menor de su derivada. */
export function escalaLocal(H: Homografia, p: Punto): { mayor: number; menor: number } {
  const e = 0.01
  const o = aplicar(H, p)
  const dx = aplicar(H, { x: p.x + e, y: p.y })
  const dy = aplicar(H, { x: p.x, y: p.y + e })
  const a = (dx.x - o.x) / e
  const c = (dx.y - o.y) / e
  const b = (dy.x - o.x) / e
  const d = (dy.y - o.y) / e
  const s = (a * a + b * b + c * c + d * d) / 2
  const det = a * d - b * c
  const r = Math.sqrt(Math.max(0, s * s - det * det))
  return { mayor: Math.sqrt(s + r), menor: Math.sqrt(Math.max(0, s - r)) }
}

export function distancia(a: Punto, b: Punto): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
