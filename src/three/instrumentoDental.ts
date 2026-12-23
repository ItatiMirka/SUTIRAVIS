import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import type { ExtremoMango, ModeloInstrumento } from '../content/schema'
import { APERTURA_INICIAL, MOVIMIENTO } from '../data/instrumental'
import {
  anillo,
  Armado,
  barra,
  barridoPuntos,
  caja,
  camino,
  circulo,
  CUADRADA,
  lerp,
  mediaCana,
  redondeo,
  suave,
  tramos,
  type InstrumentoConstruido,
  type Material,
  type Pose,
  type V2,
  type V3,
} from './instrumentoPiezas'

// Familias de odontología y cirugía bucal: instrumentos con mango y punta de
// trabajo, fórceps de extracción y gubia, jeringa de cartucho, cánulas de
// aspiración, separadores de carrillo y abrebocas de goma. En mm, con el eje
// largo en X.

const QUIETO: Pose = { pivote: [0, 0], angulo: 0 }

/** Cierra el armado de un instrumento y lo apoya sobre la mesa. */
function terminar(
  a: Armado,
  tipo: ModeloInstrumento['tipo'],
  op: { acostado?: boolean; pose?: InstrumentoConstruido['pose']; grupos?: string[] } = {},
): InstrumentoConstruido {
  const piezas = a.piezas()
  let minimo = Infinity
  for (const p of piezas) {
    p.geometria.computeBoundingBox()
    const { min } = p.geometria.boundingBox!
    minimo = Math.min(minimo, op.acostado ? min.z : min.y)
  }
  return {
    piezas,
    anclas: a.anclas,
    grupos: op.grupos ?? ['fijo'],
    pose: op.pose ?? (() => ({ fijo: QUIETO })),
    rotacionBase: [op.acostado ? -Math.PI / 2 : 0, 0, 0],
    elevacion: -minimo,
    movimiento: MOVIMIENTO[tipo],
    aperturaInicial: APERTURA_INICIAL[tipo],
  }
}

/** Cilindro (o cono) acostado sobre X, de x0 a x1. */
function cilindroX(r0: number, r1: number, x0: number, x1: number, lados = 24): BufferGeometry {
  const g = new CylinderGeometry(r1, r0, x1 - x0, lados)
  g.rotateZ(-Math.PI / 2)
  g.translate((x0 + x1) / 2, 0, 0)
  return g
}

// ─── Instrumentos con mango ─────────────────────────────────────────────────

/** Un extremo de trabajo, dibujado desde el mango (x = 0) hacia afuera (x > 0). */
interface Extremo {
  piezas: [Material, BufferGeometry][]
  anclas: Record<string, V3>
  /** Cuánto se aleja del mango. */
  alcance: number
}

const girar = ([x, y]: V2, t: number): V2 => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]

/** Pequeña cuchara cóncava, con el hueco hacia +Y y el eje largo en X. */
function cuchara(largo: number, ancho: number, hondo: number): BufferGeometry {
  const perfil: Vector2[] = []
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10) * (Math.PI / 2)
    perfil.push(new Vector2(Math.sin(t), -Math.cos(t)))
  }
  for (let i = 10; i >= 0; i--) {
    const t = (i / 10) * (Math.PI / 2)
    perfil.push(new Vector2(Math.sin(t) * 0.84, -Math.cos(t) * 0.7))
  }
  const g = new LatheGeometry(perfil, 28)
  g.scale(largo / 2, hondo, ancho / 2)
  return g
}

/** Lleva una pieza dibujada en el origen a un punto del plano XY, girada. */
function colocar(g: BufferGeometry, x: number, y: number, giro = 0): BufferGeometry {
  g.rotateZ(giro)
  g.translate(x, y, 0)
  return g
}

/** Tallo de sección redonda que pasa por los puntos dados. */
function tallo(control: V3[], r0: number, r1: number, n = 30): BufferGeometry {
  return barra(camino(control, n), (s) => [lerp(r0, r1, s), lerp(r0, r1, s)])
}

/**
 * Construye un extremo de trabajo. `largoTallo` solo lo usan los elevadores,
 * cuyo tallo ocupa lo que el mango deja libre.
 */
function extremo(id: ExtremoMango, r: number, largoTallo: number): Extremo {
  switch (id) {
    case 'espejo': {
      const radio = 11.5
      const giro = 0.62
      const [dx, dy] = girar([radio + 1, 0], giro)
      const c: V2 = [30 + dx, 4 + dy]
      const marco = new CylinderGeometry(radio, radio, 1.6, 48)
      const luna = new CylinderGeometry(radio - 0.7, radio - 0.7, 0.2, 48)
      luna.translate(0, 0.85, 0)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [12, 0, 0], [22, 0.6, 0], [30, 4, 0], [30 + dx * 0.4, 4 + dy * 0.4, 0]], r * 0.6, 1.1)],
          ['acero', colocar(marco, c[0], c[1], giro)],
          ['espejo', colocar(luna, c[0], c[1], giro)],
        ],
        anclas: { espejo: [c[0], c[1] + 1.5, 0], tallo: [14, 1.6, 0] },
        alcance: 30 + dx + radio * Math.cos(giro),
      }
    }
    case 'explorador': {
      // Cayado: el tallo se cierra en un gancho fino que termina en punta.
      const pts: V3[] = [[0, 0, 0], [10, 0, 0], [18, 1, 0], [24, 2.6, 0]]
      for (let i = 0; i <= 8; i++) {
        const t = lerp(Math.PI / 2 + 0.1, -Math.PI * 0.72, i / 8)
        pts.push([29 + 5.5 * Math.cos(t), -2.2 + 5.5 * Math.sin(t), 0])
      }
      const grosor = tramos([[0, r * 0.55], [0.3, 0.9], [0.6, 0.5], [1, 0.07]])
      return {
        piezas: [['acero', barra(camino(pts, 60), (s) => [grosor(s), grosor(s)])]],
        anclas: { tallo: [13, 1.8, 0], 'punta-trabajo': [25.6, -7.6, 0] },
        alcance: 34.5,
      }
    }
    case 'sonda': {
      // Parte activa recta y calibrada: marcas a cada mm, más anchas a 5, 10 y 15.
      const giro = -1.05
      const largo = 19
      const en = (d: number): V3 => {
        const [x, y] = girar([d, 0], giro)
        return [24 + x, 3 + y, 0]
      }
      const radio = (d: number) => lerp(0.52, 0.3, d / largo)
      const piezas: Extremo['piezas'] = [
        ['acero', tallo([[0, 0, 0], [9, 0, 0], [17, 1.4, 0], [22.5, 3.6, 0], en(0.6), en(2)], r * 0.55, 0.52)],
        ['acero', barra([en(1.5), en(largo / 2), en(largo)], (s) => [radio(s * largo), radio(s * largo)])],
      ]
      for (let mm = 1; mm <= 15; mm++) {
        const d = largo - mm
        const banda = mm % 5 === 0
        const k = radio(d) + (banda ? 0.05 : 0.03)
        piezas.push(['oscuro', barra([en(d), en(d + (banda ? 1 : 0.14))], () => [k, k])])
      }
      const [x, y] = en(largo)
      const marca = en(largo - 10)
      return { piezas, anclas: { tallo: [12, 1.8, 0], marcas: [marca[0] + 1.6, marca[1], 0], 'punta-trabajo': [x, y - 0.6, 0] }, alcance: x }
    }
    case 'hoz': {
      // Hoja curva de sección triangular que termina en punta.
      const hoja = camino([[25, 5.5, 0], [29.5, 3.2, 0], [32, -1, 0], [32, -5.5, 0]], 24)
      const grosor = (s: number) => lerp(1.15, 0.05, s ** 1.4)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [8, 0, 0], [15, 2.5, 0], [21, 6, 0], [25.4, 5.3, 0]], r * 0.55, 1)],
          ['filo', barra(hoja, (s) => [grosor(s), grosor(s)], { perfil: [[1, -0.8], [0, 1.1], [-1, -0.8]], aristas: true })],
        ],
        anclas: { tallo: [13, 3.4, 0], hoja: [31.6, 1.6, 0], 'punta-trabajo': [32, -6.2, 0] },
        alcance: 33,
      }
    }
    case 'gracey': {
      // Tallo con varios ángulos; hoja de media caña, curva y de punta redondeada.
      const hoja = camino([[27, -3, 2.6], [29.5, -5.4, 2.2], [30, -8.6, 1.2], [28.4, -11.2, -0.4]], 24)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [7, 0, 0], [13, 4, 0], [19, 5, 1.4], [23.5, 1, 2.6], [27.2, -3.2, 2.6]], r * 0.55, 0.75)],
          ['filo', barra(hoja, (s) => [1.05 * redondeo(s, 0.82), 1.1 * redondeo(s, 0.82)], { perfil: mediaCana(-1) })],
        ],
        anclas: { tallo: [12.5, 5, 0], 'tallo-terminal': [24.8, 1.2, 3.6], hoja: [30.6, -6.4, 2.2], 'punta-trabajo': [28, -12.2, -0.4] },
        alcance: 31,
      }
    }
    case 'excavador': {
      const giro = -0.95
      const [dx, dy] = girar([1.4, 0], giro)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [8, 0, 0], [14, 2.6, 0], [20, 4.4, 0], [25, 1, 0]], r * 0.55, 0.6)],
          ['filo', colocar(cuchara(3.6, 2.6, 0.9), 25 + dx, 1 + dy, giro)],
        ],
        anclas: { tallo: [13, 3.6, 0], cuchara: [27, 1, 0] },
        alcance: 27,
      }
    }
    case 'condensador': {
      const giro = -1.25
      const eje = (d: number): V3 => {
        const [x, y] = girar([d, 0], giro)
        return [23 + x, 4 + y, 0]
      }
      const cabeza = (s: number) => lerp(1.1, 1.4, s)
      const fin = eje(10)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [8, 0, 0], [16, 2.8, 0], [21.5, 4.8, 0], eje(2), eje(5)], r * 0.55, 0.9)],
          ['filo', barra([eje(4), eje(10)], (s) => [cabeza(s), cabeza(s)], { perfil: circulo(24) })],
        ],
        anclas: { tallo: [13, 3.2, 0], cabeza: [fin[0] + 0.6, fin[1] - 0.6, 0] },
        alcance: fin[0] + 1.4,
      }
    }
    case 'brunidor':
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [8, 0, 0], [16, 2.8, 0], [22, 3.6, 0], [26, 0, 0]], r * 0.55, 0.7)],
          ['filo', colocar(new SphereGeometry(1.7, 28, 20), 26.7, -1)],
        ],
        anclas: { tallo: [13, 3, 0], bola: [28.4, -1.6, 0] },
        alcance: 28.4,
      }
    case 'espatula': {
      const ancho = tramos([[0, 0.8], [0.35, 1.5], [1, 1.6]])
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [8, 0, 0], [15, 2, 0], [21, 2.2, 0]], r * 0.55, 0.8)],
          ['filo', barra(camino([[20, 2.3, 0], [26, 0.9, 0], [33, -1.6, 0]], 20), (s) => [ancho(s) * redondeo(s, 0.88), 0.28], { perfil: CUADRADA, aristas: true })],
        ],
        anclas: { tallo: [12, 2.8, 0], hoja: [28, 1.2, 0] },
        alcance: 33,
      }
    }
    case 'tallador': {
      const alto = tramos([[0, 0.8], [0.25, 1.5], [0.7, 1.2], [1, 0.08]])
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [8, 0, 0], [15, 2, 0], [20, 2, 0]], r * 0.55, 0.8)],
          ['filo', barra(camino([[19, 2.1, 0], [25, 0.6, 0], [33, -2.6, 0]], 20), (s) => [0.22, alto(s)], { perfil: CUADRADA, aristas: true })],
        ],
        anclas: { tallo: [12, 2.8, 0], hoja: [27, 1.8, 0], 'punta-trabajo': [33.4, -2.8, 0] },
        alcance: 33,
      }
    }
    case 'perio-punta': {
      // Hoja en forma de lanza, para despegar las papilas.
      const ancho = tramos([[0, 1.7], [0.45, 3], [1, 0.1]])
      const grosor = tramos([[0, 1.5], [0.35, 0.7], [1, 0.2]])
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [10, 0, 0], [22, 0, 0]], r * 0.62, 1.7)],
          ['filo', barra(camino([[20, 0, 0], [28, 0.6, 0], [36, 2.8, 0]], 24), (s) => [ancho(s), grosor(s)], { perfil: mediaCana(1) })],
        ],
        anclas: { 'extremo-punta': [31, 2.6, 0] },
        alcance: 36,
      }
    }
    case 'perio-ancha': {
      const ancho = tramos([[0, 1.8], [0.5, 4.6], [1, 4.8]])
      const grosor = tramos([[0, 1.6], [0.35, 0.8], [1, 0.25]])
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [10, 0, 0], [22, 0, 0]], r * 0.62, 1.8)],
          ['filo', barra(camino([[20, 0, 0], [29, 0.5, 0], [38, 2.6, 0]], 28), (s) => [ancho(s) * redondeo(s, 0.62), grosor(s)], { perfil: mediaCana(1) })],
        ],
        anclas: { 'extremo-ancho': [33, 3, 0] },
        alcance: 38,
      }
    }
    case 'cuchara': {
      const giro = -0.5
      const [dx, dy] = girar([4.4, 0], giro)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [10, 0, 0], [19, 2.6, 0], [26, 2.6, 0], [30, 0.6, 0]], r * 0.6, 1.3)],
          ['filo', colocar(cuchara(10, 5.4, 2), 30 + dx * 0.95, 1.2 + dy, giro)],
        ],
        anclas: { tallo: [16, 3.6, 0], cuchara: [34.6, 0.6, 0] },
        alcance: 38.4,
      }
    }
    case 'lima-hueso': {
      const ancho = tramos([[0, 1.7], [0.2, 3.4], [1, 3.4]])
      const eje: V3[] = Array.from({ length: 25 }, (_, i) => [lerp(14, 37, i / 24), 0.8, 0])
      const piezas: Extremo['piezas'] = [
        ['acero', tallo([[0, 0, 0], [10, 0, 0], [16, 0.8, 0]], r * 0.62, 1.7)],
        ['acero', barra(eje, (s) => [ancho(s) * redondeo(s, 0.8), 1.1], { perfil: CUADRADA, aristas: true })],
      ]
      // Filos paralelos de la cara de trabajo.
      for (let x = 20; x < 33; x += 1.1) piezas.push(['oscuro', caja(0.45, 0.5, 5.6, x, 1.95, 0)])
      return { piezas, anclas: { filos: [27, 2.8, 0] }, alcance: 37 }
    }
    case 'elevador-recto': {
      // Hoja acanalada: la cara cóncava mira hacia el diente que se extrae.
      const h = 14
      const x = largoTallo
      const ancho = tramos([[0, 1.8], [0.3, 1.9], [1, 1.6]])
      const canal: V2[] = [[1, 0.15], [0.7, 0.75], [0, 1], [-0.7, 0.75], [-1, 0.15], [0, -0.1]]
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [x * 0.5, 0, 0], [x, 0, 0]], r * 0.42, 1.8)],
          ['filo', barra(camino([[x - 1, 0, 0], [x + h * 0.5, -0.1, 0], [x + h, 0.3, 0]], 24), (s) => [ancho(s) * redondeo(s, 0.86), lerp(1.7, 0.5, s)], { perfil: canal })],
        ],
        anclas: { tallo: [x * 0.45, 2.6, 0], hoja: [x + h * 0.5, 1.6, 0], 'punta-trabajo': [x + h + 0.6, 0.8, 0] },
        alcance: x + h,
      }
    }
    case 'elevador-bandera': {
      // Hoja triangular, como una bandera, en ángulo con el tallo.
      const x = largoTallo
      const forma = new Shape([[-2.4, 0.6], [2.2, 1], [3.2, -3.5], [3, -11], [0.4, -5], [-2.4, -1.4]].map(([u, v]) => new Vector2(u, v)))
      const hoja = new ExtrudeGeometry(forma, { depth: 1.5, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.35, bevelSegments: 2 })
      hoja.translate(x + 1, 1.8, -0.75)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [x * 0.5, 0, 0], [x * 0.8, 0.6, 0], [x, 1.8, 0]], r * 0.42, 1.9)],
          ['filo', hoja],
        ],
        anclas: { tallo: [x * 0.45, 2.8, 0], hoja: [x + 3.4, -1, 1.4], 'punta-trabajo': [x + 4, -10, 0] },
        alcance: x + 4.6,
      }
    }
    case 'elevador-apical': {
      const x = largoTallo
      const grosor = (s: number) => lerp(1.05, 0.12, s)
      return {
        piezas: [
          ['acero', tallo([[0, 0, 0], [x * 0.5, 0, 0], [x * 0.85, 0.4, 0], [x, 2, 0]], r * 0.36, 1)],
          ['filo', barra(camino([[x - 0.6, 1.6, 0], [x + 5, 2.8, 0], [x + 12, 0, 0]], 24), (s) => [grosor(s), grosor(s)])],
        ],
        anclas: { tallo: [x * 0.45, 2.4, 0], 'punta-trabajo': [x + 12.4, -0.4, 0] },
        alcance: x + 12,
      }
    }
    case 'lima-k': {
      // Lima n.º 35 de 25 mm: 16 mm de parte activa, conicidad 0,02 y sección cuadrada torcida.
      const total = 25
      const recto = total - 16
      const radio = (s: number) => (lerp(0.67, 0.35, s) / 2) * (s > 0.985 ? 0.35 : 1)
      const eje: V3[] = Array.from({ length: 141 }, (_, i) => [lerp(recto, total, i / 140), 0, 0])
      return {
        piezas: [
          ['acero', cilindroX(0.33, 0.33, -0.5, recto + 0.1, 16)],
          ['goma', cilindroX(1.5, 1.5, 3.5, 4.5)],
          ['filo', barra(eje, (s) => [radio(s), radio(s)], { perfil: circulo(4), aristas: true, torsion: (s) => s * Math.PI * 9 })],
        ],
        anclas: { tope: [4, 2, 0], 'parte-activa': [17, 0.8, 0], 'punta-trabajo': [25.4, 0, 0] },
        alcance: total,
      }
    }
  }
}

/** Radio del mango de cada tipo, donde es más ancho. */
const RADIO_MANGO = { fino: 2.7, grueso: 4.4, plano: 3.4, pera: 7, t: 5.5, lima: 1.9 } as const

/** Largo de la hoja de cada elevador, más allá del tallo. */
const HOJA_ELEVADOR: Partial<Record<ExtremoMango, number>> = { 'elevador-recto': 14, 'elevador-bandera': 4.6, 'elevador-apical': 12 }

export function conMango(m: Extract<ModeloInstrumento, { tipo: 'mango' }>): InstrumentoConstruido {
  const a = new Armado()
  const r = RADIO_MANGO[m.mango]
  const L = m.largoMm
  // En los elevadores el cabo tiene un largo fijo y el tallo ocupa el resto.
  const pesado = m.mango === 'pera' || m.mango === 't'
  const largoCabo = m.mango === 'pera' ? 52 : 11
  const tallos = m.extremos.map((e) => (pesado ? L - largoCabo - (HOJA_ELEVADOR[e] ?? 0) : 0))
  const extremos = m.extremos.map((e, i) => extremo(e, r, tallos[i]))
  const cabo = pesado ? largoCabo : L - extremos.reduce((s, e) => s + e.alcance, 0)
  const x1 = cabo / 2
  const x0 = -x1

  extremos.forEach((e, i) => {
    for (const [material, g] of e.piezas) {
      if (i === 1) g.rotateY(Math.PI)
      g.translate(i === 0 ? x1 : x0, 0, 0)
      a.agregar('fijo', material, g)
    }
    for (const [id, [x, y, z]] of Object.entries(e.anclas)) {
      if (i === 0) a.ancla(id, 'fijo', x1 + x, y, z)
      else a.ancla(`${id}-2`, 'fijo', x0 - x, y, -z)
    }
  })

  const recto = (n: number): V3[] => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), 0, 0])
  const doble = m.extremos.length === 2
  // Los extremos del mango se afinan hacia el tallo; el que queda libre se redondea.
  const afinado = (s: number) => {
    const adelante = 0.55 + 0.45 * suave(Math.min(1, (1 - s) / 0.1))
    const atras = doble ? 0.55 + 0.45 * suave(Math.min(1, s / 0.1)) : 0.1 + 0.9 * Math.sqrt(1 - (1 - Math.min(1, s / 0.03)) ** 2)
    return adelante * atras
  }

  switch (m.mango) {
    case 'fino':
    case 'grueso': {
      a.agregar('fijo', 'acero', barra(recto(60), (s) => [r * afinado(s), r * afinado(s)], { perfil: circulo(24) }))
      // Estrías en anillo donde se apoyan los dedos.
      const zonas = [[x1 - cabo * 0.36, x1 - cabo * 0.12]]
      if (doble) zonas.push([x0 + cabo * 0.12, x0 + cabo * 0.36])
      for (const [desde, hasta] of zonas) {
        for (let x = desde; x < hasta; x += 1.5) a.agregar('fijo', 'oscuro', cilindroX(r * 1.015, r * 1.015, x, x + 0.55))
      }
      break
    }
    case 'plano':
      a.agregar('fijo', 'acero', barra(recto(60), (s) => [r * 1.15 * afinado(s), r * 0.72 * afinado(s)], { perfil: CUADRADA, aristas: true }))
      for (let x = x0 + cabo * 0.2; x < x1 - cabo * 0.2; x += 2) a.agregar('fijo', 'oscuro', caja(0.6, 0.12, r * 1.7, x, r * 0.72, 0))
      break
    case 'pera': {
      const forma = tramos([[0, 0.62], [0.12, 0.98], [0.4, 1.1], [0.75, 0.82], [0.92, 0.62], [1, 0.42]])
      const radio = (s: number) => r * forma(s) * Math.sqrt(1 - (1 - Math.min(1, s / 0.08)) ** 2)
      a.agregar('fijo', 'acero', barra(recto(60), (s) => [radio(s), radio(s)], { perfil: circulo(28) }))
      // Canales a lo largo del cabo: evitan que gire en la palma.
      for (let k = 0; k < 10; k++) {
        const t = (k / 10) * Math.PI * 2
        const canal: V3[] = Array.from({ length: 21 }, (_, i) => {
          const s = lerp(0.14, 0.8, i / 20)
          return [lerp(x0, x1, s), Math.cos(t) * r * forma(s), Math.sin(t) * r * forma(s)]
        })
        a.agregar('fijo', 'oscuro', barra(canal, () => [0.35, 0.35], { perfil: circulo(6) }))
      }
      break
    }
    case 't': {
      // Barra transversal, en ángulo recto con el tallo.
      const travesano: V3[] = Array.from({ length: 31 }, (_, i) => [0, 0, lerp(-34, 34, i / 30)])
      const radio = (s: number) => 4.6 * redondeo(Math.abs(s - 0.5) * 2, 0.85)
      a.agregar('fijo', 'acero', barra(travesano, (s) => [radio(s), radio(s)], { ref: [1, 0, 0], perfil: circulo(24) }), cilindroX(4, 2.6, 2, x1 + 0.5))
      break
    }
    case 'lima': {
      const forma = tramos([[0, 0.8], [0.12, 1], [0.4, 0.85], [0.7, 1], [1, 0.7]])
      a.agregar('fijo', 'plastico', barra(recto(40), (s) => [r * forma(s), r * forma(s)], { perfil: circulo(20) }))
      for (let x = x0 + 1.6; x < x1 - 1; x += 1) a.agregar('fijo', 'plastico', cilindroX(r * 1.05, r * 1.05, x, x + 0.4))
      break
    }
  }

  // Puntos del mango y de los dedos.
  const alto = m.mango === 'plano' ? r * 0.72 : r
  if (m.mango === 't') {
    a.ancla('mango', 'fijo', 0, 5.4, 26)
    a.ancla('apoyo-palma', 'fijo', -8, 0, 0)
    a.ancla('apoyo-indice', 'fijo', x1 + tallos[0] * 0.6, 4.6, 0)
    a.ancla('apoyo-pulgar', 'fijo', 6, 1, 18)
    a.ancla('apoyo-medio', 'fijo', 6, 0, -14)
  } else if (m.mango === 'pera') {
    // Toma palmar: el cabo en la palma y el índice extendido sobre el tallo.
    a.ancla('mango', 'fijo', 0, r * 1.2, 0)
    a.ancla('apoyo-palma', 'fijo', x0 + 2, r * 0.7, 0)
    a.ancla('apoyo-indice', 'fijo', x1 + tallos[0] * 0.72, 4.4, 0)
    a.ancla('apoyo-pulgar', 'fijo', x1 - 10, 1, r + 1.5)
    a.ancla('apoyo-medio', 'fijo', x1 - 16, -1, -r - 2)
  } else if (m.mango === 'lima') {
    a.ancla('mango', 'fijo', 0, r + 0.4, 0)
    a.ancla('apoyo-pulgar', 'fijo', 0, 0, r + 1)
    a.ancla('apoyo-indice', 'fijo', 0, 0, -r - 1)
  } else {
    a.ancla('mango', 'fijo', lerp(x0, x1, 0.45), alto + 0.8, 0)
    // Lapicero modificado: pulgar e índice enfrentados en el mango, medio sobre el tallo.
    a.ancla('apoyo-pulgar', 'fijo', x1 - 8, 0.6, r + 2.2)
    a.ancla('apoyo-indice', 'fijo', x1 - 4, 1.4, -r - 2.2)
    a.ancla('apoyo-medio', 'fijo', x1 + 5, -0.6, -4)
    // Toma palmar: índice extendido hacia el extremo de trabajo.
    a.ancla('apoyo-palma', 'fijo', lerp(x0, x1, 0.12), alto + 2, 0)
    a.ancla('apoyo-indice-tallo', 'fijo', x1 + 6, 4, 0)
    a.ancla('apoyo-pulgar-lado', 'fijo', x1 - 14, 0, r + 2.6)
  }
  return terminar(a, 'mango')
}

// ─── Fórceps de extracción y gubia ──────────────────────────────────────────

type Pico = Extract<ModeloInstrumento, { tipo: 'forceps' }>['pico']

interface FormaPico {
  /** Recorrido desde la articulación: x hacia adelante, y separación al eje, z altura. */
  pts: V3[]
  ancho: [number, number]
  grosor: [number, number]
  curvaMango: number
  gradosAbierto: number
}

// Los picos se doblan fuera del plano en que se abren: hacia arriba los del
// maxilar y hacia abajo los de la mandíbula.
const PICOS: Record<Pico, FormaPico> = {
  superior: { pts: [[4, 2.5, 0], [12, 5.6, 1.5], [23, 5.4, 6.5], [33, 1.5, 13]], ancho: [4, 2.9], grosor: [3.2, 1.3], curvaMango: 10, gradosAbierto: 11 },
  inferior: { pts: [[4, 2.5, 0], [12, 5.8, -2], [18.5, 5.8, -9], [22, 1.5, -21]], ancho: [4, 2.6], grosor: [3.2, 1.3], curvaMango: 7, gradosAbierto: 11 },
  'molar-superior': { pts: [[4, 2.5, 0], [11, 6, 6], [19, 7.6, 12], [28, 7, 14.5], [36, 3, 17]], ancho: [4.2, 4], grosor: [3.4, 1.5], curvaMango: 6, gradosAbierto: 11 },
  cuerno: { pts: [[4, 2.5, 0], [12, 8.4, -2], [18, 10, -9], [19.5, 6.6, -17], [19.5, 0.6, -23]], ancho: [4, 0.2], grosor: [3.6, 0.2], curvaMango: 0, gradosAbierto: 12 },
  raices: { pts: [[4, 2.5, 0], [11, 4.4, 7], [18, 4.6, 12.5], [30, 3.2, 14.5], [44, 0.8, 16]], ancho: [3.6, 1.5], grosor: [3, 0.7], curvaMango: 4, gradosAbierto: 9 },
  gubia: { pts: [[4, 2.5, 0], [14, 5.4, 1], [25, 4.6, 4.5], [35, 0.9, 10]], ancho: [4, 2.3], grosor: [3.2, 0.9], curvaMango: 5, gradosAbierto: 9 },
}

export function forcepsDental(m: Extract<ModeloInstrumento, { tipo: 'forceps' }>): InstrumentoConstruido {
  const p = PICOS[m.pico]
  const gubia = m.pico === 'gubia'
  const a = new Armado()
  const H = m.largoMm - Math.max(...p.pts.map(([x]) => x)) // largo de los mangos
  // El mango se separa del eje cerca de la articulación y corre casi paralelo hasta atrás.
  const mangoX = (s: number) => lerp(-H, -4, s)
  const mangoY = tramos([[0, 12.5], [0.35, 14], [0.7, 10.5], [0.93, 4.4], [1, 3]])
  const mangoZ = (s: number) => -p.curvaMango * Math.sin(Math.PI * (1 - s) * 0.9) * (1 - s * 0.3)
  const altoMango = tramos([[0, 4.2], [0.5, 4.8], [0.85, 4], [1, 3.6]])
  const gruesoMango = tramos([[0, 2.4], [0.5, 2.6], [1, 3.4]])

  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    const mango: V3[] = Array.from({ length: 49 }, (_, i) => [mangoX(i / 48), sg * mangoY(i / 48), mangoZ(i / 48)])
    a.agregar(lado, 'acero', barra([...mango, [0, 0, 0]], (s) => [altoMango(s) * Math.max(0.5, redondeo(1 - s, 0.96)), gruesoMango(s) * Math.max(0.6, redondeo(1 - s, 0.96))], { perfil: circulo(18) }))
    // Estriado del mango, por fuera: evita que resbale.
    for (let s = 0.08; s < 0.62; s += 0.02) {
      a.agregar(lado, 'oscuro', caja(0.5, 0.5, 5.4, mangoX(s), sg * (mangoY(s) + gruesoMango(s) - 0.15), mangoZ(s)))
    }

    // El pico cruza al otro lado del eje: al separar los mangos, se abre.
    const pts = camino([[0, 0, 0], ...p.pts.map(([x, y, z]): V3 => [x, -sg * y, z])], 40)
    const ancho = (s: number) => lerp(p.ancho[0], p.ancho[1], s)
    const grosor = (s: number) => lerp(p.grosor[0], p.grosor[1], s)
    if (m.pico === 'cuerno') {
      // Cuernos redondos que se afinan hasta una punta aguda.
      a.agregar(lado, 'acero', barra(pts, (s) => [ancho(s ** 1.3), grosor(s ** 1.3)]))
    } else {
      // Media caña: lomo por fuera y cara que abraza la raíz por dentro.
      a.agregar(lado, 'acero', barra(pts, (s) => [ancho(s) * redondeo(s, 0.86), grosor(s)], { perfil: mediaCana(sg) }))
      if (m.pico === 'molar-superior' && lado === 'a') {
        // Pico vestibular: una punta central que entra entre las dos raíces.
        const [x, y, z] = pts[pts.length - 1]
        a.agregar('a', 'acero', barra([[x - 2, y, z - 0.8], [x + 1, y + 0.3, z + 0.4], [x + 3.4, y + 1, z + 1.4]], (s) => [lerp(1.7, 0.2, s), lerp(1.2, 0.15, s)]))
      }
      // Estrías en la cara interna, cerca de la punta.
      if (!gubia) {
        for (let i = 30; i < 39; i += 2) {
          const [x, y, z] = pts[i]
          const [x2, , z2] = pts[i + 1]
          const g = caja(0.35, 0.25, ancho(i / 40) * 1.3, 0, 0, 0)
          g.rotateY(-Math.atan2(z2 - z, x2 - x))
          g.translate(x, y + sg * 0.05, z)
          a.agregar(lado, 'oscuro', g)
        }
      }
    }

    // Resorte de la gubia: dos láminas que vuelven a abrir los mangos.
    if (gubia) {
      const lamina = camino([[-H * 0.86, sg * 10.6, mangoZ(0.14)], [-H * 0.62, sg * 5.5, mangoZ(0.36)], [-H * 0.36, sg * 0.6, mangoZ(0.62)]], 20)
      a.agregar(lado, 'filo', barra(lamina, () => [2.4, 0.4], { perfil: CUADRADA, aristas: true }))
    }
  }

  // Articulación.
  const disco = new CylinderGeometry(6.6, 6.6, 7.6, 36)
  disco.rotateX(Math.PI / 2)
  const tornillo = new CylinderGeometry(2.6, 2.6, 8.6, 24)
  tornillo.rotateX(Math.PI / 2)
  a.agregar('fijo', 'acero', disco)
  a.agregar('fijo', 'oscuro', tornillo)

  const fin = p.pts[p.pts.length - 1]
  const medio = p.pts[p.pts.length - 2]
  a.ancla('mangos', 'a', mangoX(0.5), mangoY(0.5), mangoZ(0.5) + 5.4)
  a.ancla('estriado', 'a', mangoX(0.2), mangoY(0.2) + 3.4, mangoZ(0.2) + 2)
  a.ancla('articulacion', 'fijo', 0, 0, 5)
  a.ancla('picos', 'a', medio[0], -medio[1] - 2.5, medio[2] + 1.5)
  a.ancla('picos-b', 'b', medio[0], medio[1] + 2.5, medio[2] + 1.5)
  a.ancla('punta', 'a', fin[0] + 1, -fin[1], fin[2])
  if (gubia) a.ancla('resorte', 'a', -H * 0.62, 5.5, mangoZ(0.36) + 3.2)
  // Dedos: un mango descansa en la palma y los dedos rodean el otro; el
  // meñique queda por dentro, para abrirlo.
  a.ancla('apoyo-palma', 'a', mangoX(0.32), mangoY(0.32) + 5.5, mangoZ(0.32))
  a.ancla('apoyo-pulgar', 'fijo', -7, 3, 6.6)
  a.ancla('apoyo-indice', 'b', mangoX(0.66), -mangoY(0.66) - 4.8, mangoZ(0.66))
  a.ancla('apoyo-medio', 'b', mangoX(0.48), -mangoY(0.48) - 5, mangoZ(0.48))
  a.ancla('apoyo-anular', 'b', mangoX(0.3), -mangoY(0.3) - 5, mangoZ(0.3))
  a.ancla('apoyo-menique', 'b', mangoX(0.14), -mangoY(0.14) + 5, mangoZ(0.14))

  const maximo = p.gradosAbierto * (Math.PI / 180)
  return terminar(a, 'forceps', {
    acostado: true,
    grupos: ['fijo', 'a', 'b'],
    pose: (ap) => ({
      fijo: QUIETO,
      a: { pivote: [0, 0], angulo: -maximo * ap },
      b: { pivote: [0, 0], angulo: maximo * ap },
    }),
  })
}

// ─── Pinza algodonera ───────────────────────────────────────────────────────

/** Pinza de resorte con las puntas dobladas en ángulo. */
export function pinzaAcodada(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  const codo = x0 + L * 0.8
  // El tramo final se dobla hacia un costado, fuera del plano en que se abre.
  const zf = (x1 - codo) * 1.25
  const eje = camino([[x0, 0, 0], [lerp(x0, codo, 0.5), 0, 0], [codo, 0, 0], [lerp(codo, x1, 0.5), 0, zf * 0.42], [x1, 0, zf]], 60)
  const sep = (s: number) => 0.6 + 1.1 * (1 - s) ** 1.6
  const ancho = tramos([[0, 3], [0.15, 3.6], [0.4, 4.2], [0.65, 2.4], [0.8, 1.2], [1, 0.45]])
  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    const pts = eje.map(([x, , z], i): V3 => [x, sg * sep(i / 60), z])
    a.agregar(lado, 'acero', barra(pts, (s) => [ancho(s), lerp(0.65, 0.4, s)], { perfil: CUADRADA, aristas: true }))
    for (let i = 17; i < 30; i++) a.agregar(lado, 'oscuro', caja(0.5, 0.2, ancho(i / 60) * 1.6, pts[i][0], pts[i][1] + sg * 0.6, 0))
  }
  a.agregar('fijo', 'acero', caja(4, 4.6, 5.4, x0 + 2, 0, 0))
  const [xa] = eje[24]
  const [xc, , zc] = eje[46]
  a.ancla('union', 'fijo', x0 + 2, 3, 0)
  a.ancla('agarre', 'a', xa, 2.8, 0)
  a.ancla('codo', 'a', xc, 2.4, zc)
  a.ancla('puntas', 'a', x1 + 0.4, 1, zf + 0.6)
  a.ancla('apoyo-a', 'a', xa, 4.4, 0)
  a.ancla('apoyo-b', 'b', xa, -4.4, 0)
  a.ancla('apoyo-b-atras', 'b', eje[18][0], -5, 5)
  const maximo = Math.atan2(5, L)
  const r = terminar(a, 'pinza', {
    grupos: ['fijo', 'a', 'b'],
    pose: (ap) => ({
      fijo: { pivote: [x0, 0], angulo: 0 },
      a: { pivote: [x0, 0], angulo: maximo * ap },
      b: { pivote: [x0, 0], angulo: -maximo * ap },
    }),
  })
  // Lugar para que la rama de abajo se abra sin atravesar la mesa.
  return { ...r, elevacion: r.elevacion + 6 }
}

// ─── Jeringa de cartucho ────────────────────────────────────────────────────

/** Recorrido del émbolo, de lleno a vacío. */
const RECORRIDO_EMBOLO = 38

export function jeringa(L: number): InstrumentoConstruido {
  const a = new Armado()
  // De atrás hacia adelante: aro del pulgar, émbolo, cuerpo con cartucho, adaptador y aguja.
  const aguja = 30
  const xPunta = L / 2
  const xAdapt = xPunta - aguja
  const x1 = xAdapt - 7
  const x0 = x1 - 62
  const xAro = -L / 2 + 10

  // Cuerpo: tubo abierto por un lado, por donde se carga y se ve el cartucho.
  const abre = 0.95
  const desde = Math.PI / 2 + abre
  const hasta = Math.PI / 2 - abre + Math.PI * 2
  const seccion = new Shape()
  seccion.absarc(0, 0, 5.6, desde, hasta, false)
  seccion.absarc(0, 0, 4.7, hasta, desde, true)
  const tubo = new ExtrudeGeometry(seccion, { depth: 56, bevelEnabled: false, curveSegments: 40 })
  // El hueco del tubo mira hacia arriba y un poco al frente.
  tubo.rotateY(Math.PI / 2)
  tubo.rotateX(0.5)
  tubo.translate(x0 + 3, 0, 0)
  a.agregar('fijo', 'acero', tubo, cilindroX(5.8, 5.8, x0, x0 + 3.2, 36), cilindroX(5.8, 3, x1 - 3, x1 + 1, 36), cilindroX(2.4, 2, x1, xAdapt))
  a.agregar('fijo', 'plastico', cilindroX(3, 2, xAdapt - 5, xAdapt + 4))
  a.agregar('fijo', 'hoja', cilindroX(0.25, 0.25, xAdapt, xPunta, 10))

  // Apoyo de los dedos: carrete con dos aletas.
  a.agregar('fijo', 'acero', cilindroX(4, 4, x0 - 9, x0 + 1, 28), cilindroX(6.4, 6.4, x0 - 10.5, x0 - 9, 32))
  for (const sg of [1, -1]) {
    a.agregar('fijo', 'acero', barra(camino([[x0 + 1, sg * 4, 0], [x0 + 0.4, sg * 9, 0], [x0 - 2, sg * 14, 0]], 14), (s) => [3 * redondeo(s, 0.7), 1.1], { perfil: circulo(14) }))
  }

  // Cartucho de vidrio, con la tapa y el tapón de goma.
  const c0 = x0 + 5
  const c1 = x1 - 3.5
  a.agregar('fijo', 'vidrio', cilindroX(3.9, 3.9, c0, c1, 28))
  a.agregar('fijo', 'oscuro', cilindroX(3.4, 3.4, c1 - 2.5, c1 + 0.2))
  a.agregar('embolo', 'goma', cilindroX(3.5, 3.5, c0 + 1, c0 + 6))

  // Émbolo: vástago con el arpón clavado en el tapón y el aro del pulgar.
  a.agregar('embolo', 'acero', cilindroX(1.5, 1.5, xAro + 8, c0 + 1, 18), cilindroX(0.9, 0.2, c0 + 1, c0 + 4, 12), anillo(9, 1.5, xAro, 0, 0, 1))

  a.ancla('aro', 'embolo', xAro, 10.4, 0)
  a.ancla('embolo', 'embolo', (xAro + x0) / 2, 2.4, 0)
  a.ancla('aletas', 'fijo', x0 - 1, 15, 0)
  a.ancla('cuerpo', 'fijo', lerp(x0, x1, 0.8), -6.4, 0)
  a.ancla('cartucho', 'fijo', lerp(c0, c1, 0.55), 4.4, 2)
  a.ancla('arpon', 'embolo', c0 + 2, 4.6, 2)
  a.ancla('adaptador', 'fijo', xAdapt - 5, 3.8, 0)
  a.ancla('aguja', 'fijo', xAdapt + aguja * 0.6, 1.2, 0)
  a.ancla('apoyo-pulgar', 'embolo', xAro - 5, 0, 0)
  a.ancla('apoyo-indice', 'fijo', x0 + 4, 10, 0)
  a.ancla('apoyo-medio', 'fijo', x0 + 4, -10, 0)

  return terminar(a, 'jeringa', {
    grupos: ['fijo', 'embolo'],
    pose: (ap) => ({ fijo: QUIETO, embolo: { ...QUIETO, desplazamiento: [ap * RECORRIDO_EMBOLO, 0, 0] } }),
  })
}

// ─── Cánulas de aspiración ──────────────────────────────────────────────────

export function canula(m: Extract<ModeloInstrumento, { tipo: 'canula' }>): InstrumentoConstruido {
  return m.forma === 'yankauer' ? yankauer(m.largoMm) : frazier(m.largoMm)
}

/** Cánula gruesa y curva que termina en una oliva con orificios. */
function yankauer(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  const cabo = L * 0.42
  const forma = tramos([[0, 3.6], [0.1, 4.6], [0.16, 3.8], [0.25, 6], [0.8, 6.4], [1, 3.6]])
  const eje: V3[] = Array.from({ length: 61 }, (_, i) => [x0 + (cabo * i) / 60, 0, 0])
  a.agregar('fijo', 'acero', barra(eje, (s) => [forma(s), forma(s)], { perfil: circulo(24) }))
  for (let x = x0 + cabo * 0.34; x < x0 + cabo * 0.78; x += 3) a.agregar('fijo', 'oscuro', cilindroX(6.45, 6.45, x, x + 0.8))
  const tubo = camino([[x0 + cabo - 1, 0, 0], [x0 + cabo + 20, 0.6, 0], [x0 + L * 0.72, -4, 0], [x0 + L * 0.9, -18, 0], [x1 - 5, -30, 0]], 50)
  a.agregar('fijo', 'acero', barra(tubo, () => [3, 3]))
  const [px, py] = tubo[50]
  const [qx, qy] = tubo[48]
  const giro = Math.atan2(py - qy, px - qx)
  const oliva = new SphereGeometry(6.2, 28, 20)
  oliva.scale(1.25, 1, 1)
  a.agregar('fijo', 'acero', colocar(oliva, px, py, giro))
  // Un orificio en el extremo y varios a los lados.
  for (const [ang, lado] of [[0, 0], [1.15, 0], [-1.15, 0], [0.6, 0.65], [-0.9, 0.65]]) {
    // Una esfera casi hundida: solo asoma un casquete, que se ve como un hueco oscuro.
    const hoyo = new SphereGeometry(2.5, 24, 16)
    const k = Math.cos(lado)
    const [hx, hy] = girar([Math.cos(ang) * k * (7.75 - 2.25), Math.sin(ang) * k * (6.2 - 2.25)], giro)
    hoyo.translate(px + hx, py + hy, Math.sin(lado) * (6.2 - 2.25))
    a.agregar('fijo', 'oscuro', hoyo)
  }
  a.ancla('conexion', 'fijo', x0 + 5, 5.6, 0)
  a.ancla('mango', 'fijo', x0 + cabo * 0.55, 7.4, 0)
  a.ancla('tubo', 'fijo', x0 + L * 0.7, 0.6, 0)
  a.ancla('oliva', 'fijo', px + 4, py + 6.4, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + cabo * 0.86, 0.5, 8)
  a.ancla('apoyo-indice', 'fijo', x0 + cabo * 0.98, 6.6, -1)
  a.ancla('apoyo-medio', 'fijo', x0 + cabo * 0.8, -1, -8)
  return terminar(a, 'canula')
}

/** Cánula fina y acodada, con un orificio de control en el mango. */
function frazier(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  const xm = x0 + 9 // comienzo de la placa del mango
  const placa: V3[] = Array.from({ length: 31 }, (_, i) => [xm + (36 * i) / 30, 0, 0])
  a.agregar('fijo', 'acero', cilindroX(2.4, 3.2, x0, xm + 1), barra(placa, (s) => [5 * redondeo(Math.abs(s - 0.5) * 2, 0.8), 1.9], { perfil: circulo(20) }))
  const codo = x0 + L * 0.42
  const tubo = camino([[xm + 34, 0, 0], [codo, 0, 0], [codo + L * 0.12, -5, 0], [x1, -L * 0.26, 0]], 50)
  a.agregar('fijo', 'acero', barra(tubo, () => [1.35, 1.35]))
  const borde = new TorusGeometry(2, 0.35, 8, 24)
  borde.rotateX(Math.PI / 2)
  borde.translate(x0 + 30, 1.9, 0)
  a.agregar('fijo', 'acero', borde)
  const control = new CylinderGeometry(1.7, 1.7, 0.3, 24)
  control.translate(x0 + 30, 1.9, 0)
  a.agregar('fijo', 'oscuro', control)
  const [fx, fy] = tubo[50]
  a.ancla('conexion', 'fijo', x0 + 4, 4, 0)
  a.ancla('mango', 'fijo', x0 + 18, 2.8, 0)
  a.ancla('orificio-control', 'fijo', x0 + 30, 2.8, 0)
  a.ancla('tubo', 'fijo', codo + L * 0.14, -4, 0)
  a.ancla('punta-trabajo', 'fijo', fx, fy - 0.6, 0)
  a.ancla('apoyo-indice', 'fijo', x0 + 30, 5, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 28, -1, 7)
  a.ancla('apoyo-medio', 'fijo', x0 + 34, -2, -7)
  return terminar(a, 'canula')
}

// ─── Separadores de carrillo y colgajo ──────────────────────────────────────

export function retractorBucal(forma: 'minnesota' | 'austin', L: number, ancho: number, valva: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  if (forma === 'minnesota') {
    // Lámina ancha con los dos extremos curvados; el eje se corre hacia un
    // costado (por eso se lo llama «offset»).
    const eje = camino([[x0, 9, 0], [x0 + L * 0.12, 3.5, 0], [x0 + L * 0.32, 0, 0], [x0 + L * 0.6, 0, 0], [x0 + L * 0.8, 4, 0], [x1 - 6, 14, 0], [x1, 26, 0]], 70)
      .map(([x, y], i): V3 => [x, y, ancho * 0.22 * suave(Math.max(0, i / 70 - 0.45) / 0.55)])
    const mitad = tramos([[0, ancho * 0.32], [0.12, ancho * 0.5], [0.4, ancho * 0.34], [0.62, ancho * 0.34], [0.85, ancho * 0.5], [1, ancho * 0.42]])
    a.agregar('fijo', 'acero', barra(eje, (s) => [mitad(s) * redondeo(s, 0.93) * redondeo(1 - s, 0.93), 0.7], { perfil: CUADRADA, aristas: true }))
    a.ancla('cuerpo', 'fijo', 0, 1.6, 0)
    a.ancla('extremo-carrillo', 'fijo', x1 - 2, 21, ancho * 0.2)
    a.ancla('extremo-colgajo', 'fijo', x0 + 3, 9, 0)
    a.ancla('apoyo-palma', 'fijo', x0 + L * 0.36, -3, 0)
    a.ancla('apoyo-pulgar', 'fijo', x0 + L * 0.52, 3.4, 0)
    a.ancla('apoyo-indice', 'fijo', x0 + L * 0.7, -1.4, 0)
    return terminar(a, 'separador')
  }
  // Austin: lámina en ángulo recto; un extremo redondeado y el otro bifurcado.
  const r = 6
  const pts: V2[] = []
  for (let i = 0; i <= 20; i++) pts.push([lerp(x0 + 10, x1 - r, i / 20), valva])
  for (let i = 1; i <= 8; i++) {
    const t = (1 - i / 8) * (Math.PI / 2)
    pts.push([x1 - r + r * Math.cos(t), valva - r + r * Math.sin(t)])
  }
  for (let i = 1; i <= 14; i++) pts.push([x1, lerp(valva - r, 0, i / 14)])
  a.agregar('fijo', 'acero', barridoPuntos(pts, pts.map(() => 1.6), pts.map((_, i) => ancho * (i <= 20 ? 1 : redondeo((i - 20) / (pts.length - 21), 0.7)))))
  // Dos púas romas del extremo bifurcado.
  for (const sg of [1, -1]) {
    a.agregar('fijo', 'acero', barra(camino([[x0 + 11, valva, sg * ancho * 0.28], [x0 + 5, valva, sg * ancho * 0.36], [x0, valva - 2, sg * ancho * 0.4]], 14), (s) => [ancho * 0.2 * redondeo(s, 0.7), 0.8], { perfil: circulo(12) }))
  }
  a.ancla('cuerpo', 'fijo', 0, valva + 1.6, 0)
  a.ancla('valva', 'fijo', x1 + 1.8, valva * 0.45, 0)
  a.ancla('horquilla', 'fijo', x0 + 2, valva + 1, ancho * 0.36)
  a.ancla('apoyo-palma', 'fijo', x0 + L * 0.3, valva + 4, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + L * 0.55, valva + 1, ancho / 2 + 3)
  a.ancla('apoyo-indice', 'fijo', x0 + L * 0.7, valva - 3.6, 0)
  return terminar(a, 'separador')
}

// ─── Abrebocas de goma ──────────────────────────────────────────────────────

/** Bloque en cuña, con canales arriba y abajo donde apoyan los dientes. */
export function abrebocasGoma(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  const h1 = L * 0.4 // semialto del lado ancho; el angosto va hacia los molares
  const alto = (x: number) => lerp(L * 0.24, h1, (x - x0) / L)
  const N = 48
  const arriba: V2[] = Array.from({ length: N + 1 }, (_, i) => {
    const x = lerp(x0, x1, i / N)
    return [x, alto(x) + Math.cos((i / N) * Math.PI * 14) * 0.5]
  })
  const contorno = [...arriba, ...[...arriba].reverse().map(([x, y]): V2 => [x, -y])]
  const forma = new Shape(contorno.map(([x, y]) => new Vector2(x, y)))
  // Orificio por donde pasa el cordón para retirarlo.
  const tunel = new Path()
  tunel.absarc(x1 - L * 0.2, 0, L * 0.07, 0, Math.PI * 2, true)
  forma.holes.push(tunel)
  const prof = L * 0.42
  const g = new ExtrudeGeometry(forma, { depth: prof, bevelEnabled: true, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 3, curveSegments: 20 })
  g.translate(0, 0, -prof / 2)
  a.agregar('fijo', 'goma', g)
  a.ancla('cara-apoyo', 'fijo', 0, alto(0) + 1.4, 0)
  a.ancla('extremo-angosto', 'fijo', x0 - 1.4, 0, 0)
  a.ancla('extremo-ancho', 'fijo', x1 + 1.4, h1 * 0.5, 0)
  a.ancla('orificio', 'fijo', x1 - L * 0.2, 0, prof / 2 + 1.4)
  a.ancla('apoyo-pulgar', 'fijo', x1 - L * 0.3, h1 * 0.4, prof / 2 + 3)
  a.ancla('apoyo-indice', 'fijo', x1 - L * 0.3, h1 * 0.4, -prof / 2 - 3)
  return terminar(a, 'bloque')
}
