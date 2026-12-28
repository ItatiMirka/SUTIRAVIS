import { Vector3 } from 'three'
import type { Cierre, Empuje, Herida, Tejido } from './motor'

// Cómo se mueve el tejido: la herida que se abre y se cierra, los bordes que
// se evierten o se invierten y la piel que cede donde empuja la aguja. La
// superficie y el hilo usan las mismas funciones, así el hilo apoyado sube y
// baja con la piel en vez de hundirse en ella.

/** Medio ancho del bloque de tejido (mm). */
export const ANCHO_Z = 22

export interface Capa {
  /** Profundidad donde termina la capa (mm, negativa). */
  hasta: number
  color: string
}

export const CAPAS: Record<Tejido, Capa[]> = {
  piel: [
    { hasta: -0.45, color: '#e0a283' }, // epidermis
    { hasta: -3, color: '#c96f61' }, // dermis
    { hasta: -10, color: '#e3b04b' }, // tejido subcutáneo
  ],
  encia: [
    { hasta: -0.5, color: '#d9707a' }, // epitelio
    { hasta: -3, color: '#b5404b' }, // tejido conectivo y periostio
    { hasta: -10, color: '#e6d6b0' }, // hueso
  ],
  intestino: [
    { hasta: -0.3, color: '#dd8b80' }, // serosa
    { hasta: -1.9, color: '#b9483f' }, // muscular
    { hasta: -2.8, color: '#ecc9b0' }, // submucosa
    { hasta: -4, color: '#cf6a61' }, // mucosa
  ],
  aponeurosis: [
    { hasta: -1.9, color: '#e4dcc4' }, // línea alba
    { hasta: -9.3, color: '#e3b04b' }, // grasa preperitoneal
    { hasta: -10, color: '#c98a80' }, // peritoneo
  ],
  tendon: [{ hasta: -4.6, color: '#e6dcc6' }],
  higado: [
    { hasta: -0.3, color: '#a35f52' }, // cápsula de Glisson
    { hasta: -10, color: '#7a2c25' }, // parénquima
  ],
  vaso: [{ hasta: -8.4, color: '#d99a8c' }],
}

/** Sección del tendón: una elipse con lo más alto en y = 0. */
export const TENDON = { rx: 3.7, ry: 2.3 }
/** Sección de un vaso: un círculo hueco, con el espesor de su pared. */
export const VASO_SECCION = { rx: 4.2, ry: 4.2, pared: 0.9 }

/** Medidas de lo que se cose en las heridas transversales. */
export const seccion = (h: Herida): { rx: number; ry: number; pared?: number } => (h.tejido === 'vaso' ? VASO_SECCION : TENDON)

/** Cuánto se corre en Z la línea de una herida en esquina: recta que se quiebra en V, con la punta en x = 0. */
export function quiebre(h: Herida, x: number, z: number): number {
  if (h.forma !== 'esquina') return 0
  const s = Math.sqrt(x * x + 1.4) - Math.sqrt(1.4)
  // Se atenúa hacia los costados: el borde del bloque no se deforma.
  return -1.05 * 9 * Math.tanh(s / 9) * Math.max(0, 1 - (z / ANCHO_Z) ** 2)
}

export const fondo = (h: Herida) => CAPAS[h.tejido ?? 'piel'][CAPAS[h.tejido ?? 'piel'].length - 1].hasta

const redonda = (h: Herida) => h.forma === 'ovalada' || h.forma === 'circular'

/** Forma de la herida a lo largo de X: 1 = apertura completa, 0 = fuera de la herida. */
export function envolvente(h: Herida, x: number): number {
  if (h.forma === 'transversal') return 1
  if (redonda(h)) {
    const c = (h.desde + h.hasta) / 2
    const r = (h.hasta - h.desde) / 2
    return Math.sqrt(Math.max(0, 1 - ((x - c) / r) ** 2))
  }
  const extremo = 3.5
  return Math.sqrt(Math.min(1, Math.max(0, (x - h.desde) / extremo), Math.max(0, (h.hasta - x) / extremo)))
}

/** Cuánto se cerró la herida en x (0 a 1). */
export function cerrado(cierre: Cierre[], x: number): number {
  let c = 0
  for (const k of cierre) c = Math.max(c, k.f * Math.exp(-(((x - k.x) / 5.5) ** 2)))
  return c
}

/** Qué parte de la separación queda a la profundidad y: la herida se angosta hacia el fondo. */
function perfil(h: Herida, y: number): number {
  if (h.forma === 'transversal') return 1
  const f = h.fondoHerida ?? fondo(h)
  const t = Math.min(1, Math.max(0, (y - f) / 3))
  return y <= f ? 0 : t * t * (3 - 2 * t)
}

/** Media separación de los bordes en (x, y), con la herida en el estado `cierre`. */
export function mediaApertura(h: Herida, cierre: Cierre[], x: number, y: number): number {
  // Un tendón se une entero: no hay una parte de la herida que se cierre antes.
  const c = h.forma === 'circular' ? 0 : h.forma === 'transversal' ? Math.max(0, ...cierre.map((k) => k.f)) : cerrado(cierre, x)
  return (h.apertura / 2) * envolvente(h, x) * (1 - c) * perfil(h, y)
}

/** Altura que ganan (eversión) o pierden (inversión) los bordes ya cerrados, a la distancia z0 del borde. */
function relieve(h: Herida, cierre: Cierre[], x: number, y: number, z0: number): number {
  if (h.forma === 'circular') return 0
  const c = cerrado(cierre, x)
  if (c <= 0) return 0
  const ev = h.relieve ?? 0.55
  const ancho = ev < 0 ? 2.2 : 1.7
  const env = h.forma === 'ovalada' ? envolvente(h, x) : Math.max(0, envolvente(h, x))
  return ev * env * c * Math.exp(-((z0 / ancho) ** 2)) * Math.max(0, 1 + y / (ev < 0 ? 6 : 3))
}

/** Hundimiento o carpa que hace la aguja al empujar. */
function empujar(empuje: Empuje[], x: number, y: number, z: number): number {
  let s = 0
  for (const e of empuje) s += e.f * Math.exp(-(((x - e.x) ** 2 + (z - e.z) ** 2) / 1.7))
  return s === 0 ? 0 : s * Math.max(0, 1 + y / 2.5)
}

/** Bolsa de tabaco: todo se acerca al centro y la superficie se pliega. */
function fruncir(h: Herida, cierre: Cierre[], p: Vector3): Vector3 {
  if (h.forma !== 'circular') return p
  let f = 0
  for (const c of cierre) f = Math.max(f, c.f)
  if (f <= 0) return p
  const cx = (h.desde + h.hasta) / 2
  const dx = p.x - cx
  const r = Math.hypot(dx, p.z)
  const R = h.apertura / 2
  if (r < 1e-6) return p
  // El borde llega casi al centro; lejos no se mueve.
  const lejos = Math.exp(-((Math.max(0, r - R) / 8) ** 2))
  const k = 1 - 0.86 * f * lejos
  const ang = Math.atan2(p.z, dx)
  const cerca = Math.exp(-((Math.max(0, r - R) / 6) ** 2)) * Math.min(1, r / R)
  const alto = p.y > -4 ? 1 : 0.4
  p.x = cx + dx * k
  p.z *= k
  p.y += f * cerca * alto * (0.42 * Math.cos(ang * 12) - 0.5 * Math.exp(-(((r - R) / 2.5) ** 2)))
  return p
}

/**
 * Lleva un punto del tejido en reposo (z0 = distancia al borde de la herida)
 * a su lugar con la herida en el estado `cierre`.
 */
export function deformar(h: Herida, cierre: Cierre[], empuje: Empuje[], x: number, y: number, z0: number, lado: 1 | -1, destino: Vector3): Vector3 {
  const g = mediaApertura(h, cierre, x, y)
  const z = lado * (z0 + g * (1 - z0 / ANCHO_Z))
  if (h.forma === 'transversal') {
    // El borde cortado es apenas romo; lejos del corte el tendón se hunde bajo el campo.
    const romo = 1 - 0.1 * Math.exp(-z0 / 0.25)
    const baja = Math.max(0, (Math.abs(z) - 13) / 7) ** 2 * 3.5
    destino.set(x * romo, -seccion(h).ry + (y + seccion(h).ry) * romo - baja, z)
    destino.y += empujar(empuje, x, y, z)
    return destino
  }
  // El filo del borde es redondeado.
  const filo = y > -0.4 ? -0.22 * envolvente(h, x) * (1 - cerrado(cierre, x)) * Math.exp(-z0 / 0.3) : 0
  destino.set(x, y + relieve(h, cierre, x, y, z0) + filo, z)
  destino.y += empujar(empuje, x, y, z)
  fruncir(h, cierre, destino)
  destino.z += quiebre(h, x, destino.z)
  return destino
}

const lerpN = (a: number, b: number, t: number) => a + (b - a) * t

/** Mueve un punto del hilo, dado con la herida abierta, junto con el tejido que lo rodea. */
export function moverHilo(h: Herida, cierre: Cierre[], p: Vector3): Vector3 {
  if (cierre.length === 0) return p
  const peso = p.y < 1 ? 1 : Math.max(0, 1 - (p.y - 1) / 4)
  if (peso <= 0 || Math.abs(p.z) > ANCHO_Z) return p
  const y = Math.min(0, p.y)
  const lado = p.z < 0 ? -1 : 1
  const z = Math.abs(p.z)
  const g0 = mediaApertura(h, [], p.x, y)
  const g1 = mediaApertura(h, cierre, p.x, y)
  let z1: number
  let z0 = 0
  if (z >= g0) {
    z0 = (z - g0) / (1 - g0 / ANCHO_Z)
    z1 = z0 + g1 * (1 - z0 / ANCHO_Z)
  } else z1 = g0 > 0 ? (z / g0) * g1 : z
  // El hilo que cruza por encima no se quiebra en el borde: se acorta de a poco.
  if (p.y > 0 && g0 > 0 && h.forma !== 'circular') {
    const corrida = (g0 - g1) * (1 - z / ANCHO_Z)
    z1 = lerpN(z1, z - corrida * Math.min(1, z / (4 * g0)), Math.min(1, p.y / 0.12))
  }
  const x0 = p.x
  const y0 = p.y
  const zf = p.z
  p.z = lado * z1
  if (h.forma !== 'transversal') p.y += relieve(h, cierre, p.x, y, z0)
  if (h.entierra && y0 > 0 && z < 3.8) p.y -= 1.2 * cerrado(cierre, x0) * envolvente(h, x0)
  fruncir(h, cierre, p)
  p.x = x0 + (p.x - x0) * peso
  p.y = y0 + (p.y - y0) * peso
  p.z = zf + (p.z - zf) * peso
  return p
}
