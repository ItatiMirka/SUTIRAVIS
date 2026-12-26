import { CylinderGeometry, SphereGeometry, type BufferGeometry } from 'three'
import type { ModeloInstrumento } from '../content/schema'
import { aperturaInicialDe, movimientoDe } from '../data/instrumental'
import { cilindroX, colocar, terminar } from './instrumentoDental'
import {
  Armado,
  anillo,
  barra,
  caja,
  camino,
  circulo,
  CUADRADA,
  lamina,
  lerp,
  redondeo,
  suave,
  tramos,
  type InstrumentoConstruido,
  type Material,
  type Pose,
  type V2,
  type V3,
} from './instrumentoPiezas'

// Instrumental laparoscópico y endoscópico: pinzas de vástago largo, aguja de
// Veress, trocar, laparoscopio y cistoscopio. El eje largo va en X, con la
// punta hacia +X. En mm.

export const QUIETO: Pose = { pivote: [0, 0], angulo: 0 }

/** Termina un modelo cuyo movimiento depende de su forma y no solo de su familia. */
export function acabar(a: Armado, m: ModeloInstrumento, op: Parameters<typeof terminar>[2] = {}): InstrumentoConstruido {
  return { ...terminar(a, m.tipo, op), movimiento: movimientoDe(m), aperturaInicial: aperturaInicialDe(m) }
}

/** Línea recta sobre X con n tramos. */
export const recta = (x0: number, x1: number, n = 30, y = 0): V3[] => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), y, 0])

/** Cuerpo de torno acostado sobre X: radio según s, de 0 a 1. */
export function torno(x0: number, x1: number, radio: (s: number) => number, n = 60, lados = 32): BufferGeometry {
  return barra(recta(x0, x1, n), (s) => [radio(s), radio(s)], { perfil: circulo(lados) })
}

/** Rueda con el borde ondulado, para girarla con un dedo. */
export function rueda(x0: number, x1: number, r: number, ondas = 12): BufferGeometry {
  const perfil: V2[] = Array.from({ length: ondas * 8 }, (_, i) => {
    const t = (i / (ondas * 8)) * Math.PI * 2
    const k = 1 + 0.055 * Math.cos(t * ondas)
    return [k * Math.cos(t), k * Math.sin(t)]
  })
  return barra(recta(x0, x1, 16), (s) => { const q = r * redondeo(Math.abs(s - 0.5) * 2, 0.7); return [q, q] }, { perfil })
}

/** Tubo hueco acostado sobre X, con el extremo cortado en bisel. */
export function tubo(r: number, x0: number, x1: number, bisel = 0, grosor = 0.3, r1 = r): BufferGeometry {
  return lamina((u, v) => {
    const t = v * Math.PI * 2 - Math.PI / 2 // la costura queda por debajo
    const rr = lerp(r, r1, u)
    return [x0 + u * (x1 - x0 - (bisel * (1 + Math.sin(t))) / 2), rr * Math.sin(t), rr * Math.cos(t)]
  }, 24, 40, grosor)
}

/** Cilindro macizo cuya cara de adelante está inclinada (óptica de 30°). */
function cilindroInclinado(r: number, x0: number, x1: number, grados: number): BufferGeometry {
  const g = cilindroX(r, r, x0, x1, 40)
  const pos = g.getAttribute('position')
  const k = Math.tan((grados * Math.PI) / 180)
  for (let i = 0; i < pos.count; i++) if (pos.getX(i) > x1 - 0.01) pos.setX(i, x1 - k * (pos.getY(i) + r))
  g.computeVertexNormals()
  return g
}

export const cilindroY = (r0: number, r1: number, y0: number, y1: number, x: number, z = 0): BufferGeometry => {
  const g = new CylinderGeometry(r1, r0, y1 - y0, 28)
  g.translate(x, (y0 + y1) / 2, z)
  return g
}
export const cilindroZ = (r: number, largo: number, x: number, y: number, z = 0): BufferGeometry => {
  const g = new CylinderGeometry(r, r, largo, 28)
  g.rotateX(Math.PI / 2)
  g.translate(x, y, z)
  return g
}
export const bola = (r: number, x: number, y = 0, z = 0): BufferGeometry => {
  const g = new SphereGeometry(r, 28, 20)
  g.translate(x, y, z)
  return g
}

// ─── Pinzas laparoscópicas ──────────────────────────────────────────────────

type Laparoscopico = Extract<ModeloInstrumento, { tipo: 'laparoscopico' }>

/** Medio ángulo que se abre cada mandíbula, en radianes. */
const APERTURA_PUNTA = { maryland: 0.42, agarre: 0.36, tijera: 0.38, clips: 0, portaagujas: 0.5, gancho: 0 }

export function laparoscopico(m: Laparoscopico): InstrumentoConstruido {
  const a = new Armado()
  const enLinea = m.punta === 'portaagujas'
  const atras = m.punta === 'gancho' ? 95 : enLinea ? 135 : 60
  const xT = m.largoMm - atras // punta
  const J = { maryland: 21, agarre: 26, tijera: 18, clips: 24, portaagujas: 15, gancho: 12 }[m.punta]
  const xA = xT - J // donde giran las mandíbulas
  const r = m.punta === 'clips' ? 5 : 2.5
  const aislado = m.punta !== 'clips' && m.punta !== 'portaagujas'

  // Vástago: aislado de negro en los que llevan corriente.
  a.agregar('fijo', aislado ? 'negro' : 'acero', cilindroX(r, r, 6, xA - (aislado ? 9 : 4), 36))
  if (m.punta !== 'gancho') a.agregar('fijo', 'acero', cilindroX(r * 0.94, r * 0.94, xA - 10, xA - 1.5, 32))

  puntaLaparoscopica(a, m.punta, xA, J, r)

  if (m.punta === 'gancho') {
    a.agregar('fijo', 'negro', torno(-82, 10, tramos([[0, 5.5], [0.06, 8], [0.5, 8.6], [0.7, 7.4], [0.86, 8.4], [1, 3]])))
    for (let x = -28; x < -8; x += 3.2) a.agregar('fijo', 'oscuro', cilindroX(8.1, 8.1, x, x + 1))
    a.agregar('fijo', 'acero', cilindroX(2, 2, -95, -80))
    a.ancla('mango', 'fijo', -48, 9.6, 0)
    a.ancla('conector', 'fijo', -91, 3.4, 0)
    a.ancla('apoyo-pulgar', 'fijo', -17, 5, 9)
    a.ancla('apoyo-indice', 'fijo', -10, 10, 0)
    a.ancla('apoyo-medio', 'fijo', -20, -6, -8.5)
  } else if (enLinea) {
    mangoEnLinea(a)
  } else {
    mangoPistola(a, m.punta === 'agarre')
  }
  if (aislado && m.punta !== 'gancho') {
    // Conector para el cable del electrobisturí.
    a.agregar('fijo', 'negro', barra(camino([[-6, 5, 0], [-9, 13, 0], [-13, 20, 0]], 12), () => [3.4, 3.4]))
    a.agregar('fijo', 'acero', barra([[-12.4, 19, 0], [-14.6, 23, 0], [-17, 27.5, 0]], () => [1.6, 1.6]))
    a.ancla('conector', 'fijo', -17, 30, 0)
  }
  if (m.punta !== 'gancho') {
    a.agregar('fijo', 'negro', rueda(9, 27, m.punta === 'clips' ? 12 : 10.5))
    a.ancla('rueda', 'fijo', 18, 13, 0)
    a.ancla('apoyo-indice', 'fijo', 17, 1, 13)
  }
  a.ancla('vastago', 'fijo', xT * 0.5, r + 1.4, 0)

  const giro = APERTURA_PUNTA[m.punta]
  return acabar(a, m, {
    grupos: ['fijo', 'ma', 'mb', 'pulgar'],
    pose: (ap) => ({
      fijo: QUIETO,
      // En la de acción simple solo se mueve una mandíbula: cierra con más fuerza.
      ma: { pivote: [xA, 0], angulo: giro * ap * (enLinea ? 1.2 : 1) },
      mb: { pivote: [xA, 0], angulo: enLinea ? 0 : -giro * ap },
      pulgar: enLinea ? { pivote: [-6, 3], angulo: -0.13 * ap } : { pivote: [-6, 0], angulo: -0.34 * ap },
    }),
  })
}

function puntaLaparoscopica(a: Armado, punta: Laparoscopico['punta'], xA: number, J: number, r: number) {
  const xT = xA + J
  if (punta === 'gancho') {
    // Alambre que sale del vástago y se dobla en L.
    a.agregar('fijo', 'plastico', cilindroX(1.7, 1.4, xA - 9, xA - 4))
    const l: V3[] = [[xA - 6, 0, 0], [xA, 0, 0], [xT - 3.2, 0, 0], [xT - 1.6, -0.5, 0], [xT - 0.9, -2, 0], [xT - 0.9, -6, 0], [xT - 0.9, -10, 0]]
    a.agregar('fijo', 'acero', barra(camino(l, 50), (s) => [lerp(0.95, 0.7, s), 0.9 * redondeo(s, 0.94)]))
    a.ancla('punta-trabajo', 'fijo', xT - 1, -11.5, 0)
    a.ancla('talon', 'fijo', xT + 1.4, 0.8, 0)
    return
  }
  a.agregar('fijo', 'oscuro', cilindroZ(r * 0.36, r * 2.05, xA, 0))
  // Horquilla: dos orejas que sostienen el eje.
  for (const z of [-1, 1]) a.agregar('fijo', 'acero', barra(recta(xA - 5, xA + r * 0.7, 14), (s) => [r * 0.18, r * 0.86 * redondeo(s, 0.55)], { perfil: CUADRADA, aristas: true }).translate(0, 0, z * r * 0.76))

  for (const [g, sg] of [['ma', 1], ['mb', -1]] as const) {
    if (punta === 'maryland') {
      const eje = (s: number): V3 => [xA + s * J, 0.32 * J * s * s + sg * lerp(1, 0.42, s), 0]
      a.agregar(g, 'acero', barra(Array.from({ length: 41 }, (_, i) => eje(i / 40)), (s) => [lerp(1.7, 0.75, s) * redondeo(s, 0.93), lerp(1, 0.42, s)], { perfil: circulo(20) }))
      for (let s = 0.32; s < 0.95; s += 0.05) {
        const [x, y] = eje(s)
        a.agregar(g, 'oscuro', colocar(caja(0.35, 0.22, lerp(1.7, 0.75, s) * 1.5, 0, 0, 0), x, y - sg * lerp(1, 0.42, s) * 0.96, Math.atan(0.64 * s)))
      }
    } else if (punta === 'agarre') {
      // Bocado largo, romo y con ventana: reparte la presión.
      const mitad = (s: number) => tramos([[0, 1.5], [0.2, 2.3], [1, 2.3]])(s) * redondeo(s, 0.86)
      a.agregar(g, 'acero', barra(recta(xA, xT, 40, sg * 1.05), (s) => [mitad(s), 0.92 * redondeo(s, 0.92)], { perfil: circulo(24) }))
      a.agregar(g, 'oscuro', barra(recta(xA + J * 0.34, xA + J * 0.82, 20, sg * 1.62), (s) => [0.85 * redondeo(Math.abs(s - 0.5) * 2, 0.8), 0.4], { perfil: circulo(16) }))
      for (let x = xA + J * 0.24; x < xT - 1; x += 0.95) a.agregar(g, 'oscuro', caja(0.35, 0.24, 3.4, x, sg * 0.1, 0))
    } else if (punta === 'tijera') {
      // Hojas curvas, que se levantan hacia un costado y se deslizan una sobre la otra.
      const pts: V3[] = Array.from({ length: 31 }, (_, i) => { const s = i / 30; return [xA + s * J, sg * lerp(0.35, 0, s), 0.2 * J * s * s + sg * 0.4] })
      a.agregar(g, 'filo', barra(pts, (s) => [0.38, lerp(1.7, 0.7, s) * redondeo(s, 0.9)], { perfil: CUADRADA, aristas: true }))
    } else if (punta === 'portaagujas') {
      a.agregar(g, 'acero', barra(recta(xA, xT, 30, sg * 1.02), (s) => [lerp(2.1, 1.4, s) * redondeo(s, 0.9), 0.98 * redondeo(s, 0.95)], { perfil: circulo(20) }))
      a.agregar(g, 'dorado', caja(J * 0.66, 0.5, 2.5, xA + J * 0.6, sg * 0.28, 0))
      for (let x = xA + J * 0.3; x < xT - 1; x += 0.7) a.agregar(g, 'oscuro', caja(0.2, 0.12, 2.6, x, sg * 0.05, 0))
    } else {
      // Dos dedos que sostienen el clip abierto y lo aplastan.
      const dedo = camino([[xA - 2, sg * 2.6, 0], [xA + 6, sg * 3.6, 0], [xA + 14, sg * 3.7, 0], [xT, sg * 3.1, 0]], 30)
      a.agregar(g, 'acero', barra(dedo, (s) => [lerp(2.6, 1.7, s) * redondeo(s, 0.94), 1.05], { perfil: CUADRADA, aristas: true }))
      a.agregar(g, 'filo', barra(camino([[xT - 9, sg * 0.1, 0], [xT - 8.2, sg * 1.7, 0], [xT - 4, sg * 2, 0], [xT - 0.4, sg * 1.9, 0]], 24), () => [0.55, 0.42]))
    }
  }
  const alto = punta === 'maryland' ? 0.32 * J : 0
  a.ancla('mandibulas', 'ma', xA + J * 0.5, alto * 0.25 + (punta === 'clips' ? 6 : 3), 0)
  a.ancla('punta-trabajo', 'ma', xT - 1, alto + (punta === 'clips' ? 6 : 2.2), 0)
  if (punta === 'clips') a.ancla('clip', 'mb', xT - 5, -0.6, 2)
}

/** Mango con dos anillas en ángulo recto con el vástago. */
function mangoPistola(a: Armado, cremallera: boolean) {
  a.agregar('fijo', 'negro', barra(recta(-14, 11, 24), (s) => { const q = redondeo(Math.abs(s - 0.5) * 2, 0.6); return [6.4 * q, 8.2 * q] }, { perfil: circulo(28) }))
  // Rama de los dedos, con una anilla larga donde entran dos o tres.
  a.agregar('fijo', 'negro', barra(camino([[2, -3, 0], [2, -16, 0], [-1, -30, 0], [-3, -46, 0]], 30), (s) => [lerp(4.6, 3.6, s), lerp(6, 3.8, s)], { perfil: circulo(24) }))
  const dedos = anillo(10.5, 3, 0, 0, 0, 1.15)
  dedos.scale(1, 1.95, 1)
  dedos.translate(-5, -64, 0)
  a.agregar('fijo', 'negro', dedos)
  // Rama del pulgar, que se mueve.
  a.agregar('pulgar', 'negro', barra(camino([[-4, 0, 0], [-13, -10, 0], [-25, -25, 0], [-34, -38, 0]], 30), (s) => [lerp(4.2, 3.2, s), lerp(5, 3.4, s)], { perfil: circulo(24) }))
  const aro = anillo(11.5, 3, 0, 0, 0, 1.15)
  aro.scale(1, 1.15, 1)
  aro.translate(-44, -50, 0)
  a.agregar('pulgar', 'negro', aro)
  a.agregar('fijo', 'acero', cilindroZ(2.6, 13.4, -6, 0))
  if (cremallera) {
    // Arco dentado entre las dos ramas, con su gatillo para soltarlo.
    const arco = camino([[-23, -22, 0], [-14, -28, 0], [-2, -29, 0], [6, -27, 0]], 30)
    a.agregar('pulgar', 'acero', barra(arco, () => [1.1, 1.5], { perfil: CUADRADA, aristas: true }))
    for (let i = 5; i < 27; i += 2) a.agregar('pulgar', 'oscuro', caja(0.7, 1.1, 2.3, arco[i][0], arco[i][1] - 1.5, 0))
    a.agregar('fijo', 'acero', barra(camino([[1, -22, 0], [7, -23, 0], [13, -29, 0]], 14), (s) => [2.6 * redondeo(s, 0.85), 1.2], { perfil: CUADRADA, aristas: true }))
    a.ancla('cremallera', 'pulgar', -13, -32, 3)
  }
  a.ancla('anilla-pulgar', 'pulgar', -56, -44, 3)
  a.ancla('anilla-dedos', 'fijo', 7, -64, 3)
  a.ancla('apoyo-pulgar', 'pulgar', -44, -50, 0)
  a.ancla('apoyo-medio', 'fijo', -5, -53, 0)
  a.ancla('apoyo-anular', 'fijo', -5, -73, 0)
}

/** Mango recto que descansa en la palma, con una palanca que cierra la mandíbula (portaagujas). */
function mangoEnLinea(a: Armado) {
  a.agregar('fijo', 'acero', torno(-14, 11, (s) => 8.4 * redondeo(Math.abs(s - 0.5) * 2, 0.55)))
  const abajo = camino([[-8, -3, 0], [-30, -9, 0], [-62, -12, 0], [-100, -11, 0], [-134, -6, 0]], 60)
  a.agregar('fijo', 'acero', barra(abajo, (s) => [lerp(5, 6.6, suave(Math.min(1, s * 2))) * redondeo(s, 0.94), 3.1], { perfil: circulo(24) }))
  const arriba = camino([[-6, 3, 0], [-30, 10, 0], [-62, 13, 0], [-96, 10, 0], [-118, 6, 0]], 60)
  a.agregar('pulgar', 'acero', barra(arriba, (s) => [lerp(4.4, 6, suave(Math.min(1, s * 2))) * redondeo(s, 0.94), 2.3], { perfil: circulo(24) }))
  for (let i = 14; i < 44; i += 2) a.agregar('pulgar', 'oscuro', caja(0.7, 0.3, 8, arriba[i][0], arriba[i][1] + 2.2, 0))
  a.agregar('fijo', 'acero', cilindroZ(2.4, 13, -6, 3))
  // Traba: diente que baja de la palanca y engancha en el mango.
  a.agregar('pulgar', 'acero', caja(2.6, 13, 3, -88, 4.5, 0))
  a.agregar('fijo', 'oscuro', caja(8, 5, 5, -89, -6.5, 0))
  a.ancla('cremallera', 'pulgar', -88, 3, 4)
  a.ancla('palanca', 'pulgar', -58, 17, 0)
  a.ancla('mango', 'fijo', -62, -16.5, 2)
  a.ancla('apoyo-palma', 'fijo', -118, -4, 9)
  a.ancla('apoyo-pulgar', 'pulgar', -44, 16, 0)
  a.ancla('apoyo-medio', 'fijo', -50, -15, 5)
  a.ancla('apoyo-anular', 'fijo', -70, -16, 5)
}

// ─── Entrar y mirar ─────────────────────────────────────────────────────────

/** Llave de paso: una salida corta con su palanca. `sg` indica hacia qué lado sale en Z. */
function llave(a: Armado, x: number, r: number, sg: 1 | -1, material: Material = 'acero') {
  const salida = new CylinderGeometry(2.1, 2.6, 15, 24)
  salida.rotateX((sg * Math.PI) / 2)
  salida.translate(x, 0, sg * (r + 6))
  a.agregar('fijo', material, salida, cilindroY(3, 3, -3.4, 4, x, sg * (r + 5)))
  a.agregar('fijo', material, barra([[x, 5, sg * (r + 5)], [x + 6, 5.4, sg * (r + 5)], [x + 13, 6.4, sg * (r + 5)]], (s) => [lerp(2.2, 1.5, s), 0.9], { perfil: circulo(16) }))
}

export function endoscopia(m: Extract<ModeloInstrumento, { tipo: 'endoscopia' }>): InstrumentoConstruido {
  switch (m.forma) {
    case 'veress': return veress(m)
    case 'trocar': return trocar(m)
    case 'laparoscopio': return laparoscopio(m)
    case 'cistoscopio': return cistoscopio(m)
  }
}

/** Aguja de Veress: cánula en bisel y, por dentro, un estilete romo con resorte. */
function veress(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const atras = 34
  const xT = m.largoMm - atras
  a.agregar('fijo', 'acero', tubo(1, 0, xT, 2.6, 0.18))
  a.agregar('fijo', 'acero', torno(-9, 4, tramos([[0, 5.4], [0.35, 5.4], [0.5, 3.4], [1, 1.1]])))
  for (let k = 0; k < 16; k++) {
    const t = (k / 16) * Math.PI * 2
    a.agregar('fijo', 'oscuro', caja(3.6, 0.35, 0.35, -6.6, 5.4 * Math.cos(t), 5.4 * Math.sin(t)))
  }
  // Cámara transparente con el resorte a la vista.
  a.agregar('fijo', 'vidrio', cilindroX(4.4, 4.4, -26, -9, 32))
  const espira: V3[] = Array.from({ length: 141 }, (_, i) => { const s = i / 140; const t = s * Math.PI * 14; return [lerp(-24, -11, s), 2.9 * Math.cos(t), 2.9 * Math.sin(t)] })
  a.agregar('fijo', 'oscuro', barra(espira, () => [0.3, 0.3], { perfil: circulo(8) }))
  a.agregar('fijo', 'acero', torno(-34, -26, tramos([[0, 2.4], [0.4, 2.4], [0.5, 5], [1, 5]])))
  llave(a, -30, 1, 1)
  // Estilete: sobresale de la cánula cuando no encuentra resistencia.
  a.agregar('estilete', 'filo', cilindroX(0.66, 0.66, -27, xT + 1.6, 20), bola(0.66, xT + 1.6))
  a.agregar('estilete', 'oscuro', (() => { const g = new SphereGeometry(0.42, 14, 10); g.scale(1.9, 0.6, 1); g.translate(xT - 0.4, 0.46, 0); return g })())
  a.agregar('estilete', 'plastico', cilindroX(1.9, 1.9, -20, -17, 24))
  a.ancla('canula', 'fijo', xT * 0.5, 2, 0)
  a.ancla('punta-trabajo', 'fijo', xT - 1.4, 1.8, 0)
  a.ancla('estilete', 'estilete', xT + 2.4, -0.6, 0.6)
  a.ancla('resorte', 'fijo', -16, 5.4, 0)
  a.ancla('llave', 'fijo', -28, 8, 9)
  a.ancla('apoyo-pulgar', 'fijo', xT * 0.34, 1, 2.6)
  a.ancla('apoyo-indice', 'fijo', xT * 0.36, 2.2, -1.6)
  a.ancla('apoyo-medio', 'fijo', xT * 0.26, -2.4, -1.4)
  return acabar(a, m, { grupos: ['fijo', 'estilete'], pose: (ap) => ({ fijo: QUIETO, estilete: { ...QUIETO, desplazamiento: [-5.2 * ap, 0, 0] } }) })
}

/** Trocar: cánula con válvula y salida de gas, y el obturador que abre el paso. */
function trocar(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const atras = 52
  const xT = m.largoMm - atras
  const xC = xT - 17 // extremo de la cánula
  a.agregar('fijo', 'acero', tubo(6, 0, xC, 5, 0.6))
  // Rosca suave, que la fija a la pared.
  const rosca: V3[] = Array.from({ length: 241 }, (_, i) => { const s = i / 240; const t = s * Math.PI * 2 * 9; return [lerp(xC * 0.22, xC * 0.8, s), 6.2 * Math.cos(t), 6.2 * Math.sin(t)] })
  a.agregar('fijo', 'acero', barra(rosca, () => [0.45, 0.45], { perfil: circulo(8) }))
  a.agregar('fijo', 'negro', torno(-34, 6, tramos([[0, 14], [0.1, 15.5], [0.62, 15.5], [0.8, 11], [1, 6.5]])))
  for (const x of [-27, -22, -17]) a.agregar('fijo', 'oscuro', cilindroX(15.65, 15.65, x, x + 1, 40))
  llave(a, -7, 11, 1)
  // Obturador.
  a.agregar('obturador', 'acero', cilindroX(5, 5, -30, xC - 1, 32))
  a.agregar('obturador', 'filo', barra(recta(xC - 1, xT, 24), (s) => { const q = lerp(5, 0.3, s ** 1.25); return [q, q] }, { perfil: circulo(32) }))
  for (const sg of [-1, 1]) a.agregar('obturador', 'filo', barra([[xC + 2, sg * 3.2, 0], [xC + 9, sg * 2, 0], [xT - 1.5, sg * 0.4, 0]], (s) => [0.35, lerp(1.7, 0.4, s)], { perfil: CUADRADA, aristas: true }))
  a.agregar('obturador', 'negro', torno(-52, -34.3, tramos([[0, 6], [0.18, 13], [0.5, 15.5], [0.86, 15], [1, 13.5]])))
  a.ancla('obturador', 'obturador', -46, 15, 0)
  a.ancla('punta-trabajo', 'obturador', xT - 2, 3, 0)
  a.ancla('valvula', 'fijo', -20, 17.5, 0)
  a.ancla('llave', 'fijo', -3, 9, 17)
  a.ancla('canula', 'fijo', xC * 0.6, 8, 0)
  a.ancla('apoyo-palma', 'obturador', -53, 0, 4)
  a.ancla('apoyo-indice', 'fijo', xC * 0.55, 7, 4)
  a.ancla('apoyo-medio', 'fijo', -8, -11, 9)
  a.ancla('apoyo-pulgar', 'fijo', -16, 6, 16)
  return acabar(a, m, { grupos: ['fijo', 'obturador'], pose: (ap) => ({ fijo: QUIETO, obturador: { ...QUIETO, desplazamiento: [-70 * ap, 0, 0] } }) })
}

/** Ocular, cuerpo y entrada de luz de una óptica rígida; `x` es donde empieza el vástago. */
function ocular(a: Armado, grupo: string, x: number, k: number) {
  a.agregar(grupo, 'negro', torno(x - 62 * k, x - 44 * k, tramos([[0, 16 * k], [0.18, 16 * k], [0.6, 9 * k], [1, 9 * k]])))
  a.agregar(grupo, 'vidrio', cilindroX(8 * k, 8 * k, x - 62.6 * k, x - 61.8 * k, 32))
  a.agregar(grupo, 'acero', torno(x - 45 * k, x, tramos([[0, 9 * k], [0.1, 10 * k], [0.62, 10 * k], [0.8, 7 * k], [1, 4 * k]])))
  a.agregar(grupo, 'acero', cilindroY(4.2 * k, 3.6 * k, 6 * k, 24 * k, x - 27 * k), cilindroY(5 * k, 5 * k, 24 * k, 29 * k, x - 27 * k))
  a.agregar(grupo, 'vidrio', cilindroY(2.6 * k, 2.6 * k, 29 * k, 29.6 * k, x - 27 * k))
  a.agregar(grupo, 'oscuro', cilindroX(10.1 * k, 10.1 * k, x - 41 * k, x - 39.6 * k, 40))
}

function lente(r: number, x1: number, grados: number, radio: number): BufferGeometry {
  // Disco apenas por delante de la cara inclinada.
  const g = new CylinderGeometry(r, r, 0.12, 32)
  const giro = (grados * Math.PI) / 180
  g.rotateZ(-Math.PI / 2 + giro)
  g.translate(x1 - Math.tan(giro) * radio + 0.05, 0, 0)
  return g
}

function laparoscopio(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const xT = m.largoMm - 62
  a.agregar('fijo', 'acero', cilindroInclinado(5, -4, xT, 30))
  a.agregar('fijo', 'oscuro', lente(4.3, xT, 30, 5))
  a.agregar('fijo', 'espejo', (() => { const g = lente(2.7, xT, 30, 5); g.translate(0.1, 0, 0); return g })())
  ocular(a, 'fijo', 0, 1)
  a.ancla('ocular', 'fijo', -57, 17.5, 0)
  a.ancla('luz', 'fijo', -27, 32, 0)
  a.ancla('cuerpo', 'fijo', -14, 10, 5)
  a.ancla('vastago', 'fijo', xT * 0.5, 6.6, 0)
  a.ancla('punta-trabajo', 'fijo', xT - 1, 4.6, 0)
  a.ancla('apoyo-palma', 'fijo', -40, -10, 6)
  a.ancla('apoyo-pulgar', 'fijo', -20, 4, 12)
  a.ancla('apoyo-indice', 'fijo', -27, 20, -6)
  a.ancla('apoyo-medio', 'fijo', -14, -10, -4)
  return acabar(a, m)
}

function cistoscopio(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const xT = m.largoMm - 78
  // Camisa: por dentro pasan la óptica y el líquido.
  a.agregar('fijo', 'acero', tubo(3.5, 0, xT, 6, 0.35))
  a.agregar('fijo', 'acero', barra(camino([[xT - 7, -3.3, 0], [xT - 2, -3.1, 0], [xT + 1.5, -2.7, 0], [xT + 3, -2, 0]], 16), (s) => [lerp(2.4, 1.4, s) * redondeo(s, 0.7), 0.5], { perfil: circulo(16) }))
  a.agregar('fijo', 'acero', torno(-22, 3, tramos([[0, 7], [0.1, 8], [0.7, 8], [1, 3.6]])))
  llave(a, -12, 7, 1)
  llave(a, -12, 7, -1)
  // Puente entre la camisa y la óptica, con la entrada para pinzas.
  a.agregar('fijo', 'acero', torno(-44, -22, tramos([[0, 6], [0.5, 5], [0.86, 5], [1, 6.6]])))
  a.agregar('fijo', 'acero', barra(camino([[-28, 2, 0], [-36, 9, 0], [-43, 16, 0]], 12), () => [2.4, 2.4]))
  a.agregar('fijo', 'goma', barra([[-42, 15, 0], [-44, 17, 0], [-46, 19, 0]], () => [3.4, 3.4]))
  // Óptica: se retira entera hacia atrás.
  a.agregar('optica', 'acero', cilindroInclinado(1.95, -46, xT - 1.5, 30))
  a.agregar('optica', 'oscuro', lente(1.5, xT - 1.5, 30, 1.95))
  ocular(a, 'optica', -44, 0.55)
  a.ancla('ocular', 'optica', -76, 10.5, 0)
  a.ancla('luz', 'optica', -58.8, 18.5, 0)
  a.ancla('puente', 'fijo', -46, 23, 0)
  a.ancla('llaves', 'fijo', -8, 9, 13)
  a.ancla('camisa', 'fijo', xT * 0.5, 5, 0)
  a.ancla('punta-trabajo', 'fijo', xT, 3.6, 0)
  a.ancla('apoyo-pulgar', 'fijo', -20, 6, 8)
  a.ancla('apoyo-indice', 'fijo', -14, 10, 0)
  a.ancla('apoyo-medio', 'fijo', -20, -9, 0)
  return acabar(a, m, { grupos: ['fijo', 'optica'], pose: (ap) => ({ fijo: QUIETO, optica: { ...QUIETO, desplazamiento: [-90 * ap, 0, 0] } }) })
}

// ─── Cánulas de aspiración largas ───────────────────────────────────────────

/** Cánula de Poole: una camisa con muchos orificios, para aspirar líquido sin que el intestino la tape. */
export function poole(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  a.agregar('fijo', 'acero', torno(x0, x0 + 34, tramos([[0, 3.4], [0.12, 4.4], [0.24, 3.6], [0.5, 4.2], [0.7, 6], [0.9, 6], [1, 5]])))
  a.agregar('fijo', 'acero', cilindroX(5, 5, x0 + 33, x1 - 5, 36), bola(5, x1 - 5))
  for (let x = x0 + 24.5; x < x0 + 30; x += 1.6) a.agregar('fijo', 'oscuro', cilindroX(6.05, 6.05, x, x + 0.6))
  let fila = 0
  for (let x = x0 + L * 0.36; x < x1 - 6; x += 7.5, fila++) {
    for (let k = 0; k < 6; k++) {
      const t = ((k + (fila % 2) / 2) / 6) * Math.PI * 2
      const hoyo = new SphereGeometry(1.35, 14, 10)
      hoyo.translate(x, 4.35 * Math.cos(t), 4.35 * Math.sin(t))
      a.agregar('fijo', 'oscuro', hoyo)
    }
  }
  a.ancla('conexion', 'fijo', x0 + 4, 6, 0)
  a.ancla('union', 'fijo', x0 + 27, 7.6, 0)
  a.ancla('camisa', 'fijo', x0 + L * 0.6, 6.6, 0)
  a.ancla('punta-trabajo', 'fijo', x1 - 2, 5.6, 0)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 44, 3, 6.5)
  a.ancla('apoyo-indice', 'fijo', x0 + 54, 7, 0)
  a.ancla('apoyo-medio', 'fijo', x0 + 42, -3, -6.5)
  return terminar(a, 'canula')
}

/** Cánula de liposucción: tubo fino de punta roma con tres ventanas, y un mango que llena la mano. */
export function liposuccion(L: number): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -L / 2
  const x1 = L / 2
  const cabo = 92
  a.agregar('fijo', 'acero', torno(x0, x0 + cabo, tramos([[0, 4], [0.1, 5.6], [0.16, 4.4], [0.24, 9.5], [0.42, 10.4], [0.62, 9.4], [0.84, 10.6], [0.93, 8], [1, 2.4]])))
  for (let x = x0 + cabo * 0.36; x < x0 + cabo * 0.76; x += 4) a.agregar('fijo', 'oscuro', cilindroX(10.2, 10.2, x, x + 1.2, 36))
  a.agregar('fijo', 'acero', cilindroX(2, 2, x0 + cabo - 2, x1 - 2, 28), bola(2, x1 - 2))
  for (let k = 0; k < 3; k++) {
    const t = Math.PI / 2 + (k / 3) * Math.PI * 2
    const ventana = new SphereGeometry(1, 20, 14)
    ventana.scale(4.2, 0.9, 0.95)
    ventana.translate(x1 - 9, 1.4, 0)
    ventana.rotateX(t - Math.PI / 2 + 0.5)
    a.agregar('fijo', 'oscuro', ventana)
  }
  a.ancla('conexion', 'fijo', x0 + 6, 7, 0)
  a.ancla('mango', 'fijo', x0 + cabo * 0.5, 11.5, 0)
  a.ancla('tubo', 'fijo', x0 + cabo + (L - cabo) * 0.5, 3.4, 0)
  a.ancla('ventanas', 'fijo', x1 - 10, 3.4, 0)
  a.ancla('punta-trabajo', 'fijo', x1, 1.8, 0)
  a.ancla('apoyo-palma', 'fijo', x0 + cabo * 0.45, -4, 11)
  a.ancla('apoyo-pulgar', 'fijo', x0 + cabo * 0.86, 5, 10)
  a.ancla('apoyo-indice', 'fijo', x0 + cabo * 0.92, 10.5, -3)
  return terminar(a, 'canula')
}

