import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix4,
  Shape,
  TorusGeometry,
  Vector2,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { HojaBisturi, ModeloInstrumento } from '../content/schema'
import { APERTURA_INICIAL, MOVIMIENTO } from '../data/instrumental'

// Generador de instrumental en 3D. Cada instrumento se arma con piezas
// simples (barridos de un rectángulo a lo largo de una línea, anillos,
// cajas) a partir de sus medidas. Las unidades son milímetros.
//
// Las piezas que se mueven juntas forman un «grupo» (una rama, una hoja de
// bisturí…). La función `pose` dice, para un grado de apertura entre 0 y 1,
// cómo se ubica cada grupo: un giro alrededor de un pivote en el plano XY,
// un estiramiento y un desplazamiento.

export type Material = 'acero' | 'hoja' | 'oscuro'

export interface Pieza {
  grupo: string
  material: Material
  geometria: BufferGeometry
}

/** Un punto del instrumento donde se señala una parte o se apoya un dedo. */
export interface Ancla {
  grupo: string
  pos: [number, number, number]
}

export interface Pose {
  pivote: [number, number]
  angulo: number
  escala?: [number, number, number]
  desplazamiento?: [number, number, number]
}

export interface InstrumentoConstruido {
  piezas: Pieza[]
  anclas: Record<string, Ancla>
  grupos: string[]
  pose: (apertura: number) => Record<string, Pose>
  /** Giro del conjunto para apoyarlo sobre la mesa. */
  rotacionBase: [number, number, number]
  /** Altura a la que se levanta para que no atraviese la mesa. */
  elevacion: number
  /** Qué hace el control de apertura; null si el instrumento no se mueve. */
  movimiento: string | null
  /** Apertura con la que se muestra al abrir la ficha. */
  aperturaInicial: number
}

type V2 = [number, number]

// ─── Piezas básicas ─────────────────────────────────────────────────────────

/**
 * Barre un rectángulo a lo largo de una línea en el plano XY.
 * `anchoN` es la medida perpendicular a la línea (en el plano) y `altoZ` la
 * medida en Z; ambas pueden variar a lo largo del recorrido (s de 0 a 1).
 */
export function barrido(
  n: number,
  centro: (s: number) => V2,
  anchoN: (s: number) => number,
  altoZ: (s: number) => number,
  zCentro = 0,
): BufferGeometry {
  const pts: V2[] = []
  for (let i = 0; i <= n; i++) pts.push(centro(i / n))
  return barridoPuntos(pts, pts.map((_, i) => anchoN(i / n)), pts.map((_, i) => altoZ(i / n)), zCentro)
}

export function barridoPuntos(pts: V2[], anchos: number[], altos: number[], zCentro = 0): BufferGeometry {
  const m = pts.length
  // Normal en el plano de cada punto: perpendicular a la tangente media.
  const normales: V2[] = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(m - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    return [-dy / l, dx / l]
  })
  // Las cuatro esquinas de cada sección: (+n,+z) (−n,+z) (−n,−z) (+n,−z).
  const esquinas = pts.map((p, i) => {
    const [nx, ny] = normales[i]
    const w = Math.max(anchos[i], 1e-3) / 2
    const h = Math.max(altos[i], 1e-3) / 2
    return [
      [p[0] + nx * w, p[1] + ny * w, zCentro + h],
      [p[0] - nx * w, p[1] - ny * w, zCentro + h],
      [p[0] - nx * w, p[1] - ny * w, zCentro - h],
      [p[0] + nx * w, p[1] + ny * w, zCentro - h],
    ]
  })
  const pos: number[] = []
  const idx: number[] = []
  // Cada cara lateral tiene sus propios vértices: así el sombreado queda
  // suave a lo largo y con arista viva entre caras.
  for (let c = 0; c < 4; c++) {
    const c2 = (c + 1) % 4
    const base = pos.length / 3
    for (let i = 0; i < m; i++) pos.push(...esquinas[i][c], ...esquinas[i][c2])
    for (let i = 0; i < m - 1; i++) {
      const a = base + i * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  // Tapas en los extremos.
  for (const [i, sentido] of [[0, -1], [m - 1, 1]] as const) {
    const base = pos.length / 3
    for (const e of esquinas[i]) pos.push(...e)
    if (sentido > 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    else idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Ancho de un extremo redondeado: 1 lejos de la punta y cae como un círculo al final. */
function redondeo(s: number, inicio: number): number {
  if (s <= inicio) return 1
  const d = (s - inicio) / (1 - inicio)
  return Math.sqrt(Math.max(0, 1 - d * d)) * 0.85 + 0.15 * (1 - d)
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const suave = (t: number) => t * t * (3 - 2 * t)

/** Interpola por tramos: [[s, valor], ...] ordenados por s. */
function tramos(puntos: [number, number][]): (s: number) => number {
  return (s) => {
    if (s <= puntos[0][0]) return puntos[0][1]
    for (let i = 1; i < puntos.length; i++) {
      const [s1, v1] = puntos[i]
      const [s0, v0] = puntos[i - 1]
      if (s <= s1) return lerp(v0, v1, suave((s - s0) / (s1 - s0 || 1)))
    }
    return puntos[puntos.length - 1][1]
  }
}

function caja(ancho: number, alto: number, prof: number, x: number, y: number, z: number, giroZ = 0): BufferGeometry {
  const g = new BoxGeometry(ancho, alto, prof)
  if (giroZ) g.rotateZ(giroZ)
  g.translate(x, y, z)
  return g
}

function anillo(radio: number, tubo: number, x: number, y: number, z: number, aplanado = 0.75): BufferGeometry {
  const g = new TorusGeometry(radio, tubo, 12, 44)
  g.scale(1, 1, aplanado)
  g.translate(x, y, z)
  return g
}

/** Junta piezas del mismo grupo y material en una sola malla (menos llamadas de dibujo). */
function juntar(geos: BufferGeometry[]): BufferGeometry {
  if (geos.length === 1) return geos[0]
  for (const g of geos) if (g.hasAttribute('uv')) g.deleteAttribute('uv')
  const r = mergeGeometries(geos, false)
  if (!r) throw new Error('No se pudieron juntar las piezas del instrumento')
  geos.forEach((g) => g.dispose())
  return r
}

class Armado {
  private porClave = new Map<string, BufferGeometry[]>()
  anclas: Record<string, Ancla> = {}

  agregar(grupo: string, material: Material, ...geos: BufferGeometry[]) {
    const k = `${grupo}|${material}`
    const l = this.porClave.get(k) ?? []
    l.push(...geos)
    this.porClave.set(k, l)
  }

  ancla(id: string, grupo: string, x: number, y: number, z: number) {
    this.anclas[id] = { grupo, pos: [x, y, z] }
  }

  piezas(): Pieza[] {
    return [...this.porClave.entries()].map(([k, geos]) => {
      const [grupo, material] = k.split('|') as [string, Material]
      return { grupo, material, geometria: juntar(geos) }
    })
  }
}

// ─── Instrumentos con anillas ───────────────────────────────────────────────

type Mandibula = Extract<ModeloInstrumento, { tipo: 'anillas' }>['mandibula']

/** Grados que gira cada rama con el control al máximo. */
const GIRO_MAXIMO: Record<Mandibula, number> = {
  portaagujas: 13,
  hemostatica: 15,
  tijera: 22,
  allis: 14,
  babcock: 14,
  campo: 20,
  esponja: 12,
  intestinal: 10,
  rastrillo: 16,
  gelpi: 18,
}

/** Cuánto se arquea hacia afuera cada mandíbula (mm), con las puntas juntas. */
const ARQUEO: Partial<Record<Mandibula, number>> = { allis: 2.2, babcock: 2.6, campo: 4, gelpi: 3 }

function conAnillas(m: Extract<ModeloInstrumento, { tipo: 'anillas' }>): InstrumentoConstruido {
  const L = m.largoMm
  const J = m.largoMandibulaMm
  // Autoestáticos (Weitlaner, Gelpi): las ramas no se cruzan; al juntar las
  // anillas, las puntas se separan y la cremallera las deja abiertas.
  const auto = m.mandibula === 'rastrillo' || m.mandibula === 'gelpi'
  const t = 2.4 // espesor de cada rama
  const R = 9.5 // radio de la anilla (al centro del aro)
  const tubo = 1.9
  const h = R + tubo + 0.8 + (auto ? 9 : 0) // separación de cada anilla al eje
  const xFin = -(L - J) // extremo de atrás
  const xR = xFin + R + tubo // centro de las anillas
  const a = new Armado()
  const arqueo = ARQUEO[m.mandibula] ?? 0

  // Línea media de cada mandíbula: curva (si la tiene) y arqueo hacia el
  // lado al que se abre esa rama.
  const curvaY = (x: number, lado: 'a' | 'b' = 'a') => {
    const c = m.curva && x > 0 ? J * 0.17 * (x / J) ** 2 : 0
    const abre = (lado === 'a' ? -1 : 1) * (auto ? -1 : 1)
    return c + (x > 0 ? abre * arqueo * Math.sin(Math.PI * Math.min(1, x / J)) : 0)
  }

  // Ancho de la mandíbula según su tipo, y forma de la punta.
  const anchoMandibula = (s: number, lado: 'a' | 'b'): number => {
    switch (m.mandibula) {
      case 'portaagujas':
        return lerp(5.6, 3.4, s) * redondeo(s, 0.9)
      case 'hemostatica':
        return lerp(4.2, 1.7, s) * redondeo(s, 0.92)
      case 'allis':
        return tramos([[0, 3.8], [0.15, 2.4], [0.8, 2.3], [1, 5]])(s)
      case 'babcock':
        return tramos([[0, 3.8], [0.15, 2.3], [0.75, 2.2], [0.85, 1.4], [1, 1.4]])(s)
      case 'campo':
        return lerp(3.2, 0.3, s ** 1.2)
      case 'esponja':
        return tramos([[0, 3.8], [0.2, 2.6], [0.72, 2.6]])(s)
      case 'intestinal':
        return tramos([[0, 4.6], [0.2, 3.8], [0.95, 3.3], [1, 2.6]])(s) * redondeo(s, 0.95)
      case 'rastrillo':
        return lerp(4.2, 3.2, s)
      case 'gelpi':
        return lerp(4, 1.6, s)
      case 'tijera': {
        const p = m.puntas ?? 'roma-roma'
        const aguda = p === 'aguda-aguda' || (p === 'aguda-roma' && lado === 'a')
        return aguda ? lerp(6.4, 0.25, s ** 1.15) : lerp(6.4, 2.6, s) * redondeo(s, 0.88)
      }
    }
  }
  // Hasta dónde llega la mandíbula maciza (en la pinza de Foerster, el resto es el aro).
  const finMacizo = m.mandibula === 'esponja' ? 0.72 : 1

  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    const zc = sg * (t / 2)
    const cy = (x: number) => curvaY(x, lado)

    a.agregar(lado, 'acero', anillo(R, tubo, xR, sg * h, zc))

    // Rama: de la anilla a la articulación, en una curva suave.
    const dx = -xR
    const dy = -sg * h
    const dl = Math.hypot(dx, dy)
    const inicio: V2 = [xR + (dx / dl) * R, sg * h + (dy / dl) * R]
    const rama = (s: number): V2 => [lerp(inicio[0], -3, s), inicio[1] * (1 - suave(Math.min(1, s * 1.15)))]
    a.agregar(lado, 'acero', barrido(28, rama, tramos([[0, 4.2], [0.25, 3.4], [0.75, 3.6], [1, 5]]), () => t, zc))

    // Caja de la articulación.
    a.agregar(lado, 'acero', barrido(10, (s) => [lerp(-6, 6, s), 0], (s) => 7.2 * redondeo(Math.abs(s - 0.5) * 2, 0.55), () => t, zc))

    // Mandíbula u hoja, de la articulación a la punta.
    a.agregar(lado, 'acero', barrido(24, (s) => [s * J * finMacizo, cy(s * J * finMacizo)], (s) => anchoMandibula(s * finMacizo, lado), (s) => lerp(t, t * 0.85, s), zc))

    // Cremallera: una lengüeta dentada en cada rama, cerca de las anillas.
    if (m.cremallera) {
      const xc = xR + R + tubo + 3
      const largo = 11
      const y0 = sg * 0.4
      const y1 = sg * (h * 0.42)
      const alto = Math.abs(y1 - y0)
      a.agregar(lado, 'acero', caja(largo, alto, t * 0.8, xc + largo / 2, (y0 + y1) / 2, zc))
      for (let i = 0; i < 5; i++) {
        a.agregar(lado, 'oscuro', caja(0.9, 0.9, t * 0.82, xc + 1.5 + i * 2, y0 - sg * 0.2, zc, Math.PI / 4))
      }
      if (lado === 'a') a.ancla('cremallera', 'a', xc + largo / 2, (y0 + y1) / 2, t + 0.4)
    }

    // Portaagujas Olsen-Hegar: tijera entre la articulación y las mandíbulas.
    if (m.tijeraIncluida) {
      a.agregar(lado, 'oscuro', barrido(6, (s) => [lerp(J * 0.06, J * 0.34, s), 0], () => 5.8, () => t * 1.04, zc))
    }

    // Puntas especiales.
    switch (m.mandibula) {
      case 'babcock': {
        // Cabeza fenestrada: un aro aplanado al final de la mandíbula.
        const g = new TorusGeometry(2.6, 0.6, 8, 24)
        g.scale(1.1, 1, 1.4)
        g.translate(J - 2.4, cy(J), zc)
        a.agregar(lado, 'acero', g)
        break
      }
      case 'esponja': {
        // Aro ovalado y estriado que sujeta la gasa.
        const largo = J * (1 - finMacizo)
        const g = new TorusGeometry(4.2, 1.1, 10, 32)
        g.scale(largo / 2 / 4.2, 1.05, 0.7)
        g.translate(J - largo / 2, cy(J - largo / 2), zc)
        a.agregar(lado, 'acero', g)
        break
      }
      case 'allis':
        // Hilera de dientes finos en el borde de la punta ensanchada.
        for (let k = -2; k <= 2; k++) {
          a.agregar(lado, 'oscuro', caja(0.7, 0.5, 0.9, J - 0.2, cy(J) + k * 0.9, sg * 0.25))
        }
        break
      case 'rastrillo': {
        // Rastrillo: travesaño con tres púas romas que bajan hacia la herida.
        const yb = cy(J) + sg * 2.6
        a.agregar(lado, 'acero', caja(2.4, 8, t, J - 1, yb, zc))
        for (const k of [-1, 0, 1]) {
          a.agregar(lado, 'acero', caja(1.2, 1.2, 7, J - 1, yb + k * 3, zc - 3.5))
        }
        break
      }
      case 'gelpi': {
        // Una sola punta aguda, doblada hacia abajo.
        const g = new CylinderGeometry(1.1, 0.05, 7, 10)
        g.rotateX(Math.PI / 2)
        g.translate(J - 0.6, cy(J), zc - 3.5)
        a.agregar(lado, 'acero', g)
        break
      }
    }

    // Diente 1 × 2 en la punta (Kocher): uno en una rama y dos en la otra, que encajan.
    if (m.dientePunta) {
      const ys = lado === 'a' ? [0] : [-0.95, 0.95]
      for (const y of ys) a.agregar(lado, 'acero', caja(0.9, 0.7, t * 0.9, J + 0.35, cy(J) + y, sg * -0.45 * t + zc * 0.5))
    }

    // Estrías de la mandíbula, visibles como líneas oscuras en la cara de arriba.
    if (lado === 'a') {
      if (m.mandibula === 'intestinal') {
        // Estrías longitudinales finas: sujetan el intestino sin aplastarlo.
        for (const k of [-0.6, 0.6]) {
          a.agregar('a', 'oscuro', barrido(16, (s) => [lerp(J * 0.12, J * 0.95, s), cy(lerp(J * 0.12, J * 0.95, s)) + k], () => 0.25, () => 0.12, t + 0.05))
        }
      } else if (m.mandibula === 'portaagujas' || m.mandibula === 'hemostatica' || m.mandibula === 'babcock') {
        const desde = m.mandibula === 'hemostatica' && m.estrias === 'distales' ? 0.55 : m.tijeraIncluida ? 0.4 : m.mandibula === 'babcock' ? 0.8 : 0.08
        const paso = m.mandibula === 'portaagujas' ? 1.2 : 1.4
        for (let x = J * desde; x < J * 0.96; x += paso) {
          a.agregar('a', 'oscuro', caja(0.35, anchoMandibula(x / J, 'a') * 0.8, 0.12, x, curvaY(x), t + 0.05))
        }
      }
    }
  }

  // Tornillo de la articulación.
  const tornillo = new CylinderGeometry(1.9, 1.9, t * 2 + 0.7, 20)
  tornillo.rotateX(Math.PI / 2)
  a.agregar('fijo', 'acero', tornillo)

  const topeA = t + 0.4
  a.ancla('anilla-a', 'a', xR, h + R * 0.7, topeA)
  a.ancla('anilla-b', 'b', xR, -h - R * 0.7, 0.4)
  a.ancla('ramas', 'a', (xR + R) / 2, h * 0.3, topeA)
  a.ancla('articulacion', 'fijo', 0, 0, t + 0.9)
  a.ancla('mandibulas', 'a', J * 0.55, curvaY(J * 0.55), topeA)
  a.ancla('punta', 'a', J, curvaY(J), topeA)
  if (m.tijeraIncluida) a.ancla('tijera', 'a', J * 0.2, 0, topeA + 0.3)
  if (m.dientePunta) a.ancla('diente', 'a', J + 0.6, curvaY(J), topeA + 0.3)
  if (m.mandibula === 'babcock') a.ancla('ventana', 'a', J - 2.4, curvaY(J) + 1.5, topeA)
  if (m.mandibula === 'esponja') a.ancla('aro', 'a', J * 0.86, curvaY(J * 0.86) + 2, topeA)
  if (m.mandibula === 'rastrillo') a.ancla('rastrillo', 'a', J - 1, curvaY(J) + 6.5, topeA)
  if (m.mandibula === 'intestinal') a.ancla('estrias', 'a', J * 0.7, curvaY(J * 0.7), topeA + 0.2)
  // Donde se apoyan los dedos.
  a.ancla('apoyo-indice', 'a', -12, 2.2, t + 2.4)
  a.ancla('apoyo-medio', 'b', xR + 2, -h - R - tubo - 2.6, -t / 2)
  a.ancla('palma', 'fijo', xR - R * 0.4, 0, t + 4)

  const maximo = GIRO_MAXIMO[m.mandibula] * (Math.PI / 180)
  // En los que se cruzan, la rama «a» tiene la anilla arriba y la mandíbula
  // abajo: al separar las anillas, las mandíbulas se abren. En los
  // autoestáticos el giro es al revés: al juntar las anillas, se abren.
  const sentido = auto ? -1 : 1
  return {
    piezas: a.piezas(),
    anclas: a.anclas,
    grupos: ['fijo', 'a', 'b'],
    pose: (ap) => ({
      fijo: { pivote: [0, 0], angulo: 0 },
      a: { pivote: [0, 0], angulo: -sentido * maximo * ap },
      b: { pivote: [0, 0], angulo: sentido * maximo * ap },
    }),
    rotacionBase: [-Math.PI / 2, 0, 0],
    elevacion: t / 2 + tubo * 0.75 + 0.2 + (auto ? 7 : 0),
    movimiento: MOVIMIENTO[m.tipo],
    aperturaInicial: APERTURA_INICIAL[m.tipo],
  }
}

// ─── Pinzas de disección ────────────────────────────────────────────────────

function pinzaDiseccion(m: Extract<ModeloInstrumento, { tipo: 'pinza' }>): InstrumentoConstruido {
  const L = m.largoMm
  const xA = -L / 2 // unión de atrás
  const xP = L / 2 // puntas
  const e = 1.3 // espesor de cada rama
  const a = new Armado()

  // Ancho de la rama (en Z) a lo largo del recorrido.
  const ancho =
    m.estilo === 'adson'
      ? tramos([[0, 8.5], [0.08, 9.6], [0.55, 9.6], [0.66, 2.7], [0.97, 1.7], [1, 1.2]])
      : m.puntas === 'atraumaticas'
        ? tramos([[0, 6], [0.15, 7.2], [0.35, 8.4], [0.6, 7.8], [0.8, 3.2], [1, 2.6]])
        : tramos([[0, 6], [0.15, 7.2], [0.35, 8.6], [0.6, 8.2], [0.93, 2.4], [1, 1.6]])
  const espesor = tramos([[0, e], [0.6, e], [1, e * 0.75]])
  // Separación de cada rama al eje, con la pinza cerrada: juntas en la punta.
  const ySep = (s: number) => e / 2 + 1.1 * (1 - s) ** 1.6

  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    // La rama se barre en el plano XY: el espesor va en Y y el ancho en Z.
    a.agregar(lado, 'acero', barrido(40, (s) => [lerp(xA, xP, s), sg * ySep(s)], espesor, ancho))

    // Estrías de la zona de agarre, en la cara de afuera.
    for (let s = 0.32; s < 0.6; s += 0.022) {
      a.agregar(lado, 'oscuro', caja(0.5, 0.25, ancho(s) * 0.78, lerp(xA, xP, s), sg * (ySep(s) + e / 2 + 0.06), 0))
    }

    if (m.puntas === 'dientes') {
      // Dientes 1 × 2: dos en una rama y uno en la otra, que encajan entre sí.
      const zs = lado === 'a' ? [-0.42, 0.42] : [0]
      for (const z of zs) a.agregar(lado, 'acero', caja(0.5, 1.0, 0.32, xP - 0.5, sg * (ySep(1) - e / 2 - 0.35), z))
    } else if (m.puntas === 'multidientes') {
      // Hileras de dientes finos a cada lado de la punta (Brown-Adson).
      for (let s = 0.9; s < 0.995; s += 0.014) {
        for (const z of [-1, 1]) {
          a.agregar(lado, 'oscuro', caja(0.45, 0.55, 0.4, lerp(xA, xP, s), sg * (ySep(s) - e / 2 - 0.2), (z * (ancho(s) / 2 - 0.25))))
        }
      }
    } else if (m.puntas === 'atraumaticas') {
      // Surcos longitudinales finos (DeBakey): sujetan sin perforar.
      for (const z of [-0.5, 0, 0.5]) {
        a.agregar(lado, 'oscuro', barrido(10, (s) => [lerp(xA, xP, lerp(0.8, 0.99, s)), sg * (ySep(lerp(0.8, 0.99, s)) + e / 2 + 0.04)], () => 0.12, () => 0.22, z))
      }
    } else {
      // Puntas lisas, con estrías finas transversales.
      for (let s = 0.9; s < 0.995; s += 0.012) {
        a.agregar(lado, 'oscuro', caja(0.25, 0.1, ancho(s) * 0.7, lerp(xA, xP, s), sg * (ySep(s) + e / 2 + 0.03), 0))
      }
    }
  }
  // Unión de atrás (las dos ramas soldadas).
  a.agregar('fijo', 'acero', caja(5, 2 * (ySep(0) + e / 2), 6.2, xA + 2.5, 0, 0))

  const arriba = (s: number) => ySep(s) + e / 2
  a.ancla('puntas', 'a', xP - 2, arriba(0.98) + 0.6, 0)
  if (m.puntas === 'dientes' || m.puntas === 'multidientes') a.ancla('dientes', 'b', xP - 0.5, -arriba(1) - 0.8, 0)
  if (m.puntas === 'atraumaticas') a.ancla('surcos', 'a', lerp(xA, xP, 0.9), arriba(0.9) + 0.6, 0)
  a.ancla('agarre', 'a', lerp(xA, xP, 0.46), arriba(0.46) + 0.6, 0)
  a.ancla('ramas', 'b', lerp(xA, xP, 0.75), -arriba(0.75) - 0.6, 0)
  a.ancla('union', 'fijo', xA + 2, ySep(0) + e / 2 + 0.6, 0)
  // Dedos: pulgar sobre una rama, índice sobre la otra, medio de apoyo.
  a.ancla('apoyo-a', 'a', lerp(xA, xP, 0.48), arriba(0.48) + 2.6, 0)
  a.ancla('apoyo-b', 'b', lerp(xA, xP, 0.48), -arriba(0.48) - 2.6, 0)
  a.ancla('apoyo-b-atras', 'b', lerp(xA, xP, 0.36), -arriba(0.36) - 3.2, ancho(0.36) / 2 + 1.5)

  const maximo = Math.atan2(5.5, L)
  return {
    piezas: a.piezas(),
    anclas: a.anclas,
    grupos: ['fijo', 'a', 'b'],
    pose: (ap) => ({
      fijo: { pivote: [xA, 0], angulo: 0 },
      a: { pivote: [xA, 0], angulo: maximo * ap },
      b: { pivote: [xA, 0], angulo: -maximo * ap },
    }),
    rotacionBase: [0, 0, 0],
    elevacion: ySep(0) + e / 2 + 6,
    movimiento: MOVIMIENTO[m.tipo],
    aperturaInicial: APERTURA_INICIAL[m.tipo],
  }
}

// ─── Portaagujas de resorte (Castroviejo) ───────────────────────────────────

function deResorte(m: Extract<ModeloInstrumento, { tipo: 'resorte' }>): InstrumentoConstruido {
  const L = m.largoMm
  const J = m.largoMandibulaMm
  const xA = -(L - J)
  const e = 1.5
  const a = new Armado()

  const ancho = tramos([[0, 4.5], [0.1, 6.5], [0.7, 6.5], [0.92, 4], [1, 3.6]])
  const ySep = (s: number) => e / 2 + 0.4 + 3.2 * Math.sin(Math.PI * s) ** 0.8 * (1 - s * 0.25)
  const xMango = (s: number) => lerp(xA, -3, s)
  const curva = (x: number) => (m.curva ? J * 0.2 * (x / J) ** 2 : 0)

  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    a.agregar(lado, 'acero', barrido(36, (s) => [xMango(s), sg * ySep(s)], () => e, ancho))
    // Estrías de agarre (moleteado).
    for (let s = 0.4; s < 0.72; s += 0.02) {
      a.agregar(lado, 'oscuro', caja(0.45, 0.22, ancho(s) * 0.85, xMango(s), sg * (ySep(s) + e / 2 + 0.05), 0))
    }
    // Mandíbula fina, que gira sobre la articulación.
    a.agregar(`m${lado}`, 'acero', barrido(14, (s) => [s * J, curva(s * J) + sg * 0.55], () => 1.1, (s) => lerp(2.6, 1.3, s) * redondeo(s, 0.85)))
  }

  // Traba: un gancho en una rama y un diente en la otra.
  if (m.traba) {
    const s = 0.22
    const x = xMango(s)
    a.agregar('a', 'acero', caja(1.6, ySep(s) + 0.2, 2, x, (ySep(s) + 0.2) / 2 - 0.2, 0))
    a.agregar('b', 'oscuro', caja(2.6, ySep(s) + 0.2, 1.4, x, -(ySep(s) + 0.2) / 2 + 0.2, 0))
    a.ancla('traba', 'a', x, ySep(s) + e / 2 + 0.6, 0)
  }
  // Articulación y unión de atrás.
  a.agregar('fijo', 'acero', caja(6, 2.6, 4.2, -1.5, 0, 0))
  a.agregar('fijo', 'acero', caja(4, 2 * (ySep(0) + e / 2), 5, xA + 2, 0, 0))

  a.ancla('mangos', 'a', xMango(0.55), ySep(0.55) + e / 2 + 0.7, 0)
  a.ancla('articulacion', 'fijo', -1.5, 1.8, 0)
  a.ancla('mandibulas', 'ma', J * 0.6, curva(J * 0.6) + 1.6, 0)
  a.ancla('union', 'fijo', xA + 2, ySep(0) + e / 2 + 0.6, 0)
  a.ancla('apoyo-a', 'a', xMango(0.62), ySep(0.62) + e / 2 + 2.5, 0)
  a.ancla('apoyo-b', 'b', xMango(0.62), -ySep(0.62) - e / 2 - 2.5, 0)
  a.ancla('apoyo-b-atras', 'b', xMango(0.5), -ySep(0.5) - e / 2 - 3, 3.5)

  const mand = 9 * (Math.PI / 180)
  return {
    piezas: a.piezas(),
    anclas: a.anclas,
    grupos: ['fijo', 'a', 'b', 'ma', 'mb'],
    pose: (ap) => {
      // Al soltar, el resorte separa los mangos y las mandíbulas se abren.
      const k = 1 + ap * 0.55
      return {
        fijo: { pivote: [0, 0], angulo: 0 },
        a: { pivote: [0, 0], angulo: 0, escala: [1, k, 1] },
        b: { pivote: [0, 0], angulo: 0, escala: [1, k, 1] },
        ma: { pivote: [0, 0], angulo: mand * ap },
        mb: { pivote: [0, 0], angulo: -mand * ap },
      }
    },
    rotacionBase: [0, 0, 0],
    elevacion: 6,
    movimiento: MOVIMIENTO[m.tipo],
    aperturaInicial: APERTURA_INICIAL[m.tipo],
  }
}

// ─── Bisturí ────────────────────────────────────────────────────────────────

/** Contorno de cada hoja, en mm, con la base apoyada en el encastre (x ≤ 0). */
const CONTORNO_HOJA: Record<'10' | '11' | '15' | 'grande', V2[]> = {
  '10': [[-19, 2.7], [-19, -2.7], [2, -2.7], [8, -4], [14, -4.6], [19.5, -4.1], [24, -2.6], [27, -0.3], [28.5, 1.6], [22, 2.7]],
  '11': [[-19, 2.7], [-19, -2.7], [1.5, -2.7], [23.5, 2.6], [12, 2.7]],
  '15': [[-19, 2.7], [-19, -2.7], [1.5, -2.7], [5, -3.3], [9, -3.4], [12.2, -2.3], [14.3, -0.5], [15.2, 1.4], [10, 2.7]],
  grande: [[-25, 3.5], [-25, -3.5], [3, -3.5], [11, -5.6], [20, -6.4], [27, -5.8], [33, -3.8], [37, -0.6], [39, 2.2], [30, 3.5]],
}

function contornoDe(hoja: HojaBisturi): V2[] {
  if (hoja === '10' || hoja === '11' || hoja === '15') return CONTORNO_HOJA[hoja]
  return CONTORNO_HOJA.grande
}

/** Geometría de una hoja de bisturí, con su ranura de encastre. */
export function geometriaHoja(hoja: HojaBisturi, zBase: number): BufferGeometry {
  const pts = contornoDe(hoja)
  const forma = new Shape(pts.map(([x, y]) => new Vector2(x, y)))
  const largo = pts[0][0] < -20 ? 17 : 13
  const x0 = pts[0][0] + 2
  const ranura = new Shape()
  ranura.moveTo(x0, -0.75)
  ranura.lineTo(x0 + largo, -0.75)
  ranura.absarc(x0 + largo, 0, 0.75, -Math.PI / 2, Math.PI / 2, false)
  ranura.lineTo(x0, 0.75)
  ranura.lineTo(x0, -0.75)
  forma.holes.push(ranura)
  const g = new ExtrudeGeometry(forma, { depth: 0.45, bevelEnabled: false, curveSegments: 10 })
  g.translate(0, 0, zBase)
  return g
}

/** Punta y filo de una hoja, para señalarlos. */
function puntosHoja(hoja: HojaBisturi): { punta: V2; filo: V2 } {
  const pts = contornoDe(hoja)
  const punta = pts.reduce((p, q) => (q[0] > p[0] ? q : p))
  const filo = pts.reduce((p, q) => (q[1] < p[1] ? q : p))
  return { punta, filo: [filo[0] + 2, filo[1]] }
}

function bisturi(m: Extract<ModeloInstrumento, { tipo: 'bisturi' }>, hoja: HojaBisturi): InstrumentoConstruido {
  const L = m.largoMm
  const grande = m.mango === '4'
  const t = 2.6
  const encastre = grande ? 24 : 20
  const ancho = tramos([[0, 7.5], [0.06, 8.4], [0.6, grande ? 10.5 : 9], [0.85, grande ? 11 : 9.6], [1, grande ? 10.2 : 8.8]])
  const a = new Armado()
  // Cuerpo del mango, del comienzo del encastre (s = 0) al extremo de atrás (s = 1).
  a.agregar('fijo', 'acero', barrido(30, (s) => [lerp(-encastre, -L, s), 0], (s) => ancho(s) * redondeo(s, 0.93), () => t))
  // Encastre: lengüeta delgada con un riel donde calza la ranura de la hoja.
  a.agregar('fijo', 'acero', barrido(8, (s) => [lerp(-encastre, 0, s), 0], () => (grande ? 4.8 : 4), () => 1.4))
  a.agregar('fijo', 'oscuro', barrido(8, (s) => [lerp(-encastre + 2, -1, s), 0], () => 1.3, () => 1.9))
  // Estrías para los dedos.
  for (let x = -encastre - 30; x < -encastre - 8; x += 1.6) {
    a.agregar('fijo', 'oscuro', caja(0.5, 6.5, 0.15, x, 0, t / 2 + 0.05))
  }

  const zHoja = 0.75
  a.agregar('hoja', 'hoja', geometriaHoja(hoja, zHoja))
  const { punta, filo } = puntosHoja(hoja)
  const top = t / 2 + 0.5

  a.ancla('mango', 'fijo', -L * 0.62, 0, top)
  a.ancla('estrias', 'fijo', -encastre - 19, 0, top)
  a.ancla('numero', 'fijo', -L + 14, 0, top)
  a.ancla('encastre', 'fijo', -encastre + 3, -2.5, 1)
  a.ancla('hoja', 'hoja', -6, 0, zHoja + 0.8)
  a.ancla('filo', 'hoja', filo[0], filo[1], zHoja + 0.6)
  a.ancla('punta', 'hoja', punta[0], punta[1], zHoja + 0.6)
  // Dedos. Con el bisturí apoyado de plano, el lomo (el borde sin filo)
  // queda hacia +Y y las caras hacia ±Z.
  const xAnt = -encastre - 20
  const xMed = -encastre - 45
  a.ancla('cara-a-anterior', 'fijo', xAnt, 0, t / 2 + 3)
  a.ancla('cara-b-anterior', 'fijo', xAnt, 0, -t / 2 - 3)
  a.ancla('lomo-anterior', 'fijo', xAnt + 4, ancho(0.15) / 2 + 3, 0)
  a.ancla('borde-anterior', 'fijo', xAnt - 6, -ancho(0.2) / 2 - 3, 0)
  a.ancla('lomo-medio', 'fijo', xMed, ancho(0.4) / 2 + 3, 0)
  a.ancla('cara-a-media', 'fijo', xMed + 6, 0, t / 2 + 3)
  a.ancla('cara-b-media', 'fijo', xMed + 6, 0, -t / 2 - 3)
  a.ancla('extremo', 'fijo', -L + 6, 0, -t / 2 - 4)

  return {
    piezas: a.piezas(),
    anclas: a.anclas,
    grupos: ['fijo', 'hoja'],
    pose: (ap) => ({
      fijo: { pivote: [0, 0], angulo: 0 },
      hoja: { pivote: [0, 0], angulo: 0, desplazamiento: [ap * 34, 0, ap * 1.5] },
    }),
    rotacionBase: [-Math.PI / 2, 0, 0],
    elevacion: t / 2,
    movimiento: MOVIMIENTO[m.tipo],
    aperturaInicial: APERTURA_INICIAL[m.tipo],
  }
}

// ─── Separadores manuales ───────────────────────────────────────────────────

/** Agrega a `pts` un arco de radio `r` alrededor de (cx, cy), de `desde` a `hasta` (radianes). */
function arcoA(pts: V2[], cx: number, cy: number, r: number, desde: number, hasta: number, n = 8) {
  for (let i = 0; i <= n; i++) {
    const t = lerp(desde, hasta, i / n)
    pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)])
  }
}

function separador(m: Extract<ModeloInstrumento, { tipo: 'separador' }>): InstrumentoConstruido {
  const L = m.largoMm
  const a = new Armado()
  const fin = (anclas: Record<string, Ancla>): InstrumentoConstruido => ({
    piezas: a.piezas(),
    anclas,
    grupos: ['fijo'],
    pose: () => ({ fijo: { pivote: [0, 0], angulo: 0 } }),
    rotacionBase: [0, 0, 0],
    elevacion: 0,
    movimiento: MOVIMIENTO[m.tipo],
    aperturaInicial: APERTURA_INICIAL[m.tipo],
  })
  const x0 = -L / 2
  const x1 = L / 2

  if (m.forma === 'doble') {
    // Lámina en C con una valva en cada extremo (Farabeuf, Army-Navy) o con
    // un rastrillo en el extremo corto (Senn).
    const e = 1.6
    const r = 4
    const alto = Math.max(m.valvaCortaMm, m.valvaLargaMm) + 2
    const yCorta = alto - m.valvaCortaMm
    const yLarga = alto - m.valvaLargaMm
    const labio = 4
    const corta: V2[] = [[x0 + r + labio * 0.85, yCorta + labio * 0.5]]
    arcoA(corta, x0 + r, yCorta + r, r, -Math.PI / 2 + 0.5, -Math.PI)
    const resto: V2[] = []
    arcoA(resto, x0 + r, alto - r, r, Math.PI, Math.PI / 2)
    arcoA(resto, x1 - r, alto - r, r, Math.PI / 2, 0)
    arcoA(resto, x1 - r, yLarga + r, r, 0, -Math.PI / 2 - 0.5)
    resto.push([x1 - r - labio * 0.85, yLarga + labio * 0.5])
    const ancho = ([x]: V2) => {
      if (x <= x0 + r || x >= x1 - r) return m.anchoMm
      const d = Math.min(x - x0, x1 - x) / (L / 2)
      return lerp(m.anchoMm, m.anchoMm * 0.72, Math.min(1, d * 2))
    }
    if (m.rastrillo) {
      // Tres púas finas en lugar de la valva corta.
      const puas = [...corta, resto[0]]
      for (const z of [-1, 0, 1]) a.agregar('fijo', 'acero', barridoPuntos(puas, puas.map(() => 1.5), puas.map(() => 1.5), (z * m.anchoMm) / 3))
      a.ancla('rastrillo', 'fijo', x0 - 1.5, yCorta + m.valvaCortaMm * 0.5, m.anchoMm / 2)
    } else {
      a.agregar('fijo', 'acero', barridoPuntos(corta, corta.map(() => e), corta.map(() => m.anchoMm)))
      a.ancla('valva-corta', 'fijo', x0 - 1.5, yCorta + m.valvaCortaMm * 0.5, 0)
    }
    a.agregar('fijo', 'acero', barridoPuntos(resto, resto.map(() => e), resto.map(ancho)))
    // Ventana del cuerpo, que lo aliviana y sirve de agarre.
    a.agregar('fijo', 'oscuro', caja(L * 0.35, 0.2, m.anchoMm * 0.3, 0, alto + e / 2 + 0.02, 0))

    a.ancla('valva-larga', 'fijo', x1 + 1.5, yLarga + m.valvaLargaMm * 0.5, 0)
    a.ancla('labio', 'fijo', x1 - r - labio * 0.5, yLarga + 0.5, 0)
    a.ancla('cuerpo', 'fijo', 0, alto + 1.5, 0)
    a.ancla('cuerpo-centro', 'fijo', -L * 0.12, alto + 4, 0)
    a.ancla('cuerpo-arriba', 'fijo', L * 0.12, alto + 1, m.anchoMm / 2 + 3)
    return fin(a.anclas)
  }

  if (m.forma === 'mango') {
    // Mango recto y una valva en ángulo recto al final (Langenbeck, Richardson).
    const r = 5
    const yTop = m.valvaLargaMm + 3
    const anchoMango = Math.min(14, m.anchoMm)
    a.agregar('fijo', 'acero', barrido(24, (s) => [lerp(x0, x1 - r - 2, s), yTop], () => 3, (s) => anchoMango * redondeo(1 - s, 0.9)))
    // Ventana del mango.
    a.agregar('fijo', 'oscuro', caja(L * 0.25, 0.2, anchoMango * 0.35, x0 + L * 0.2, yTop + 1.6, 0))
    const valva: V2[] = [[x1 - r - 4, yTop]]
    arcoA(valva, x1 - r, yTop - r, r, Math.PI / 2, 0)
    arcoA(valva, x1 - 3, 3, 3, 0, -Math.PI * 0.85)
    const altos = valva.map(([, y]) => (y > yTop - r ? lerp(anchoMango, m.anchoMm, (yTop - y) / r) : m.anchoMm))
    a.agregar('fijo', 'acero', barridoPuntos(valva, valva.map(() => 1.8), altos))

    a.ancla('cuerpo', 'fijo', x0 + L * 0.35, yTop + 2.5, 0)
    a.ancla('valva-larga', 'fijo', x1 + 2, yTop / 2, 0)
    a.ancla('labio', 'fijo', x1 - 5, 2, m.anchoMm / 2)
    a.ancla('cuerpo-centro', 'fijo', x0 + L * 0.3, yTop + 4, 0)
    a.ancla('cuerpo-arriba', 'fijo', x0 + L * 0.3, yTop - 2, anchoMango / 2 + 3)
    return fin(a.anclas)
  }

  if (m.forma === 'curva') {
    // Cinta curvada como un signo de pregunta (Deaver).
    const rc = m.valvaLargaMm / 2
    const yTop = 2 * rc + 3
    const pts: V2[] = []
    for (let i = 0; i <= 12; i++) pts.push([lerp(x0, x1 - rc, i / 12), yTop])
    arcoA(pts, x1 - rc, yTop - rc, rc, Math.PI / 2, -Math.PI / 2, 20)
    pts.push([x1 - rc - 6, yTop - 2 * rc + 0.6])
    const altos = pts.map(([x], i) => (i <= 12 ? lerp(m.anchoMm * 0.45, m.anchoMm, suave(Math.max(0, (x - x0) / (x1 - rc - x0) - 0.4) / 0.6)) : m.anchoMm))
    a.agregar('fijo', 'acero', barridoPuntos(pts, pts.map(() => 1.6), altos))

    a.ancla('cuerpo', 'fijo', x0 + L * 0.25, yTop + 1.5, 0)
    a.ancla('valva-larga', 'fijo', x1 + 1.5, yTop - rc, 0)
    a.ancla('labio', 'fijo', x1 - rc - 5, yTop - 2 * rc - 1.5, 0)
    a.ancla('cuerpo-centro', 'fijo', x0 + L * 0.2, yTop + 4, 0)
    a.ancla('cuerpo-arriba', 'fijo', x0 + L * 0.2, yTop - 2, m.anchoMm * 0.25 + 3)
    return fin(a.anclas)
  }

  // Cinta maleable: lámina lisa que se dobla a mano; aquí, con un extremo doblado.
  const rb = 30
  const yTop = rb / 2 + 3
  const xs = x1 - rb * Math.sin(Math.PI / 3)
  const pts: V2[] = []
  for (let i = 0; i <= 12; i++) pts.push([lerp(x0, xs, i / 12), yTop])
  arcoA(pts, xs, yTop - rb, rb, Math.PI / 2, Math.PI / 2 - Math.PI / 3, 12)
  a.agregar('fijo', 'acero', barridoPuntos(pts, pts.map(() => 1.2), pts.map((_, i) => m.anchoMm * (i === 0 || i === pts.length - 1 ? 0.92 : 1))))
  a.ancla('cuerpo', 'fijo', x0 + L * 0.3, yTop + 1.5, 0)
  a.ancla('valva-larga', 'fijo', x1 + 1, yTop - rb / 2, 0)
  a.ancla('cuerpo-centro', 'fijo', x0 + L * 0.2, yTop + 4, 0)
  a.ancla('cuerpo-arriba', 'fijo', x0 + L * 0.2, yTop - 2, m.anchoMm / 2 + 3)
  return fin(a.anclas)
}

// ─── Entrada ────────────────────────────────────────────────────────────────

/** Arma un instrumento. En el bisturí, `hoja` cambia la hoja montada. */
export function construirInstrumento(m: ModeloInstrumento, hoja?: HojaBisturi): InstrumentoConstruido {
  switch (m.tipo) {
    case 'anillas':
      return conAnillas(m)
    case 'pinza':
      return pinzaDiseccion(m)
    case 'resorte':
      return deResorte(m)
    case 'bisturi':
      return bisturi(m, hoja ?? m.hoja)
    case 'separador':
      return separador(m)
  }
}

/** Matriz de un grupo para una pose: T(pivote + desplazamiento) · R · S · T(−pivote). */
export function matrizPose(p: Pose, destino = new Matrix4()): Matrix4 {
  const [px, py] = p.pivote
  const [sx, sy, sz] = p.escala ?? [1, 1, 1]
  const [dx, dy, dz] = p.desplazamiento ?? [0, 0, 0]
  const c = Math.cos(p.angulo)
  const s = Math.sin(p.angulo)
  const ex = px + dx - (c * sx * px - s * sy * py)
  const ey = py + dy - (s * sx * px + c * sy * py)
  return destino.set(
    c * sx, -s * sy, 0, ex,
    s * sx, c * sy, 0, ey,
    0, 0, sz, dz,
    0, 0, 0, 1,
  )
}
