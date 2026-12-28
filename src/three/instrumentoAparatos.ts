import { CylinderGeometry, ExtrudeGeometry, Shape, SphereGeometry, Vector2, type BufferGeometry } from 'three'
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
  lamina,
  lerp,
  redondeo,
  suave,
  tramos,
  type InstrumentoConstruido,
  type Material,
  type V2,
  type V3,
} from './instrumentoPiezas'

// Sondas uretrales, vía aérea y aparatos de forma propia (grapadora,
// electrobisturí, anoscopio, cuchillo de Humby y calibre). En mm.

/** Placa recortada en el plano XY, con los cantos suaves. */
function placa(contorno: V2[], prof: number, canto = 1, z = 0): BufferGeometry {
  const forma = new Shape(contorno.map(([x, y]) => new Vector2(x, y)))
  const g = new ExtrudeGeometry(forma, { depth: prof - canto * 2, bevelEnabled: true, bevelSize: canto, bevelThickness: canto, bevelSegments: 3, curveSegments: 12 })
  g.translate(0, 0, z - prof / 2 + canto)
  return g
}

const contornoSuave = (pts: V2[], n = 180): V2[] => {
  const c = camino([...pts, pts[0]].map(([x, y]): V3 => [x, y, 0]), n)
  return c.slice(0, -1).map(([x, y]): V2 => [x, y])
}

// ─── Sondas ─────────────────────────────────────────────────────────────────

export function sonda(m: Extract<ModeloInstrumento, { tipo: 'sonda' }>): InstrumentoConstruido {
  return m.forma === 'van-buren' ? vanBuren(m) : flexible(m, m.forma === 'foley')
}

/** Sonda blanda: Foley (con globo y dos vías) o recta (una sola vía). */
function flexible(m: ModeloInstrumento, foley: boolean): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 2.35 // 14 Fr
  const material: Material = foley ? 'latex' : 'silicona'
  const globo = foley ? 13.4 : 0 // radio de un globo de 10 ml
  const x0 = -L / 2
  const xT = L / 2
  const xG = xT - 36
  // La punta queda levantada: con el globo lleno, la sonda descansa sobre él.
  const eje = camino([[x0 + 34, 4, 0], [x0 + L * 0.2, 14, 0], [x0 + L * 0.42, 4, 0], [x0 + L * 0.62, -10, 0], [xT - 90, -8, 0], [xT - 62, -3, globo * 0.45], [xG - 14, 0, globo * 0.95], [xG, 0, globo], [xT - 12, 0, globo], [xT, 0, globo]], 160)
  a.agregar('fijo', material, barra(eje, () => [r, r], { perfil: circulo(24) }), bola(r, xT, 0, globo))
  // Ojos de drenaje, por delante del globo.
  for (const [x, sg] of (foley ? [[xT - 9, 1], [xT - 13, -1]] : [[xT - 10, 1], [xT - 19, -1]])) {
    const ojo = new SphereGeometry(1, 20, 14)
    ojo.scale(2.6, 1.1, 1.25)
    ojo.translate(x, sg * (r - 0.75), globo)
    a.agregar('fijo', 'oscuro', ojo)
    if (sg > 0) a.ancla('ojos', 'fijo', x, r + 1.6, globo)
  }
  // Embudo de atrás, donde se conecta la bolsa. El color del aro indica el calibre.
  a.agregar('fijo', material, barra(camino([[x0, 1, 0], [x0 + 12, 2, 0], [x0 + 36, 4.4, 0]], 30), (s) => { const q = tramos([[0, 5.6], [0.1, 5.2], [0.6, 4], [1, r]])(s); return [q, q] }, { perfil: circulo(28) }))
  a.agregar('fijo', 'plastico', barra([[x0 - 1, 0.8, 0], [x0 + 1, 1, 0], [x0 + 4, 1.3, 0]], () => [5.9, 5.9], { perfil: circulo(28) }))
  a.agregar('fijo', 'oscuro', barra([[x0 - 1.2, 0.8, 0], [x0 - 1.1, 0.8, 0], [x0 - 1.05, 0.8, 0]], () => [4.4, 4.4], { perfil: circulo(28) }))
  a.ancla('embudo', 'fijo', x0 + 5, 8.4, 2)
  a.ancla('cuerpo', 'fijo', x0 + L * 0.42, 8, 2)
  a.ancla('punta-trabajo', 'fijo', xT, 1, globo + 3)
  a.ancla('apoyo-pulgar', 'fijo', xT - 64, 2.6, globo * 0.45 + 2.6)
  a.ancla('apoyo-indice', 'fijo', xT - 58, -6, globo * 0.5 + 1)
  if (!foley) return acabar(a, m, { acostado: true })

  // Brazo de la segunda vía, con la válvula por donde se llena el globo.
  a.agregar('fijo', material, barra(camino([[x0 + 40, 4.6, 0], [x0 + 28, 9, 0], [x0 + 16, 17, 0], [x0 + 8, 24, 0]], 30), (s) => { const q = lerp(1.8, 2.6, s); return [q, q] }))
  a.agregar('fijo', 'plastico', barra([[x0 + 9.5, 22.6, 0], [x0 + 5, 26.6, 0], [x0 + 0.5, 30.6, 0]], () => [3.4, 3.4], { perfil: circulo(28) }))
  a.agregar('fijo', 'silicona', barra([[x0 + 1, 30.1, 0], [x0 - 0.6, 31.6, 0], [x0 - 2, 32.9, 0]], () => [2.2, 2.2]))
  const g = new SphereGeometry(globo, 40, 28)
  g.scale(0.92, 1, 1)
  g.translate(xG, 0, globo)
  a.agregar('globo', 'latex', g)
  a.ancla('valvula', 'fijo', x0 + 1, 36, 2)
  a.ancla('globo', 'globo', xG, -globo * 0.6, globo * 1.95)
  const vacio = 0.16
  return acabar(a, m, {
    acostado: true,
    grupos: ['fijo', 'globo'],
    pose: (ap) => {
      const e = lerp(vacio, 1, ap)
      // Se achica alrededor de su centro, que está a la altura de la sonda.
      return { fijo: QUIETO, globo: { pivote: [xG, 0], angulo: 0, escala: [lerp(0.5, 1, ap), e, e], desplazamiento: [0, 0, globo * (1 - e)] } }
    },
  })
}

/** Dilatador metálico de Van Buren: recto, con la punta curva y una placa plana para sostenerlo. */
function vanBuren(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const x0 = -L / 2
  const rc = 50
  const x1 = L / 2 - rc
  const pts: V3[] = [[x0 + 34, 0, 0], [x0 + 70, 0, 0], [x1 - 60, 0, 0], [x1 - 20, 0, 0]]
  for (let i = 1; i <= 8; i++) { const t = -Math.PI / 2 + (i / 8) * 1.75; pts.push([x1 + rc * Math.cos(t), rc + rc * Math.sin(t), 0]) }
  const eje = camino(pts, 140)
  a.agregar('fijo', 'acero', barra(eje, (s) => { const q = tramos([[0, 2.6], [0.06, 4], [0.7, 4], [0.97, 2.9], [1, 2.8]])(s) * redondeo(s, 0.985); return [q, q] }, { perfil: circulo(28) }))
  // Placa: su cara indica hacia dónde mira la curva.
  a.agregar('fijo', 'acero', barra(recta(x0, x0 + 38, 40), (s) => [lerp(2.6, 2.4, s), tramos([[0, 9], [0.55, 9], [1, 2.6]])(s) * redondeo(1 - s, 0.75)], { perfil: circulo(28) }))
  const [px, py] = eje[140]
  a.agregar('fijo', 'oscuro', cilindroZ(0.7, 5.9, px + 0.2, py - 2.4), cilindroZ(3.6, 5.24, x0 + 12, 0))
  a.ancla('placa', 'fijo', x0 + 12, 11, 2)
  a.ancla('vastago', 'fijo', 0, 5.6, 2)
  a.ancla('curva', 'fijo', x1 + rc * 0.74, rc * 0.3 - 6, 3)
  a.ancla('punta-trabajo', 'fijo', px, py + 1.6, 1)
  a.ancla('orificio', 'fijo', px + 5, py - 3, 3)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 14, 0, 5.4)
  a.ancla('apoyo-indice', 'fijo', x0 + 26, 0, -5)
  a.ancla('apoyo-medio', 'fijo', x0 + 14, -5, -4.6)
  return acabar(a, m, { acostado: true })
}

// ─── Vía aérea ──────────────────────────────────────────────────────────────

export function viaAerea(m: Extract<ModeloInstrumento, { tipo: 'via-aerea' }>): InstrumentoConstruido {
  switch (m.forma) {
    case 'macintosh': return laringoscopio(m, false)
    case 'miller': return laringoscopio(m, true)
    case 'guedel': return guedel(m)
    case 'traqueostomia': return traqueostomia(m)
  }
}

/** Laringoscopio: la hoja, curva (Macintosh) o recta (Miller), se despliega sobre el mango y enciende la luz. */
function laringoscopio(m: ModeloInstrumento, miller: boolean): InstrumentoConstruido {
  const a = new Armado()
  const k = m.largoMm / 145
  const eje: V2 = [15, -3] // donde gira la hoja
  // Mango: cilindro moleteado con las pilas adentro.
  const cabo: V3[] = Array.from({ length: 61 }, (_, i) => [0, lerp(4, 140, i / 60), 0])
  a.agregar('fijo', 'acero', barra(cabo, (s) => { const q = tramos([[0, 11.5], [0.05, 12.5], [0.1, 14], [0.94, 14], [1, 12.6]])(s); return [q, q] }, { perfil: circulo(40) }))
  for (let y = 24; y < 124; y += 3) a.agregar('fijo', 'oscuro', cilindroY(14.12, 14.12, y, y + 1.1, 0))
  a.agregar('fijo', 'acero', caja(22, 12, 15, 5, 0, 0), cilindroZ(2.2, 17, eje[0], eje[1]))

  // Hoja: espátula ancha y curva, con un ala a un costado que aparta la lengua.
  const linea = camino((miller ? [[14, -6, 0], [34, -7, 0], [62, -7, 0], [96, -7, 0], [118, -6, 0], [130, -1, 0]] : [[14, -6, 0], [34, -10, 0], [62, -11, 0], [92, -6, 0], [116, 5, 0], [129, 15, 0]]).map(([x, y]): V3 => [14 + (x - 14) * k, y, 0]), 70)
  const en = (u: number): V3 => {
    const i = Math.min(69, Math.floor(u * 70))
    const t = u * 70 - i
    return [lerp(linea[i][0], linea[i + 1][0], t), lerp(linea[i][1], linea[i + 1][1], t), 0]
  }
  a.agregar('pala', 'acero', lamina((u, v) => {
    const [x, y] = en(u)
    const w = v * 2 - 1
    // La de Miller es angosta y acanalada.
    return [x, y + (miller ? -3 * (1 - suave(Math.max(0, (u - 0.75) / 0.25))) : 0.9) * w * w, w * (miller ? 5.6 : 7.6) * tramos([[0, 1], [0.82, 1], [1, 0.62]])(u)]
  }, 70, 14, 1.5))
  // La punta termina en un reborde redondo, que no lastima.
  const [bx, by] = en(1)
  const mb = miller ? 3 : 4.6
  a.agregar('pala', 'acero', barra([[bx, by + 0.5, -mb], [bx, by, 0], [bx, by + 0.5, mb]], () => [1.5, 1.5], { ref: [1, 0, 0] }), bola(1.5, bx, by + 0.5, -mb), bola(1.5, bx, by + 0.5, mb))
  const alto = miller ? tramos([[0, 13], [0.2, 9.5], [0.8, 8], [0.93, 1.6], [1, 0.4]]) : tramos([[0, 15], [0.45, 14], [0.86, 3], [0.94, 0.4], [1, 0.2]])
  a.agregar('pala', 'acero', lamina((u, v) => { const [x, y] = en(u * 0.94); return [x, y - v * alto(u), miller ? -5 - 1.6 * Math.sin(Math.PI * v) : -6.6 + 0.8 * v] }, 60, 8, 1.3))
  a.agregar('pala', 'acero', lamina((u, v) => { const [x, y] = en(u * 0.88); return [x, y - alto(u), miller ? -5 + v * 5.5 * redondeo(u, 0.8) : -6 - v * 7 * redondeo(u, 0.8)] }, 60, 8, 1.3))
  a.agregar('pala', 'acero', caja(17, 12, 13, 21, -5, 0))
  const foco = new CylinderGeometry(1.5, 1.9, 7, 20)
  foco.rotateZ(-Math.PI / 2)
  const [fx, fy] = en(0.6)
  foco.translate(fx, fy - 3, -4.4)
  a.agregar('pala', 'oscuro', foco)
  a.agregar('pala', 'luz', bola(1.7, fx + 4, fy - 3, -4.4))

  a.ancla('mango', 'fijo', -2, 82, 15.5)
  a.ancla('encaje', 'fijo', 6, 2, 9.5)
  a.ancla('hoja', 'pala', en(0.36)[0], en(0.36)[1] + 2, 3)
  a.ancla('ala', 'pala', en(0.3)[0], en(0.3)[1] - 15.5, -8)
  a.ancla('foco', 'pala', fx + 5, fy - 5, -2)
  a.ancla('punta-trabajo', 'pala', bx + 1, by + 1, 0)
  a.ancla('apoyo-palma', 'fijo', -15, 44, 4)
  a.ancla('apoyo-pulgar', 'fijo', -6, 64, 15)
  a.ancla('apoyo-indice', 'fijo', 15.5, 26, 5)
  a.ancla('apoyo-medio', 'fijo', 15.5, 44, 5)
  a.ancla('apoyo-anular', 'fijo', 15.5, 62, 5)
  return acabar(a, m, {
    acostado: true,
    grupos: ['fijo', 'pala'],
    pose: (ap) => ({ fijo: QUIETO, pala: { pivote: eje, angulo: 1.42 * (1 - ap) } }),
  })
}

/** Cánula orofaríngea de Guedel: reborde, tramo recto para morder y curva que sigue la lengua. */
function guedel(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const x0 = -L * 0.48
  const curva = camino([[x0, 0, 0], [x0 + L * 0.2, 0, 0], [x0 + L * 0.42, -1, 0], [x0 + L * 0.64, -8, 0], [x0 + L * 0.82, -22, 0], [x0 + L * 0.93, -40, 0]], 70)
  const seccion = circulo(40).map(([u, v]): V2 => [Math.sign(u) * Math.abs(u) ** 0.6, Math.sign(v) * Math.abs(v) ** 0.8])
  // Tubo hueco y aplanado: pared de afuera y pared de adentro.
  const pared = (dw: number, dh: number) => lamina((u, v) => {
    const i = Math.min(69, Math.floor(u * 70))
    const t = u * 70 - i
    const p = [lerp(curva[i][0], curva[i + 1][0], t), lerp(curva[i][1], curva[i + 1][1], t)]
    const q = curva[Math.max(0, i - 1)]
    const n = curva[Math.min(70, i + 2)]
    const l = Math.hypot(n[0] - q[0], n[1] - q[1])
    const j = v * 40 + 30 // la costura queda por debajo
    const [c, d] = [seccion[Math.floor(j) % 40], seccion[(Math.floor(j) + 1) % 40]]
    const f = j - Math.floor(j)
    const [w, h] = [lerp(c[0], d[0], f) * dw, lerp(c[1], d[1], f) * dh]
    return [p[0] - ((n[1] - q[1]) / l) * h, p[1] + ((n[0] - q[0]) / l) * h, w]
  }, 70, 60, 1.4)
  a.agregar('fijo', 'silicona', pared(6.6, 4.6))
  // Refuerzo de color para morder y reborde que queda por fuera de los labios.
  a.agregar('fijo', 'plastico', barra(recta(x0 + 2, x0 + L * 0.27, 20), () => [7.6, 5.6], { perfil: seccion }))
  a.agregar('fijo', 'plastico', barra(recta(x0 - 2.6, x0 + 0.6, 6), () => [14.5, 10], { perfil: seccion }))
  a.agregar('fijo', 'oscuro', barra(recta(x0 - 2.75, x0 - 2.6, 2), () => [5.4, 3.5], { perfil: seccion }))
  a.ancla('reborde', 'fijo', x0 - 1, 11.5, 4)
  a.ancla('mordida', 'fijo', x0 + L * 0.15, 7.2, 3)
  a.ancla('curva', 'fijo', x0 + L * 0.66, -3, 3)
  a.ancla('punta-trabajo', 'fijo', curva[70][0], curva[70][1], 5)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 3, 9, 8)
  a.ancla('apoyo-indice', 'fijo', x0 + 3, -9, 8)
  return acabar(a, m, { acostado: true })
}

/** Cánula de traqueostomía con balón; el obturador sale siguiendo la curva del tubo. */
function traqueostomia(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const R = 46
  const r = 5.2
  // El tubo es un cuarto de círculo con centro en (0, −R).
  const arco = (t: number, rr = R): V3 => [rr * Math.sin(t), -R + rr * Math.cos(t), 0]
  const fin = 1.5
  a.agregar('fijo', 'silicona', lamina((u, v) => {
    const t = lerp(-0.12, fin, u)
    const g = v * Math.PI * 2 - Math.PI / 2
    const [x, y] = arco(t, R + r * Math.sin(g))
    return [x, y, r * Math.cos(g)]
  }, 60, 40, 1))
  // Conector de 15 mm y placa del cuello, con ojales para la cinta.
  a.agregar('fijo', 'plastico', torno(-19, -4, tramos([[0, 7.5], [0.8, 7.5], [1, 6.2]])))
  const media = (t: number) => lerp(9, 5.5, suave(Math.min(1, Math.abs(t) * 1.2)))
  a.agregar('fijo', 'silicona', lamina((u, v) => { const z = (u * 2 - 1) * 33; return [-2.4 - (z / 33) ** 2 * 7, (v * 2 - 1) * media(z / 33) * redondeo(Math.abs(z) / 33, 0.8), z] }, 50, 16, 1.7))
  for (const sg of [-1, 1]) { const o = new SphereGeometry(1, 20, 12); o.scale(1.1, 2.9, 1.3); o.translate(-7.6, 0, sg * 27); a.agregar('fijo', 'oscuro', o) }
  // Balón cerca de la punta y su línea para inflarlo.
  a.agregar('fijo', 'vidrio', lamina((u, v) => {
    const t = lerp(0.86, 1.36, u)
    const g = v * Math.PI * 2 - Math.PI / 2
    const rr = r + 0.4 + 5.6 * Math.sin(Math.PI * u) ** 0.6
    const [x, y] = arco(t, R + rr * Math.sin(g))
    return [x, y, rr * Math.cos(g)]
  }, 30, 40, 0.3))
  a.agregar('fijo', 'silicona', barra(camino([arco(0.9, R + r), arco(0.5, R + r + 1), [4, 8, 6], [-6, 13, 12], [-14, 4, 22], [-15, -12, 27], [-12, -22, 28]], 80), () => [0.8, 0.8], { perfil: circulo(12) }))
  const piloto = bola(4.4, 0)
  piloto.scale(0.75, 1.5, 0.75)
  piloto.translate(-12, -27, 28)
  a.agregar('fijo', 'vidrio', piloto)
  a.agregar('fijo', 'plastico', cilindroY(2.4, 2.4, -38, -33, -12, 28))
  // Obturador: varilla curva con la punta en oliva.
  const varilla: V3[] = Array.from({ length: 51 }, (_, i) => arco(lerp(-0.42, fin + 0.02, i / 50)))
  a.agregar('obturador', 'goma', barra(varilla, () => [2.4, 2.4]))
  const oliva = Array.from({ length: 31 }, (_, i): V3 => arco(lerp(fin - 0.06, fin + 0.2, i / 30)))
  a.agregar('obturador', 'goma', barra(oliva, (s) => { const q = 4.5 * redondeo(s, 0.3); return [q, q] }, { perfil: circulo(28) }))
  const [mx, my] = arco(-0.46)
  a.agregar('obturador', 'goma', barra([[mx, my, -9], [mx, my, 0], [mx, my, 9]], () => [2.6, 4.4], { ref: [1, 0, 0], perfil: circulo(24) }))
  a.ancla('conector', 'fijo', -14, 9.4, 0)
  a.ancla('placa', 'fijo', -6, 9, 20)
  a.ancla('tubo', 'fijo', ...arco(0.55, R + 7))
  a.ancla('balon', 'fijo', ...arco(1.1, R + 12.6))
  a.ancla('piloto', 'fijo', -9, -26, 33)
  a.ancla('obturador', 'obturador', mx - 1, my + 4, 9)
  a.ancla('punta-trabajo', 'fijo', ...arco(1.44, R + 7))
  a.ancla('apoyo-pulgar', 'obturador', mx - 4, my + 2, 0)
  a.ancla('apoyo-indice', 'fijo', -4, 9, 18)
  a.ancla('apoyo-medio', 'fijo', -4, 9, -18)
  return acabar(a, m, {
    grupos: ['fijo', 'obturador'],
    pose: (ap) => ({ fijo: QUIETO, obturador: { pivote: [0, -R], angulo: 1.05 * ap } }),
  })
}

// ─── Aparatos de forma propia ───────────────────────────────────────────────

export function aparato(m: Extract<ModeloInstrumento, { tipo: 'aparato' }>): InstrumentoConstruido {
  switch (m.forma) {
    case 'grapadora': return grapadora(m)
    case 'electrobisturi': return electrobisturi(m)
    case 'anoscopio': return anoscopio(m)
    case 'humby': return humby(m)
    case 'calibre': return calibre(m)
  }
}

/** Grapadora de piel desechable, de perfil: cuerpo, palanca y cabezal con la grapa. */
function grapadora(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const k = m.largoMm / 150
  const e = (pts: V2[]): V2[] => pts.map(([x, y]) => [x * k, y * k])
  a.agregar('fijo', 'silicona', placa(contornoSuave(e([[-74, 26], [-72, 38], [-40, 44], [10, 46], [48, 46], [68, 38], [75, 20], [76, 0], [72, -8], [62, -8], [58, 2], [52, 14], [36, 22], [0, 27], [-40, 26], [-64, 21]])), 17, 2.4))
  // Palanca que se aprieta con los dedos.
  a.agregar('palanca', 'plastico', placa(contornoSuave(e([[48, 26], [36, 30], [20, 24], [-10, 12], [-44, 4], [-68, -2], [-70, -9], [-60, -13], [-30, -9], [4, 0], [30, 10], [50, 17]])), 11.5, 2))
  a.agregar('fijo', 'oscuro', cilindroZ(3 * k, 17.6, 42 * k, 26 * k))
  // Cargador transparente, con la fila de grapas.
  a.agregar('fijo', 'acero', caja(5 * k, 34 * k, 14, 70 * k, 6 * k, 0, 0.06))
  for (let i = 0; i < 7; i++) a.agregar('fijo', 'oscuro', caja(5.4 * k, 1, 12, 70.2 * k + i * 0.1, (18 - i * 3.2) * k, 0, 0.06))
  // Grapa que asoma, abierta como una C.
  const y = -12.5 * k
  a.agregar('fijo', 'filo', barra([[71 * k, y - 3, -5.6], [71 * k, y, -5.2], [71 * k, y + 0.6, -4.6]], () => [0.4, 0.4]), barra([[71 * k, y + 0.6, -5.2], [71 * k, y + 0.6, 0], [71 * k, y + 0.6, 5.2]], () => [0.4, 0.4], { ref: [1, 0, 0] }), barra([[71 * k, y - 3, 5.6], [71 * k, y, 5.2], [71 * k, y + 0.6, 4.6]], () => [0.4, 0.4]))
  a.agregar('fijo', 'goma', placa(e([[66, -9], [76, -9], [71, -4]]), 1.4, 0.3, 8.6))
  a.ancla('cuerpo', 'fijo', -20 * k, 38 * k, 9.5)
  a.ancla('palanca', 'palanca', -40 * k, -3 * k, 7)
  a.ancla('cargador', 'fijo', 73 * k, 12 * k, 8)
  a.ancla('flecha', 'fijo', 66 * k, -4 * k, 10)
  a.ancla('punta-trabajo', 'fijo', 73 * k, y, 3)
  a.ancla('apoyo-palma', 'fijo', -50 * k, 44 * k, 0)
  a.ancla('apoyo-pulgar', 'fijo', 0, 48 * k, 4)
  a.ancla('apoyo-indice', 'palanca', -4 * k, -1 * k, 0)
  a.ancla('apoyo-medio', 'palanca', -24 * k, -9 * k, 0)
  a.ancla('apoyo-anular', 'palanca', -44 * k, -13 * k, 0)
  return acabar(a, m, {
    grupos: ['fijo', 'palanca'],
    pose: (ap) => ({ fijo: QUIETO, palanca: { pivote: [42 * k, 26 * k], angulo: -0.2 * (1 - ap) } }),
  })
}

/** Lápiz de electrobisturí: dos botones, electrodo de hoja y cable. */
function electrobisturi(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const xT = m.largoMm / 2
  const xB = xT - 34 // fin del cuerpo
  a.agregar('fijo', 'goma', barra(recta(x0 + 22, xB, 70), (s) => {
    const q = tramos([[0, 3.4], [0.12, 5], [0.6, 6], [0.86, 6.2], [0.95, 4.6], [1, 3]])(s)
    return [q, q * 0.95]
  }, { perfil: circulo(32) }))
  // Botón de adelante (corte) y de atrás (coagulación).
  const boton = (x: number, material: Material) => { const g = new SphereGeometry(1, 28, 16); g.scale(6.4, 1.9, 3.2); g.translate(x, 5.4, 0); a.agregar('fijo', material, g) }
  boton(xB - 25, 'amarillo')
  boton(xB - 41, 'azul')
  for (let x = xB - 13; x < xB - 5; x += 2) a.agregar('fijo', 'oscuro', cilindroX(5.4, 5.4, x, x + 0.7))
  a.agregar('fijo', 'plastico', torno(xB - 2, xB + 9, tramos([[0, 2.7], [0.5, 2.3], [1, 1.5]])))
  a.agregar('fijo', 'acero', cilindroX(1.1, 1.1, xB + 8, xB + 15))
  a.agregar('fijo', 'acero', barra(recta(xB + 13, xT, 24), (s) => [lerp(0.9, 0.4, suave(Math.min(1, s * 3))), tramos([[0, 0.9], [0.25, 1.9], [1, 1.9]])(s) * redondeo(s, 0.88)], { perfil: circulo(20) }))
  a.agregar('fijo', 'negro', torno(x0 + 13, x0 + 24, (s) => lerp(1.8, 3.2, s)), barra(camino([[x0 + 16, 0, 0], [x0 + 9, -0.8, 1], [x0 + 3, -2.6, 5], [x0, -4.4, 14]], 24), () => [1.5, 1.5]))
  a.ancla('corte', 'fijo', xB - 25, 8.6, 0)
  a.ancla('coagulacion', 'fijo', xB - 41, 8.6, 0)
  a.ancla('mango', 'fijo', x0 + 44, 7, 0)
  a.ancla('cable', 'fijo', x0 + 6, 1.8, 3)
  a.ancla('aislante', 'fijo', xB + 5, 3.6, 0)
  a.ancla('punta-trabajo', 'fijo', xT - 2, 3, 0)
  a.ancla('apoyo-indice', 'fijo', xB - 27, 9, 0)
  a.ancla('apoyo-pulgar', 'fijo', xB - 22, 0, 8)
  a.ancla('apoyo-medio', 'fijo', xB - 18, -3, -7.6)
  return acabar(a, m)
}

/** Anoscopio: tubo corto con mango y un obturador romo que se retira una vez dentro. */
function anoscopio(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const L = 70
  a.agregar('fijo', 'acero', tubo(11, 0, L, 0, 1, 9.5))
  a.agregar('fijo', 'acero', lamina((u, v) => { const t = v * Math.PI * 2; const r = lerp(11, 21, suave(u)); return [-u * 8, r * Math.sin(t), r * Math.cos(t)] }, 16, 48, 1))
  // Mango en ángulo con el tubo.
  a.agregar('fijo', 'acero', barra(camino([[-6, -18, 0], [-10, -30, 0], [-16, -58, 0], [-22, -88, 0]], 40), (s) => [lerp(5, 7.5, suave(s)) * redondeo(s, 0.94), 2.2], { perfil: circulo(24) }))
  a.agregar('obturador', 'acero', cilindroX(9.2, 8.4, -8, L - 1, 36), barra(recta(L - 1.1, L + 9, 20), (s) => { const q = 8.4 * redondeo(s, 0.05); return [q, q] }, { perfil: circulo(36) }))
  a.agregar('obturador', 'acero', torno(-25, -7, tramos([[0, 9], [0.25, 9.6], [0.45, 5], [1, 5]])))
  a.ancla('tubo', 'fijo', L * 0.5, 11.6, 0)
  a.ancla('reborde', 'fijo', -8, 22, 0)
  a.ancla('mango', 'fijo', -14, -56, 8)
  a.ancla('obturador', 'obturador', -20, 11, 0)
  a.ancla('punta-trabajo', 'obturador', L + 8, 3, 0)
  a.ancla('apoyo-pulgar', 'obturador', -27, 0, 0)
  a.ancla('apoyo-indice', 'fijo', -4, -24, 3)
  a.ancla('apoyo-medio', 'fijo', -8, -40, 3)
  a.ancla('apoyo-anular', 'fijo', -12, -56, 3)
  return acabar(a, m, { grupos: ['fijo', 'obturador'], pose: (ap) => ({ fijo: QUIETO, obturador: { ...QUIETO, desplazamiento: [-95 * ap, 0, 0] } }) })
}

/** Cuchillo de Humby: hoja larga y un rodillo delante del filo, que regula el grosor del injerto. */
function humby(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const x0 = -m.largoMm / 2
  const x1 = m.largoMm / 2
  const xH = x0 + 118 // comienzo de la hoja
  a.agregar('fijo', 'acero', barra(recta(x0, xH - 8, 60), (s) => { const f = tramos([[0, 8.5], [0.3, 10], [0.8, 8.8], [1, 7]])(s) * redondeo(1 - s, 0.95); return [f * 0.62, f] }, { perfil: circulo(28) }))
  for (let x = x0 + 22; x < xH - 28; x += 5) a.agregar('fijo', 'oscuro', caja(1.2, 13, 0.4, x, 0, 6.1))
  // Lomo que sostiene la hoja, y la hoja con su filo hacia −Y.
  a.agregar('fijo', 'acero', caja(x1 - xH + 12, 9, 4.4, (xH - 12 + x1) / 2, 7, 0))
  a.agregar('fijo', 'hoja', caja(x1 - xH - 6, 17, 0.8, (xH + x1) / 2, -2, -0.6))
  a.agregar('fijo', 'filo', placa([[xH + 3, -10], [x1 - 3, -10], [x1 - 3, -13.4], [xH + 3, -13.4]], 0.44, 0.1, -0.6))
  // Rodillo y sus brazos: se acercan o se alejan de la hoja.
  a.agregar('rodillo', 'acero', cilindroX(2.7, 2.7, xH + 1, x1 - 1, 28).translate(0, -12.6, 5.2))
  for (const x of [xH - 1, x1 + 1]) {
    a.agregar('rodillo', 'acero', barra(camino([[x, 8, 4], [x, 0, 5.4], [x, -12.6, 5.2]], 14), () => [2.2, 1.5], { ref: [1, 0, 0], perfil: CUADRADA, aristas: true }))
    a.agregar('fijo', 'dorado', cilindroZ(4.2, 5, x, 8, 7.4))
    for (let k = 0; k < 14; k++) { const t = (k / 14) * Math.PI * 2; a.agregar('fijo', 'oscuro', caja(0.5, 0.5, 4.4, x + 4.2 * Math.cos(t), 8 + 4.2 * Math.sin(t), 7.4)) }
  }
  a.ancla('mango', 'fijo', x0 + 54, 0, 7.6)
  a.ancla('hoja', 'fijo', lerp(xH, x1, 0.6), 3, 3.4)
  a.ancla('filo', 'fijo', lerp(xH, x1, 0.4), -16, 0)
  a.ancla('rodillo', 'rodillo', lerp(xH, x1, 0.75), -12.6, 9)
  a.ancla('tornillo', 'fijo', x1 + 1, 11, 11)
  a.ancla('apoyo-palma', 'fijo', x0 + 34, 3, 9)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 78, 11, 3)
  a.ancla('apoyo-indice', 'fijo', x0 + 90, -2, 8)
  a.ancla('apoyo-medio', 'fijo', x0 + 66, -11.5, 0)
  // El rodillo se separa de la hoja hacia +Z.
  return acabar(a, m, { acostado: true, grupos: ['fijo', 'rodillo'], pose: (ap) => ({ fijo: QUIETO, rodillo: { ...QUIETO, desplazamiento: [0, -0.6 * ap, 2.6 * ap] } }) })
}

/** Calibre de Castroviejo: dos puntas y una escala en arco de 0 a 20 mm. */
function calibre(m: ModeloInstrumento): InstrumentoConstruido {
  const a = new Armado()
  const xT = m.largoMm * 0.56
  const x0 = xT - m.largoMm
  const eje: V2 = [-6, 0]
  const brazo = xT - eje[0]
  const maximo = Math.asin(20 / brazo)
  // Brazo fijo: lleva el mango y la escala.
  a.agregar('fijo', 'acero', barrido(50, (s) => [lerp(eje[0], xT, s), -lerp(2.2, 0, s)], (s) => lerp(4.4, 0.6, s ** 1.3), (s) => lerp(1.8, 0.8, s)))
  a.agregar('movil', 'acero', barrido(50, (s) => [lerp(eje[0], xT, s), lerp(2.2, 0.35, s)], (s) => lerp(4.4, 0.6, s ** 1.3), (s) => lerp(1.8, 0.8, s)))
  a.agregar('fijo', 'acero', barrido(40, (s) => [lerp(eje[0], x0, s), -lerp(2.2, 3, s)], (s) => tramos([[0, 4.4], [0.4, 6], [1, 5.4]])(s) * redondeo(s, 0.94), () => 2))
  for (let x = x0 + 5; x < x0 + 24; x += 1.6) a.agregar('fijo', 'oscuro', caja(0.5, 4.4, 0.2, x, -3, 1.05))
  // Arco graduado, centrado en el eje de giro. Queda debajo del brazo móvil.
  const rA = 25
  const en = (t: number, r: number): V2 => [eje[0] + r * Math.cos(t), eje[1] + r * Math.sin(t)]
  a.agregar('fijo', 'acero', lamina((u, v) => { const [x, y] = en(lerp(-0.12, maximo + 0.24, u), rA + (v * 2 - 1) * 4); return [x, y, -1.7] }, 40, 6, 0.8))
  for (let mm = 0; mm <= 20; mm++) {
    const t = Math.asin(mm / brazo) + 0.09
    const largo = mm % 5 === 0 ? 3.4 : 2
    const [x, y] = en(t, rA + 4 - largo / 2)
    a.agregar('fijo', 'negro', caja(largo, 0.16, 0.1, x, y, -1.25, t))
  }
  a.agregar('fijo', 'acero', cilindroZ(3, 5, eje[0], eje[1]))
  a.agregar('fijo', 'oscuro', caja(4.4, 0.6, 0.3, eje[0], eje[1], 2.5, 0.6))
  // Tornillo que fija la medida.
  a.agregar('movil', 'dorado', cilindroZ(2.4, 4, ...en(0.075, rA), 1.4))
  a.ancla('punta-trabajo', 'movil', xT, 1.8, 0.8)
  a.ancla('escala', 'fijo', ...en(maximo + 0.14, rA), 0)
  a.ancla('tornillo', 'movil', ...en(0.075, rA), 4.4)
  a.ancla('articulacion', 'fijo', eje[0], eje[1], 3.6)
  a.ancla('mango', 'fijo', x0 + 14, -3, 2.4)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 18, -1, 3.4)
  a.ancla('apoyo-indice', 'fijo', x0 + 24, 2, -3)
  a.ancla('apoyo-medio', 'fijo', x0 + 14, -6.6, -2.4)
  return acabar(a, m, {
    acostado: true,
    grupos: ['fijo', 'movil'],
    pose: (ap) => ({ fijo: QUIETO, movil: { pivote: eje, angulo: maximo * ap } }),
  })
}
