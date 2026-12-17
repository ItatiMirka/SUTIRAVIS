import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { ParametrosAguja, Punta } from '../content/schema'

/**
 * Generador de agujas quirúrgicas en 3D a partir de sus medidas.
 *
 * Unidades: milímetros. La aguja es un arco de circunferencia en el plano XY,
 * con la cuerda sobre el eje X y centrada en el origen; el extremo de unión
 * (donde se engarza el hilo) queda a la izquierda y la punta a la derecha.
 * La parte convexa de la curva mira hacia +Y.
 *
 * El cuerpo se construye barriendo una sección transversal a lo largo del
 * arco. La sección cambia según el tramo: redonda en el cuerpo, triangular
 * en una punta cortante, y se afina hasta cero en la punta.
 */

import { medidasArco, type MedidasArco } from './arco'

export { medidasArco, type MedidasArco }

/** Fracción de la longitud total que ocupa la zona de la punta. */
const LARGO_PUNTA = 0.22
/** Fracción de la longitud que ocupa el engarce (swage) del hilo. */
const LARGO_ENGARCE = 0.07

export interface Seccion {
  /** Radio de la sección (mm). */
  radio: number
  /** 0 = círculo, 1 = triángulo. */
  triangulo: number
  /** Orientación del vértice del triángulo: +1 hacia afuera de la curva, -1 hacia adentro. */
  vertice: 1 | -1
}

/**
 * Sección transversal en la posición t (0 = extremo de unión, 1 = punta).
 */
export function seccionEn(t: number, punta: Punta, radioCuerpo: number): Seccion {
  // Engarce: un poco más grueso y con el extremo redondeado.
  let radio = radioCuerpo
  if (t < LARGO_ENGARCE) {
    const u = Math.min(1, (t / LARGO_ENGARCE) * 6)
    radio = radioCuerpo * 1.12 * Math.sqrt(Math.max(0, 1 - (1 - u) ** 2))
  }

  const inicioPunta = 1 - LARGO_PUNTA
  if (t <= inicioPunta) {
    return { radio, triangulo: 0, vertice: 1 }
  }

  const u = (t - inicioPunta) / LARGO_PUNTA // 0 → 1 dentro de la punta
  const afinado = (1 - u) ** 0.85

  switch (punta) {
    case 'conica':
      return { radio: radioCuerpo * afinado, triangulo: 0, vertice: 1 }
    case 'roma': {
      // Se afina poco y termina en una cúpula redondeada.
      const base = radioCuerpo * (1 - 0.45 * Math.min(1, u * 1.3))
      const cupula = u > 0.85 ? Math.sqrt(Math.max(0, 1 - ((u - 0.85) / 0.15) ** 2)) : 1
      return { radio: base * cupula, triangulo: 0, vertice: 1 }
    }
    case 'cortante_reversa':
    case 'cortante_convencional':
      return {
        radio: radioCuerpo * afinado,
        triangulo: Math.min(1, u * 2.5),
        // Reversa: el filo cortante está en la curvatura externa.
        // Convencional: el filo está en la curvatura interna.
        vertice: punta === 'cortante_reversa' ? 1 : -1,
      }
    case 'conica_cortante':
      // Cuerpo cónico con un pequeño trocar triangular solo en el extremo.
      return {
        radio: radioCuerpo * afinado,
        triangulo: u > 0.75 ? Math.min(1, (u - 0.75) * 6) : 0,
        vertice: 1,
      }
  }
}

/**
 * Distancia desde el centro al borde de la sección para el ángulo `a`.
 * `a = 0` apunta hacia afuera de la curva.
 */
export function radioPolar(a: number, s: Seccion): number {
  if (s.triangulo === 0) return s.radio
  const giro = s.vertice === 1 ? 0 : Math.PI
  const tercio = (2 * Math.PI) / 3
  let rel = (a - giro) % tercio
  if (rel < 0) rel += tercio
  // Triángulo equilátero con vértices en giro + k·120° y circunradio = radio.
  const inradio = s.radio * 0.5
  const tri = inradio / Math.cos(rel - tercio / 2)
  const triRedondeado = Math.min(tri, s.radio * 0.96)
  return s.radio * (1 - s.triangulo) + triRedondeado * s.triangulo
}

export interface OpcionesMalla {
  segmentosLargo?: number
  segmentosContorno?: number
}

export interface MallaAguja {
  posiciones: Float32Array
  indices: Uint32Array
  medidas: MedidasArco
}

/** Construye los vértices y triángulos de la aguja (sin depender de WebGL). */
export function mallaAguja(p: ParametrosAguja, op: OpcionesMalla = {}): MallaAguja {
  const nL = op.segmentosLargo ?? 160
  const nC = op.segmentosContorno ?? 36
  const medidas = medidasArco(p.fraccion, p.cuerdaMm)
  const { anguloRad, radioMm } = medidas
  const radioCuerpo = p.diametroMm / 2

  // Ángulos del arco: del extremo de unión (izquierda) a la punta (derecha).
  const phiInicio = Math.PI / 2 + anguloRad / 2
  // Desplaza el arco para que la cuerda quede sobre y = 0.
  const yCuerda = radioMm * Math.cos(anguloRad / 2)

  const posiciones: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= nL; i++) {
    const t = i / nL
    const phi = phiInicio - t * anguloRad
    const cx = radioMm * Math.cos(phi)
    const cy = radioMm * Math.sin(phi) - yCuerda
    // Normal hacia afuera de la curva (en el plano); el eje Z sale del plano.
    const nx = Math.cos(phi)
    const ny = Math.sin(phi)
    const s = seccionEn(t, p.punta, radioCuerpo)

    for (let j = 0; j < nC; j++) {
      const a = (j / nC) * Math.PI * 2
      const r = radioPolar(a, s)
      const u = Math.cos(a) * r // hacia afuera de la curva
      const v = Math.sin(a) * r // perpendicular al plano
      posiciones.push(cx + nx * u, cy + ny * u, v)
    }
  }

  for (let i = 0; i < nL; i++) {
    for (let j = 0; j < nC; j++) {
      const a = i * nC + j
      const b = i * nC + ((j + 1) % nC)
      const c = (i + 1) * nC + j
      const d = (i + 1) * nC + ((j + 1) % nC)
      indices.push(a, b, c, b, d, c)
    }
  }

  return {
    posiciones: new Float32Array(posiciones),
    indices: new Uint32Array(indices),
    medidas,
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
