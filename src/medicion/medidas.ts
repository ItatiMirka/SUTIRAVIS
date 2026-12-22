import { distancia, type Punto } from './geometria'

/** Una puntada vista en la piel: el punto donde entra el hilo en cada borde (mm, dentro de la ventana). */
export interface Puntada {
  a: Punto
  b: Punto
}

/** Coordenadas respecto de la herida: avance `s` y distancia con signo `d` (positiva hacia arriba). */
export function respectoHerida(herida: Punto[], p: Punto): { s: number; d: number; dir: Punto } {
  let mejor = { s: 0, d: Infinity, dir: { x: 1, y: 0 } }
  let previo = 0
  for (let i = 0; i < herida.length - 1; i++) {
    const a = herida[i]
    const b = herida[i + 1]
    const L = distancia(a, b)
    if (L === 0) continue
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }
    const w = { x: p.x - a.x, y: p.y - a.y }
    let t = w.x * u.x + w.y * u.y
    // El primer y el último tramo se prolongan: una puntada puede quedar justo pasado el extremo.
    if (i > 0) t = Math.max(0, t)
    if (i < herida.length - 2) t = Math.min(L, t)
    const cruz = u.x * w.y - u.y * w.x
    const dist = Math.hypot(w.x - u.x * t, w.y - u.y * t)
    if (dist < Math.abs(mejor.d)) mejor = { s: previo + t, d: cruz > 0 ? -dist : dist, dir: u }
    previo += L
  }
  return mejor
}

export interface MedidaPuntada {
  /** Avance a lo largo de la herida donde la puntada la cruza (mm). */
  s: number
  bordeA: number
  bordeB: number
  /** Diferencia entre las dos distancias al borde (mm). */
  asimetria: number
  /** Desvío respecto de la perpendicular a la herida, en grados. */
  inclinacion: number
}

export interface Resumen {
  media: number
  min: number
  max: number
}

export interface Medidas {
  /** En orden a lo largo de la herida. */
  puntadas: MedidaPuntada[]
  /** Distancia entre cada puntada y la siguiente. */
  separaciones: number[]
  separacion: Resumen | null
  borde: Resumen | null
  asimetriaMedia: number | null
  inclinacionMedia: number | null
}

export function resumir(v: number[]): Resumen | null {
  if (v.length === 0) return null
  return { media: v.reduce((s, x) => s + x, 0) / v.length, min: Math.min(...v), max: Math.max(...v) }
}

/** Orienta la herida de izquierda a derecha, para que «arriba» y la numeración sean siempre iguales. */
export function orientar(herida: Punto[]): Punto[] {
  const a = herida[0]
  const b = herida[herida.length - 1]
  return b.x < a.x || (b.x === a.x && b.y < a.y) ? [...herida].reverse() : herida
}

/** Una puntada solo se puede medir si sus dos puntos están en bordes distintos. */
export function cruzaHerida(herida: Punto[], p: Puntada): boolean {
  return respectoHerida(herida, p.a).d * respectoHerida(herida, p.b).d < 0
}

/** Deja `a` arriba de la herida y ordena las puntadas de izquierda a derecha. */
export function ordenar(herida: Punto[], puntadas: Puntada[]): Puntada[] {
  return puntadas
    .map((p) => (respectoHerida(herida, p.a).d >= respectoHerida(herida, p.b).d ? p : { a: p.b, b: p.a }))
    .map((p) => ({ p, s: respectoHerida(herida, p.a).s + respectoHerida(herida, p.b).s }))
    .sort((x, y) => x.s - y.s)
    .map((x) => x.p)
}

/**
 * Mide las puntadas. `escala` corrige la impresión: es lo que mide con regla la
 * línea de 100 mm, dividido por 100.
 */
export function medir(herida: Punto[], puntadas: Puntada[], escala = 1): Medidas {
  const lista = ordenar(herida, puntadas).filter((p) => cruzaHerida(herida, p))
  const ms = lista.map((p): MedidaPuntada => {
    const a = respectoHerida(herida, p.a)
    const b = respectoHerida(herida, p.b)
    const da = Math.abs(a.d)
    const db = Math.abs(b.d)
    const L = distancia(p.a, p.b)
    const dir = { x: a.dir.x + b.dir.x, y: a.dir.y + b.dir.y }
    const n = Math.hypot(dir.x, dir.y) || 1
    const seno = Math.abs(((p.b.x - p.a.x) * dir.x + (p.b.y - p.a.y) * dir.y) / (L * n))
    return {
      s: (a.s + ((b.s - a.s) * da) / (da + db)) * escala,
      bordeA: da * escala,
      bordeB: db * escala,
      asimetria: Math.abs(da - db) * escala,
      inclinacion: (Math.asin(Math.min(1, seno)) * 180) / Math.PI,
    }
  })
  const separaciones = ms.slice(1).map((m, i) => m.s - ms[i].s)
  return {
    puntadas: ms,
    separaciones,
    separacion: resumir(separaciones),
    borde: resumir(ms.flatMap((m) => [m.bordeA, m.bordeB])),
    asimetriaMedia: resumir(ms.map((m) => m.asimetria))?.media ?? null,
    inclinacionMedia: resumir(ms.map((m) => m.inclinacion))?.media ?? null,
  }
}
