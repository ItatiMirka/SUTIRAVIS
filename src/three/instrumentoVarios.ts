import { CylinderGeometry, ExtrudeGeometry, Path, Shape, Vector2, type BufferGeometry } from 'three'
import type { ModeloInstrumento } from '../content/schema'
import { cilindroX } from './instrumentoDental'
import { acabar, bola, cilindroY, cilindroZ, QUIETO, recta, torno, tubo } from './instrumentoEndoscopico'
import {
  Armado,
  barra,
  barrido,
  caja,
  camino,
  circulo,
  CUADRADA,
  cuerpoLabrado,
  lamina,
  lerp,
  redondeo,
  sierra,
  suave,
  tramos,
  type Corte,
  type InstrumentoConstruido,
  type V2,
  type V3,
} from './instrumentoPiezas'

// Piezas con forma propia de varias especialidades: portaagujas de Mathieu,
// berbiquí de Hudson, diapasón, Pinard, clamp umbilical, espéculo de Sims,
// amniotomo, aspiración manual endouterina y los elementos del dique de goma.
// En mm.

type Pieza = Extract<ModeloInstrumento, { tipo: 'pieza' }>

export function piezaSuelta(m: Pieza): InstrumentoConstruido {
  switch (m.forma) {
    case 'mathieu': return mathieu(m)
    case 'hudson': return hudson(m)
    case 'diapason': return diapason(m)
    case 'pinard': return pinard(m)
    case 'clamp-umbilical': return clampUmbilical(m)
    case 'sims': return sims(m)
    case 'amniotomo': return amniotomo(m)
    case 'ameu': return ameu(m)
    case 'grapa-dique': return grapaDique(m)
    case 'portagrapas': return portagrapas(m)
    case 'perforador-dique': return perforadorDique(m)
    case 'tofflemire': return tofflemire(m)
  }
}

const OVALADA: V2[] = circulo(24).map(([x, y]) => [Math.sign(x) * Math.abs(x) ** 0.75, Math.sign(y) * Math.abs(y) ** 0.75])

/** Placa recortada con huecos de verdad, en el plano XY. */
function placaXY(contorno: V2[], huecos: [number, number, number][], prof: number, canto: number): BufferGeometry {
  const forma = new Shape(contorno.map(([x, y]) => new Vector2(x, y)))
  for (const [x, y, r] of huecos) forma.holes.push(new Path().absarc(x, y, r + canto, 0, Math.PI * 2, true) as Path)
  const g = new ExtrudeGeometry(forma, { depth: prof - canto * 2, bevelEnabled: true, bevelSize: canto, bevelThickness: canto, bevelSegments: 2, curveSegments: 20 })
  g.translate(0, 0, -prof / 2 + canto)
  return g
}

// ─── Portaagujas de Mathieu ─────────────────────────────────────────────────

/** Sin anillas: se sostiene en la palma y la cremallera de atrás se traba y se suelta al apretar. */
function mathieu(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const J = m.largoMm * 0.13
  const xA = -(m.largoMm - J)
  const t = 2.6
  // Mangos: se separan en un arco amplio y vuelven a juntarse atrás, en la cremallera.
  const mango = (sg: number) => camino([[0, 0, 0], [-12, sg * 3.4, 0], [xA * 0.3, sg * 9.5, 0], [xA * 0.62, sg * 13.5, 0], [xA * 0.88, sg * 10.5, 0], [xA + 3, sg * 5.5, 0]], 90)
  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    const eje = mango(sg)
    const altura = (s: number) => sg * (t / 2) * (1 - suave(Math.min(1, s / 0.16)))
    a.agregar(lado, 'acero', barra(eje.map(([x, y], i): V3 => [x, y, altura(i / 90)]), (s) => [lerp(t / 2, 3.1, suave(Math.min(1, s * 4))), tramos([[0, 3.4], [0.2, 2.5], [0.8, 2.4], [1, 1.8]])(s)], { perfil: OVALADA }))
    a.agregar(lado, 'acero', barrido(28, (s) => [lerp(-8, 7, s), 0], (s) => 9 * redondeo(Math.abs(s - 0.5) * 2, 0.3), () => t, (sg * t) / 2))
    // Mandíbulas cortas y macizas, con el tallado cruzado que sujeta la aguja.
    const n = 44
    const cuts = Array.from({ length: n + 1 }, (_, i) => lerp(3 / J, 0.95, i / n))
    const dentados = cuts.length
    for (let i = 1; i <= 10; i++) cuts.push(lerp(0.95, 1, Math.sin((i / 10) * (Math.PI / 2))))
    const romo = (s: number) => (s < 0.9 ? 1 : Math.sqrt(Math.max(0.04, 1 - ((s - 0.9) / 0.1) ** 2)))
    const cortes: Corte[] = cuts.map((s) => ({ p: [s * J, 0, 0], lado: [0, 0, 1], lomo: [0, -sg, 0], semi: lerp(2.8, 2, s) * romo(s), alto: lerp(3.8, 2.3, s) * romo(s) }))
    a.agregar(lado, 'acero', cuerpoLabrado(cortes, (u, i) => (i < 4 || i >= dentados ? 0 : ((i % 2 ? 1 : 0) + sierra(u * 3)) * 0.17), 12))
    // Cremallera del extremo: un gancho dentado en cada mango.
    a.agregar(lado, 'acero', barra(camino([[xA + 5, sg * 6, 0], [xA + 1.4, sg * 3, sg * 1], [xA + 1.6, -sg * 2.4, sg * 1.3]], 24), (s) => [1.1, 2.4 * redondeo(s, 0.9)], { perfil: CUADRADA, aristas: true }))
    for (let i = 0; i < 3; i++) a.agregar(lado, 'oscuro', caja(4.2, 0.7, 0.4, xA + 1.6, -sg * (1.6 - i * 1.5), sg * 0.15))
    // Lámina de resorte: empuja los mangos hacia afuera.
    const res = camino([eje[70], [xA * 0.55, sg * 8.5, 0], [xA * 0.36, sg * 2.4, 0], [xA * 0.24, sg * 0.5, 0]], 40)
    a.agregar(lado, 'hoja', barra(res, () => [1.9, 0.35], { perfil: CUADRADA, aristas: true }))
  }
  a.agregar('fijo', 'acero', cilindroZ(2.3, t * 2 + 0.8, 0, 0))
  a.agregar('fijo', 'oscuro', caja(3.6, 0.5, 0.2, 0, 0, t + 0.4, 0.5))
  a.ancla('cremallera', 'a', xA, 0, 4)
  a.ancla('mangos', 'a', xA * 0.62, 13.5, 4)
  a.ancla('resorte', 'a', xA * 0.42, 5, 3)
  a.ancla('articulacion', 'fijo', 0, 0, t + 1)
  a.ancla('mandibulas', 'a', J * 0.55, -2, 3.4)
  a.ancla('punta', 'a', J, 0, 2.6)
  a.ancla('apoyo-palma', 'a', xA * 0.8, 15.5, 0)
  a.ancla('apoyo-pulgar', 'a', xA * 0.26, 11, 2)
  a.ancla('apoyo-indice', 'b', xA * 0.24, -11, 0)
  a.ancla('apoyo-medio', 'b', xA * 0.44, -15, 0)
  a.ancla('apoyo-anular', 'b', xA * 0.62, -16.5, 0)
  a.ancla('apoyo-menique', 'b', xA * 0.8, -15, 0)
  const giro = 0.12
  return acabar(a, m, { acostado: true, grupos: ['fijo', 'a', 'b'], pose: (ap) => ({ fijo: QUIETO, a: { pivote: [0, 0], angulo: -giro * ap }, b: { pivote: [0, 0], angulo: giro * ap } }) })
}

// ─── Berbiquí de Hudson ─────────────────────────────────────────────────────

/** Berbiquí manual: apoyo para la palma, manivela y broca de punta para el cráneo. */
function hudson(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  const f = (s: number) => lerp(x0, x1, s)
  a.agregar('fijo', 'acero', torno(x0, x0 + 13, tramos([[0, 8], [0.25, 20], [0.6, 22], [1, 9]]), 40, 48), torno(x0 + 12, f(0.13), tramos([[0, 7], [0.5, 5], [1, 6.5]])))
  // Manivela en U: todo el cuerpo gira alrededor del eje de la broca.
  const h = 62
  const eje = camino([[f(0.12), 0, 0], [f(0.17), 0, 0], [f(0.2), 6, 0], [f(0.235), h * 0.6, 0], [f(0.26), h - 4, 0], [f(0.3), h, 0], [f(0.41), h, 0], [f(0.52), h, 0], [f(0.56), h - 4, 0], [f(0.585), h * 0.6, 0], [f(0.62), 6, 0], [f(0.65), 0, 0], [f(0.7), 0, 0]], 160)
  a.agregar('fijo', 'acero', barra(eje, () => [4, 4], { perfil: circulo(28) }))
  a.agregar('fijo', 'negro', torno(f(0.31), f(0.51), tramos([[0, 7], [0.1, 9], [0.5, 10], [0.9, 9], [1, 7]])).translate(0, h, 0))
  // Portabrocas, con anillo que se corre para soltar la broca.
  a.agregar('fijo', 'acero', torno(f(0.68), f(0.82), tramos([[0, 6], [0.15, 9], [0.8, 9], [1, 7]])))
  for (let i = 0; i < 26; i++) { const t = (i / 26) * Math.PI * 2; a.agregar('fijo', 'oscuro', caja(14, 0.5, 0.5, f(0.75), 9 * Math.cos(t), 9 * Math.sin(t))) }
  // Broca: vástago y pala triangular con dos filos y la punta central.
  a.agregar('fijo', 'acero', barra(recta(f(0.81), f(0.93), 20), (s) => [lerp(4.2, 3, s), lerp(4.2, 3, s)], { perfil: circulo(20) }))
  a.agregar('fijo', 'acero', placaXY([[f(0.915), -3], [f(0.945), -7.6], [f(0.958), -8], [x1 - 3, -1.4], [x1, 0], [x1 - 3, 1.4], [f(0.958), 8], [f(0.945), 7.6], [f(0.915), 3]], [], 3.4, 0.7))
  for (const sg of [1, -1]) a.agregar('fijo', 'filo', barra([[f(0.955), sg * 8.1, sg * 0.6], [(f(0.955) + x1) / 2, sg * 4.2, sg * 0.5], [x1 - 1, sg * 0.4, 0]], () => [0.9, 0.55], { perfil: CUADRADA, aristas: true }))
  a.ancla('apoyo', 'fijo', x0 + 5, 23, 0)
  a.ancla('manivela', 'fijo', f(0.41), h + 12, 0)
  a.ancla('brazo', 'fijo', f(0.6), h * 0.45, 5)
  a.ancla('portabrocas', 'fijo', f(0.75), 11, 0)
  a.ancla('broca', 'fijo', f(0.955), 10, 0)
  a.ancla('punta-trabajo', 'fijo', x1, 2, 0)
  a.ancla('apoyo-palma', 'fijo', x0 - 2, 0, 0)
  a.ancla('apoyo-pulgar', 'fijo', f(0.36), h + 4, 11)
  a.ancla('apoyo-indice', 'fijo', f(0.45), h, -12)
  a.ancla('apoyo-medio', 'fijo', f(0.38), h - 8, -9)
  return acabar(a, m, { acostado: true })
}

// ─── Exploración ────────────────────────────────────────────────────────────

/** Diapasón: horquilla de dos ramas, con el pie que se apoya en el hueso. */
function diapason(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  const xU = x0 + m.largoMm * 0.36 // fondo de la U
  const y = 8
  const eje: V3[] = recta(x1, xU + y, 30, y)
  for (let i = 1; i <= 24; i++) { const t = Math.PI / 2 + (i / 24) * Math.PI; eje.push([xU + y + y * Math.cos(t), y * Math.sin(t), 0]) }
  eje.push(...recta(xU + y, x1, 30, -y).slice(1))
  a.agregar('fijo', 'acero', barra(eje, () => [4.2, 2.6], { perfil: CUADRADA, aristas: true }))
  a.agregar('fijo', 'acero', torno(x0 + 5, xU + 1.6, tramos([[0, 2.4], [0.6, 2.8], [0.9, 3.4], [1, 4.4]])))
  a.agregar('fijo', 'acero', torno(x0, x0 + 6, tramos([[0, 6.6], [0.35, 7.4], [0.6, 7], [1, 2.4]]), 30, 40))
  // Número grabado: 512.
  const numero: V2[][] = [[[1.6, 1.8], [0, 1.8], [0, 0.4], [1.2, 0.2], [1.5, -0.8], [0.8, -1.7], [0, -1.4]], [[2.8, 1.1], [3.5, 1.8], [3.5, -1.7]], [[5, 1.2], [5.8, 1.8], [6.5, 1.1], [5, -1.7], [6.6, -1.7]]]
  for (const tr of numero) for (let i = 1; i < tr.length; i++) { const [p, q] = [tr[i - 1], tr[i]]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); a.agregar('fijo', 'negro', caja(l + 0.25, 0.32, 0.1, xU + 22 + (p[0] + q[0]) / 2, y + (p[1] + q[1]) / 2, 4.22, Math.atan2(q[1] - p[1], q[0] - p[0]))) }
  a.ancla('ramas', 'fijo', lerp(xU, x1, 0.65), y + 3, 4)
  a.ancla('numero', 'fijo', xU + 26, y, 6)
  a.ancla('punta-trabajo', 'fijo', x1, -y, 5)
  a.ancla('vastago', 'fijo', x0 + 34, 4, 3)
  a.ancla('pie', 'fijo', x0, 5, 6)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 30, 0, 5.4)
  a.ancla('apoyo-indice', 'fijo', x0 + 32, 0, -5)
  a.ancla('apoyo-medio', 'fijo', x0 + 20, -4, -4)
  return acabar(a, m, { acostado: true })
}

/** Estetoscopio de Pinard: trompeta hueca de aluminio. */
function pinard(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const x0 = -L / 2
  const radio = (u: number) => (u < 0.12 ? 7.6 + 19 * (1 - u / 0.12) ** 3 : 7.6 + 16.4 * Math.max(0, (u - 0.32) / 0.68) ** 2)
  a.agregar('fijo', 'acero', lamina((u, v) => { const t = v * Math.PI * 2 - Math.PI / 2; const r = radio(u); return [x0 + u * L, r * Math.sin(t), r * Math.cos(t)] }, 90, 56, 1.4))
  // Borde de la campana, redondeado, y disco plano para la oreja, con su agujero.
  a.agregar('fijo', 'acero', barra(Array.from({ length: 61 }, (_, i): V3 => { const t = (i / 60) * Math.PI * 2; return [x0 + L - 0.4, 24 * Math.sin(t), 24 * Math.cos(t)] }), () => [1.3, 1.3], { ref: [1, 0, 0], perfil: circulo(12) }))
  a.agregar('fijo', 'acero', lamina((u, v) => { const t = v * Math.PI * 2; const r = lerp(5, 27, u); return [x0 + 0.6 + 1.6 * (1 - u) ** 2, r * Math.sin(t), r * Math.cos(t)] }, 14, 56, 1.4))
  a.ancla('auricular', 'fijo', x0, 24, 10)
  a.ancla('tubo', 'fijo', x0 + L * 0.42, 9.6, 0)
  a.ancla('campana', 'fijo', x0 + L * 0.93, 24, 0)
  a.ancla('punta-trabajo', 'fijo', L / 2, 22, 8)
  a.ancla('apoyo-pulgar', 'fijo', L / 2 - 16, 16, 10)
  a.ancla('apoyo-indice', 'fijo', L / 2 - 16, 8, -17)
  return acabar(a, m)
}

// ─── Obstetricia ────────────────────────────────────────────────────────────

/** Clamp umbilical: dos brazos de plástico dentados que se traban al cerrar. */
function clampUmbilical(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  const xB = x0 + 6 // bisagra
  const paso = 1.5
  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    // Brazo con la cara interna en sierra: los dientes de uno entran en los del otro.
    const cara: V2[] = []
    for (let x = xB + 7; x < x1 - 10; x += paso) cara.push([x, sg * 0.35 + (sg > 0 ? 0 : -0.7)], [x + paso / 2, sg * 0.35 + (sg > 0 ? 0.7 : 0)])
    const fin: V2[] = lado === 'a'
      ? [[x1 - 9, 0.4], [x1 - 8.6, 3.2], [x1 - 1.6, 3.2], [x1 - 0.6, 5.4], [x1 - 3, 6.4], [x1 - 12, 5.4]]
      : [[x1 - 9, -0.4], [x1 - 3.4, -0.4], [x1 - 1.6, -1.6], [x1 - 1.6, -4], [x1 - 4, -5], [x1 - 12, -5]]
    a.agregar(lado, 'azul', placaXY([[xB, sg * 1], [xB + 6, sg * 1.1], ...cara, ...fin, [xB + 12, sg * 5.6], [xB + 2, sg * 4.6]], [], 6, 0.35))
    // Refuerzo a lo largo del lomo.
    a.agregar(lado, 'azul', barra([[xB + 8, sg * 5.2, 0], [0, sg * 5.4, 0], [x1 - 12, sg * 5, 0]], () => [1.2, 0.7]))
  }
  // Gancho del brazo de arriba: baja y traba la punta del de abajo.
  a.agregar('a', 'azul', placaXY([[x1 - 3, 6], [x1 - 0.6, 5.4], [x1 + 0.2, 2], [x1, -5.4], [x1 - 2.8, -6.6], [x1 - 3.6, -5.2], [x1 - 1.5, -4.4], [x1 - 1.3, 2], [x1 - 2.6, 3.8]], [], 6, 0.3))
  // Bisagra flexible: un aro abierto.
  a.agregar('fijo', 'azul', barra(Array.from({ length: 31 }, (_, i): V3 => { const t = 0.42 + (i / 30) * (Math.PI * 2 - 0.84); return [xB - 0.6 + 4.4 * Math.cos(t), 4 * Math.sin(t), 0] }), () => [3, 0.9], { perfil: CUADRADA, aristas: true }))
  a.ancla('bisagra', 'fijo', x0, 0, 4)
  a.ancla('mandibulas', 'a', 0, 3, 4)
  a.ancla('dientes', 'b', 6, -0.6, 4)
  a.ancla('traba', 'a', x1, 1, 4)
  a.ancla('apoyo-pulgar', 'a', x1 - 16, 8, 0)
  a.ancla('apoyo-indice', 'b', x1 - 16, -8, 0)
  return acabar(a, m, { acostado: true, grupos: ['fijo', 'a', 'b'], pose: (ap) => ({ fijo: QUIETO, a: { pivote: [xB, 0], angulo: 0.3 * ap }, b: { pivote: [xB, 0], angulo: -0.3 * ap } }) })
}

/** Espéculo de Sims: dos valvas acanaladas de distinto tamaño, unidas por un mango. */
function sims(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  const alto = 92
  a.agregar('fijo', 'acero', barra([...recta(x0 + 12, x1 - 12, 40, alto)], (s) => { const q = Math.abs(s - 0.5) * 2; return [lerp(8, 12, suave(q)), 1.7] }, { perfil: CUADRADA, aristas: true }))
  // Cada valva: una canaleta que baja desde el mango y termina redondeada.
  for (const [sg, x, largo, ancho] of [[-1, x0, 80, 14], [1, x1, 90, 17.5]] as const) {
    a.agregar('fijo', 'acero', lamina((u, v) => {
      const w = v * 2 - 1
      const codo = suave(Math.min(1, u / 0.18))
      const mitad = lerp(12, ancho, codo) * redondeo(u, 0.82)
      const fondo = 8.5 * codo * redondeo(u, 0.85) // profundidad de la canaleta
      const yy = alto - largo * Math.max(0, (u - 0.1) / 0.9) - 8 * suave(Math.min(1, u / 0.16))
      const xx = x - sg * 14 * (1 - Math.sin((Math.min(1, u / 0.16) * Math.PI) / 2)) - sg * 5 * u
      return [xx + sg * fondo * (w * w) * 0.9, yy, w * mitad]
    }, 60, 24, 1.8))
  }
  a.ancla('mango', 'fijo', 0, alto + 3, 0)
  a.ancla('valva-chica', 'fijo', x0 - 2, alto * 0.5, 0)
  a.ancla('valva-grande', 'fijo', x1 + 2, alto * 0.5, 0)
  a.ancla('canal', 'fijo', x1 + 4, alto * 0.75, 10)
  a.ancla('punta-trabajo', 'fijo', x1 - 4, alto - 98, 0)
  a.ancla('apoyo-palma', 'fijo', -8, alto + 5, 0)
  a.ancla('apoyo-pulgar', 'fijo', 24, alto - 2, 14)
  a.ancla('apoyo-indice', 'fijo', x0 + 14, alto - 16, 0)
  return acabar(a, m)
}

/** Amniotomo: varilla de plástico con un ganchito en la punta. */
function amniotomo(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  a.agregar('fijo', 'amarillo', barra(camino([[x0, 0, 0], [x0 + 60, 0, 0], [0, 0, 0], [x1 - 50, 0.5, 0], [x1 - 8, 5, 0]], 120), (s) => [tramos([[0, 5], [0.3, 4.6], [1, 3.4]])(s) * redondeo(1 - s, 0.97), tramos([[0, 2.1], [0.3, 2], [1, 1.5]])(s)], { perfil: OVALADA }))
  for (let x = x0 + 14; x < x0 + 60; x += 3) a.agregar('fijo', 'amarillo', caja(1.1, 4.7, 6.4, x, 0, 0))
  // Punta roma con el gancho recogido hacia atrás.
  const pts = camino([[x1 - 10, 4.7, 0], [x1 - 4, 5.8, 0], [x1 - 0.8, 7.6, 0], [x1 - 1.4, 10.4, 0], [x1 - 4.4, 11, 0], [x1 - 7.4, 9.6, 0]], 50)
  a.agregar('fijo', 'amarillo', barra(pts, (s) => [lerp(3.3, 0.35, suave(Math.max(0, (s - 0.35) / 0.65))), lerp(1.5, 0.18, s ** 1.5)], { perfil: OVALADA }))
  a.ancla('mango', 'fijo', x0 + 36, 4, 0)
  a.ancla('varilla', 'fijo', 0, 3.4, 0)
  a.ancla('gancho', 'fijo', x1, 9, 2)
  a.ancla('punta-trabajo', 'fijo', x1 - 7, 12, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 40, 5, 0)
  a.ancla('apoyo-indice', 'fijo', x0 + 46, -4.6, 0)
  a.ancla('apoyo-medio', 'fijo', x0 + 30, -4.6, 0)
  return acabar(a, m)
}

/** Aspiración manual endouterina: jeringa de 60 ml con válvula y cánula flexible. */
function ameu(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  const xC = x0 + 52 // borde de atrás del cilindro
  const xV = xC + 118 // comienzo de la válvula
  a.agregar('fijo', 'vidrio', tubo(15.5, xC, xV, 0, 1.2))
  a.agregar('fijo', 'silicona', torno(xC - 3, xC + 3, redondoT(20)), torno(xV - 5, xV + 3, redondoT(17)))
  for (let i = 0; i < 6; i++) a.agregar('fijo', 'negro', lamina((u, v) => { const t = lerp(-0.5, i % 2 ? 0.1 : 0.5, v); return [xC + 26 + i * 14 + u * 0.9, 16.3 * Math.cos(t), 16.3 * Math.sin(t)] }, 2, 14, 0.1))
  // Émbolo: el pistón negro llega hasta adelante; al jalarlo se hace el vacío.
  a.agregar('embolo', 'negro', torno(xV - 14, xV - 6, tramos([[0, 14.4], [0.3, 13.6], [0.6, 14.4], [1, 11]])))
  for (const giro of [0, Math.PI / 2]) { const g = caja(xV - x0 - 20, 15, 1.8, (xV + x0 - 10) / 2, 0, 0); g.rotateX(giro); a.agregar('embolo', 'silicona', g) }
  a.agregar('embolo', 'silicona', barra([[x0 + 3, 0, -20], [x0 + 3, 0, 0], [x0 + 3, 0, 20]], (s) => [3, 9 * redondeo(Math.abs(s - 0.5) * 2, 0.7)], { ref: [1, 0, 0] }))
  // Válvula con dos botones que la cierran.
  a.agregar('fijo', 'silicona', torno(xV + 2, xV + 34, tramos([[0, 16], [0.4, 15], [0.75, 9], [1, 6.5]])))
  for (const sg of [1, -1]) { const g = caja(12, 5, 8, xV + 14, 15.6, 0); if (sg < 0) g.rotateX(Math.PI); a.agregar('fijo', 'azul', g) }
  // Cánula: tubo flexible con dos ojos cerca de la punta roma.
  const r = 3.6
  a.agregar('fijo', 'amarillo', torno(xV + 32, xV + 44, tramos([[0, 6], [0.5, 6.4], [1, r]])))
  a.agregar('fijo', 'pvc', barra(camino([[xV + 42, 0, 0], [lerp(xV + 42, x1, 0.5), 0, 0], [x1 - 30, -1.5, 0], [x1, -5, 0]], 100), (s) => { const q = r * redondeo(s, 0.97); return [q, q] }, { perfil: circulo(26) }))
  for (const [x, y] of [[x1 - 9, 0.2], [x1 - 17, 1]]) { const g = bola(1, 0); g.scale(3.4, 0.7, 2); g.translate(x, y, 0); a.agregar('fijo', 'oscuro', g) }
  for (let i = 0; i < 6; i++) { const x = x1 - 40 - i * 10; a.agregar('fijo', 'negro', cilindroX(r + 0.08, r + 0.08, x, x + 1, 26).translate(0, i < 2 ? -0.7 : 0, 0)) }
  a.ancla('embolo', 'embolo', x0 + 16, 9, 0)
  a.ancla('cilindro', 'fijo', xC + 58, 17.5, 0)
  a.ancla('valvula', 'fijo', xV + 14, 20, 0)
  a.ancla('canula', 'fijo', xV + 74, 5, 0)
  a.ancla('ojos', 'fijo', x1 - 14, 3.4, 0)
  a.ancla('punta-trabajo', 'fijo', x1, -1, 0)
  a.ancla('apoyo-palma', 'fijo', xC + 40, -18, 0)
  a.ancla('apoyo-pulgar', 'fijo', xC + 70, 6, 17)
  a.ancla('apoyo-indice', 'fijo', xC + 80, 6, -17)
  a.ancla('apoyo-medio', 'fijo', xC + 62, 4, -17.6)
  return acabar(a, m, { grupos: ['fijo', 'embolo'], pose: (ap) => ({ fijo: QUIETO, embolo: { ...QUIETO, desplazamiento: [-78 * ap, 0, 0] } }) })
}
const redondoT = (r: number) => (s: number) => r * redondeo(Math.abs(s - 0.5) * 2, 0.6)

// ─── Dique de goma y matriz ─────────────────────────────────────────────────

/** Grapa de dique para molar: arco, dos aletas con agujero y cuatro puntas que tocan el diente. */
function grapaDique(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const k = m.largoMm / 28
  const y0 = 5 * k
  for (const sg of [1, -1]) {
    // Placa con el borde interno en arco: abraza el cuello del diente.
    const interno: V2[] = Array.from({ length: 21 }, (_, i) => { const t = lerp(-0.92, 0.92, i / 20); return [7.6 * Math.sin(t) + 2, 1.6 + 4.4 * Math.cos(t)] })
    const externo: V2[] = [[9.6, 4.2], [10.4, 6.6], [13.5, 7.4], [13.8, 9.6], [9, 11.4], [2, 12.4], [-5, 11.4], [-9, 9.6], [-8.6, 7.4], [-5.4, 6.6], [-5, 4.2]]
    const g = placaXY([...interno, ...externo].map(([x, z]): V2 => [x * k, -sg * z * k]), [[2 * k, -sg * 9.4 * k, 1.1 * k]], 1.1 * k, 0.22 * k)
    g.rotateX(-Math.PI / 2)
    g.translate(0, y0, 0)
    a.agregar('fijo', 'acero', g)
    // Puntas: bajan un poco y miran hacia el diente.
    for (const x of [-3.7, 7.7]) a.agregar('fijo', 'acero', barra([[x * k, y0, sg * 5 * k], [(x + (x > 2 ? -0.7 : 0.7)) * k, y0 - 0.7 * k, sg * 4 * k], [(x + (x > 2 ? -1.4 : 1.4)) * k, y0 - 1.9 * k, sg * 3.1 * k]], (s) => [lerp(1.3, 0.6, s) * k, lerp(0.5, 0.3, s) * k], { ref: [1, 0, 0], perfil: CUADRADA, aristas: true }))
  }
  // Arco elástico que une las dos mitades por detrás del diente.
  const arco = camino([[-3, 0, 8.6], [-8, 0.6, 8.8], [-11.6, 3.6, 7.6], [-13.4, 7.6, 4.4], [-13.9, 9, 0], [-13.4, 7.6, -4.4], [-11.6, 3.6, -7.6], [-8, 0.6, -8.8], [-3, 0, -8.6]].map(([x, y, z]): V3 => [x * k, y0 + y * k, z * k]), 90)
  a.agregar('fijo', 'acero', barra(arco, (s) => [lerp(2.4, 1.7, Math.sin(Math.PI * s)) * k, 0.55 * k], { ref: [0, 0, 1], perfil: CUADRADA, aristas: true }))
  a.ancla('arco', 'fijo', -13.9 * k, y0 + 10.4 * k, 0)
  a.ancla('orificio', 'fijo', 2 * k, y0 + 1.6 * k, -9.4 * k)
  a.ancla('aletas', 'fijo', 12.6 * k, y0 + 1.4 * k, 8.4 * k)
  a.ancla('mandibulas', 'fijo', 2 * k, y0 + 1.2 * k, 6.6 * k)
  a.ancla('punta-trabajo', 'fijo', 6.3 * k, y0 - 1.2 * k, 3.4 * k)
  a.ancla('apoyo-pulgar', 'fijo', -4 * k, y0 + 2 * k, 11 * k)
  a.ancla('apoyo-indice', 'fijo', -4 * k, y0 + 2 * k, -11 * k)
  // Al tensarla con el portagrapas, las dos mitades se separan.
  return acabar(a, m, { pose: (ap) => ({ fijo: { ...QUIETO, escala: [1, 1, 1 + 0.28 * ap] } }) })
}

/** Portagrapas: al apretar los mangos, los picos se separan y abren la grapa. */
function portagrapas(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x1 = m.largoMm * 0.32
  const x0 = x1 - m.largoMm
  for (const lado of ['a', 'b'] as const) {
    const sg = lado === 'a' ? 1 : -1
    // Las ramas no se cruzan: por eso los picos se abren al juntar los mangos.
    const eje = camino([[x0, sg * 13, 0], [x0 + 26, sg * 15, 0], [x0 * 0.5, sg * 12, 0], [-14, sg * 4.6, 0], [0, sg * 2.4, 0], [x1 * 0.45, sg * 4.4, 0], [x1 * 0.8, sg * 5, 1.5], [x1 - 1, sg * 5, 8], [x1, sg * 5, 17]], 140)
    a.agregar(lado, 'acero', barra(eje, (s) => [tramos([[0, 3.4], [0.3, 3.6], [0.6, 3], [0.8, 2.4], [1, 1.5]])(s) * redondeo(1 - s, 0.97), tramos([[0, 2], [0.5, 2.3], [0.66, 2.6], [0.85, 1.7], [1, 1.2]])(s)], { perfil: OVALADA }))
    a.agregar(lado, 'acero', cilindroZ(4.6, 2.6, 0, 0, sg * 1.4))
    // Espiga que entra en el agujero de la grapa, con un tope por encima.
    a.agregar(lado, 'acero', barra([[x1, sg * 5, 16.4], [x1 + 0.2, sg * 5.6, 18.4], [x1 + 0.3, sg * 7, 20]], (s) => [lerp(1.2, 0.6, s), lerp(1.2, 0.6, s)]))
    for (let i = 24; i < 62; i += 3) a.agregar(lado, 'oscuro', caja(0.7, 0.4, 5, eje[i][0], eje[i][1] + sg * 2.1, 0))
  }
  a.agregar('fijo', 'acero', cilindroZ(2.2, 6.6, 0, 0))
  // Corredera: al deslizarla, mantiene los picos abiertos.
  const xC = x0 * 0.5
  a.agregar('fijo', 'acero', barra(Array.from({ length: 61 }, (_, i): V3 => { const t = (i / 60) * Math.PI * 2; return [xC, 16.4 * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.4, 5 * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.6] }), () => [2.6, 0.8], { ref: [1, 0, 0], perfil: CUADRADA, aristas: true }))
  a.agregar('fijo', 'hoja', barra(camino([[x0 * 0.36, 7.8, 0], [x0 * 0.24, 1.6, 0], [x0 * 0.2, 0, 0], [x0 * 0.24, -1.6, 0], [x0 * 0.36, -7.8, 0]], 40), () => [1.6, 0.35], { perfil: CUADRADA, aristas: true }))
  a.ancla('mangos', 'a', x0 + 26, 18, 2)
  a.ancla('corredera', 'fijo', xC, 0, 7)
  a.ancla('articulacion', 'fijo', 0, 0, 4.6)
  a.ancla('picos', 'a', x1 - 2, 8, 8)
  a.ancla('punta-trabajo', 'a', x1 + 0.3, 7.4, 21.4)
  a.ancla('apoyo-palma', 'a', x0 + 14, 18, 0)
  a.ancla('apoyo-pulgar', 'a', x0 + 48, 17.6, 2)
  a.ancla('apoyo-indice', 'b', x0 + 60, -16, 0)
  a.ancla('apoyo-medio', 'b', x0 + 40, -18, 0)
  a.ancla('apoyo-anular', 'b', x0 + 20, -18, 0)
  return acabar(a, m, { acostado: true, grupos: ['fijo', 'a', 'b'], pose: (ap) => ({ fijo: QUIETO, a: { pivote: [0, 0], angulo: -0.075 * (1 - ap) + 0.02 }, b: { pivote: [0, 0], angulo: 0.075 * (1 - ap) - 0.02 } }) })
}

/** Perforador de dique: un punzón que entra en los agujeros de una rueda giratoria. */
function perforadorDique(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x1 = m.largoMm * 0.36
  const x0 = x1 - m.largoMm
  const ancho = tramos([[0, 4], [0.3, 4.6], [0.62, 5.4], [0.72, 5.6], [1, 4]])
  const xP = x1 - 12 // línea del punzón
  const arriba = camino([[x0, -20, 0], [x0 + 26, -22, 0], [x0 * 0.45, -15, 0], [-10, -3, 0], [4, 5, 0], [20, 15, 0], [x1 - 20, 18, 0], [x1 - 7, 16.5, 0]], 120)
  const abajo = camino([[x0, 20, 0], [x0 + 26, 22, 0], [x0 * 0.45, 15, 0], [-10, 3, 0], [4, -5, 0], [18, -10, 0], [x1 - 16, -10, 0]], 120)
  // La rama del punzón es la que baja por atrás: las dos se cruzan en el eje.
  a.agregar('punzon', 'acero', barra(arriba, (s) => [ancho(s) * redondeo(1 - s, 0.97), tramos([[0, 2.2], [0.6, 3], [1, 3.4]])(s)], { perfil: OVALADA }))
  a.agregar('fijo', 'acero', barra(abajo, (s) => [ancho(s) * redondeo(1 - s, 0.97), tramos([[0, 2.2], [0.6, 3], [1, 2.4]])(s)], { perfil: OVALADA }))
  a.agregar('fijo', 'acero', cilindroZ(6, 12.6, 0, 0))
  a.agregar('fijo', 'oscuro', cilindroZ(2.4, 13.2, 0, 0))
  // Punzón cónico.
  a.agregar('punzon', 'filo', cilindroY(0.9, 2.6, 3.4, 15.5, xP))
  // Rueda con seis agujeros de distinto tamaño; el que se usa queda debajo del punzón.
  const rR = 10
  const xR = xP - 6.4
  a.agregar('fijo', 'acero', cilindroY(rR, rR, -7.6, -3.2, xR))
  a.agregar('fijo', 'oscuro', cilindroY(1.8, 1.8, -10.6, -2.6, xR))
  for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; const g = new CylinderGeometry(0.75 + i * 0.26, 0.75 + i * 0.26, 0.2, 24); g.translate(xR + 6.4 * Math.cos(t), -3.12, 6.4 * Math.sin(t)); a.agregar('fijo', 'negro', g) }
  for (let i = 0; i < 30; i++) { const t = (i / 30) * Math.PI * 2; const g = caja(0.4, 3.6, 0.7, rR, -5.4, 0); g.rotateY(t); g.translate(xR, 0, 0); a.agregar('fijo', 'oscuro', g) }
  // Resorte entre los mangos.
  a.agregar('fijo', 'hoja', barra(camino([[x0 * 0.52, 14.6, 0], [x0 * 0.34, 5, 0], [x0 * 0.28, 0, 0], [x0 * 0.34, -5, 0], [x0 * 0.5, -13.4, 0]], 50), () => [2, 0.4], { perfil: CUADRADA, aristas: true }))
  a.ancla('mangos', 'fijo', x0 + 26, 25, 3)
  a.ancla('articulacion', 'fijo', 0, 0, 7.6)
  a.ancla('punzon', 'punzon', xP + 2.6, 10, 0)
  a.ancla('rueda', 'fijo', xR, -5, 11)
  a.ancla('punta-trabajo', 'punzon', xP, 2.6, 1)
  a.ancla('apoyo-palma', 'fijo', x0 + 18, 25, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 52, 22, 4)
  a.ancla('apoyo-indice', 'punzon', x0 + 54, -22, 0)
  a.ancla('apoyo-medio', 'punzon', x0 + 36, -25, 0)
  a.ancla('apoyo-anular', 'punzon', x0 + 18, -25, 0)
  return acabar(a, m, { grupos: ['fijo', 'punzon'], pose: (ap) => ({ fijo: QUIETO, punzon: { pivote: [0, 0], angulo: -0.13 + 0.2 * ap } }) })
}

/** Portamatriz de Tofflemire, con la banda puesta. */
function tofflemire(m: Pieza): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  const xC = x1 - 13 // cabeza con ranuras
  // Perillas: la de afuera es la del husillo; la de adentro regula el tamaño de la banda.
  const perilla = (x: number, largo: number, r: number) => {
    a.agregar('fijo', 'acero', torno(x, x + largo, (s) => r * redondeo(Math.abs(s - 0.5) * 2, 0.75)))
    for (let i = 0; i < 20; i++) { const t = (i / 20) * Math.PI * 2; a.agregar('fijo', 'oscuro', caja(largo * 0.7, 0.35, 0.5, x + largo / 2, (r + 0.02) * Math.cos(t), (r + 0.02) * Math.sin(t))) }
  }
  perilla(x0, 8, 3.4)
  perilla(x0 + 10.5, 9, 4.6)
  a.agregar('fijo', 'acero', cilindroX(1.7, 1.7, x0 + 6, xC, 24))
  for (let x = x0 + 21; x < xC - 12; x += 0.9) a.agregar('fijo', 'oscuro', cilindroX(1.78, 1.78, x, x + 0.35, 20))
  // Marco en U que guía el bloque.
  for (const y of [4.2, -4.2]) a.agregar('fijo', 'acero', barra(recta(x0 + 21, xC + 2, 10, y), () => [2.2, 0.75], { perfil: CUADRADA, aristas: true }))
  a.agregar('fijo', 'acero', caja(1.8, 9.8, 4.6, x0 + 21, 0, 0))
  // Bloque con la ranura en diagonal: ahí entran los cabos de la banda.
  a.agregar('fijo', 'acero', caja(8.4, 6.6, 5.4, xC - 9, 0, 0))
  a.agregar('fijo', 'negro', caja(8.6, 0.7, 5.5, xC - 9, 0.6, 0, 0.6))
  // Cabeza: tres ranuras para que la banda salga de frente o hacia un lado.
  for (const y of [-4.6, -1.5, 1.5, 4.6]) a.agregar('fijo', 'acero', caja(5, 1.5, 5.4, xC + 2.5, y, 0))
  a.agregar('fijo', 'acero', caja(1.6, 10.6, 1.3, xC + 0.2, 0, -2.2))
  // Banda: un aro algo cónico, con el borde más chico hacia la encía.
  const R = 5.3
  a.agregar('banda', 'hoja', lamina((u, v) => {
    const t = lerp(-Math.PI + 0.16, Math.PI - 0.16, u)
    const q = R + (v - 0.5) * 1.1
    return [xC + 7.6 + q * Math.cos(t), q * Math.sin(t) * 0.95, lerp(3.2, -3.2, v)]
  }, 70, 6, 0.12))
  a.agregar('banda', 'hoja', caja(13, 0.12, 5.6, xC - 4, 0.85, 0), caja(13, 0.12, 5.6, xC - 4, -0.85, 0))
  a.ancla('perilla-externa', 'fijo', x0 + 3, 4.4, 1)
  a.ancla('perilla-interna', 'fijo', x0 + 15, 5.6, 1)
  a.ancla('bloque', 'fijo', xC - 9, 0, 3.6)
  a.ancla('cabeza', 'fijo', xC + 2.5, 5.8, 2)
  a.ancla('punta-trabajo', 'banda', xC + 7.6 + R, 1, 3.6)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 15, 0, 6.4)
  a.ancla('apoyo-indice', 'fijo', x0 + 15, -4, -4.6)
  // Al girar la perilla interna, el bloque retrocede y el aro se achica.
  return acabar(a, m, { acostado: true, grupos: ['fijo', 'banda'], pose: (ap) => ({ fijo: QUIETO, banda: { pivote: [xC + 2.4, 0], angulo: 0, escala: [lerp(1, 0.78, ap), lerp(1, 0.78, ap), 1] } }) })
}
