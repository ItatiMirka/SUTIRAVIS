import { CylinderGeometry, SphereGeometry, TorusGeometry } from 'three'
import { cilindroX, colocar, tallo, terminar } from './instrumentoDental'
import {
  Armado,
  anillo,
  barra,
  caja,
  camino,
  circulo,
  CUADRADA,
  cuerpoLabrado,
  lamina,
  lerp,
  redondeo,
  suave,
  tramos,
  type Corte,
  type InstrumentoConstruido,
  type Pose,
  type V3,
} from './instrumentoPiezas'

// Familias de ginecología, traumatología, neurocirugía, oftalmología,
// otorrinolaringología y cirugía de tórax: espéculos, instrumentos de vástago,
// fórceps obstétrico, separadores de marco, piezas de resorte, martillo y
// sierra de alambre. En mm.

const QUIETO: Pose = { pivote: [0, 0], angulo: 0 }
const GRADO = Math.PI / 180

// ─── Espéculos ──────────────────────────────────────────────────────────────

/** Espéculo bivalvo de Graves, apoyado sobre su mango; se abre hacia arriba. */
export function especuloVaginal(L: number): InstrumentoConstruido {
  const a = new Armado()
  const largo = L - 25 // de la valva de abajo
  const medio = tramos([[0, 19], [0.35, 14.5], [0.75, 17], [1, 17.5]])
  // Cada valva es una canaleta: honda atrás, más plana adelante y de punta redonda.
  const valva = (sg: 1 | -1, l: number) =>
    lamina((u, v) => {
      const w = v * 2 - 1
      const punta = 1 - 0.13 * suave(Math.max(0, u - 0.6) / 0.4) * w * w
      const hondo = lerp(17, 7, suave(Math.min(1, u * 1.5)))
      return [u * l * punta, sg * (0.6 + hondo * (1 - w * w)), w * medio(u)]
    }, 44, 24, 1.3)

  a.agregar('fijo', 'acero', valva(-1, largo))
  a.agregar('valva', 'acero', valva(1, largo - 4))

  // Mango: baja desde la valva posterior, ancho arriba y con un canal.
  const mango = camino([[2, -17, 0], [-3, -24, 0], [-7, -45, 0], [-12, -75, 0], [-17, -98, 0]], 40)
  a.agregar('fijo', 'acero', barra(mango, (s) => [lerp(13, 8.5, suave(Math.min(1, s * 2))) * redondeo(s, 0.93), 1.5], { perfil: CUADRADA, aristas: true }))
  for (const z of [-1, 1]) {
    // Marco: dos montantes que llevan la valva de arriba.
    a.agregar('fijo', 'acero', barra(camino([[-3, -24, z * 11], [-2, -14, z * 19], [0, 0, z * 21.5], [0, 7, z * 21.5]], 24), () => [2.6, 1.1], { perfil: CUADRADA, aristas: true, ref: [1, 0, 0] }))
    const eje = new CylinderGeometry(2.4, 2.4, 3.4, 20)
    eje.rotateX(Math.PI / 2)
    eje.translate(0, 5, z * 21.8)
    a.agregar('fijo', 'oscuro', eje)
    a.agregar('valva', 'acero', barra([[0, 5, z * 20], [5, 3.4, z * 19], [11, 1.6, z * 18]], () => [2.2, 0.9], { perfil: CUADRADA, aristas: true }))
  }
  // Palanca del pulgar, solidaria a la valva de arriba, y tornillo que la fija.
  a.agregar('valva', 'acero', barra(camino([[0, 5, 21], [-7, 1, 24], [-14, -8, 25], [-21, -17, 25]], 24), (s) => [lerp(2.2, 5.5, suave(Math.max(0, s - 0.6) / 0.4)) * redondeo(s, 0.9), 1.1], { perfil: circulo(16) }))
  a.agregar('fijo', 'acero', barra(camino([[-4, -30, 11], [-9, -28, 22], [-15, -20, 26], [-20, -2, 27]], 24), () => [1.3, 1.3]))
  const tuerca = new CylinderGeometry(4.2, 4.2, 3, 20)
  tuerca.translate(-19, -7, 27)
  a.agregar('fijo', 'oscuro', tuerca)

  a.ancla('valva-anterior', 'valva', largo * 0.5, 9.5, 0)
  a.ancla('valva-posterior', 'fijo', largo * 0.6, -4, 17.5)
  a.ancla('mango', 'fijo', -11, -62, 10)
  a.ancla('palanca', 'valva', -20, -16, 28)
  a.ancla('tornillo', 'fijo', -19, -3, 31)
  a.ancla('punta-trabajo', 'valva', largo - 5, 7, 0)
  a.ancla('apoyo-palma', 'fijo', -16, -70, -4)
  a.ancla('apoyo-pulgar', 'valva', -23, -14, 26)
  a.ancla('apoyo-indice', 'fijo', 0, -40, 0)
  a.ancla('apoyo-medio', 'fijo', -4, -56, 0)
  return terminar(a, 'especulo', {
    grupos: ['fijo', 'valva'],
    pose: (ap) => ({ fijo: QUIETO, valva: { pivote: [0, 5], angulo: 20 * GRADO * ap } }),
  })
}

/** Espéculo nasal: al apretar los mangos, las valvas se separan. */
export function especuloNasal(L: number): InstrumentoConstruido {
  const a = new Armado()
  const valva = 58
  const H = L - valva
  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    // Los mangos se doblan fuera del plano de las valvas, para no tapar la vista.
    const mango = camino([[0, sg * 2.6, 0], [-9, sg * 8, -6], [-26, sg * 15, -22], [-H * 0.7, sg * 17, -52], [-H, sg * 13, -72]], 50)
    a.agregar(lado, 'acero', barra(mango, (s) => [lerp(2.6, 4, Math.min(1, s * 2)) * redondeo(s, 0.95), lerp(2, 1.4, s)], { perfil: circulo(16) }))
    a.agregar(lado, 'acero', lamina((u, v) => {
      const w = v * 2 - 1
      const mitad = lerp(6.4, 3.6, u) * redondeo(u, 0.9)
      return [-1 + u * (valva + 1), sg * (0.5 + lerp(3.6, 1.7, u) * (1 - 0.75 * w * w)), w * mitad]
    }, 30, 14, 0.8))
    // Lámina de resorte entre los mangos.
    const resorte = camino([[-H * 0.86, sg * 14, -60], [-H * 0.6, sg * 8, -44], [-H * 0.38, sg * 0.6, -30]], 20)
    a.agregar(lado, 'filo', barra(resorte, () => [2, 0.35], { perfil: CUADRADA, aristas: true }))
    a.ancla(`mango-${lado}`, lado, mango[34][0], mango[34][1] + sg * 3, mango[34][2])
  }
  const perno = new CylinderGeometry(3.4, 3.4, 8, 24)
  perno.rotateX(Math.PI / 2)
  a.agregar('fijo', 'acero', perno)
  a.ancla('valvas', 'a', valva * 0.5, 4, 4)
  a.ancla('articulacion', 'fijo', 0, 0, 5)
  a.ancla('resorte', 'a', -H * 0.6, 8, -41)
  a.ancla('punta-trabajo', 'a', valva, 2.4, 2)
  a.ancla('apoyo-palma', 'a', -H * 0.72, 22, -52)
  a.ancla('apoyo-medio', 'b', -H * 0.42, -21, -30)
  a.ancla('apoyo-anular', 'b', -H * 0.66, -22, -48)
  a.ancla('apoyo-indice', 'b', 14, -6, 5)
  a.ancla('apoyo-pulgar', 'fijo', -4, 5, 5)
  return terminar(a, 'especulo', {
    acostado: true,
    grupos: ['fijo', 'a', 'b'],
    pose: (ap) => ({ fijo: QUIETO, a: { pivote: [0, 0], angulo: 8 * GRADO * ap }, b: { pivote: [0, 0], angulo: -8 * GRADO * ap } }),
  })
}

/** Espéculo ótico: cono hueco, ancho donde se sostiene y angosto en la punta. */
export function conoOtico(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const radio = tramos([[0, 9.5], [0.16, 9], [0.45, 4.6], [1, 2.6]])
  a.agregar('fijo', 'acero', lamina((u, v) => {
    const t = v * Math.PI * 2
    return [x0 + u * L, radio(u) * Math.cos(t), radio(u) * Math.sin(t)]
  }, 40, 48, 0.6))
  const borde = (x: number, r: number, tubo: number) => {
    const g = new TorusGeometry(r, tubo, 10, 48)
    g.rotateY(Math.PI / 2)
    g.translate(x, 0, 0)
    return g
  }
  a.agregar('fijo', 'acero', borde(x0, 9.5, 0.7), borde(L / 2, 2.6, 0.45))
  a.ancla('base', 'fijo', x0, 10.8, 0)
  a.ancla('cono', 'fijo', x0 + L * 0.42, 6, 0)
  a.ancla('punta-trabajo', 'fijo', L / 2, 3.8, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 3, 3, 10)
  a.ancla('apoyo-indice', 'fijo', x0 + 3, 3, -10)
  return terminar(a, 'cono')
}

// ─── Instrumentos de vástago ────────────────────────────────────────────────

export function tipoPistola(forma: 'kerrison' | 'blakesley' | 'cocodrilo', L: number): InstrumentoConstruido {
  return forma === 'kerrison' ? kerrison(L) : blakesley(L, forma === 'cocodrilo')
}

/** Pinza de Kerrison: la corredera avanza sobre el vástago y corta contra el pie. */
function kerrison(L: number): InstrumentoConstruido {
  const a = new Armado()
  const atras = 25
  const x1 = L - atras
  const recto = (d: number, h: number, y: number): V3[] => [[d, y, 0], [lerp(d, h, 0.5), y, 0], [h, y, 0]]
  // Vástago fijo, con el pie que sube en la punta.
  a.agregar('fijo', 'acero', barra(recto(-8, x1 - 1.2, 0), () => [2.2, 1.5], { perfil: CUADRADA, aristas: true }))
  a.agregar('fijo', 'filo', barra([[x1 - 2.4, -0.6, 0], [x1 - 0.6, 1.6, 0], [x1 + 0, 5.2, 0]], (s) => [2.2, lerp(1.1, 0.5, s)], { perfil: CUADRADA, aristas: true }))
  // Corredera: desliza sobre el vástago y termina en un borde cortante.
  a.agregar('corredera', 'acero', barra(recto(-4, x1 - 3.4, 3.5), () => [2.2, 1.6], { perfil: CUADRADA, aristas: true }))
  a.agregar('corredera', 'filo', caja(2.6, 3, 4.5, x1 - 2.3, 3.5, 0))
  a.agregar('corredera', 'oscuro', caja(0.2, 1.6, 3, x1 - 0.95, 3.5, 0))
  // Cuerpo y mango de atrás, fijos.
  a.agregar('fijo', 'acero', barra(camino([[8, 0, 0], [-6, -2, 0], [-13, -14, 0], [-18, -45, 0], [-23, -88, 0]], 50), (s) => [lerp(4.4, 5.6, s) * redondeo(s, 0.96), lerp(4.6, 3, s)], { perfil: circulo(20) }))
  // Mango de adelante: gira y empuja la corredera.
  a.agregar('gatillo', 'acero', barra(camino([[3, 4, 0], [6, -8, 0], [13, -30, 0], [17, -58, 0], [12, -88, 0]], 50), (s) => [lerp(2.8, 5.4, Math.min(1, s * 2)) * redondeo(s, 0.96), lerp(2.6, 2.8, s)], { perfil: circulo(20) }))
  const perno = new CylinderGeometry(2.6, 2.6, 11, 24)
  perno.rotateX(Math.PI / 2)
  perno.translate(6, -8, 0)
  a.agregar('fijo', 'oscuro', perno)
  a.agregar('fijo', 'filo', barra(camino([[-19, -74, 0], [-10, -56, 0], [-1, -48, 0]], 16), () => [2.4, 0.4], { perfil: CUADRADA, aristas: true }))
  a.agregar('gatillo', 'filo', barra(camino([[12, -74, 0], [6, -58, 0], [-1, -48, 0]], 16), () => [2.4, 0.4], { perfil: CUADRADA, aristas: true }))

  a.ancla('mango', 'fijo', -21, -66, 5.6)
  a.ancla('gatillo', 'gatillo', 16, -50, 5.6)
  a.ancla('vastago', 'fijo', x1 * 0.5, -2.2, 2)
  a.ancla('corredera', 'corredera', x1 * 0.6, 5.8, 0)
  a.ancla('pie', 'fijo', x1 + 0.6, 1.4, 2)
  a.ancla('punta-trabajo', 'fijo', x1 - 2, 6.6, 0)
  a.ancla('apoyo-palma', 'fijo', -25, -50, 0)
  a.ancla('apoyo-pulgar', 'fijo', -11, -8, 6)
  a.ancla('apoyo-indice', 'gatillo', 19, -30, 0)
  a.ancla('apoyo-medio', 'gatillo', 22, -46, 0)
  a.ancla('apoyo-anular', 'gatillo', 22, -62, 0)
  a.ancla('apoyo-menique', 'gatillo', 19, -77, 0)
  return terminar(a, 'pistola', {
    grupos: ['fijo', 'corredera', 'gatillo'],
    pose: (ap) => ({
      fijo: QUIETO,
      corredera: { ...QUIETO, desplazamiento: [-5 * ap, 0, 0] },
      gatillo: { pivote: [6, -8], angulo: 0.4 * ap },
    }),
  })
}

/** Pinza de Blakesley: vástago fino, dos bocados en cuchara y anillas en ángulo. La de cocodrilo es más fina, con mandíbulas cortas y dentadas. */
function blakesley(L: number, cocodrilo: boolean): InstrumentoConstruido {
  const a = new Armado()
  const atras = 52
  const x1 = L - atras
  const J = cocodrilo ? 8 : 13
  const xB = x1 - J // donde gira el bocado de arriba
  if (cocodrilo) a.agregar('fijo', 'acero', barra([[-3, 0.6, 0], [xB / 2, 0.6, 0], [xB + 0.6, 0.6, 0]], (s) => [lerp(1.3, 0.95, s), lerp(1, 0.6, s)]), tallo([[-3, 2.3, 0], [xB / 2, 2, 0], [xB - 1, 1.7, 0]], 0.9, 0.55))
  else a.agregar('fijo', 'acero', barra([[-3, 0, 0], [xB / 2, 0, 0], [xB, 0, 0]], () => [1.7, 1.2]), tallo([[-3, 2.4, 0], [xB / 2, 2.4, 0], [xB - 2, 2.2, 0]], 1.4, 1.2))
  // Bocados: dos cucharas alargadas con ventana.
  for (const [grupo, sg] of [['fijo', -1], ['bocado', 1]] as const) {
    if (cocodrilo) {
      // Mandíbula angosta con dientes tallados, como la boca de un cocodrilo.
      const n = 24
      const cortes: Corte[] = Array.from({ length: n + 1 }, (_, i) => ({ p: [xB + (i / n) * J, 1.2, 0], lado: [0, 0, 1], lomo: [0, sg, 0], semi: lerp(1, 0.7, i / n) * redondeo(i / n, 0.85), alto: lerp(1.15, 0.65, i / n) * redondeo(i / n, 0.9) }))
      a.agregar(grupo, 'acero', cuerpoLabrado(cortes, (_, i) => (i > 3 && i < n && (i + (sg > 0 ? 1 : 0)) % 2 ? 0.28 : 0), 1))
      continue
    }
    a.agregar(grupo, 'filo', lamina((u, v) => {
      const w = v * 2 - 1
      const mitad = lerp(1.4, 2.5, suave(Math.min(1, u * 1.6))) * redondeo(u, 0.6)
      const alto = (lerp(1, 2.2, Math.min(1, u * 1.6)) * redondeo(u, 0.65)) * (1 - w * w)
      return [xB + u * 13, 1.1 + sg * (0.15 + alto), w * mitad]
    }, 26, 16, 0.5))
  }
  // Rama de los dedos, fija, y rama del pulgar, que se mueve.
  a.agregar('fijo', 'acero', barra(camino([[4, 1, 0], [0, -8, 0], [-3, -28, 0], [-4, -50, 0]], 30), (s) => [lerp(3.6, 2.2, s), lerp(3.4, 2, s)]))
  a.agregar('fijo', 'acero', anillo(10, 1.9, -5, -61.5, 0, 1))
  a.agregar('pulgar', 'acero', barra(camino([[-1, 3, 0], [-5, -5, 0], [-18, -18, 0], [-32, -31, 0]], 30), (s) => [lerp(3, 2.1, s), lerp(3, 2, s)]))
  a.agregar('pulgar', 'acero', anillo(10, 1.9, -40, -39.6, 0, 1))
  const perno = new CylinderGeometry(2.4, 2.4, 8.6, 24)
  perno.rotateX(Math.PI / 2)
  perno.translate(-1, -3, 0)
  a.agregar('fijo', 'oscuro', perno)

  a.ancla('anilla-pulgar', 'pulgar', -46, -31, 2.4)
  a.ancla('anilla-dedos', 'fijo', -5, -72.6, 2.4)
  a.ancla('vastago', 'fijo', xB * 0.5, 4.2, 0)
  a.ancla('articulacion', 'fijo', -1, -3, 5)
  a.ancla('bocados', 'bocado', xB + 8, 4, 0)
  a.ancla('punta-trabajo', 'fijo', x1 + 0.3, -0.4, 0)
  a.ancla('apoyo-pulgar', 'pulgar', -40, -39.6, 0)
  a.ancla('apoyo-medio', 'fijo', -5, -61.5, 0)
  a.ancla('apoyo-indice', 'fijo', 2.6, -34, 0)
  return terminar(a, 'pistola', {
    grupos: ['fijo', 'bocado', 'pulgar'],
    pose: (ap) => ({
      fijo: QUIETO,
      bocado: { pivote: [xB, 1.4], angulo: 32 * GRADO * ap },
      pulgar: { pivote: [-1, -3], angulo: -11 * GRADO * ap },
    }),
  })
}

// ─── Fórceps obstétrico ─────────────────────────────────────────────────────

/** Fórceps de Simpson: ramas cruzadas, tallos paralelos y separados, cucharas fenestradas. */
export function forcepsObstetrico(L: number): InstrumentoConstruido {
  const a = new Armado()
  const H = L * 0.35 // mangos
  const T = L * 0.16 // tallos
  const C = L - H - T // cucharas
  // Curva cefálica (en el plano en que se abre) y curva pélvica (hacia arriba).
  const cefalica = tramos([[0, 11], [0.18, 17], [0.55, 40], [0.8, 32], [1, 9]])
  const pelvica = (u: number) => 52 * u ** 2.1
  const mitad = (u: number) => 23 * Math.sqrt(Math.max(0, 1 - Math.abs((u - 0.58) / (u < 0.58 ? 0.6 : 0.43)) ** 2.3))

  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    // Mango: del lado de la mano; la cuchara cruza al otro lado.
    const mango = camino([[-H, sg * 13, 0], [-H * 0.75, sg * 12, 0], [-H * 0.4, sg * 10.5, 0], [-14, sg * 8, 0], [0, 0, 0]], 50)
    a.agregar(lado, 'acero', barra(mango, (s) => [lerp(9, 6, s) * Math.max(0.55, redondeo(1 - s, 0.95)), lerp(6.4, 4.5, s) * Math.max(0.55, redondeo(1 - s, 0.95))], { perfil: circulo(20) }))
    for (let i = 5; i < 32; i += 3) a.agregar(lado, 'oscuro', caja(1, 0.7, 11, mango[i][0], mango[i][1] + sg * (lerp(6.4, 4.5, i / 50) - 0.2), 0))
    // Aletas para los dedos, junto a la articulación.
    a.agregar(lado, 'acero', barra(camino([[-19, sg * 9, 0], [-19, sg * 19, 0], [-21, sg * 27, 0]], 14), (s) => [5.5 * redondeo(s, 0.7), 2.6], { perfil: circulo(16) }))
    // Tallo.
    a.agregar(lado, 'acero', barra(camino([[0, 0, 0], [9, -sg * 8, 0], [22, -sg * 11, 0], [T, -sg * 11, 0], [T + 6, -sg * 11, 0]], 30), () => [4.6, 3], { perfil: circulo(16) }))
    // Cuchara: un aro que sigue las dos curvas y deja la ventana en el medio.
    const punto = (u: number, w: number): V3 => {
      const d = 1e-3
      const pend = Math.atan2(pelvica(u + d) - pelvica(Math.max(0, u - d)), 2 * d * C)
      return [T + 3 + u * (C - 6) - Math.sin(pend) * w * mitad(u), -sg * cefalica(u), pelvica(u) + Math.cos(pend) * w * mitad(u)]
    }
    const aro: V3[] = []
    for (let i = 0; i <= 40; i++) aro.push(punto(i / 40 * 0.995, 1))
    for (let i = 40; i >= 0; i--) aro.push(punto(i / 40 * 0.995, -1))
    a.agregar(lado, 'acero', barra(camino(aro, 160), () => [4.4, 1.7], { perfil: circulo(14), ref: [0, 0, 1] }))
    if (lado === 'b') {
      const [x, y, z] = punto(0.55, 1)
      a.ancla('cuchara', 'b', x, y + 3, z + 2)
      const [px, py, pz] = punto(0.55, 0)
      a.ancla('ventana', 'b', px, py, pz)
      const [qx, qy, qz] = punto(1, 0)
      a.ancla('punta-trabajo', 'b', qx, qy, qz + 3)
    }
  }
  // Articulación inglesa: un encaje en cada rama.
  a.agregar('fijo', 'acero', caja(20, 14, 9, 0, 0, 0))
  a.agregar('fijo', 'oscuro', caja(1.2, 14.4, 9.4, -7, 0, 0, 0.35), caja(1.2, 14.4, 9.4, 7, 0, 0, 0.35))

  a.ancla('mangos', 'a', -H * 0.65, 13, 8)
  a.ancla('aletas', 'a', -20, 25, 5)
  a.ancla('articulacion', 'fijo', 0, 0, 6)
  a.ancla('tallos', 'b', T * 0.65, 11, 4)
  a.ancla('apoyo-palma', 'fijo', -H * 0.72, 0, 11)
  a.ancla('apoyo-indice', 'a', -13, 22, 3)
  a.ancla('apoyo-medio', 'b', -13, -22, 3)
  a.ancla('apoyo-pulgar', 'fijo', -H * 0.42, 0, -11)
  return terminar(a, 'obstetrico', {
    acostado: true,
    grupos: ['fijo', 'a', 'b'],
    pose: (ap) => ({ fijo: QUIETO, a: { pivote: [0, 0], angulo: -9 * GRADO * ap }, b: { pivote: [0, 0], angulo: 9 * GRADO * ap } }),
  })
}

// ─── Separadores de marco ───────────────────────────────────────────────────

/** Separadores que se sostienen solos sobre una barra: abdominal (Balfour) y costal (Finochietto). */
export function separadorDeMarco(forma: 'balfour' | 'finochietto', L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  const costal = forma === 'finochietto'
  const xF = x0 + 9 // brazo fijo
  const xM = xF + (costal ? 17 : 34) // brazo móvil, cerrado
  const recorrido = x1 - 14 - xM

  if (costal) {
    // Barra dentada.
    a.agregar('fijo', 'acero', barra([[x0, 0, 0], [0, 0, 0], [x1, 0, 0]], () => [3, 5], { perfil: CUADRADA, aristas: true }))
    for (let x = xM + 8; x < x1 - 3; x += 4) a.agregar('fijo', 'oscuro', caja(1.8, 1.6, 6.2, x, 5.2, 0))
    for (const [g, x, sg] of [['fijo', xF, -1], ['movil', xM, 1]] as const) {
      a.agregar(g, 'acero', caja(15, 15, 11, x, 0, 0))
      a.agregar(g, 'acero', barra(camino([[x, -4, 0], [x + sg * 1, -40, 0], [x - sg * 2, -80, 0], [x - sg * 5, -112, 0]], 40), (s) => [3, lerp(6.5, 5, s)], { perfil: CUADRADA, aristas: true }))
      // Valva: baja entre las costillas y termina en un labio que las abraza.
      a.agregar(g, 'acero', lamina((u, v) => {
        const t = suave(Math.max(0, u - 0.72) / 0.28)
        return [x - sg * 5 + sg * (2.5 + 9 * t), lerp(-139, -77, v), 3 - 42 * u * (1 - 0.06 * t)]
      }, 24, 12, 2.2))
    }
    // Manivela: gira mientras el brazo avanza.
    const eje = new CylinderGeometry(3.4, 3.4, 17, 24)
    eje.rotateX(Math.PI / 2)
    eje.translate(xM, 2, 6)
    a.agregar('manivela', 'oscuro', eje)
    a.agregar('manivela', 'acero', barra([[xM - 3, 2, 14], [xM + 12, 2, 14], [xM + 26, 2, 14]], (s) => [2.2, 3.4 * redondeo(s, 0.85)], { perfil: circulo(14) }))
    a.agregar('manivela', 'acero', colocar(new SphereGeometry(4.2, 24, 16), xM + 27, 2).translate(0, 0, 14))
    a.ancla('barra', 'fijo', x1 - 24, 2, 5)
    a.ancla('brazo-fijo', 'fijo', xF - 1, -48, 5)
    a.ancla('brazo-movil', 'movil', xM + 1, -48, 5)
    a.ancla('manivela', 'manivela', xM + 14, 2, 18)
    a.ancla('valvas', 'movil', xM, -108, -18)
    a.ancla('apoyo-pulgar', 'manivela', xM + 27, 7, 15)
    a.ancla('apoyo-indice', 'manivela', xM + 27, -3, 15)
    a.ancla('apoyo-palma', 'fijo', x0 + 4, 10, 3)
  } else {
    // Dos barras paralelas por las que corre el brazo móvil.
    for (const y of [0, 15]) a.agregar('fijo', 'acero', cilindroX(2.8, 2.8, x0 + 4, x1, 24).translate(0, y, 0))
    a.agregar('fijo', 'acero', caja(5, 24, 8, x1 - 2, 7.5, 0))
    for (const [g, x, sg] of [['fijo', xF, -1], ['movil', xM, 1]] as const) {
      a.agregar(g, 'acero', caja(12, 27, 10, x, 7.5, 0))
      // Valva lateral calada: un alambre grueso que baja y se dobla hacia afuera.
      const yA = -38
      const yB = -108
      const asa: V3[] = [[x, -4, 0], [x, -20, 0], [x, yA, 0], [x, yA, -26], [x + sg * 3, yA, -48], [x + sg * 12, yA - 8, -56], [x + sg * 14, (yA + yB) / 2, -57], [x + sg * 12, yB + 8, -56], [x + sg * 3, yB, -48], [x, yB, -26], [x, yB, -3], [x, yB + 6, 0], [x, yA - 4, 0], [x, yA + 4, 0]]
      a.agregar(g, 'acero', barra(camino(asa, 150), () => [2.6, 2.6]))
    }
    // Valva central (suprapúbica), maciza, que corre sobre las barras.
    const xC = lerp(xF, xM, 0.5)
    a.agregar('central', 'acero', barra([[xC, 26, 5], [xC, 8, 5], [xC, -14, 5]], () => [1.6, 5], { perfil: CUADRADA, aristas: true }))
    a.agregar('central', 'acero', lamina((u, v) => {
      const w = v * 2 - 1
      const t = u * 1.5
      return [xC + w * lerp(6, 22.5, suave(Math.min(1, u * 3))), -13 - 9 * Math.sin(Math.min(Math.PI / 2, t * 2.2)) + 13 * suave(Math.max(0, u - 0.7) / 0.3) + 2.5 * w * w, 5 - 76 * suave(u) * 1]
    }, 40, 16, 2))
    const mariposa = new CylinderGeometry(4.5, 4.5, 6, 6)
    mariposa.rotateX(Math.PI / 2)
    mariposa.translate(xC, 12, 10)
    a.agregar('central', 'oscuro', mariposa)
    a.ancla('barra', 'fijo', x1 - 30, 15, 4)
    a.ancla('valva-lateral', 'movil', xM + 6, -73, -50)
    a.ancla('brazo-movil', 'movil', xM, 7, 7)
    a.ancla('valva-central', 'central', xC, -20, -40)
    a.ancla('tuerca', 'central', xC, 12, 15)
    a.ancla('apoyo-pulgar', 'movil', xM + 8, 7, 7)
    a.ancla('apoyo-indice', 'movil', xM + 2, 24, 3)
    a.ancla('apoyo-palma', 'fijo', x0 + 2, 20, 4)
  }
  return terminar(a, 'marco', {
    acostado: true,
    grupos: costal ? ['fijo', 'movil', 'manivela'] : ['fijo', 'movil', 'central'],
    pose: (ap): Record<string, Pose> => {
      const d = recorrido * ap
      const r: Record<string, Pose> = { fijo: QUIETO, movil: { ...QUIETO, desplazamiento: [d, 0, 0] } }
      if (costal) r.manivela = { pivote: [xM, 2], angulo: -Math.PI * 6 * ap, desplazamiento: [d, 0, 0] }
      else r.central = { ...QUIETO, desplazamiento: [d / 2, 0, 0] }
      return r
    },
  })
}

// ─── Piezas de resorte ──────────────────────────────────────────────────────

/** Blefaróstato de alambre: dos asas unidas por un resorte, que toman los párpados. */
export function blefarostato(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    // Un solo alambre: resorte, brazo y asa que baja y abraza el borde del párpado.
    const xa = x1 - 15
    const alambre = camino([
      [x0, 0, 0], [x0 + 1.5, sg * 4, 0], [x0 + 6, sg * 6.4, 0], [x0 + 14, sg * 6, 0], [xa - 3, sg * 5.6, 0],
      [xa, sg * 6.4, -0.6], [xa + 0.4, sg * 8.6, -2.4], [xa + 0.4, sg * 10.8, -1.6],
      [xa + 4, sg * 11.6, -0.8], [xa + 11, sg * 11.6, -0.8],
      [x1 - 0.4, sg * 10.8, -1.6], [x1 - 0.4, sg * 8.6, -2.4], [x1 - 0.8, sg * 6, -0.6], [x1 - 3, sg * 5.2, 0], [x1 - 5.4, sg * 5.6, 0],
    ], 130)
    a.agregar(lado, 'acero', barra(alambre, () => [0.5, 0.5], { perfil: circulo(12) }))
  }
  a.ancla('resorte', 'a', x0 + 2, 5, 1)
  a.ancla('brazos', 'a', x0 + 14, 7, 0.6)
  a.ancla('asas', 'a', x1 - 7, 12.6, 0)
  a.ancla('punta-trabajo', 'b', x1 - 7, -11.6, 0)
  a.ancla('apoyo-pulgar', 'a', x0 + 9, 9, 0)
  a.ancla('apoyo-indice', 'b', x0 + 9, -9, 0)
  return terminar(a, 'muelle', {
    acostado: true,
    grupos: ['a', 'b'],
    pose: (ap) => ({ a: { pivote: [x0, 0], angulo: lerp(-5, 6, ap) * GRADO }, b: { pivote: [x0, 0], angulo: -lerp(-5, 6, ap) * GRADO } }),
  })
}

/** Clamp bulldog: al apretar las aletas, las mandíbulas se abren; el resorte las cierra. */
export function bulldog(L: number): InstrumentoConstruido {
  const a = new Armado()
  const J = L * 0.5
  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    const eje = camino([[-(L - J), sg * 7.4, 0], [-(L - J) * 0.6, sg * 6.2, 0], [-3, sg * 2.6, 0], [2, sg * 1.7, 0], [J * 0.4, sg * 1.2, 0], [J, sg * 0.75, 0]], 60)
    const ancho = tramos([[0, 3], [0.22, 3.2], [0.45, 2.4], [0.7, 1.5], [1, 1.1]])
    a.agregar(lado, 'acero', barra(eje, (s) => [ancho(s) * redondeo(s, 0.96) * redondeo(1 - s, 0.93), 0.62], { perfil: CUADRADA, aristas: true }))
    // Estrías finas de la cara que toca el vaso.
    for (let x = J * 0.35; x < J * 0.97; x += 0.9) a.agregar(lado, 'oscuro', caja(0.3, 0.16, 2, x, sg * (lerp(1.2, 0.75, (x / J - 0.4) / 0.6) - 0.62), 0))
    for (const k of [0.12, 0.2, 0.28]) {
      const p = eje[Math.round(k * 60)]
      a.agregar(lado, 'oscuro', caja(0.5, 0.3, 4, p[0], p[1] + sg * 0.66, 0))
    }
  }
  for (const z of [-1.4, 0, 1.4]) {
    const g = new TorusGeometry(2, 0.5, 10, 32)
    g.translate(0, 0, z)
    a.agregar('fijo', 'oscuro', g)
  }
  a.ancla('aletas', 'a', -(L - J) * 0.75, 8, 0)
  a.ancla('resorte', 'fijo', 0, 3.2, 1.4)
  a.ancla('mandibulas', 'a', J * 0.6, 2.2, 0)
  a.ancla('punta-trabajo', 'a', J, 1.6, 0)
  a.ancla('apoyo-pulgar', 'a', -(L - J) * 0.8, 10, 0)
  a.ancla('apoyo-indice', 'b', -(L - J) * 0.8, -10, 0)
  const r = terminar(a, 'muelle', {
    grupos: ['fijo', 'a', 'b'],
    pose: (ap) => ({ fijo: QUIETO, a: { pivote: [0, 0], angulo: 12 * GRADO * ap }, b: { pivote: [0, 0], angulo: -12 * GRADO * ap } }),
  })
  return { ...r, elevacion: r.elevacion + 3 }
}

/** Separador de O'Sullivan-O'Connor: aro ovalado con dos valvas laterales fijas y dos que se cambian. */
export function marcoOvalado(L: number): InstrumentoConstruido {
  const a = new Armado()
  const [rx, ry] = [L / 2 - 4, L * 0.38]
  const aro: V3[] = Array.from({ length: 121 }, (_, i) => { const t = (i / 120) * Math.PI * 2; return [rx * Math.cos(t), ry * Math.sin(t), 0] })
  a.agregar('fijo', 'acero', barra(aro, () => [2.6, 5], { perfil: CUADRADA, aristas: true }))
  // Valva: baja desde el aro y abre hacia afuera para sostener la pared.
  const valva = (t: number, ancho: number, hondo: number) => lamina((u, v) => {
    const w = v * 2 - 1
    const [c, s] = [Math.cos(t), Math.sin(t)]
    const r = Math.hypot(rx * c, ry * s) - 3
    const fuera = 12 * Math.max(0, (u - 0.55) / 0.45) ** 1.6 + (1 - 4 * (0.5 - Math.abs(w * 0.5)) * (0.5 + Math.abs(w * 0.5))) * -3
    const lado = w * ancho * lerp(0.7, 1, suave(Math.min(1, u * 2))) * redondeo(u, 0.85)
    return [(r + fuera) * c - lado * s, (r + fuera) * s + lado * c, 3 - u * hondo]
  }, 34, 20, 1.8)
  a.agregar('fijo', 'acero', valva(0, 26, 52), valva(Math.PI, 26, 52), valva(Math.PI / 2, 21, 62), valva(-Math.PI / 2, 21, 62))
  // Las que se cambian entran en el aro con un gancho y se fijan con una tuerca.
  for (const sg of [1, -1]) {
    a.agregar('fijo', 'acero', caja(16, 13, 3, 0, sg * (ry - 1), 4.2))
    const tuerca = new CylinderGeometry(4.6, 4.6, 6, 6)
    tuerca.rotateX(Math.PI / 2)
    tuerca.translate(0, sg * ry, 8)
    a.agregar('fijo', 'oscuro', tuerca)
  }
  a.ancla('barra', 'fijo', rx * 0.72, ry * 0.7, 4)
  a.ancla('valva-lateral', 'fijo', rx, 0, -26)
  a.ancla('valva-central', 'fijo', 6, ry - 4, -26)
  a.ancla('tuerca', 'fijo', 0, -ry, 12)
  a.ancla('apoyo-pulgar', 'fijo', -rx * 0.72, ry * 0.7, 5)
  a.ancla('apoyo-indice', 'fijo', -rx * 0.86, ry * 0.52, 5)
  a.ancla('apoyo-palma', 'fijo', -rx, 0, 6)
  return terminar(a, 'marco', { acostado: true })
}

// ─── Hueso ──────────────────────────────────────────────────────────────────

/** Martillo óseo: cabeza cilíndrica maciza de dos caras. */
export function martillo(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const xc = L / 2 - 20
  const eje: V3[] = Array.from({ length: 41 }, (_, i) => [lerp(x0, xc - 12, i / 40), 0, 0])
  const forma = tramos([[0, 9], [0.12, 9.6], [0.5, 8.4], [0.75, 6.6], [1, 7]])
  a.agregar('fijo', 'acero', barra(eje, (s) => [forma(s) * redondeo(1 - s, 0.97), forma(s) * redondeo(1 - s, 0.97)], { perfil: circulo(4).map(([x, y]) => [(x - y) * 0.8, (x + y) * 0.8]), aristas: true }))
  for (let x = x0 + 12; x < x0 + L * 0.5; x += 4) for (const z of [-1, 1]) a.agregar('fijo', 'oscuro', caja(1.2, 11, 0.4, x, 0, z * (forma((x - x0) / (xc - 12 - x0)) * 0.8)))
  const cabeza = new CylinderGeometry(20, 20, 40, 56)
  cabeza.rotateX(Math.PI / 2)
  cabeza.translate(xc, 0, 0)
  a.agregar('fijo', 'acero', cabeza)
  for (const z of [-1, 1]) {
    const cara = new CylinderGeometry(20, 20, 0.6, 56)
    cara.rotateX(Math.PI / 2)
    cara.translate(xc, 0, z * 20.2)
    a.agregar('fijo', 'filo', cara)
  }
  a.ancla('mango', 'fijo', x0 + L * 0.35, 8.6, 0)
  a.ancla('cabeza', 'fijo', xc, 21, 0)
  a.ancla('caras', 'fijo', xc, 4, 21)
  a.ancla('apoyo-palma', 'fijo', x0 + L * 0.2, 10, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + L * 0.34, 3, 10)
  a.ancla('apoyo-indice', 'fijo', x0 + L * 0.36, -3, -10)
  return terminar(a, 'martillo')
}

/** Sierra de Gigli: alambre trenzado con un mango en T en cada extremo. */
export function sierraDeAlambre(ancho: number): InstrumentoConstruido {
  const a = new Armado()
  const x = ancho / 2 - 26
  // El alambre descansa sobre la mesa formando una U.
  const curva: V3[] = Array.from({ length: 41 }, (_, i) => {
    const t = (i / 40) * Math.PI
    return [-(x - 4) * Math.cos(t), 0, 26 + 128 * Math.sin(t) ** 0.8]
  })
  const eje = camino(curva, 700)
  for (const k of [0, 1]) a.agregar('fijo', 'filo', barra(eje, () => [0.95, 0.5], { perfil: circulo(6), torsion: (s) => s * 420 + (k * Math.PI) / 2 }))
  for (const sg of [-1, 1]) {
    const xa = sg * (x - 4)
    const argolla = new TorusGeometry(3, 0.8, 10, 28)
    argolla.rotateX(Math.PI / 2)
    argolla.translate(xa, 0, 23.5)
    a.agregar('fijo', 'acero', argolla)
    // Mango en T con su gancho.
    // Se arma a lo largo de X y se gira: `barra` no admite un eje paralelo a Z.
    const gancho = barra(camino([[-6, 0, 0], [8, 0, 0], [17, 0, 0], [21.5, 0.6, -2.6], [25, 1.4, -1], [24, 1.4, 2]], 40), () => [1.5, 1.5], { perfil: circulo(12) })
    gancho.rotateY(-Math.PI / 2)
    gancho.translate(xa, 0, 0)
    a.agregar('fijo', 'acero', gancho)
    const mango: V3[] = Array.from({ length: 31 }, (_, i) => [xa + lerp(-30, 30, i / 30), 0, -10])
    a.agregar('fijo', 'acero', barra(mango, (s) => [5.2 * redondeo(Math.abs(s - 0.5) * 2, 0.88), 5.2 * redondeo(Math.abs(s - 0.5) * 2, 0.88)], { perfil: circulo(20) }))
  }
  a.ancla('mangos', 'fijo', -(x - 4), 6, -10)
  a.ancla('gancho', 'fijo', x - 1, 2.6, 21)
  a.ancla('argolla', 'fijo', -(x - 4), 2, 27)
  a.ancla('punta-trabajo', 'fijo', 0, 1.6, 154)
  a.ancla('apoyo-palma', 'fijo', -(x - 4) - 20, 7, -10)
  a.ancla('apoyo-medio', 'fijo', -(x - 4) - 8, 0, -2)
  a.ancla('apoyo-anular', 'fijo', -(x - 4) + 9, 0, -2)
  return terminar(a, 'sierra')
}

/** Separador de Hohmann: palanca de hoja ancha que termina en un pico y se apoya en el hueso. */
export function hohmann(L: number, ancho: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  const eje = camino([[x0, 22, 0], [x0 + L * 0.3, 22, 0], [x0 + L * 0.55, 21, 0], [x0 + L * 0.7, 14, 0], [x1 - 26, 2, 0], [x1 - 10, 0, 0], [x1, 5, 0]], 100)
  const mitad = tramos([[0, 7], [0.1, 8], [0.45, 7], [0.62, ancho / 2], [0.86, ancho / 2], [0.94, 2.6], [1, 1]])
  a.agregar('fijo', 'acero', barra(eje, (s) => [mitad(s) * redondeo(1 - s, 0.97), lerp(2, 1.3, s)], { perfil: CUADRADA, aristas: true }))
  const p = (s: number) => eje[Math.round(s * 100)]
  const ojal = new CylinderGeometry(3.4, 3.4, 4.3, 28)
  ojal.translate(p(0.07)[0], p(0.07)[1], 0)
  a.agregar('fijo', 'oscuro', ojal)
  a.ancla('mango', 'fijo', p(0.25)[0], p(0.25)[1] + 3, 0)
  a.ancla('hoja', 'fijo', p(0.75)[0], p(0.75)[1] + 3, 0)
  a.ancla('punta-trabajo', 'fijo', x1 + 0.6, 6, 0)
  a.ancla('apoyo-palma', 'fijo', p(0.18)[0], p(0.18)[1] + 5, 0)
  a.ancla('apoyo-pulgar', 'fijo', p(0.38)[0], p(0.38)[1] + 5, 0)
  a.ancla('apoyo-indice', 'fijo', p(0.4)[0], p(0.4)[1] - 5, 0)
  return terminar(a, 'separador')
}
