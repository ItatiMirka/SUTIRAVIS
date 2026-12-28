import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Shape, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import type { HojaBisturi, ModeloInstrumento } from '../content/schema'
import { APERTURA_INICIAL, MOVIMIENTO } from '../data/instrumental'
import { abrebocasGoma, canula, conMango, forcepsDental, jeringa, pinzaAcodada, pinzaEspecial, retractorBucal } from './instrumentoDental'
import { bulldog, blefarostato, conoOtico, especuloNasal, especuloVaginal, forcepsObstetrico, hohmann, marcoOvalado, martillo, separadorDeMarco, sierraDeAlambre, tipoPistola } from './instrumentoEspecial'
import { aparato, sonda, viaAerea } from './instrumentoAparatos'
import { tuboBlando } from './instrumentoTubos'
import { piezaSuelta } from './instrumentoVarios'
import { endoscopia, laparoscopico, liposuccion, poole } from './instrumentoEndoscopico'
import {
  anillo,
  Armado,
  barra,
  barrido,
  camino,
  barridoPuntos,
  caja,
  CUADRADA,
  cuerpoLabrado,
  lamina,
  lerp,
  placaCalada,
  redondeo,
  sierra,
  suave,
  tramos,
  type Ancla,
  type Corte,
  type InstrumentoConstruido,
  type Pose,
  type V2,
  type V3,
} from './instrumentoPiezas'

export type { InstrumentoConstruido, Material } from './instrumentoPiezas'

// Generador de instrumental en 3D. Cada instrumento se arma con piezas
// simples (barridos de un rectángulo a lo largo de una línea, anillos,
// cajas) a partir de sus medidas. Las unidades son milímetros.
//
// Las piezas que se mueven juntas forman un «grupo» (una rama, una hoja de
// bisturí…). La función `pose` dice, para un grado de apertura entre 0 y 1,
// cómo se ubica cada grupo: un giro alrededor de un pivote en el plano XY,
// un estiramiento y un desplazamiento.
// Las piezas básicas están en instrumentoPiezas.ts y las familias dentales, en
// instrumentoDental.ts; las de otras especialidades (espéculos, separadores de
// marco, fórceps obstétrico…), en instrumentoEspecial.ts; las laparoscópicas y
// endoscópicas, en instrumentoEndoscopico.ts; las sondas, la vía aérea y los
// aparatos sueltos, en instrumentoAparatos.ts; los tubos blandos y drenajes, en
// instrumentoTubos.ts, y las piezas de forma propia, en instrumentoVarios.ts.

/** Sección de las ramas: un óvalo algo aplanado, cómodo de sostener. */
const OVALADA: V2[] = Array.from({ length: 24 }, (_, i) => {
  const g = (i / 24) * Math.PI * 2
  const pot = (x: number) => Math.sign(x) * Math.abs(x) ** 0.75
  return [pot(Math.cos(g)), pot(Math.sin(g))]
})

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
  abrebocas: 15,
  tenaculo: 11,
  reduccion: 14,
  satinsky: 11,
  'angulo-recto': 14,
  magill: 8,
  randall: 11,
  anillo: 10,
  disectora: 14,
  quitagrapas: 13,
  pennington: 14,
  verbrugge: 14,
}

/** Cuánto se arquea hacia afuera cada mandíbula (mm), con las puntas juntas. */
const ARQUEO: Partial<Record<Mandibula, number>> = { allis: 2.2, babcock: 2.6, campo: 4, gelpi: 3, abrebocas: 3, tenaculo: 5, reduccion: 15 }

/** Medidas de una mandíbula que se enfrenta con la otra: alto de cada una (en el plano en que se abre) y semiancho de la cara de agarre. */
type Bocado = { alto: (s: number) => number; semi: (s: number) => number; dientes: 'transversales' | 'cruzados' | 'longitudinales' | 'lisa'; paso?: number }

const romo = (f: (s: number) => number, inicio = 0.9) => (s: number) => f(s) * (s <= inicio ? 1 : Math.sqrt(Math.max(0.03, 1 - ((s - inicio) / (1 - inicio)) ** 2)))

/**
 * Pinzas y portaagujas: a diferencia de las tijeras, cuyas hojas pasan una al
 * lado de la otra, sus mandíbulas se encuentran cara a cara.
 */
const BOCADO: Partial<Record<Mandibula, Bocado>> = {
  portaagujas: { alto: romo((s) => lerp(3.3, 2.1, s)), semi: romo((s) => lerp(2.5, 1.7, s), 0.86), dientes: 'cruzados', paso: 0.9 },
  hemostatica: { alto: romo((s) => lerp(2.7, 1.1, s), 0.92), semi: romo((s) => lerp(2.3, 1.1, s)), dientes: 'transversales', paso: 1.15 },
  allis: { alto: tramos([[0, 2.6], [0.15, 1.7], [0.85, 1.4], [1, 1.5]]), semi: tramos([[0, 2.2], [0.15, 1.4], [0.72, 1.3], [1, 3]]), dientes: 'lisa' },
  babcock: { alto: tramos([[0, 2.6], [0.15, 1.7], [1, 1.2]]), semi: tramos([[0, 2.2], [0.15, 1.4], [1, 1.1]]), dientes: 'lisa' },
  campo: { alto: (s) => lerp(2.7, 0.3, s ** 1.2), semi: (s) => lerp(2.1, 0.2, s ** 1.3), dientes: 'lisa' },
  esponja: { alto: tramos([[0, 2.7], [0.2, 1.9], [1, 1.5]]), semi: tramos([[0, 2.3], [0.2, 1.6], [1, 1.5]]), dientes: 'lisa' },
  intestinal: { alto: romo(tramos([[0, 2.6], [0.2, 1.9], [1, 1.4]]), 0.96), semi: romo(tramos([[0, 2.3], [0.15, 2], [1, 1.8]]), 0.95), dientes: 'longitudinales' },
  tenaculo: { alto: tramos([[0, 2.7], [0.2, 2], [1, 1.5]]), semi: tramos([[0, 2.2], [0.2, 1.7], [1, 1.3]]), dientes: 'lisa' },
  reduccion: { alto: tramos([[0, 3.6], [0.25, 3.6], [0.75, 2.6], [1, 0.25]]), semi: tramos([[0, 2.4], [0.7, 1.9], [1, 0.2]]), dientes: 'lisa' },
  satinsky: { alto: romo(tramos([[0, 2.7], [0.25, 2], [1, 1.4]]), 0.95), semi: romo(tramos([[0, 2.3], [0.25, 1.9], [1, 1.5]]), 0.95), dientes: 'longitudinales' },
  'angulo-recto': { alto: romo(tramos([[0, 2.6], [0.5, 1.9], [1, 1.1]]), 0.95), semi: romo(tramos([[0, 2.3], [0.5, 1.6], [1, 1.1]]), 0.95), dientes: 'transversales', paso: 1.2 },
  magill: { alto: tramos([[0, 2.7], [0.15, 2.1], [1, 1.4]]), semi: tramos([[0, 2.3], [0.15, 1.8], [1, 1.2]]), dientes: 'lisa' },
  randall: { alto: tramos([[0, 2.7], [0.3, 2.1], [1, 1.4]]), semi: tramos([[0, 2.3], [0.3, 1.8], [1, 1.2]]), dientes: 'lisa' },
  anillo: { alto: tramos([[0, 2.7], [0.3, 1.9], [1, 1.3]]), semi: tramos([[0, 2.3], [0.3, 1.5], [1, 0.9]]), dientes: 'lisa' },
  disectora: { alto: (s) => lerp(2.7, 0.2, s ** 1.1), semi: (s) => lerp(2.2, 0.2, s), dientes: 'lisa' },
  quitagrapas: { alto: tramos([[0, 3.4], [0.5, 2.6], [1, 1.6]]), semi: tramos([[0, 2.4], [1, 2.6]]), dientes: 'lisa' },
  pennington: { alto: tramos([[0, 2.6], [0.15, 1.8], [1, 1.4]]), semi: tramos([[0, 2.2], [0.15, 1.5], [1, 1.3]]), dientes: 'lisa' },
  verbrugge: { alto: romo(tramos([[0, 4.2], [0.3, 3.6], [1, 2.2]]), 0.955), semi: romo(tramos([[0, 3.4], [0.35, 4], [0.9, 4.75], [1, 4.4]]), 0.955), dientes: 'transversales', paso: 2 },
}

/** Mandíbulas con dobleces propios: puntos [x, altura], en fracciones del largo de la mandíbula. */
const DOBLEZ: Partial<Record<Mandibula, V2[]>> = {
  satinsky: [[0, 0], [0.22, 0], [0.32, 0.05], [0.46, 0.27], [0.56, 0.32], [0.84, 0.32], [0.91, 0.28], [1, 0.12]],
  'angulo-recto': [[0, 0], [0.4, 0], [0.8, 0.01], [0.93, 0.06], [0.985, 0.17], [1, 0.36]],
  verbrugge: [[0, 0], [0.22, 0], [0.45, 0.03], [0.68, 0.17], [0.86, 0.4], [0.96, 0.66], [1, 0.86]],
  magill: [[0, 0], [0.2, 0], [0.32, 0.03], [0.5, 0.13], [1, 0.5]],
  randall: [[0, 0], [0.4, 0.01], [0.66, 0.08], [0.85, 0.27], [0.96, 0.52], [1, 0.7]],
}

function conAnillas(m: Extract<ModeloInstrumento, { tipo: 'anillas' }>): InstrumentoConstruido {
  const L = m.largoMm
  const J = m.largoMandibulaMm
  // Autoestáticos (Weitlaner, Gelpi): las ramas no se cruzan; al juntar las
  // anillas, las puntas se separan y la cremallera las deja abiertas.
  const auto = m.mandibula === 'rastrillo' || m.mandibula === 'gelpi' || m.mandibula === 'abrebocas'
  const t = 2.4 // espesor de cada rama
  const R = 9.5 // radio de la anilla (al centro del aro)
  const tubo = 1.9
  const xFin = -(L - J) // extremo de atrás
  const xR = xFin + R + tubo // centro de las anillas
  // Separación de cada anilla al eje. En los autoestáticos, la justa para que
  // al abrirlos del todo las anillas queden juntas y no se encimen.
  const h = R + tubo + 0.8 + (auto ? -xR * Math.sin((GIRO_MAXIMO[m.mandibula] * Math.PI) / 180) : 0)
  const a = new Armado()
  const arqueo = ARQUEO[m.mandibula] ?? 0

  // Línea media de cada mandíbula: arqueo hacia el lado al que se abre esa rama.
  const curvaY = (x: number, lado: 'a' | 'b' = 'a') => {
    const abre = (lado === 'a' ? -1 : 1) * (auto ? -1 : 1)
    if (x <= 0) return 0
    // En el tenáculo las puntas no llegan a tocarse: los dientes cruzan el espacio que queda.
    const punta = m.mandibula === 'tenaculo' ? 2.4 * suave(Math.min(1, x / J)) : 0
    return abre * (arqueo * Math.sin(Math.PI * Math.min(1, x / J)) + punta)
  }
  // Tijeras anguladas: las dos hojas se doblan hacia el mismo lado, en el plano en que se abren.
  const angulo = (m.anguloGrados * Math.PI) / 180
  const x0Doblez = J * 0.14
  const doblar = ([x, y]: V2): V2 => {
    if (!angulo || x <= x0Doblez) return [x, y]
    return [x0Doblez + (x - x0Doblez) * Math.cos(angulo) - y * Math.sin(angulo), (x - x0Doblez) * Math.sin(angulo) + y * Math.cos(angulo)]
  }
  // Las mandíbulas curvas se levantan del plano en que se abren: con el
  // instrumento apoyado en la mesa, las puntas miran hacia arriba.
  const doblez = DOBLEZ[m.mandibula]
  const ejeDoblez = doblez && camino(doblez.map(([x, z]): V3 => [x * J, 0, z * J]), 64)
  const curvada = m.curva || !!doblez
  const perfilCurvo = (s: number): { x: number; z: number; giro: number } => {
    const x = s * J
    if (ejeDoblez && s > 0) {
      // Se interpola entre puntos: si dos cortes cayeran en el mismo, la punta saldría escalonada.
      const en = (t: number) => {
        const k = Math.min(1, Math.max(0, t)) * 64
        const i = Math.min(63, Math.floor(k))
        return [lerp(ejeDoblez[i][0], ejeDoblez[i + 1][0], k - i), lerp(ejeDoblez[i][2], ejeDoblez[i + 1][2], k - i)]
      }
      const [p, q, r] = [en(s - 1 / 64), en(s), en(s + 1 / 64)]
      return { x: q[0], z: q[1], giro: Math.atan2(r[1] - p[1], r[0] - p[0]) }
    }
    if (m.curva && s > 0) return { x, z: J * 0.2 * s * s, giro: Math.atan(0.4 * s) }
    return { x, z: 0, giro: 0 }
  }

  // Ancho de las hojas de tijera y de los brazos autoestáticos (las que se enfrentan están en BOCADO).
  const anchoMandibula = (s: number, lado: 'a' | 'b'): number => {
    switch (m.mandibula) {
      case 'rastrillo':
        return lerp(4.2, 3.2, s)
      case 'gelpi':
        return lerp(4, 1.6, s)
      case 'abrebocas':
        return lerp(5, 4, s)
      case 'tijera': {
        const p = m.puntas ?? 'roma-roma'
        // Lister: la hoja de abajo termina en un botón romo que se desliza sin lastimar la piel.
        if (p === 'vendaje') return lado === 'a' ? tramos([[0, 7.4], [0.86, 4.2], [0.93, 4.4], [1, 5.2]])(s) * redondeo(s, 0.93) : lerp(7.4, 3, s) * redondeo(s, 0.9)
        const aguda = p === 'aguda-aguda' || (p === 'aguda-roma' && lado === 'a')
        return aguda ? lerp(6.4, 0.25, s ** 1.15) : lerp(6.4, 2.6, s) * redondeo(s, 0.88)
      }
      default:
        return 3
    }
  }
  // Hasta dónde llega la mandíbula maciza (en la pinza de Foerster, el resto es el aro).
  const finMacizo = m.mandibula === 'esponja' ? 0.72 : m.mandibula === 'babcock' ? 0.74 : m.mandibula === 'pennington' ? 0.7 : m.mandibula === 'anillo' ? 0.8 : m.mandibula === 'magill' ? 1 - (10.4 * Math.cos(perfilCurvo(1).giro)) / J : m.mandibula === 'randall' ? 0.9 : 1
  const base = BOCADO[m.mandibula]
  const bocado = base && m.estrias === 'longitudinales' ? { ...base, dientes: 'longitudinales' as const } : base

  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    const zc = sg * (t / 2)
    const cy = (x: number) => curvaY(x, lado)

    // Las dos anillas quedan en el mismo plano; las ramas se separan en
    // altura recién al llegar a la articulación, donde una cruza sobre la otra.
    const altura = (s: number) => zc * suave(Math.min(1, Math.max(0, (s - 0.45) / 0.45)))
    const aro = anillo(R, tubo, 0, 0, 0, 0.95)
    aro.scale(1.1, 1, 1)
    aro.translate(xR, sg * h, 0)
    a.agregar(lado, 'acero', aro)

    // Rama: de la anilla a la articulación, en una curva suave y de sección ovalada.
    const dx = -xR
    const dy = -sg * h
    const dl = Math.hypot(dx, dy)
    const inicio: V2 = [xR + (dx / dl) * R * 1.02, sg * h + (dy / dl) * R]
    const rama = (s: number): V2 => [lerp(inicio[0], -3, s), inicio[1] * (1 - suave(Math.min(1, s * 1.15)))]
    const anchoRama = tramos([[0, 4.4], [0.25, 3.5], [0.75, 3.8], [1, 6]])
    const altoRama = tramos([[0, 3.3], [0.3, 3.1], [0.7, 2.9], [0.95, t], [1, t]])
    a.agregar(lado, 'acero', barra(
      Array.from({ length: 49 }, (_, i): V3 => [...rama(i / 48), altura(i / 48)]),
      (s) => [altoRama(s) / 2, anchoRama(s) / 2],
      { perfil: OVALADA },
    ))

    // Caja de la articulación.
    a.agregar(lado, 'acero', barrido(28, (s) => [lerp(-7.5, 6.5, s), 0], (s) => 8 * redondeo(Math.abs(s - 0.5) * 2, 0.3), () => t, zc))

    // Mandíbula u hoja, de la articulación a la punta.
    if (bocado) {
      // La rama «a» cruza la articulación: su mandíbula queda del lado de −Y.
      const s0 = m.tijeraIncluida ? 0.36 : 2.5 / J
      const paso = bocado.paso ?? 1
      const largoCara = (finMacizo - s0) * J
      const n = bocado.dientes === 'transversales' || bocado.dientes === 'cruzados' ? Math.round(largoCara / paso) * 2 : 72
      // Cortes parejos, uno por cresta y uno por surco, y más juntos en la punta para que quede redonda.
      const finDientes = 1 - Math.max(0.05, 1.6 / J)
      const cuts = Array.from({ length: n + 1 }, (_, i) => lerp(s0, finMacizo, i / n)).filter((s) => finMacizo < 1 || s <= finDientes)
      const dentados = cuts.length
      if (finMacizo === 1) for (let i = 1; i <= 14; i++) cuts.push(lerp(finDientes, 1, Math.sin((i / 14) * (Math.PI / 2))))
      const cortes: Corte[] = cuts.map((s) => {
        const p = perfilCurvo(s)
        return { p: [p.x, cy(p.x), p.z], lado: [-Math.sin(p.giro), 0, Math.cos(p.giro)], lomo: [0, -sg, 0], semi: bocado.semi(s), alto: bocado.alto(s) }
      })
      const desde = m.estrias === 'distales' ? 0.55 : 0.08
      const tallado = (u: number, i: number): number => {
        const s = cuts[i]
        if (s < desde || i >= dentados) return 0
        // Verbrugge: una mandíbula con dientes gruesos y la otra lisa.
        if (m.mandibula === 'verbrugge') return lado === 'a' && s > 0.4 && i % 2 ? 0.8 : 0
        const hondo = Math.min(0.32, bocado.alto(s) * 0.25)
        if (bocado.dientes === 'transversales') return i % 2 ? hondo : 0
        if (bocado.dientes === 'cruzados') return ((i % 2 ? 1 : 0) + sierra(u * 3)) * hondo * 0.55
        if (bocado.dientes === 'longitudinales') return sierra(u * 2.5) * hondo
        return 0
      }
      a.agregar(lado, 'acero', cuerpoLabrado(cortes, tallado, bocado.dientes === 'transversales' || bocado.dientes === 'lisa' ? 1 : 12))
    } else if (curvada) {
      const pts: V3[] = Array.from({ length: 65 }, (_, i) => {
        const p = perfilCurvo(i / 64)
        return [p.x, cy(p.x), zc + p.z]
      })
      a.agregar(lado, 'acero', barra(pts, (s) => [lerp(t, t * 0.85, s) / 2, anchoMandibula(s, lado) / 2], { perfil: CUADRADA, aristas: true }))
    } else {
      a.agregar(lado, 'acero', barrido(angulo ? 60 : 24, (s) => doblar([s * J * finMacizo, cy(s * J * finMacizo)]), (s) => anchoMandibula(s * finMacizo, lado), (s) => lerp(t, t * 0.85, s), zc))
    }

    // Cremallera: una lengüeta dentada en cada rama, cerca de las anillas.
    if (m.cremallera) {
      const xc = xR + R + tubo + 3
      const largo = 9
      const sRama = (xc + largo / 2 - inicio[0]) / (-3 - inicio[0])
      // Cada lengüeta nace en su rama y pasa la línea media: al cerrar, una queda sobre la otra.
      const y0 = -sg * 3.6
      const y1 = rama(sRama)[1]
      const zLengueta = sg * 0.85
      const lengueta: V3[] = Array.from({ length: 21 }, (_, i) => {
        const s = i / 20
        return [xc + largo / 2 + 1.1 * Math.sin(Math.PI * s), lerp(y1, y0, s), lerp(altura(sRama), zLengueta, suave(Math.min(1, s * 2.4)))]
      })
      a.agregar(lado, 'acero', barra(lengueta, (s) => [lerp(1.3, 0.72, Math.min(1, s * 2.4)), (lerp(largo, 6.2, suave(s)) / 2) * redondeo(s, 0.94)], { perfil: CUADRADA, aristas: true }))
      // Dientes en la cara que mira a la otra lengüeta: tres escalones.
      for (let i = 0; i < 3; i++) {
        a.agregar(lado, 'oscuro', caja(5.4, 0.9, 0.5, xc + largo / 2 + 0.6, y0 + sg * (1.1 + i * 1.7), zLengueta - sg * 0.72, 0))
      }
      if (lado === 'a') a.ancla('cremallera', 'a', xc + largo / 2, (y0 + y1) / 2, t + 0.6)
    }

    // Portaagujas Olsen-Hegar: tijera entre la articulación y las mandíbulas.
    if (m.tijeraIncluida) {
      a.agregar(lado, 'acero', barrido(10, (s) => [lerp(3, J * 0.42, s), -sg * lerp(0.4, 1.1, s)], (s) => lerp(5.4, 4.2, s), () => 1.7, sg * 0.86))
    }

    // Puntas especiales.
    switch (m.mandibula) {
      case 'magill':
      case 'randall': {
        // Aro ovalado que sigue la inclinación de la mandíbula; los dos aros se enfrentan cara a cara.
        const [medio, ancho] = m.mandibula === 'magill' ? [7, 3.6] : [6, 3.4]
        const p = perfilCurvo(1)
        a.agregar(lado, 'acero', ...aroDeAgarre(p.x - medio * 0.6 * Math.cos(p.giro), -sg * 0.75, p.z - medio * 0.6 * Math.sin(p.giro), medio, ancho, p.giro, -sg))
        break
      }
      case 'anillo': {
        // Medio aro en cada mandíbula: al cerrar forman un anillo.
        const g = new TorusGeometry(J * 0.1, 0.85, 14, 40, Math.PI)
        if (sg > 0) g.rotateZ(Math.PI)
        g.translate(J * 0.9, 0, 0)
        a.agregar(lado, 'acero', g)
        break
      }
      case 'quitagrapas': {
        // Una rama con dos dientes que van por debajo de la grapa; la otra, con uno que la dobla.
        const diente = (z: number, y: number) => barra([[J - 3, y, z * 0.7], [J + 1, y * 0.8, z], [J + 7, y * 0.3, z]], (s) => [lerp(0.85, 0.5, s), lerp(1.4, 0.45, s)], { perfil: CUADRADA, aristas: true })
        if (lado === 'a') a.agregar('a', 'filo', diente(0, -0.6))
        else a.agregar('b', 'filo', diente(-1.9, 0.6), diente(1.9, 0.6))
        break
      }
      case 'babcock': {
        // Cabeza triangular con ventana, que termina en un borde recto con estrías finas.
        const y = (x: number) => cy(x) - sg * 0.6
        const v = camino([[J * 0.7, y(J * 0.7), 0.4], [J * 0.8, y(J * 0.8), 2.4], [J * 0.93, y(J * 0.93), 4.2], [J - 0.4, y(J), 4.3], [J - 0.2, y(J), 0]], 40)
        for (const z of [1, -1]) a.agregar(lado, 'acero', barra(v.map(([x, w, q]): V3 => [x, w, q * z]), () => [0.75, 0.6]))
        for (let z = -3.8; z <= 3.9; z += 0.76) a.agregar(lado, 'acero', caja(1.1, 0.5, 0.36, J - 0.3, cy(J) - sg * 0.12, z))
        break
      }
      case 'pennington': {
        // Cabeza triangular, plana y con ventana; el borde de agarre es ancho y estriado.
        const y = -sg * 0.75
        const v = camino([[J * 0.68, y, 0.6], [J * 0.78, y, 3.4], [J * 0.92, y, 7.4], [J - 1.6, y, 9], [J - 0.6, y, 8], [J - 0.4, y, 4], [J - 0.4, y, 0]], 60)
        for (const z of [1, -1]) a.agregar(lado, 'acero', barra(v.map(([x, w, q]): V3 => [x, w, q * z]), () => [1.05, 0.75]))
        for (let z = -7.6; z <= 7.7; z += 0.95) a.agregar(lado, 'acero', caja(1.7, 0.6, 0.5, J - 0.5, -sg * 0.12, z))
        break
      }
      case 'esponja': {
        // Aro ovalado y estriado que sujeta la gasa.
        const medio = (J * (1 - finMacizo)) / 2 + 0.5
        a.agregar(lado, 'acero', ...aroDeAgarre(J - medio, -sg * 0.75, 0, medio, 4.6, 0, -sg))
        break
      }
      case 'allis':
        // Hilera de dientes finos en el borde ensanchado, que encajan con los de la otra.
        for (let k = -3; k <= 2.5; k += 1) {
          const g = new CylinderGeometry(0.02, 0.42, 1.1, 4)
          if (sg < 0) g.rotateZ(Math.PI)
          g.translate(J - 0.45, cy(J) + sg * 0.3, k * 0.86 + (sg > 0 ? 0.43 : 0))
          a.agregar(lado, 'acero', g)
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
      case 'tenaculo': {
        // Un diente agudo que mira hacia el de la otra rama.
        const g = new CylinderGeometry(0.05, 1, 5.4, 14)
        if (sg < 0) g.rotateZ(Math.PI)
        g.translate(J - 0.8, cy(J) + sg * 2.4, sg * 0.95)
        a.agregar(lado, 'acero', g)
        break
      }
      case 'gelpi': {
        // Una sola punta aguda, m.curva hacia abajo.
        const g = new CylinderGeometry(1.1, 0.05, 7, 10)
        g.rotateX(Math.PI / 2)
        g.translate(J - 0.6, cy(J), zc - 3.5)
        a.agregar(lado, 'acero', g)
        break
      }
      case 'abrebocas': {
        // Brazo que se dobla hacia los dientes y termina en una almohadilla de goma.
        const y = cy(J) + sg * 1.5
        a.agregar(lado, 'acero', caja(5, 3, 15, J - 2.5, y, zc - 6.5))
        a.agregar(lado, 'goma', caja(9, 4.6, 14, J - 2.5, y + sg * 1.2, zc - 11.5))
        for (const k of [-1, 0, 1]) a.agregar(lado, 'goma', caja(9.4, 0.8, 1.6, J - 2.5, y + sg * 3.8, zc - 11.5 + k * 4))
        break
      }
    }

    // Diente 1 × 2 en la punta (Kocher): uno en una rama y dos en la otra, que encajan.
    if (m.dientePunta) {
      const fin = perfilCurvo(1)
      for (const z of lado === 'a' ? [0] : [-0.72, 0.72]) {
        const diente = new CylinderGeometry(0.06, 0.42, 1.9, 10)
        if (sg < 0) diente.rotateZ(Math.PI)
        diente.translate(-0.55, cy(J) + sg * 0.35, z)
        diente.rotateY(-fin.giro)
        diente.translate(fin.x, 0, fin.z)
        a.agregar(lado, 'acero', diente)
      }
    }

    // Botón romo de la tijera de Lister, al final de la hoja de abajo.
    if (m.puntas === 'vendaje' && lado === 'a') {
      const [bx, by] = doblar([J + 1.5, 0])
      const g = new SphereGeometry(1, 28, 20)
      g.scale(5.5, 2.9, 1.9)
      g.rotateZ(angulo)
      g.translate(bx, by, zc)
      a.agregar('a', 'acero', g)
    }

    // Muesca de la tijera de Spencer: un ganchito que levanta el punto.
    if (m.puntas === 'gancho' && lado === 'a') {
      const g = new TorusGeometry(1.5, 0.45, 12, 24, Math.PI * 1.15)
      g.rotateZ(Math.PI * 0.95)
      g.translate(J * 0.93, 0.6, zc)
      a.agregar('a', 'acero', g)
    }
  }

  // Tornillo de la articulación, con su ranura.
  const tornillo = new CylinderGeometry(2.1, 2.1, t * 2 + 0.7, 36)
  tornillo.rotateX(Math.PI / 2)
  const aroTornillo = new TorusGeometry(2.25, 0.16, 8, 40)
  aroTornillo.translate(0, 0, t + 0.02)
  a.agregar('fijo', 'acero', tornillo)
  a.agregar('fijo', 'oscuro', aroTornillo, caja(3.4, 0.5, 0.2, 0, 0, t + 0.34, 0.5))

  const topeA = t + 0.4
  a.ancla('anilla-a', 'a', xR, h + R * 0.7, topeA)
  a.ancla('anilla-b', 'b', xR, -h - R * 0.7, 0.4)
  a.ancla('ramas', 'a', (xR + R) / 2, h * 0.3, topeA)
  a.ancla('articulacion', 'fijo', 0, 0, t + 0.9)
  const medio = perfilCurvo(0.55)
  const final = perfilCurvo(1)
  const [mx, my] = doblar([medio.x, curvaY(medio.x)])
  const [fx, fy] = doblar([final.x, m.mandibula === 'abrebocas' ? curvaY(J) + 3 : curvaY(final.x)])
  a.ancla('mandibulas', 'a', mx, my, topeA + medio.z)
  a.ancla('punta', 'a', fx, fy, topeA + final.z)
  if (m.mandibula === 'magill' || m.mandibula === 'randall') a.ancla('punta-trabajo', 'a', final.x, 0, topeA + final.z + 1.5)
  if (m.mandibula === 'anillo') a.ancla('punta-trabajo', 'a', J * 0.92, J * 0.1, 2)
  if (m.puntas === 'gancho') a.ancla('punta-trabajo', 'a', J * 0.93, -1, topeA)
  if (angulo) a.ancla('codo', 'a', x0Doblez, 0, topeA)
  const xCodo = m.mandibula === 'satinsky' || m.mandibula === 'magill' ? 0.45 : 0.86
  if (doblez) a.ancla('codo', 'a', perfilCurvo(xCodo).x, 0, topeA + perfilCurvo(xCodo).z)
  if (m.mandibula === 'tenaculo') a.ancla('diente', 'b', J - 0.8, curvaY(J, 'b') - 2, 0.6)
  if (m.mandibula === 'abrebocas') a.ancla('gomas', 'a', J - 2.5, 5.5, -11)
  if (m.tijeraIncluida) a.ancla('tijera', 'a', J * 0.2, 0, topeA + 0.3)
  if (m.dientePunta) a.ancla('diente', 'a', J + 0.6, curvaY(J), topeA + 0.3 + final.z)
  if (m.mandibula === 'pennington') a.ancla('ventana', 'a', J - 5, 1.5, topeA)
  if (m.mandibula === 'babcock') a.ancla('ventana', 'a', J - 2.4, curvaY(J) + 1.5, topeA)
  if (m.mandibula === 'esponja') a.ancla('aro', 'a', J * 0.86, curvaY(J * 0.86) + 2, topeA)
  if (m.mandibula === 'rastrillo') a.ancla('rastrillo', 'a', J - 1, curvaY(J) + 6.5, topeA)
  if (m.mandibula === 'intestinal') a.ancla('estrias', 'b', J * 0.7, 0, 1)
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
    elevacion: t / 2 + tubo * 0.75 + 0.2 + (m.mandibula === 'abrebocas' ? 17 : auto ? 7 : 0),
    movimiento: MOVIMIENTO[m.tipo],
    aperturaInicial: APERTURA_INICIAL[m.tipo],
  }
}

/**
 * Aro ovalado de una pinza (Foerster, Magill, Randall), estriado en la cara de
 * agarre. `haciaY` es el lado del lomo; el aro se inclina `giro` en el plano XZ.
 */
function aroDeAgarre(x: number, y: number, z: number, medio: number, ancho: number, giro: number, haciaY: number): BufferGeometry[] {
  const en = (t: number, k = 1): V3 => {
    const [u, w] = [medio * k * Math.cos(t), ancho * k * Math.sin(t)]
    return [x + u * Math.cos(giro) - w * Math.sin(giro), y, z + u * Math.sin(giro) + w * Math.cos(giro)]
  }
  const n = 56
  // Los cortes rodean el aro; cada uno mira hacia afuera y tiene los dientes en la cara de agarre.
  const cortes: Corte[] = Array.from({ length: n * 2 + 1 }, (_, i) => {
    const t = (i / (n * 2)) * Math.PI * 2
    const p = en(t)
    const [q, r] = [en(t, 1.01), en(t, 0.99)]
    const l = Math.hypot(q[0] - r[0], q[2] - r[2])
    return { p: [p[0], y - haciaY * 0.75, p[2]], lado: [(q[0] - r[0]) / l, 0, (q[2] - r[2]) / l], lomo: [0, haciaY, 0], semi: 1.15, alto: 1.7 }
  })
  const [mitad, final] = [cortes.slice(0, n + 1), cortes.slice(n)]
  return [mitad, final].map((c) => cuerpoLabrado(c, (_, i) => (i % 2 ? 0.3 : 0), 1))
}

// ─── Pinzas de disección ────────────────────────────────────────────────────

function pinzaDiseccion(m: Extract<ModeloInstrumento, { tipo: 'pinza' }>): InstrumentoConstruido {
  if (m.estilo === 'acodada') return pinzaAcodada(m.largoMm)
  if (m.estilo !== 'estandar' && m.estilo !== 'adson') return pinzaEspecial(m.estilo, m.largoMm, m.puntas === 'dientes')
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
        : m.puntas === 'rusa'
          ? tramos([[0, 6.5], [0.15, 8], [0.35, 9.6], [0.6, 9], [0.84, 4.6], [0.93, 8.4], [0.965, 8.2], [0.985, 6.6], [1, 2.6]])
          : tramos([[0, 6], [0.15, 7.2], [0.35, 8.6], [0.6, 8.2], [0.93, 2.4], [1, 1.6]])
  const espesor = tramos([[0, e], [0.6, e], [1, e * 0.75]])
  // Separación de cada rama al eje, con la pinza cerrada: juntas en la punta.
  const ySep = (s: number) => e / 2 + 1.1 * (1 - s) ** 1.6

  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    // Cada rama es una lámina ancha: por fuera lleva labradas las estrías donde
    // se apoyan los dedos; por dentro es lisa y algo abombada.
    const n = 220
    const corte = (s: number): Corte => ({ p: [lerp(xA, xP, s), sg * (ySep(s) + espesor(s) / 2), 0], lado: [0, 0, 1], lomo: [0, -sg, 0], semi: ancho(s) / 2, alto: espesor(s) })
    const estriado = (u: number, i: number) => {
      const s = i / n
      const canto = 0.3 * Math.max(0, (Math.abs(u) - 0.8) / 0.2) ** 2
      const enAgarre = s > 0.3 && s < 0.62 && Math.abs(u) < 0.86
      return Math.min(espesor(s) * 0.45, canto + (enAgarre ? (i % 4 < 2 ? 0 : 0.34) : 0))
    }
    a.agregar(lado, 'acero', cuerpoLabrado(Array.from({ length: n + 1 }, (_, i) => corte(i / n)), estriado, 14, 0.25))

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
    } else if (m.puntas === 'rusa') {
      // Punta redonda y ancha: dientes en abanico alrededor de un hueco central.
      const xc = xP - 5.6
      const y = sg * (ySep(0.96) - e / 2)
      a.agregar(lado, 'oscuro', new SphereGeometry(1, 24, 14).scale(2.3, 0.35, 2.1).translate(xc, y + sg * 0.1, 0))
      for (let k = 0; k < 18; k++) {
        const g = caja(1.5, 0.7, 0.42, 2.9, 0, 0)
        g.rotateY((k / 18) * Math.PI * 2 + (lado === 'a' ? Math.PI / 18 : 0))
        g.translate(xc, y, 0)
        a.agregar(lado, 'acero', g)
      }
    } else if (m.puntas === 'atraumaticas') {
      // Surcos longitudinales finos (DeBakey): sujetan sin perforar.
      for (const z of [-0.5, 0, 0.5]) {
        a.agregar(lado, 'acero', barrido(10, (s) => [lerp(xA, xP, lerp(0.8, 0.99, s)), sg * (ySep(lerp(0.8, 0.99, s)) - e / 2 + 0.02)], () => 0.3, () => 0.22, z))
      }
    } else {
      // Puntas lisas, con estrías finas en la cara que agarra.
      for (let s = 0.9; s < 0.995; s += 0.009) {
        a.agregar(lado, 'acero', caja(0.5, 0.2, ancho(s) * 0.86, lerp(xA, xP, s), sg * (ySep(s) - e / 2 + 0.06), 0))
      }
    }
  }
  // Unión de atrás (las dos ramas soldadas), redondeada.
  a.agregar('fijo', 'acero', placaCalada(xA - 0.4, xA + 6, 0, 2 * (ySep(0) + e / 2) - 0.1, (x) => 6.2 * redondeo(Math.min(1, Math.max(0, (xA + 3 - x) / 3.4)), 0.2)))

  const arriba = (s: number) => ySep(s) + e / 2
  a.ancla('puntas', 'a', xP - 2, arriba(0.98) + 0.6, 0)
  if (m.puntas !== 'lisas' && m.puntas !== 'atraumaticas') a.ancla('dientes', 'b', xP - 0.5, -arriba(1) - 0.8, 0)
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
    // Mango arqueado, con el moleteado tallado donde se apoyan los dedos.
    const n = 200
    const cortes: Corte[] = Array.from({ length: n + 1 }, (_, i) => ({ p: [xMango(i / n), sg * (ySep(i / n) + e / 2), 0], lado: [0, 0, 1], lomo: [0, -sg, 0], semi: ancho(i / n) / 2, alto: e }))
    a.agregar(lado, 'acero', cuerpoLabrado(cortes, (u, i) => {
      const s = i / n
      const canto = 0.35 * Math.max(0, (Math.abs(u) - 0.78) / 0.22) ** 2
      return canto + (s > 0.4 && s < 0.74 && Math.abs(u) < 0.88 && i % 4 > 1 ? 0.32 : 0)
    }, 14, 0.25))
    // Mandíbula fina, que gira sobre la articulación.
    if (m.tijera) {
      // Dos hojas finas que se deslizan una sobre la otra.
      a.agregar(`m${lado}`, 'filo', barrido(20, (s) => [s * J, curva(s * J) - sg * lerp(0.2, 0, s)], (s) => lerp(2.8, 0.7, s) * redondeo(s, 0.9), () => 0.5, sg * 0.27))
    } else a.agregar(`m${lado}`, 'acero', barrido(14, (s) => [s * J, curva(s * J) + sg * 0.55], () => 1.1, (s) => lerp(2.6, 1.3, s) * redondeo(s, 0.85)))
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
const CONTORNO_HOJA: Record<'10' | '11' | '12' | '15' | 'grande', V2[]> = {
  '10': [[-19, 2.7], [-19, -2.7], [2, -2.7], [8, -4], [14, -4.6], [19.5, -4.1], [24, -2.6], [27, -0.3], [28.5, 1.6], [22, 2.7]],
  '11': [[-19, 2.7], [-19, -2.7], [1.5, -2.7], [23.5, 2.6], [12, 2.7]],
  '12': [[-19, 2.7], [-19, -2.7], [1.5, -2.7], [5.6, -2.9], [8.2, -4.2], [9.4, -6.4], [9.5, -8.6], [8.6, -11.2], [11.6, -9], [13, -5.6], [12.8, -2.2], [11, 0.6], [8, 2.2], [4.5, 2.7]],
  '15': [[-19, 2.7], [-19, -2.7], [1.5, -2.7], [5, -3.3], [9, -3.4], [12.2, -2.3], [14.3, -0.5], [15.2, 1.4], [10, 2.7]],
  grande: [[-25, 3.5], [-25, -3.5], [3, -3.5], [11, -5.6], [20, -6.4], [27, -5.8], [33, -3.8], [37, -0.6], [39, 2.2], [30, 3.5]],
}

function contornoDe(hoja: HojaBisturi): V2[] {
  if (hoja === '10' || hoja === '11' || hoja === '12' || hoja === '15') return CONTORNO_HOJA[hoja]
  return CONTORNO_HOJA.grande
}

/** Tramo del contorno que corta (índices del primero y el último punto) y ancho del bisel, en mm. */
const FILO: Record<'10' | '11' | '12' | '15' | 'grande', [number, number, number]> = { '10': [2, 8, 1.1], '11': [2, 3, 0.9], '12': [3, 7, 0.7], '15': [2, 7, 0.8], grande: [2, 8, 1.5] }

/**
 * Hoja de bisturí: el cuerpo, de grosor parejo y con su ranura de encastre, y
 * el bisel, que se afina desde las dos caras hasta el filo.
 */
function geometriaHoja(hoja: HojaBisturi, zBase: number): { cuerpo: BufferGeometry; bisel: BufferGeometry } {
  const grosor = 0.45
  const contorno = contornoDe(hoja)
  const [desde, hasta, anchoBisel] = FILO[hoja in CONTORNO_HOJA ? (hoja as keyof typeof FILO) : 'grande']
  // El filo se redondea con una curva que pasa por los puntos del contorno.
  const curvo = desde + 1 < hasta ? camino(contorno.slice(desde, hasta + 1).map(([x, y]): V3 => [x, y, 0]), 48).map(([x, y]): V2 => [x, y]) : contorno.slice(desde, hasta + 1)
  const n = curvo.length - 1
  const adentro = curvo.map(([x, y], i): V2 => {
    const [p, q] = [curvo[Math.max(0, i - 1)], curvo[Math.min(n, i + 1)]]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    // El bisel se cierra en los dos extremos del filo.
    const k = anchoBisel * Math.min(1, i / (n * 0.08), (n - i) / (n * 0.08))
    return [x - ((q[1] - p[1]) / l) * k, y + ((q[0] - p[0]) / l) * k]
  })
  const forma = new Shape([...contorno.slice(0, desde), ...adentro, ...contorno.slice(hasta + 1)].map(([x, y]) => new Vector2(x, y)))
  const largo = contorno[0][0] < -20 ? 17 : 13
  const x0 = contorno[0][0] + 2
  const ranura = new Shape()
  ranura.moveTo(x0, -0.75)
  ranura.lineTo(x0 + largo, -0.75)
  ranura.absarc(x0 + largo, 0, 0.75, -Math.PI / 2, Math.PI / 2, false)
  ranura.lineTo(x0, 0.75)
  ranura.lineTo(x0, -0.75)
  forma.holes.push(ranura)
  const cuerpo = new ExtrudeGeometry(forma, { depth: grosor, bevelEnabled: false, curveSegments: 10 })
  cuerpo.translate(0, 0, zBase)

  const pos: number[] = []
  const idx: number[] = []
  for (const [z, sentido] of [[zBase + grosor, 1], [zBase, -1]] as const) {
    const b = pos.length / 3
    curvo.forEach((p, i) => pos.push(p[0], p[1], zBase + grosor / 2, adentro[i][0], adentro[i][1], z))
    for (let i = 0; i < n; i++) {
      const a = b + i * 2
      idx.push(...(sentido > 0 ? [a, a + 2, a + 1, a + 1, a + 2, a + 3] : [a, a + 1, a + 2, a + 1, a + 3, a + 2]))
    }
  }
  const bisel = new BufferGeometry()
  bisel.setAttribute('position', new Float32BufferAttribute(pos, 3))
  bisel.setIndex(idx)
  bisel.computeVertexNormals()
  return { cuerpo, bisel }
}

/** Punta y filo de una hoja, para señalarlos. */
function puntosHoja(hoja: HojaBisturi): { punta: V2; filo: V2 } {
  // La hoja 12 es un gancho: la punta mira hacia abajo y el filo va por dentro.
  if (hoja === '12') return { punta: [8.6, -11.2], filo: [7.4, -4.4] }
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
  // Cuerpo del mango, del comienzo del encastre (s = 0) al extremo de atrás
  // (s = 1): dos caras de cantos biselados, con las estrías talladas.
  const n = 240
  const xDe = (s: number) => lerp(-encastre, -L, s)
  for (const cara of [1, -1]) {
    const cortes: Corte[] = Array.from({ length: n + 1 }, (_, i) => ({ p: [xDe(i / n), 0, (cara * t) / 2], lado: [0, 1, 0], lomo: [0, 0, -cara], semi: (ancho(i / n) * redondeo(i / n, 0.93)) / 2, alto: t / 2 }))
    a.agregar('fijo', 'acero', cuerpoLabrado(cortes, (u, i) => {
      const x = xDe(i / n)
      const canto = 0.7 * Math.max(0, (Math.abs(u) - 0.76) / 0.24) ** 1.6
      const enEstrias = x > -encastre - 32 && x < -encastre - 7
      const enCanal = x < -encastre - 38 && x > -L + 24 && Math.abs(u) < 0.42
      return Math.min(t * 0.4, canto + (enEstrias && i % 4 > 1 ? 0.3 : 0) + (enCanal ? 0.32 : 0))
    }, 24, 0.2))
  }
  // Hombros: el mango se afina hacia el encastre.
  a.agregar('fijo', 'acero', barrido(12, (s) => [lerp(-encastre - 1, -encastre + 5, s), 0], (s) => lerp(ancho(0), grande ? 4.8 : 4, suave(s)), (s) => lerp(t, 1.4, suave(s))))
  // Encastre: lengüeta delgada con un riel donde calza la ranura de la hoja.
  a.agregar('fijo', 'acero', barrido(8, (s) => [lerp(-encastre, 0, s), 0], (s) => (grande ? 4.8 : 4) * redondeo(s, 0.8), () => 1.4))
  a.agregar('fijo', 'acero', barrido(8, (s) => [lerp(-encastre + 6, -1, s), 0], () => 1.3, () => 1.9))
  // Número del mango, grabado cerca del extremo.
  const trazos: V3[][] = grande
    ? [[[1.5, 1.9, 0], [-0.4, -0.5, 0], [1.4, -0.5, 0]], [[0.9, 0.9, 0], [0.9, 0, 0], [0.9, -1.9, 0]]]
    : [[[-1, 1.6, 0], [0.2, 1.9, 0], [1, 1, 0], [0, 0.1, 0], [1.1, -0.9, 0], [0.2, -1.9, 0], [-1, -1.5, 0]]]
  for (const tr of trazos) a.agregar('fijo', 'oscuro', barra(grande ? tr : camino(tr, 24), () => [0.2, 0.2], { ref: [0, 0, 1] }).translate(-L + 13, 0, t / 2))

  const zHoja = 0.75
  const { cuerpo, bisel } = geometriaHoja(hoja, zHoja)
  a.agregar('hoja', 'hoja', cuerpo)
  a.agregar('hoja', 'filo', bisel)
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

  // Mango ancho y calado, cuello fino y cuatro púas curvas (Volkmann).
  function rastrilloConMango(): InstrumentoConstruido {
    const yTop = m.valvaLargaMm + 3
    const xm = x0 + L * 0.5
    const aro: V3[] = Array.from({ length: 61 }, (_, i) => {
      const t = (i / 60) * Math.PI * 2
      return [lerp(x0, xm, 0.5) - (L * 0.25 - 3) * Math.cos(t), yTop, 11 * Math.sin(t) * (1 - 0.25 * Math.cos(t) * -1)]
    })
    a.agregar('fijo', 'acero', barra(aro, () => [2.6, 2.2]))
    a.agregar('fijo', 'acero', barra([[xm - 4, yTop, 0], [lerp(xm, x1, 0.4), yTop, 0], [x1 - 16, yTop, 0]], (s) => [lerp(4, 3.2, s), 2.2]))
    const mitad = m.anchoMm / 2
    a.agregar('fijo', 'acero', barra(Array.from({ length: 21 }, (_, i): V3 => [x1 - 16 - 3 * Math.abs(i / 10 - 1) ** 2 * -1, yTop, lerp(-mitad, mitad, i / 20)]), () => [2, 1.6], { ref: [1, 0, 0] }))
    for (const k of [-1, -1 / 3, 1 / 3, 1]) {
      const z = k * (mitad - 1)
      const x = x1 - 16 + 3 * k * k
      const pua = camino([[x, yTop, z], [x + 7, yTop - 1, z], [x1 - 1.5, yTop - m.valvaLargaMm * 0.35, z], [x1 - 2, yTop - m.valvaLargaMm * 0.75, z], [x1 - 7, yTop - m.valvaLargaMm, z]], 26)
      a.agregar('fijo', 'acero', barra(pua, (s) => [lerp(1.7, 0.15, s ** 2), lerp(1.5, 0.15, s ** 2)]))
    }
    a.ancla('cuerpo', 'fijo', lerp(x0, xm, 0.5), yTop + 2.6, 11)
    a.ancla('cuello', 'fijo', lerp(xm, x1, 0.4), yTop + 3, 0)
    a.ancla('rastrillo', 'fijo', x1 + 0.4, yTop - m.valvaLargaMm * 0.4, mitad - 1)
    a.ancla('punta-trabajo', 'fijo', x1 - 7, yTop - m.valvaLargaMm - 0.6, mitad - 1)
    a.ancla('cuerpo-centro', 'fijo', lerp(x0, xm, 0.4), yTop + 5, 0)
    a.ancla('cuerpo-arriba', 'fijo', xm - 2, yTop + 2, 7)
    return fin(a.anclas)
  }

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
    const codo: V2[] = []
    arcoA(codo, x0 + r, alto - r, r, Math.PI, Math.PI / 2)
    codo.push([x0 + r + 1, alto])
    resto.push([x1 - r - 1, alto])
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
      const puas = [...corta, codo[0]]
      for (const z of [-1, 0, 1]) a.agregar('fijo', 'acero', barridoPuntos(puas, puas.map(() => 1.5), puas.map(() => 1.5), (z * m.anchoMm) / 3))
      a.ancla('rastrillo', 'fijo', x0 - 1.5, yCorta + m.valvaCortaMm * 0.5, m.anchoMm / 2)
    } else {
      a.agregar('fijo', 'acero', barridoPuntos(corta, corta.map(() => e), corta.map(() => m.anchoMm)))
      a.ancla('valva-corta', 'fijo', x0 - 1.5, yCorta + m.valvaCortaMm * 0.5, 0)
    }
    for (const tramo of [codo, resto]) a.agregar('fijo', 'acero', barridoPuntos(tramo, tramo.map(() => e), tramo.map(ancho)))
    // Cuerpo con ventanas, que lo alivianan y evitan que resbale.
    const cadaUna = (L * 0.46) / m.ventanas
    const ventanas = Array.from({ length: m.ventanas }, (_, i) => ({ x0: -L * 0.23 + i * cadaUna + 1.5, x1: -L * 0.23 + (i + 1) * cadaUna - 1.5, ancho: m.anchoMm * 0.3 }))
    a.agregar('fijo', 'acero', placaCalada(x0 + r, x1 - r, alto, e, (x) => ancho([x, 0]), ventanas))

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
    if (m.rastrillo) return rastrilloConMango()
    // Mango calado: más ancho donde lo toma la mano y con cuello fino.
    const mango = tramos([[0, anchoMango], [0.45, anchoMango], [0.62, anchoMango * 0.62], [0.9, anchoMango * 0.7], [1, anchoMango]])
    a.agregar('fijo', 'acero', placaCalada(x0, x1 - r - 2, yTop, 3, (x) => { const s = (x - x0) / (x1 - r - 2 - x0); return mango(s) * redondeo(1 - s, 0.93) }, [{ x0: x0 + L * 0.1, x1: x0 + L * 0.44, ancho: anchoMango * 0.42 }]))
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

  if (m.forma === 'harrington') {
    // Mango plano con el extremo doblado y una valva en forma de corazón (Harrington).
    const yTop = m.valvaLargaMm * 0.5
    const largoValva = m.valvaLargaMm
    const xV = x1 - largoValva * 0.9
    a.agregar('fijo', 'acero', barra(camino([[x0 + 8, yTop - 16, 0], [x0 + 1, yTop - 9, 0], [x0 + 8, yTop, 0], [x0 + 40, yTop, 0], [lerp(x0, xV, 0.6), yTop, 0], [xV - 8, yTop, 0], [xV + 8, yTop - 1, 0]], 90), (s) => [tramos([[0, 7], [0.2, 9], [0.6, 7.5], [1, 9]])(s) * redondeo(1 - s, 0.96), 1.3], { perfil: CUADRADA, aristas: true }))
    const mitad = m.anchoMm / 2
    // Contorno: angosto en el cuello, ancho cerca de la punta y con una muesca en el medio.
    const perfil = tramos([[0, 0.28], [0.25, 0.5], [0.62, 1], [0.82, 0.98], [1, 0.62]])
    a.agregar('fijo', 'acero', lamina((u, v) => {
      const w = v * 2 - 1
      const fin = 1 - 0.13 * (1 - Math.min(1, Math.abs(w) / 0.5) ** 2) - 0.07 * Math.max(0, Math.abs(w) - 0.6) ** 2 * 6
      const s = u * fin
      const t = s * 0.6
      return [xV + (largoValva * 0.9 * Math.sin(t)) / Math.sin(0.6), yTop - (largoValva * (1 - Math.cos(t))) / 0.6 - 4 * w * w * Math.sin(Math.PI * Math.min(1, s)), w * mitad * perfil(u)]
    }, 60, 40, 2))
    a.ancla('cuerpo', 'fijo', lerp(x0, xV, 0.45), yTop + 2, 0)
    a.ancla('valva-larga', 'fijo', xV + largoValva * 0.6, yTop - largoValva * 0.1 + 3, 0)
    a.ancla('labio', 'fijo', x1 - 3, yTop - largoValva * 0.25, mitad * 0.6)
    a.ancla('cuerpo-centro', 'fijo', x0 + L * 0.2, yTop + 4, 0)
    a.ancla('cuerpo-arriba', 'fijo', x0 + L * 0.3, yTop - 1, 9)
    return { ...fin(a.anclas), elevacion: largoValva * 0.02 }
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
      if (m.forma === 'hohmann') return hohmann(m.largoMm, m.anchoMm)
      return m.forma === 'minnesota' || m.forma === 'austin' ? retractorBucal(m.forma, m.largoMm, m.anchoMm, m.valvaLargaMm) : separador(m)
    case 'mango':
      return conMango(m)
    case 'forceps':
      return forcepsDental(m)
    case 'jeringa':
      return jeringa(m.largoMm)
    case 'canula':
      if (m.forma === 'poole') return poole(m.largoMm)
      return m.forma === 'liposuccion' ? liposuccion(m.largoMm) : canula(m)
    case 'bloque':
      return abrebocasGoma(m.largoMm)
    case 'especulo':
      return m.forma === 'graves' ? especuloVaginal(m.largoMm) : especuloNasal(m.largoMm)
    case 'cono':
      return conoOtico(m.largoMm)
    case 'pistola':
      return tipoPistola(m.forma, m.largoMm)
    case 'obstetrico':
      return forcepsObstetrico(m.largoMm)
    case 'marco':
      if (m.forma === 'osullivan') return { ...marcoOvalado(m.largoMm), movimiento: null, aperturaInicial: 0 }
      return separadorDeMarco(m.forma, m.largoMm)
    case 'muelle':
      return m.forma === 'bulldog' ? bulldog(m.largoMm) : blefarostato(m.largoMm)
    case 'martillo':
      return martillo(m.largoMm)
    case 'sierra':
      return sierraDeAlambre(m.largoMm)
    case 'laparoscopico':
      return laparoscopico(m)
    case 'endoscopia':
      return endoscopia(m)
    case 'tubo':
      return tuboBlando(m)
    case 'pieza':
      return piezaSuelta(m)
    case 'sonda':
      return sonda(m)
    case 'via-aerea':
      return viaAerea(m)
    case 'aparato':
      return aparato(m)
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
