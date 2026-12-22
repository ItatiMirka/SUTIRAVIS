import { ajustarHomografia, aplicar, distancia, escalaLocal, type Homografia, type Punto } from './geometria'
import { esquinasMarca, TARJETA } from './marcador'
import { buscarMarcas } from './marcas'

/** Imagen RGBA, como la que entrega un canvas. */
export interface Imagen {
  width: number
  height: number
  data: Uint8ClampedArray
}

export type MotivoFallo = 'sin-marcas' | 'faltan-marcas' | 'lejos' | 'movida' | 'inclinada' | 'doblada'

export const TEXTO_FALLO: Record<MotivoFallo, string> = {
  'sin-marcas': 'No se encontró la tarjeta en la foto. Tienen que verse las cuatro marcas negras de las esquinas, sin brillos ni sombras fuertes encima.',
  'faltan-marcas': 'No se ven bien todas las marcas de la tarjeta. Saca los cabos de hilo, los dedos y el instrumental de encima de las esquinas.',
  lejos: 'La tarjeta sale muy pequeña. Acércate hasta que la tarjeta ocupe casi toda la foto.',
  movida: 'La foto salió movida o fuera de foco. Toca la pantalla sobre la sutura para enfocar y sostén firme el celular.',
  inclinada: 'La foto está muy inclinada. Toma la foto desde arriba, con el celular paralelo a la tarjeta.',
  doblada: 'La tarjeta parece doblada o levantada. Apóyala plana, a la misma altura que la sutura.',
}

export interface Calidad {
  /** Píxeles de la foto por milímetro. */
  pxPorMm: number
  /** Inclinación aproximada de la cámara respecto de la tarjeta, en grados. */
  inclinacion: number
  /** Ancho del borde de las marcas, en mm: crece si la foto está movida. */
  borrosidadMm: number
  /** Error medio con que las esquinas calzan en la tarjeta, en mm. */
  errorMm: number
}

export type Deteccion =
  | { ok: true; aFoto: Homografia; calidad: Calidad }
  | { ok: false; motivo: MotivoFallo; calidad?: Calidad }

/** Con menos que esto no se mide: se pide otra foto. */
export const LIMITES = { pxPorMm: 6, inclinacion: 30, borrosidadMm: 0.8, errorMm: 0.3 }

/** Ancho al que se reduce la foto para buscar las marcas; las esquinas se afinan en la foto completa. */
const ANCHO_BUSQUEDA = [1200, 700]

function reducir(img: Imagen, ancho: number): { img: Imagen; k: number } {
  const k = Math.max(1, Math.round(Math.max(img.width, img.height) / ancho))
  if (k === 1) return { img, k }
  const w = Math.floor(img.width / k)
  const h = Math.floor(img.height / k)
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          const o = ((y * k + j) * img.width + x * k + i) * 4
          r += img.data[o]
          g += img.data[o + 1]
          b += img.data[o + 2]
        }
      const o = (y * w + x) * 4
      data[o] = r / (k * k)
      data[o + 1] = g / (k * k)
      data[o + 2] = b / (k * k)
      data[o + 3] = 255
    }
  return { img: { width: w, height: h, data }, k }
}

function gris(img: Imagen, x: number, y: number): number {
  const x0 = Math.min(img.width - 2, Math.max(0, Math.floor(x)))
  const y0 = Math.min(img.height - 2, Math.max(0, Math.floor(y)))
  const fx = Math.min(1, Math.max(0, x - x0))
  const fy = Math.min(1, Math.max(0, y - y0))
  const v = (i: number, j: number) => {
    const o = ((y0 + j) * img.width + x0 + i) * 4
    return 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]
  }
  return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy
}

const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]

/** Recta que mejor pasa por los puntos: centro y dirección. */
function ajustarRecta(ps: Punto[]): { c: Punto; d: Punto } {
  const c = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length }
  let xx = 0
  let xy = 0
  let yy = 0
  for (const p of ps) {
    xx += (p.x - c.x) ** 2
    xy += (p.x - c.x) * (p.y - c.y)
    yy += (p.y - c.y) ** 2
  }
  const a = Math.atan2(2 * xy, xx - yy) / 2
  return { c, d: { x: Math.cos(a), y: Math.sin(a) } }
}

/**
 * Afina las esquinas de una marca: busca el borde negro-blanco a lo largo de cada
 * lado, ajusta una recta por lado y las cruza. También mide qué tan ancho es el borde.
 */
function afinarMarca(img: Imagen, esquinas: Punto[], radio: number): { esquinas: Punto[]; anchoBorde: number } | null {
  const rectas: { c: Punto; d: Punto }[] = []
  const anchos: number[] = []
  for (let l = 0; l < 4; l++) {
    const a = esquinas[l]
    const b = esquinas[(l + 1) % 4]
    const largo = distancia(a, b)
    // Normal hacia afuera (esquinas en sentido horario con y hacia abajo).
    const n = { x: (b.y - a.y) / largo, y: -(b.x - a.x) / largo }
    const bordes: Punto[] = []
    const M = 24
    for (let m = 0; m < M; m++) {
      const u = 0.12 + (0.76 * m) / (M - 1)
      const p = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }
      const paso = 0.5
      const perfil: number[] = []
      for (let r = -radio; r <= radio; r += paso) perfil.push(gris(img, p.x + n.x * r, p.y + n.y * r))
      let mejor = 0
      let im = -1
      for (let i = 1; i < perfil.length - 1; i++) {
        const g = (perfil[i + 1] - perfil[i - 1]) / (2 * paso)
        if (g > mejor) {
          mejor = g
          im = i
        }
      }
      const rango = Math.max(...perfil) - Math.min(...perfil)
      if (im < 0 || rango < 25) continue
      // Posición donde el perfil cruza la mitad entre negro y blanco, junto al mayor cambio.
      const medio = (Math.max(...perfil) + Math.min(...perfil)) / 2
      let i0 = im
      while (i0 > 0 && perfil[i0] > medio) i0--
      while (i0 < perfil.length - 2 && perfil[i0 + 1] < medio) i0++
      const f = (medio - perfil[i0]) / (perfil[i0 + 1] - perfil[i0] || 1)
      const r = -radio + (i0 + Math.min(1, Math.max(0, f))) * paso
      bordes.push({ x: p.x + n.x * r, y: p.y + n.y * r })
      anchos.push(rango / mejor)
    }
    if (bordes.length < M / 2) return null
    // Dos pasadas: la segunda descarta los puntos que se apartan (un hilo o una sombra encima).
    let recta = ajustarRecta(bordes)
    const lejos = (p: Punto) => Math.abs((p.x - recta.c.x) * recta.d.y - (p.y - recta.c.y) * recta.d.x)
    const lim = Math.max(0.6, 2.5 * mediana(bordes.map(lejos)))
    const buenos = bordes.filter((p) => lejos(p) <= lim)
    if (buenos.length >= 6) recta = ajustarRecta(buenos)
    rectas.push(recta)
  }
  const cruces: Punto[] = []
  for (let i = 0; i < 4; i++) {
    const r = rectas[(i + 3) % 4]
    const s = rectas[i]
    const det = r.d.x * s.d.y - r.d.y * s.d.x
    if (Math.abs(det) < 0.2) return null
    const t = ((s.c.x - r.c.x) * s.d.y - (s.c.y - r.c.y) * s.d.x) / det
    const p = { x: r.c.x + r.d.x * t, y: r.c.y + r.d.y * t }
    if (distancia(p, esquinas[i]) > radio * 1.5) return null
    cruces.push(p)
  }
  return { esquinas: cruces, anchoBorde: mediana(anchos) }
}

/** Busca la tarjeta en la foto. Si algo no permite medir con confianza, dice qué. */
export function detectarTarjeta(img: Imagen): Deteccion {
  const halladas = new Map<number, { esquinas: Punto[]; radio: number }>()
  for (const ancho of ANCHO_BUSQUEDA) {
    const { img: chica, k } = reducir(img, ancho)
    for (const [id, aproximadas] of buscarMarcas(chica)) {
      if (halladas.has(id)) continue
      const esquinas = aproximadas.map((c) => ({ x: (c.x + 0.5) * k - 0.5, y: (c.y + 0.5) * k - 0.5 }))
      const lado = distancia(esquinas[0], esquinas[1])
      halladas.set(id, { esquinas, radio: Math.max(4, 2 * k, lado * 0.1) })
    }
    if (halladas.size === 4) break
  }
  if (halladas.size === 0) return { ok: false, motivo: 'sin-marcas' }

  const mm: Punto[] = []
  const px: Punto[] = []
  const anchos: number[] = []
  let marcas = 0
  for (const [id, m] of halladas) {
    const r = afinarMarca(img, m.esquinas, m.radio)
    if (!r) continue
    marcas++
    mm.push(...esquinasMarca(id))
    px.push(...r.esquinas)
    anchos.push(r.anchoBorde)
  }
  if (marcas < 4) return { ok: false, motivo: 'faltan-marcas' }

  const aFoto = ajustarHomografia(mm, px)
  const aMm = ajustarHomografia(px, mm)
  if (!aFoto || !aMm) return { ok: false, motivo: 'sin-marcas' }
  const centro = { x: TARJETA.ancho / 2, y: TARJETA.alto / 2 }
  const e = escalaLocal(aFoto, centro)
  const calidad: Calidad = {
    pxPorMm: e.menor,
    inclinacion: (Math.acos(Math.min(1, e.menor / e.mayor)) * 180) / Math.PI,
    borrosidadMm: mediana(anchos) / Math.sqrt(e.mayor * e.menor),
    errorMm: Math.sqrt(px.reduce((s, p, i) => s + distancia(aplicar(aMm, p), mm[i]) ** 2, 0) / px.length),
  }
  const motivo: MotivoFallo | null =
    calidad.inclinacion > LIMITES.inclinacion ? 'inclinada'
    : calidad.pxPorMm < LIMITES.pxPorMm ? 'lejos'
    : calidad.borrosidadMm > LIMITES.borrosidadMm ? 'movida'
    : calidad.errorMm > LIMITES.errorMm ? 'doblada'
    : null
  return motivo ? { ok: false, motivo, calidad } : { ok: true, aFoto, calidad }
}

/** Píxeles por milímetro de la vista enderezada. */
export const PPM = 12

/** Endereza la ventana de la tarjeta: devuelve la sutura vista desde arriba, a escala PPM. */
export function rectificarVentana(img: Imagen, aFoto: Homografia): Imagen {
  const v = TARJETA.ventana
  const w = v.ancho * PPM
  const h = v.alto * PPM
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = aplicar(aFoto, { x: v.x + (x + 0.5) / PPM, y: v.y + (y + 0.5) / PPM })
      const o = (y * w + x) * 4
      const x0 = Math.floor(p.x)
      const y0 = Math.floor(p.y)
      if (x0 < 0 || y0 < 0 || x0 >= img.width - 1 || y0 >= img.height - 1) {
        data.set([255, 255, 255, 255], o)
        continue
      }
      const fx = p.x - x0
      const fy = p.y - y0
      const i = (y0 * img.width + x0) * 4
      const s = img.width * 4
      for (let c = 0; c < 3; c++) {
        data[o + c] =
          (img.data[i + c] * (1 - fx) + img.data[i + 4 + c] * fx) * (1 - fy) +
          (img.data[i + s + c] * (1 - fx) + img.data[i + s + 4 + c] * fx) * fy
      }
      data[o + 3] = 255
    }
  return { width: w, height: h, data }
}
