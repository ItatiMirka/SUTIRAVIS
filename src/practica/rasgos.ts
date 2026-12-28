import type { Lado } from '../nudos/mano'

// Lo que la guía mira de las manos. Todo sale de la imagen (no de la profundidad
// que estima el detector, que con las manos en pinza se equivoca mucho) y se mide
// en palmas, para que no importe a qué distancia esté la cámara.

export interface Punto {
  x: number
  y: number
}

/** Una mano tal como la entrega el detector: 21 puntos en fracciones de la imagen. */
export interface ManoVista {
  puntos: Punto[]
  /** Mano derecha o izquierda de la persona, y qué tan seguro está el detector (0,5 a 1). */
  lado: Lado
  seguridad: number
}

export type Manos = Partial<Record<Lado, Punto[]>>

const dist = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y)
const medio = (a: Punto, b: Punto): Punto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Largo de la palma en la imagen: el mayor de tres, porque alguno siempre se ve de punta. */
export const palma = (p: Punto[]) => Math.max(dist(p[5], p[0]), dist(p[9], p[0]), dist(p[17], p[0]))
/** Punto medio entre las yemas del pulgar y del índice. */
export const yemas = (p: Punto[]) => medio(p[4], p[8])

/** Pasa a coordenadas con la misma escala a lo ancho y a lo alto (el alto de la imagen vale 1). */
export const cuadrar = (p: Punto[], aspecto: number): Punto[] => p.map((q) => ({ x: q.x * aspecto, y: q.y }))

/** Cuánto pesa que una mano haya estado cerca de ahí en el cuadro anterior, frente a lo que dice el detector. */
const PESO_LUGAR = 0.5

/**
 * Decide cuál es la izquierda y cuál la derecha. El detector a veces dice que las
 * dos son la misma: entonces cuenta dónde estaba cada una un momento antes.
 */
export function asignarLados(vistas: ManoVista[], antes: Manos): Manos {
  let v = [...vistas].sort((a, b) => b.seguridad - a.seguridad).slice(0, 2)
  // A veces ve dos veces la misma mano.
  if (v.length === 2 && dist(v[0].puntos[0], v[1].puntos[0]) < 0.35 * palma(v[0].puntos) && dist(yemas(v[0].puntos), yemas(v[1].puntos)) < 0.35 * palma(v[0].puntos)) v = [v[0]]
  const costo = (m: ManoVista, lado: Lado) => {
    const p = antes[lado]
    return (m.lado === lado ? 1 - m.seguridad : m.seguridad) + (p ? PESO_LUGAR * Math.min(2, dist(p[0], m.puntos[0]) / palma(m.puntos)) : PESO_LUGAR)
  }
  if (v.length === 0) return {}
  if (v.length === 1) return costo(v[0], 'izq') < costo(v[0], 'der') ? { izq: v[0].puntos } : { der: v[0].puntos }
  const [a, b] = v
  return costo(a, 'izq') + costo(b, 'der') < costo(a, 'der') + costo(b, 'izq')
    ? { izq: a.puntos, der: b.puntos }
    : { izq: b.puntos, der: a.puntos }
}

/**
 * Hacia dónde queda en la imagen la derecha de quien anuda: 1 si es la derecha de
 * la imagen (la cámara mira desde su lado) o −1 si es la izquierda (la cámara está enfrente).
 */
export type Sentido = 1 | -1

/** Qué mano lleva el cabo corto. En la animación, la derecha; para quien sutura con la izquierda, al revés. */
export interface Roles {
  corto: Lado
  largo: Lado
}
export const ROLES: Roles = { corto: 'der', largo: 'izq' }
export const ROLES_ZURDA: Roles = { corto: 'izq', largo: 'der' }

export interface Rasgos {
  /** Distancia entre las yemas del pulgar y el índice de cada mano, en palmas. null si no se ve la mano. */
  pinzaCorto: number | null
  pinzaLargo: number | null
  /** Distancia entre las dos pinzas, en palmas. */
  separacion: number | null
  /** Cuánto está la mano del corto hacia su propio lado (> 0) o ya cruzada (< 0). */
  deSuLado: number | null
  /** Cuánto más cerca de quien anuda está la mano del corto (> 0) que la del largo. */
  haciaMi: number | null
}

export function sentidoInicial(m: Manos, roles: Roles): Sentido | null {
  const c = m[roles.corto]
  const l = m[roles.largo]
  if (!c || !l) return null
  const derecha = roles.corto === 'der' ? yemas(c).x - yemas(l).x : yemas(l).x - yemas(c).x
  return derecha > 0 ? 1 : -1
}

export function medirManos(m: Manos, roles: Roles, sentido: Sentido): Rasgos {
  const c = m[roles.corto]
  const l = m[roles.largo]
  const pinza = (p: Punto[] | undefined) => (p ? dist(p[4], p[8]) / palma(p) : null)
  const r: Rasgos = { pinzaCorto: pinza(c), pinzaLargo: pinza(l), separacion: null, deSuLado: null, haciaMi: null }
  if (c && l) {
    const u = (palma(c) + palma(l)) / 2
    const yc = yemas(c)
    const yl = yemas(l)
    r.separacion = dist(yc, yl) / u
    r.deSuLado = ((yc.x - yl.x) / u) * sentido * (roles.corto === 'der' ? 1 : -1)
    // Con la cámara enfrente y en alto, quien anuda queda arriba en la imagen; desde su lado, abajo.
    r.haciaMi = ((yc.y - yl.y) / u) * sentido
  }
  return r
}
