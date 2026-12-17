import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Cuerpo, ParametrosAguja, Punta, Union } from '../content/schema'
import { colocar, lineaCentral, medidasAguja, tramosDe, type MedidasAguja } from './arco'

/**
 * Generador de agujas quirúrgicas en 3D a partir de sus medidas.
 *
 * Unidades: milímetros. La aguja está en el plano XY; el extremo de unión
 * (donde va el hilo) queda a la izquierda y la punta a la derecha, con el lado
 * convexo de la curva hacia +Y.
 *
 * El cuerpo se construye barriendo una sección transversal a lo largo de la
 * línea central. En cada punto de la sección, `u` mide hacia afuera de la
 * curva (en el plano) y `v` sale del plano (eje Z).
 */

export { medidasAguja, type MedidasAguja }

/** Fracción del largo que ocupa la zona de la punta. */
export const LARGO_PUNTA = 0.22
/** Fracción del largo que ocupa el extremo de unión (engarce u ojo). */
export const LARGO_UNION = 0.07

type Poligono = 'triangulo_afuera' | 'triangulo_adentro' | 'espatula' | 'rombo' | 'rectangulo'

/** Vértices de cada sección, con circunradio ≈ 1, en coordenadas (u, v). */
const VERTICES: Record<Poligono, [number, number][]> = {
  // Reversa: un filo hacia la curvatura externa (u+).
  triangulo_afuera: [0, 120, 240].map((g) => polar(g)),
  // Convencional: un filo hacia la curvatura interna (u−).
  triangulo_adentro: [180, 300, 60].map((g) => polar(g)),
  // Espátula: caras planas arriba y abajo, filos a los costados (v±).
  espatula: [[0, 1], [0.32, 0.55], [0.32, -0.55], [0, -1], [-0.32, -0.55], [-0.32, 0.55]],
  // Diamante: cuatro filos.
  rombo: [[1, 0], [0, 1], [-1, 0], [0, -1]],
  // Cuerpo aplanado: caras planas en la curvatura interna y externa,
  // que es donde apoyan las mandíbulas del portaagujas.
  rectangulo: [[0.62, 0.9], [-0.62, 0.9], [-0.62, -0.9], [0.62, -0.9]],
}

function polar(g: number): [number, number] {
  const a = (g * Math.PI) / 180
  return [Math.cos(a), Math.sin(a)]
}

/** Distancia del centro al borde del polígono en la dirección `a`. */
export function radioPoligono(a: number, p: Poligono): number {
  const dx = Math.cos(a)
  const dy = Math.sin(a)
  const v = VERTICES[p]
  let mejor = Infinity
  for (let i = 0; i < v.length; i++) {
    const [x1, y1] = v[i]
    const [x2, y2] = v[(i + 1) % v.length]
    const ex = x2 - x1
    const ey = y2 - y1
    const den = dx * ey - dy * ex
    if (Math.abs(den) < 1e-12) continue
    const t = (x1 * ey - y1 * ex) / den
    const s = (x1 * dy - y1 * dx) / den
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) mejor = Math.min(mejor, t)
  }
  return mejor === Infinity ? 1 : mejor
}

export interface Seccion {
  /** Radio de referencia (mm). */
  radio: number
  /** Forma hacia la que se mezcla el círculo; null = círculo. */
  poligono: Poligono | null
  /** 0 = círculo, 1 = polígono. */
  mezcla: number
}

/** Punto (u, v) del contorno de la sección en el ángulo `a` (0 = hacia afuera). */
export function puntoSeccion(a: number, s: Seccion): [number, number] {
  let r = s.radio
  if (s.poligono && s.mezcla > 0) {
    r = s.radio * (1 - s.mezcla + s.mezcla * radioPoligono(a, s.poligono))
  }
  return [Math.cos(a) * r, Math.sin(a) * r]
}

function seccionCuerpo(cuerpo: Cuerpo, punta: Punta, radio: number): Seccion {
  switch (cuerpo) {
    case 'redondo':
      return { radio, poligono: null, mezcla: 0 }
    case 'aplanado':
      return { radio, poligono: 'rectangulo', mezcla: 0.75 }
    case 'triangular':
      return {
        radio: radio * 1.15,
        poligono: punta === 'cortante_convencional' ? 'triangulo_adentro' : 'triangulo_afuera',
        mezcla: 0.85,
      }
  }
}

function seccionPunta(punta: Punta, radio: number, u: number): Seccion {
  // u: 0 al empezar la zona de la punta, 1 en el extremo.
  const afinado = (1 - u) ** 0.85
  switch (punta) {
    case 'conica':
      return { radio: radio * afinado, poligono: null, mezcla: 0 }
    case 'roma': {
      // Se afina poco y termina en una cúpula redondeada.
      const base = radio * (1 - 0.45 * Math.min(1, u * 1.3))
      const cupula = u > 0.85 ? Math.sqrt(Math.max(0, 1 - ((u - 0.85) / 0.15) ** 2)) : 1
      return { radio: base * cupula, poligono: null, mezcla: 0 }
    }
    case 'cortante_reversa':
    case 'cortante_convencional':
      return {
        radio: radio * afinado,
        poligono: punta === 'cortante_reversa' ? 'triangulo_afuera' : 'triangulo_adentro',
        mezcla: Math.min(1, u * 2.5),
      }
    case 'conica_cortante':
      // Cuerpo cónico con un pequeño trocar triangular solo en el extremo.
      return {
        radio: radio * afinado,
        poligono: 'triangulo_afuera',
        mezcla: u > 0.75 ? Math.min(1, (u - 0.75) * 6) : 0,
      }
    case 'espatulada':
      return {
        radio: radio * 1.25 * (1 - u) ** 0.7,
        poligono: 'espatula',
        mezcla: Math.min(1, u * 3),
      }
    case 'diamante':
      return { radio: radio * afinado, poligono: 'rombo', mezcla: Math.min(1, u * 2.5) }
  }
}

/**
 * Punto del contorno en la posición t (0 = extremo de unión, 1 = punta)
 * y el ángulo a de la sección.
 */
export function contornoEn(
  t: number,
  a: number,
  p: Pick<ParametrosAguja, 'punta' | 'cuerpo' | 'union'>,
  radio: number,
): [number, number] {
  // Extremo de unión: engarce algo más grueso o extremo del ojo, redondeado.
  let escala = 1
  let cuerpo: Cuerpo = p.cuerpo
  if (t < LARGO_UNION) {
    const engrosado = esEngarce(p.union) ? 1.12 : 1
    const w = Math.min(1, (t / LARGO_UNION) * 6)
    escala = engrosado * Math.sqrt(Math.max(0, 1 - (1 - w) ** 2))
    if (esEngarce(p.union)) cuerpo = 'redondo' // el engarce es un tubito redondo
  }

  const base = seccionCuerpo(cuerpo, p.punta, radio * escala)
  const inicioPunta = 1 - LARGO_PUNTA
  if (t <= inicioPunta) return puntoSeccion(a, base)

  const u = (t - inicioPunta) / LARGO_PUNTA
  const pc = puntoSeccion(a, seccionPunta(p.punta, radio, u))
  // Transición suave del cuerpo a la punta durante el primer tercio.
  const w = Math.min(1, u / 0.3)
  const pb = puntoSeccion(a, { ...base, radio: base.radio * (1 - u) ** 0.85 })
  return [pb[0] * (1 - w) + pc[0] * w, pb[1] * (1 - w) + pc[1] * w]
}

export function esEngarce(union: Union): boolean {
  return union === 'engarzada' || union === 'liberacion_controlada'
}

export interface OpcionesMalla {
  segmentosLargo?: number
  segmentosContorno?: number
}

export interface MallaAguja {
  posiciones: Float32Array
  indices: Uint32Array
  medidas: MedidasAguja
  /** Extremo de unión: posición y dirección hacia afuera de la aguja (para el hilo o el ojo). */
  union: { x: number; y: number; dx: number; dy: number }
}

/** Construye los vértices y triángulos de la aguja (sin depender de WebGL). */
export function mallaAguja(p: ParametrosAguja, op: OpcionesMalla = {}): MallaAguja {
  const nL = op.segmentosLargo ?? 200
  const nC = op.segmentosContorno ?? 36
  const tramos = tramosDe(p.forma, p.largoMm)
  const linea = colocar(lineaCentral(tramos, nL), tramos)
  const radio = p.diametroMm / 2

  const posiciones: number[] = []
  const indices: number[] = []

  linea.forEach((c, i) => {
    const t = i / nL
    // Normal hacia afuera de la curva: la tangente girada 90° a la izquierda.
    const nx = -Math.sin(c.rumbo)
    const ny = Math.cos(c.rumbo)
    for (let j = 0; j < nC; j++) {
      const a = (j / nC) * Math.PI * 2
      const [u, v] = contornoEn(t, a, p, radio)
      posiciones.push(c.x + nx * u, c.y + ny * u, v)
    }
  })

  for (let i = 0; i < nL; i++) {
    for (let j = 0; j < nC; j++) {
      const a = i * nC + j
      const b = i * nC + ((j + 1) % nC)
      const c = (i + 1) * nC + j
      const d = (i + 1) * nC + ((j + 1) % nC)
      indices.push(a, b, c, b, d, c)
    }
  }

  const inicio = linea[0]
  return {
    posiciones: new Float32Array(posiciones),
    indices: new Uint32Array(indices),
    medidas: medidasAguja(p.forma, p.largoMm),
    union: { x: inicio.x, y: inicio.y, dx: -Math.cos(inicio.rumbo), dy: -Math.sin(inicio.rumbo) },
  }
}

/** Geometría lista para Three.js. */
export function geometriaAguja(p: ParametrosAguja, op?: OpcionesMalla): BufferGeometry {
  const { posiciones, indices } = mallaAguja(p, op)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(posiciones, 3))
  g.setIndex(Array.from(indices))
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}
