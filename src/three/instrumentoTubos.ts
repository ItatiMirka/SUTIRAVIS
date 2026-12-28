import { SphereGeometry, Vector3, type BufferGeometry } from 'three'
import type { ModeloInstrumento } from '../content/schema'
import { cilindroX } from './instrumentoDental'
import { acabar, bola, cilindroZ, QUIETO, recta, torno } from './instrumentoEndoscopico'
import { Armado, barra, caja, camino, circulo, lamina, lerp, redondeo, suave, tramos, type InstrumentoConstruido, type Material, type V3 } from './instrumentoPiezas'

// Tubos blandos y drenajes: Penrose, drenaje con pera, sonda nasogástrica,
// tubo de tórax, tubo endotraqueal, mascarilla laríngea, cánula nasofaríngea,
// sonda de Tiemann, catéter doble J y catéter de Fogarty. Descansan acostados
// sobre la mesa (plano XY, con Z hacia arriba). En mm.

type Tubo = Extract<ModeloInstrumento, { tipo: 'tubo' }>

export function tuboBlando(m: Tubo): InstrumentoConstruido {
  switch (m.forma) {
    case 'penrose': return penrose(m)
    case 'jackson-pratt': return jacksonPratt(m)
    case 'nasogastrica': return nasogastrica(m)
    case 'torax': return torax(m)
    case 'endotraqueal': return endotraqueal(m)
    case 'mascarilla-laringea': return mascarillaLaringea(m)
    case 'nasofaringea': return nasofaringea(m)
    case 'tiemann': return tiemann(m)
    case 'doble-j': return dobleJ(m)
    case 'fogarty': return fogarty(m)
  }
}

// ─── Piezas de los tubos ────────────────────────────────────────────────────

/** Punto, dirección y costado de una línea acostada, con s entre 0 y 1. */
function marcoEn(eje: V3[], s: number): { p: Vector3; t: Vector3; lado: Vector3; arriba: Vector3 } {
  const n = eje.length - 1
  const k = Math.min(n - 1e-6, Math.max(0, s * n))
  const i = Math.floor(k)
  const v = (j: number) => new Vector3(...eje[Math.min(n, Math.max(0, j))])
  const p = v(i).lerp(v(i + 1), k - i)
  const t = v(i + 1).sub(v(i - 1)).lerp(v(i + 2).sub(v(i)), k - i).normalize()
  const lado = new Vector3(0, 0, 1).cross(t).normalize()
  return { p, t, lado, arriba: t.clone().cross(lado) }
}

/** Punto de la superficie de un tubo: `g` es el ángulo desde arriba. */
function enTubo(eje: V3[], s: number, g: number, w: number, h = w): V3 {
  const { p, lado, arriba } = marcoEn(eje, s)
  return p.addScaledVector(lado, w * Math.sin(g)).addScaledVector(arriba, h * Math.cos(g)).toArray() as V3
}

/** Tubo hueco: se ve la luz en los extremos. `bisel` es la parte del largo que se corta en ángulo. */
function hueco(eje: V3[], tam: (s: number) => [number, number], grosor: number, bisel = 0, nu = 90): BufferGeometry {
  return lamina((u, v) => {
    const g = v * Math.PI * 2 + Math.PI // la costura queda por debajo
    const s = u * (1 - (bisel * (1 + Math.cos(g))) / 2)
    const [w, h] = tam(s)
    return enTubo(eje, s, g, w - grosor / 2, h - grosor / 2)
  }, nu, 32, grosor)
}

/** Agujero sobre la pared del tubo: una mancha oscura que sigue su curva. */
function agujero(eje: V3[], s: number, g: number, r: number, largo: number, ancho: number): BufferGeometry {
  const total = eje.reduce((d, p, i) => (i ? d + new Vector3(...p).distanceTo(new Vector3(...eje[i - 1])) : 0), 0)
  return lamina((u, v) => {
    const q = Math.max(0.02, u)
    const t = v * Math.PI * 2
    return enTubo(eje, s + (q * largo * Math.cos(t)) / 2 / total, g + (q * ancho * Math.sin(t)) / 2 / r, r + 0.05)
  }, 6, 28, 0.06)
}

/** Raya a lo largo del tubo (la línea que se ve en la radiografía). */
function raya(eje: V3[], s0: number, s1: number, g: number, r: number, ancho = 0.8): BufferGeometry {
  return lamina((u, v) => enTubo(eje, lerp(s0, s1, u), g + ((v * 2 - 1) * ancho) / 2 / r, r + 0.04), Math.max(20, Math.round(eje.length * (s1 - s0))), 3, 0.08)
}

/** Marca en anillo. */
const anilloEn = (eje: V3[], s: number, r: number, largo: number): BufferGeometry => {
  const n = eje.length - 1
  return hueco([0, 1, 2, 3].map((i) => marcoEn(eje, s + ((i / 3 - 0.5) * largo) / n).p.toArray() as V3), () => [r + 0.12, r + 0.12], 0.14, 0, 3)
}

const redonda = (r: number): ((s: number) => [number, number]) => () => [r, r]

/** Balón ovalado alrededor de una línea. */
function balonEn(eje: V3[], s0: number, s1: number, r: number, R: number, material: Material, a: Armado, grupo: string) {
  a.agregar(grupo, material, lamina((u, v) => {
    const g = v * Math.PI * 2 + Math.PI
    const q = r + 0.15 + (R - r) * Math.sin(Math.PI * u) ** 0.55
    return enTubo(eje, lerp(s0, s1, u), g, q)
  }, 32, 40, 0.25))
}

/** Balón piloto con su válvula: avisa si el de adentro está inflado. */
function piloto(a: Armado, x: number, y: number, z: number, giro: number) {
  const g = new SphereGeometry(1, 28, 20)
  g.scale(8.5, 4.6, 3.4)
  const v = cilindroX(2.3, 2.3, 7.5, 15)
  const t = cilindroX(3, 3, 15, 17)
  for (const q of [g, v, t]) { q.rotateZ(giro); q.translate(x, y, z) }
  a.agregar('fijo', 'globo', g)
  a.agregar('fijo', 'azul', v, t)
}

/** Conector de 15 mm: por aquí se une al respirador o a la bolsa. */
function conector15(a: Armado, x: number, y: number, z: number, giro: number, r: number) {
  const g = [torno(-22, -8, (s) => lerp(7.4, 7.7, s)), torno(-8, -5.4, redondaT(9.4)), torno(-5.4, 5, (s) => lerp(r + 0.6, r - 0.9, s))]
  const boca = cilindroX(6, 6, -22.1, -21.9, 32)
  for (const q of [...g, boca]) { q.rotateZ(giro); q.translate(x, y, z) }
  a.agregar('fijo', 'azul', ...g)
  a.agregar('fijo', 'oscuro', boca)
}
const redondaT = (r: number) => (s: number) => r * redondeo(Math.abs(s - 0.5) * 2, 0.8)

const angulo = (eje: V3[], s: number) => { const { t } = marcoEn(eje, s); return Math.atan2(t.y, t.x) }

// ─── Drenajes ───────────────────────────────────────────────────────────────

/** Penrose: cinta tubular de látex, blanda y aplastada, abierta en las dos puntas. */
function penrose(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const x0 = -L / 2
  const eje = camino([[x0, -8, 2.6], [x0 + L * 0.25, 9, 2], [x0 + L * 0.5, 0, 2], [x0 + L * 0.75, -11, 2], [L / 2, 2, 2.6]], 120)
  // Se abre un poco en las puntas; en el medio, las paredes casi se tocan.
  const alto = (s: number) => lerp(2.5, 1.3, suave(Math.min(1, Math.min(s, 1 - s) / 0.12)))
  a.agregar('fijo', 'latex', hueco(eje, (s) => [7 - (alto(s) - 1.3) * 0.6, alto(s)], 0.5, 0, 110))
  a.ancla('punta-trabajo', 'fijo', L / 2 - 4, 2, 6)
  a.ancla('extremo-libre', 'fijo', x0 + 4, -7, 6)
  a.ancla('cuerpo', 'fijo', 0, 0, 5)
  a.ancla('apoyo-pulgar', 'fijo', x0 + 34, 4, 6)
  a.ancla('apoyo-indice', 'fijo', x0 + 42, 12, 1)
  return acabar(a, m, { acostado: true })
}

/** Jackson-Pratt: pera transparente que se comprime, tubo y drenaje plano con orificios. */
function jacksonPratt(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const x0 = -L / 2
  const xB = x0 + 38 // centro de la pera
  const yB = -26
  const R = 26
  const forma = (t: number) => 1 - 0.1 * Math.cos(t) // más ancha en el fondo
  a.agregar('pera', 'vidrio', lamina((u, v) => {
    const t = u * Math.PI
    const g = v * Math.PI * 2
    const r = R * Math.sin(t) ** 0.8 * forma(Math.PI - t)
    return [xB - 36 * Math.cos(t), yB + r * Math.cos(g), r * Math.sin(g)]
  }, 40, 48, 0.9))
  // Costura que rodea la pera y escala de volumen.
  a.agregar('pera', 'silicona', barra(Array.from({ length: 61 }, (_, i): V3 => { const t = lerp(0.12, Math.PI - 0.12, i / 60); return [xB - 36 * Math.cos(t), yB, R * Math.sin(t) ** 0.8 * forma(Math.PI - t) + 0.2] }), () => [0.5, 0.35]))
  for (let i = 0; i < 4; i++) a.agregar('pera', 'negro', caja(0.5, 7, 0.2, xB - 14 + i * 10, yB + 5, Math.sqrt(R * R * 0.93 - 25) + 0.2))
  // Cuello con dos bocas: la del tubo y la de vaciado, con su tapón.
  const xC = xB + 35
  a.agregar('fijo', 'silicona', torno(xC - 3, xC + 7, tramos([[0, 10], [0.4, 9.5], [1, 8]])).translate(0, yB, 0))
  a.agregar('fijo', 'silicona', barra(camino([[xC + 4, yB - 4, 0], [xC + 13, yB - 6, 2], [xC + 17, yB - 8, 4]], 16), () => [3.4, 3.4]))
  a.agregar('fijo', 'azul', bola(4.4, xC + 19, yB - 9, 5))
  // Tubo que sale hacia la herida.
  const eje = camino([[xC + 5, yB + 4, 0], [xC + 22, yB + 6, 0], [xC + 52, yB - 2, -4], [xC + 80, yB + 14, -6], [xC + 66, yB + 44, -6], [xC + 34, yB + 52, -6], [xC + 14, yB + 60, -6], [xC + 24, yB + 74, -6], [xC + 52, yB + 74, -6]], 150)
  a.agregar('fijo', 'pvc', barra(eje, redonda(2.4), { perfil: circulo(20) }))
  // Drenaje plano, blanco, con orificios en las dos caras.
  const xD = xC + 50
  const x1 = L / 2
  a.agregar('fijo', 'silicona', barra(recta(xD, x1, 40).map(([x]): V3 => [x, yB + 74, -6]), (s) => [lerp(2.4, 1.9, Math.min(1, s * 8)), lerp(2.8, 5, suave(Math.min(1, s * 8))) * redondeo(s, 0.96)], { perfil: circulo(28).map(([u, v]) => [Math.sign(u) * Math.abs(u) ** 0.6, v]) }))
  for (let x = xD + 12; x < x1 - 4; x += 6) for (const y of [-2.2, 2.2]) a.agregar('fijo', 'oscuro', cilindroZ(0.85, 0.3, x + (y > 0 ? 3 : 0), yB + 74 + y, -4.05))
  a.ancla('pera', 'pera', xB, yB, R + 2)
  a.ancla('tapon', 'fijo', xC + 19, yB - 9, 10)
  a.ancla('tubo', 'fijo', xC + 80, yB + 16, -2)
  a.ancla('punta-trabajo', 'fijo', x1 - 12, yB + 74, -2)
  a.ancla('apoyo-pulgar', 'pera', xB, yB + R, 2)
  a.ancla('apoyo-indice', 'pera', xB + 8, yB - R, 2)
  a.ancla('apoyo-medio', 'pera', xB - 10, yB - R, 2)
  return acabar(a, m, { acostado: true, grupos: ['fijo', 'pera'], pose: (ap) => ({ fijo: QUIETO, pera: { pivote: [0, yB], angulo: 0, escala: [1, lerp(1, 0.42, ap), 1] } }) })
}

/** Sonda nasogástrica de doble luz (Salem): enrollada, con marcas, orificios y la vía de aire azul. */
function nasogastrica(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 2.7
  const R = L * 0.24
  // Dos vueltas en espiral, un poco más altas donde se cruzan.
  const pts: V3[] = [[-L / 2 + 26, -R * 0.62, r], [-L / 2 + 60, -R * 0.86, r]]
  for (let i = 0; i <= 34; i++) {
    const t = -Math.PI / 2 - 0.25 + (i / 34) * Math.PI * 4.1
    const q = lerp(R * 1.02, R * 0.72, i / 34)
    pts.push([-L * 0.02 + q * 1.35 * Math.cos(t), q * Math.sin(t), r + (i > 17 ? 0 : 0)])
  }
  pts.push([L * 0.32, -R * 0.35, r + 5.4], [L / 2 - 26, -R * 0.2, r + 3], [L / 2, -R * 0.08, r])
  const eje = camino(pts, 420)
  a.agregar('fijo', 'pvc', barra(eje, (s) => { const q = r * redondeo(s, 0.995); return [q, q] }, { perfil: circulo(22) }))
  a.agregar('fijo', 'azul', raya(eje, 0.01, 0.985, 0.5, r, 0.8))
  for (const [i, s] of [0.988, 0.977, 0.966, 0.955, 0.944].entries()) a.agregar('fijo', 'oscuro', agujero(eje, s, i % 2 ? -0.75 : 0.95, r, 4.2, 2))
  for (const s of [0.5, 0.58, 0.66, 0.74]) a.agregar('fijo', 'negro', anilloEn(eje, s, r, 1.2))
  // Conector de aspiración y vía de aire.
  const [x0, y0] = eje[0]
  const giro = angulo(eje, 0)
  const con = [torno(-26, -2, tramos([[0, 3.6], [0.4, 4.4], [0.5, 5], [1, 4.4]])), torno(-3, 6, (s) => lerp(4.4, r + 0.2, s))]
  for (const g of con) { g.rotateZ(giro); g.translate(x0, y0, r + 1) }
  a.agregar('fijo', 'silicona', ...con)
  const aire = camino([[x0 + 6, y0 + 1, r + 1], [x0 + 1, y0 + 10, r], [x0 - 10, y0 + 24, r], [x0 - 12, y0 + 42, r], [x0 + 2, y0 + 54, r]], 60)
  a.agregar('fijo', 'azul', barra(aire, redonda(1.7)), hueco([[x0 - 1, y0 + 52, r], [x0 + 5, y0 + 56, r], [x0 + 12, y0 + 60.6, r]], (s) => [lerp(2.2, 3.4, s), lerp(2.2, 3.4, s)], 0.6, 0, 12))
  const en = (s: number, dz = 4): V3 => { const p = eje[Math.round(s * 420)]; return [p[0], p[1], p[2] + dz] }
  a.ancla('conector', 'fijo', x0 - 12, y0 + 2, r + 7)
  a.ancla('via-aire', 'fijo', x0 - 12, y0 + 34, r + 4)
  a.ancla('marcas', 'fijo', ...en(0.66))
  a.ancla('ojos', 'fijo', ...en(0.96, 5))
  a.ancla('punta-trabajo', 'fijo', ...en(1))
  a.ancla('apoyo-pulgar', 'fijo', ...en(0.925, 5))
  a.ancla('apoyo-indice', 'fijo', eje[380][0], eje[380][1] - 5, eje[380][2])
  return acabar(a, m, { acostado: true })
}

/** Tubo de tórax: grueso y transparente, con orificios, raya radiopaca y marcas de profundidad. */
function torax(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 4.7 // 28 Fr
  const x0 = -L / 2
  const eje = camino([[x0, -16, r], [x0 + L * 0.16, -12, r], [x0 + L * 0.42, 8, r], [x0 + L * 0.7, 16, r], [x0 + L * 0.88, 9, r], [L / 2, -2, r]], 240)
  a.agregar('fijo', 'pvc', hueco(eje, (s) => { const q = tramos([[0, r * 1.5], [0.05, r * 1.35], [0.12, r], [0.985, r], [1, r * 0.72]])(s); return [q, q] }, 1.1, 0, 200))
  // La raya se corta en el último orificio: así se ubica en la radiografía.
  const ojos = [0.965, 0.93, 0.895, 0.86, 0.8]
  a.agregar('fijo', 'azul', raya(eje, 0.13, ojos[4] - 0.022, 0.15, r, 1.3), raya(eje, ojos[4] + 0.022, 0.985, 0.15, r, 1.3))
  ojos.forEach((s, i) => a.agregar('fijo', 'oscuro', agujero(eje, s, i === 4 ? 0.15 : i % 2 ? -0.85 : 0.95, r, 8, 3.6)))
  for (let i = 0; i < 6; i++) a.agregar('fijo', 'negro', raya(eje, 0.36 + i * 0.065, 0.3625 + i * 0.065, -0.45, r, 3))
  const en = (s: number, dz = r + 1): V3 => { const p = eje[Math.round(s * 240)]; return [p[0], p[1], p[2] + dz] }
  a.ancla('extremo-conexion', 'fijo', ...en(0.03, 8))
  a.ancla('linea', 'fijo', ...en(0.25))
  a.ancla('marcas', 'fijo', ...en(0.55))
  a.ancla('ojo-centinela', 'fijo', ...en(ojos[4]))
  a.ancla('ojos', 'fijo', ...en(0.91))
  a.ancla('punta-trabajo', 'fijo', ...en(1))
  a.ancla('apoyo-pulgar', 'fijo', ...en(0.7, r + 2))
  a.ancla('apoyo-indice', 'fijo', eje[176][0], eje[176][1] - r - 2, r)
  a.ancla('apoyo-medio', 'fijo', eje[164][0], eje[164][1] - r - 2, r)
  return acabar(a, m, { acostado: true })
}

// ─── Vía aérea ──────────────────────────────────────────────────────────────

/** Tubo endotraqueal: curvo, con bisel, ojo de Murphy, balón y conector de 15 mm. */
function endotraqueal(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 5.3
  const z = 13
  // Arco de círculo de cuerda L, con el lado cóncavo hacia −Y.
  const xi = -L / 2 + 24
  const media = (L / 2 - xi) / 2
  const cx = (L / 2 + xi) / 2
  const R = media / Math.sin(0.92)
  const eje: V3[] = Array.from({ length: 201 }, (_, i) => { const t = lerp(-0.92, 0.92, i / 200); return [cx + R * Math.sin(t), R * Math.cos(t) - R * 0.8, z] })
  a.agregar('fijo', 'pvc', hueco(eje, redonda(r), 1.3, 0.05, 160))
  a.agregar('fijo', 'azul', raya(eje, 0.02, 0.95, 0.1, r, 0.9))
  a.agregar('fijo', 'oscuro', agujero(eje, 0.94, -0.9, r, 7, 4))
  for (let i = 0; i < 6; i++) a.agregar('fijo', 'negro', raya(eje, 0.36 + i * 0.05, 0.363 + i * 0.05, -0.55, r, 3.4))
  a.agregar('fijo', 'negro', anilloEn(eje, 0.71, r, 1.6))
  balonEn(eje, 0.78, 0.9, r, 12.4, 'globo', a, 'balon')
  const [px, py] = eje[0]
  conector15(a, px, py, z, angulo(eje, 0), r)
  // Línea fina para inflar el balón: corre pegada al tubo y se separa cerca del conector.
  const borde = [0.78, 0.62, 0.46, 0.32].map((s) => enTubo(eje, s, -Math.PI / 2, r + 0.5))
  a.agregar('fijo', 'pvc', barra(camino([...borde, [px + 44, py - 18, 7], [px + 26, py - 40, 4], [px + 34, py - 62, 4]], 90), redonda(0.8), { perfil: circulo(12) }))
  piloto(a, px + 38, py - 69, 4, -1)
  const en = (s: number, dz = r + 1): V3 => { const p = eje[Math.round(s * 200)]; return [p[0], p[1], z + dz] }
  const cB = eje[168]
  a.ancla('conector', 'fijo', px - 9, py - 14, z + 9)
  a.ancla('piloto', 'fijo', px + 38, py - 69, 9)
  a.ancla('marcas', 'fijo', ...en(0.48))
  a.ancla('balon', 'balon', cB[0], cB[1], z + 13)
  a.ancla('ojo-murphy', 'fijo', ...en(0.945, r + 3))
  a.ancla('punta-trabajo', 'fijo', ...en(1))
  a.ancla('apoyo-pulgar', 'fijo', ...en(0.3, r + 2))
  a.ancla('apoyo-indice', 'fijo', eje[56][0] - 4, eje[56][1] + r + 3, z)
  a.ancla('apoyo-medio', 'fijo', eje[70][0] - 4, eje[70][1] + r + 3, z)
  return acabar(a, m, {
    acostado: true,
    grupos: ['fijo', 'balon'],
    pose: (ap) => { const e = lerp(0.44, 1, ap); return { fijo: QUIETO, balon: { pivote: [cB[0], cB[1]], angulo: 0, escala: [lerp(0.8, 1, ap), e, e], desplazamiento: [0, 0, z * (1 - e)] } } },
  })
}

/** Mascarilla laríngea: descansa sobre el dorso, con el hueco hacia arriba y el tubo que sube. */
function mascarillaLaringea(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const x1 = L / 2
  const largo = 98 // de la mascarilla
  const xc = x1 - largo / 2
  // Contorno del borde inflable: ancho hacia la base y en punta adelante.
  const borde = (t: number, k = 1): [number, number] => {
    const c = Math.cos(t)
    return [xc + (largo / 2 - 7) * k * c, 21 * k * Math.sin(t) * (1 - 0.32 * c) ]
  }
  const alza = (x: number) => 9 + 5 * suave(Math.max(0, (x - xc) / (largo / 2)))
  a.agregar('borde', 'pvc', lamina((u, v) => {
    const t = u * Math.PI * 2 + Math.PI
    const g = v * Math.PI * 2
    const [x, z] = borde(t)
    const [nx, nz] = [Math.cos(t), Math.sin(t)]
    const q = 6.6
    return [x + nx * q * Math.cos(g), alza(x) + q * 0.95 * Math.sin(g), z + nz * q * Math.cos(g)]
  }, 90, 24, 0.5))
  // Fondo del cuenco, con dos barras que impiden que la epiglotis tape el tubo.
  a.agregar('fijo', 'silicona', lamina((u, v) => { const k = Math.max(0.03, u) * 0.93; const [x, z] = borde(v * Math.PI * 2, k); return [x, lerp(3, alza(x) - 1.5, u ** 2.4), z] }, 18, 60, 1.4))
  const boca = new SphereGeometry(1, 28, 16)
  boca.scale(13, 0.7, 8)
  boca.translate(xc - 14, 4.2, 0)
  a.agregar('fijo', 'oscuro', boca)
  for (const z of [-2.8, 2.8]) a.agregar('fijo', 'silicona', barra([[xc - 28, 5.6, z], [xc - 14, 6, z], [xc, 5.4, z]], () => [1.1, 0.8]))
  // Tubo: nace del dorso y sube en arco.
  const x0 = -L / 2
  const eje = camino([[xc - 12, 2.6, 0], [xc - 34, 5, 0], [xc - 56, 14, 0], [x0 + 46, 42, 0], [x0 + 20, 78, 0], [x0 + 13, 104, 0]], 100)
  a.agregar('fijo', 'pvc', barra(eje, (s) => { const q = lerp(7.4, 7.8, s); return [q, q * Math.min(1, 0.55 + s * 3)] }, { perfil: circulo(32) }))
  a.agregar('fijo', 'negro', barra(eje.slice(30, 96).map(([x, y], i, l): V3 => { const p = l[Math.min(l.length - 1, i + 1)]; const q = l[Math.max(0, i - 1)]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); return [x + ((p[1] - q[1]) / d) * 7.7, y - ((p[0] - q[0]) / d) * 7.7, 0] }), () => [0.7, 0.25]))
  const [px, py] = eje[100]
  conector15(a, px, py, 0, angulo(eje, 1) + Math.PI, 7.6)
  a.agregar('fijo', 'pvc', barra(camino([[xc - largo / 2 + 8, 14, 9], [xc - 58, 22, 13], [x0 + 52, 46, 13], [x0 + 46, 62, 17], [x0 + 56, 48, 26], [x0 + 60, 28, 30]], 70), redonda(0.9), { perfil: circulo(12) }))
  piloto(a, x0 + 63, 19, 30, -1.25)
  const [qx, qy] = eje[34]
  a.ancla('conector', 'fijo', px - 9, py + 14, 0)
  a.ancla('tubo', 'fijo', qx - 3, qy - 2, 9)
  a.ancla('piloto', 'fijo', x0 + 63, 17, 36)
  a.ancla('borde', 'borde', xc, 17, 20)
  a.ancla('barras', 'fijo', xc - 14, 8, 0)
  a.ancla('punta-trabajo', 'borde', x1 - 5, 18, 0)
  a.ancla('apoyo-indice', 'fijo', xc - 46, 21, 0)
  a.ancla('apoyo-pulgar', 'fijo', xc - 62, 13, 9)
  a.ancla('apoyo-medio', 'fijo', xc - 62, 13, -9)
  return acabar(a, m, { grupos: ['fijo', 'borde'], pose: (ap) => ({ fijo: QUIETO, borde: { pivote: [xc, 10], angulo: 0, escala: [1, lerp(0.45, 1, ap), 1], desplazamiento: [0, lerp(-2.4, 0, ap), 0] } }) })
}

/** Cánula nasofaríngea: tubo blando y curvo, con reborde en trompeta y punta en bisel. */
function nasofaringea(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 4.6
  const z = 11
  const eje = camino([[-L / 2, 9, z], [-L * 0.3, 12, z], [-L * 0.08, 11, z], [L * 0.16, 4, z], [L * 0.36, -9, z], [L / 2, -24, z]], 140)
  a.agregar('fijo', 'latex', hueco(eje, (s) => { const q = tramos([[0, 11], [0.035, 9.4], [0.1, 5.6], [0.17, r], [1, r]])(s); return [q, q] }, 1.1, 0.075, 140))
  a.ancla('reborde', 'fijo', -L / 2 + 1, 20, z + 3)
  a.ancla('cuerpo', 'fijo', 0, 9, z + r + 1)
  a.ancla('punta-trabajo', 'fijo', L / 2 - 2, -22, z + r)
  a.ancla('apoyo-pulgar', 'fijo', -L / 2 + 22, 11, z + r + 2)
  a.ancla('apoyo-indice', 'fijo', -L / 2 + 22, 4, z - r)
  return acabar(a, m, { acostado: true })
}

// ─── Vías urinarias y vasos ─────────────────────────────────────────────────

/** Sonda de Tiemann: recta, con la punta fina y acodada hacia arriba. */
function tiemann(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 2.6
  const x0 = -L / 2
  const eje = camino([[x0 + 30, 0, r], [x0 + L * 0.28, 8, r], [x0 + L * 0.55, 3, r], [x0 + L * 0.8, -6, r], [L / 2 - 26, -7, r], [L / 2 - 15, -5, r], [L / 2 - 6, 2, r], [L / 2, 9, r]], 260)
  // La punta se afina y termina en una pequeña oliva.
  const grueso = tramos([[0, r], [0.93, r], [0.975, 1.5], [0.988, 1.75], [1, 0.5]])
  a.agregar('fijo', 'latex', barra(eje, (s) => [grueso(s), grueso(s)], { perfil: circulo(24) }))
  for (const [s, g] of [[0.915, 0.9], [0.893, -0.9]]) a.agregar('fijo', 'oscuro', agujero(eje, s, g, r, 5.4, 2))
  a.agregar('fijo', 'latex', barra(camino([[x0, -3, r + 2], [x0 + 12, -2, r + 1], [x0 + 32, 0.4, r]], 40), (s) => { const q = tramos([[0, 5.8], [0.12, 5.3], [0.6, 4], [1, r]])(s); return [q, q] }, { perfil: circulo(28) }))
  a.agregar('fijo', 'oscuro', cilindroX(4.4, 4.4, x0 - 0.2, x0 + 0.2, 28).translate(0, -3, r + 2))
  // Lengüeta del embudo: marca hacia dónde mira la punta.
  a.agregar('fijo', 'latex', caja(12, 2, 2, x0 + 9, 4.4, r + 1.6))
  a.ancla('embudo', 'fijo', x0 + 5, -6, r + 8)
  a.ancla('guia', 'fijo', x0 + 9, 6.5, r + 3)
  a.ancla('cuerpo', 'fijo', 0, 4, r + 4)
  a.ancla('ojos', 'fijo', ...enTubo(eje, 0.905, 0, r + 1.4))
  a.ancla('punta-trabajo', 'fijo', L / 2 - 1, 10, r + 2)
  a.ancla('apoyo-pulgar', 'fijo', L / 2 - 62, -5, r * 2 + 2)
  a.ancla('apoyo-indice', 'fijo', L / 2 - 58, -10, r)
  return acabar(a, m, { acostado: true })
}

/** Catéter doble J: tubo fino con un rizo en cada punta. */
function dobleJ(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 1.05
  const R = 9.5
  const x = L / 2 - R
  const pts: V3[] = []
  // Rizo de la izquierda (vejiga), tramo recto y rizo de la derecha (riñón).
  for (let i = 0; i <= 26; i++) { const t = Math.PI / 2 + (1 - i / 26) * Math.PI * 1.75; pts.push([-x + R * Math.cos(t), -R + R * Math.sin(t), r + 2.2 * Math.max(0, 1 - i / 6)]) }
  for (const k of [-0.6, -0.2, 0.2, 0.6]) pts.push([x * k, 2 * Math.sin(k * 3), r])
  for (let i = 0; i <= 26; i++) { const t = -Math.PI / 2 + (i / 26) * Math.PI * 1.75; pts.push([x + R * Math.cos(t), R + R * Math.sin(t), r + 2.2 * Math.max(0, i / 26 - 0.77) * 4]) }
  const eje = camino(pts, 420)
  a.agregar('fijo', 'azul', barra(eje, (s) => { const q = r * redondeo(Math.abs(s - 0.5) * 2, 0.992); return [q, q] }, { perfil: circulo(16) }))
  for (let s = 0.03; s < 0.98; s += 0.034) if (s < 0.17 || s > 0.8 || Math.round(s / 0.034) % 2) a.agregar('fijo', 'negro', agujero(eje, s, Math.round(s / 0.034) % 2 ? 0.5 : -0.5, r, 1.7, 0.9))
  a.ancla('punta-trabajo', 'fijo', x + R, R, 4)
  a.ancla('rizo-vejiga', 'fijo', -x - R, -R, 4)
  a.ancla('cuerpo', 'fijo', 0, 0, 3.4)
  a.ancla('orificios', 'fijo', x * 0.62, 2, 3.4)
  a.ancla('apoyo-pulgar', 'fijo', -x * 0.55, 1, 4)
  a.ancla('apoyo-indice', 'fijo', -x * 0.5, -5, 1)
  return acabar(a, m, { acostado: true })
}

/** Catéter de Fogarty: muy fino, con un globo en la punta que arrastra el coágulo. */
function fogarty(m: Tubo): InstrumentoConstruido {
  const a = new Armado()
  const L = m.largoMm
  const r = 0.85
  const zG = 6
  const R = L * 0.17
  const pts: V3[] = [[-L / 2 + 34, -R * 0.55, 3.4], [-L / 2 + 54, -R * 0.75, r]]
  for (let i = 0; i <= 22; i++) { const t = -Math.PI / 2 - 0.15 + (i / 22) * (Math.PI * 2 + 0.3); pts.push([-L * 0.04 + R * 1.25 * Math.cos(t), R * Math.sin(t), r + (i > 19 ? (i - 19) * 0.9 : 0)]) }
  pts.push([L * 0.2, -R * 0.72, r + 1], [L / 2 - 38, -R * 0.36, zG * 0.7], [L / 2 - 14, -R * 0.16, zG], [L / 2, -R * 0.05, zG])
  const eje = camino(pts, 420)
  a.agregar('fijo', 'latex', barra(eje, (s) => { const q = r * redondeo(s, 0.997); return [q, q] }, { perfil: circulo(16) }))
  for (const s of [0.45, 0.55, 0.65]) a.agregar('fijo', 'negro', anilloEn(eje, s, r, 2))
  const largo = 1 - 14 / 420
  const c = marcoEn(eje, largo - 0.008).p
  const g = new SphereGeometry(5.8, 40, 28)
  g.scale(1.05, 1, 1)
  g.translate(c.x, c.y, zG)
  a.agregar('globo', 'globo', g)
  // Empalme donde se conecta la jeringa del globo.
  const [px, py] = eje[0]
  const giro = angulo(eje, 0)
  const con = [torno(-24, -10, tramos([[0, 3.4], [0.2, 3.4], [0.3, 2.7], [1, 2.4]])), torno(-10, 5, tramos([[0, 2.4], [1, 1.1]]))]
  const aletas = [caja(9, 9, 1.4, -14, 0, 0)]
  for (const q of [...con, ...aletas]) { q.rotateZ(giro); q.translate(px, py, 3.4) }
  a.agregar('fijo', 'amarillo', ...con, ...aletas)
  a.ancla('conexion', 'fijo', px - 18, py + 4, 9)
  a.ancla('cuerpo', 'fijo', -L * 0.04, R, 4)
  a.ancla('marcas', 'fijo', eje[231][0], eje[231][1], 5)
  a.ancla('globo', 'globo', c.x, c.y, zG * 2.1)
  a.ancla('punta-trabajo', 'fijo', L / 2, eje[420][1], zG + 2.4)
  a.ancla('apoyo-pulgar', 'fijo', eje[368][0], eje[368][1], eje[368][2] + 3)
  a.ancla('apoyo-indice', 'fijo', eje[362][0], eje[362][1] - 5, eje[362][2])
  return acabar(a, m, {
    acostado: true,
    grupos: ['fijo', 'globo'],
    pose: (ap) => { const e = lerp(0.2, 1, ap); return { fijo: QUIETO, globo: { pivote: [c.x, c.y], angulo: 0, escala: [lerp(0.7, 1, ap), e, e], desplazamiento: [0, 0, zG * (1 - e)] } } },
  })
}

