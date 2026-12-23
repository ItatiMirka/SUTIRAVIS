import type { Linea } from './interpretar'

/**
 * Lectura de texto dentro del navegador con los modelos PP-OCRv4 (PaddleOCR).
 * Aquí está la geometría, sin depender del motor: encontrar los renglones en el mapa
 * de probabilidad, enderezarlos y pasar la salida del reconocedor a texto.
 */

export interface Foto {
  data: Uint8ClampedArray
  width: number
  height: number
}

/** Un renglón: rectángulo girado, en píxeles de la foto. */
export interface Renglon {
  cx: number
  cy: number
  ancho: number
  alto: number
  angulo: number
}

/** Corre un modelo con un tensor de 1 × 3 × alto × ancho. */
export type Modelo = (datos: Float32Array, alto: number, ancho: number) => Promise<{ datos: Float32Array; dims: readonly number[] }>

export interface LineaLeida extends Linea {
  /** Las cuatro esquinas sobre la foto original, en % de su ancho y de su alto. */
  esquinas: [number, number][]
}

const LADO_DETECCION = 1280
const UMBRAL_PIXEL = 0.3
const UMBRAL_RENGLON = 0.55
const EXPANSION = 1.6
const ALTO_LINEA = 48
const ANCHO_LINEA_MAX = 960
const CONFIANZA_MIN = 0.5

/** Muestra la foto en (x, y) promediando un cuadro de n × n puntos separados `paso`. */
function muestrear(f: Foto, x: number, y: number, ux: number, uy: number, paso: number, n: number, sal: number[]) {
  sal[0] = sal[1] = sal[2] = 0
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      const da = ((a + 0.5) / n - 0.5) * paso
      const db = ((b + 0.5) / n - 0.5) * paso
      const px = Math.min(f.width - 1.001, Math.max(0, x + da * ux - db * uy))
      const py = Math.min(f.height - 1.001, Math.max(0, y + da * uy + db * ux))
      const x0 = px | 0, y0 = py | 0
      const fx = px - x0, fy = py - y0
      const i = (y0 * f.width + x0) * 4
      const j = i + f.width * 4
      for (let c = 0; c < 3; c++) {
        sal[c] += (f.data[i + c] * (1 - fx) + f.data[i + 4 + c] * fx) * (1 - fy) + (f.data[j + c] * (1 - fx) + f.data[j + 4 + c] * fx) * fy
      }
    }
  }
  for (let c = 0; c < 3; c++) sal[c] /= n * n
}

const MEDIA = [0.485, 0.456, 0.406]
const DESVIO = [0.229, 0.224, 0.225]

/** La foto entera, reducida, como la espera el detector (canales en orden BGR). */
export function tensorDeteccion(f: Foto): { datos: Float32Array; ancho: number; alto: number } {
  // Las fotos pequeñas se amplían: el detector pierde las letras de pocos píxeles.
  const k = Math.min(2, LADO_DETECCION / Math.max(f.width, f.height))
  const ancho = Math.max(32, Math.round((f.width * k) / 32) * 32)
  const alto = Math.max(32, Math.round((f.height * k) / 32) * 32)
  const datos = new Float32Array(3 * ancho * alto)
  const ex = f.width / ancho, ey = f.height / alto
  const n = Math.max(1, Math.min(4, Math.round(ex)))
  const s = [0, 0, 0]
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      muestrear(f, (x + 0.5) * ex - 0.5, (y + 0.5) * ey - 0.5, 1, 0, ex, n, s)
      const p = y * ancho + x
      for (let c = 0; c < 3; c++) datos[c * ancho * alto + p] = (s[2 - c] / 255 - MEDIA[c]) / DESVIO[c]
    }
  }
  return { datos, ancho, alto }
}

type Punto = [number, number]

function envolvente(puntos: Punto[]): Punto[] {
  const p = [...puntos].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const giro = (o: Punto, a: Punto, b: Punto) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const mitad = (lista: Punto[]) => {
    const r: Punto[] = []
    for (const q of lista) {
      while (r.length >= 2 && giro(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop()
      r.push(q)
    }
    r.pop()
    return r
  }
  return [...mitad(p), ...mitad(p.reverse())]
}

/** Rectángulo girado de menor área que contiene los puntos, con `ancho` ≥ `alto`. */
export function rectanguloMinimo(puntos: Punto[]): Renglon {
  const h = envolvente(puntos)
  let mejor: Renglon | null = null
  for (let i = 0; i < h.length; i++) {
    const b = h[(i + 1) % h.length]
    const ang = Math.atan2(b[1] - h[i][1], b[0] - h[i][0])
    const c = Math.cos(ang), s = Math.sin(ang)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (const [x, y] of h) {
      const u = x * c + y * s, v = -x * s + y * c
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
    const ancho = u1 - u0 + 1, alto = v1 - v0 + 1
    if (!mejor || ancho * alto < mejor.ancho * mejor.alto) {
      const u = (u0 + u1) / 2, v = (v0 + v1) / 2
      mejor = { cx: u * c - v * s, cy: u * s + v * c, ancho, alto, angulo: ang }
    }
  }
  const r = mejor ?? { cx: puntos[0][0], cy: puntos[0][1], ancho: 1, alto: 1, angulo: 0 }
  return r.alto > r.ancho ? girarEje(r, 1) : r
}

/** El mismo rectángulo, leído con el eje girado `cuartos` × 90°. */
export function girarEje(r: Renglon, cuartos: number): Renglon {
  const impar = Math.abs(cuartos) % 2 === 1
  return { ...r, ancho: impar ? r.alto : r.ancho, alto: impar ? r.ancho : r.alto, angulo: r.angulo + (cuartos * Math.PI) / 2 }
}

/** Renglones a partir del mapa de probabilidad del detector, en píxeles de la foto. */
export function buscarRenglones(mapa: Float32Array, ancho: number, alto: number, f: Foto): Renglon[] {
  const visto = new Uint8Array(ancho * alto)
  const pila: number[] = []
  const renglones: Renglon[] = []
  const ex = f.width / ancho, ey = f.height / alto
  for (let i0 = 0; i0 < mapa.length; i0++) {
    if (visto[i0] || mapa[i0] < UMBRAL_PIXEL) continue
    visto[i0] = 1
    pila.push(i0)
    let suma = 0, n = 0
    const borde: Punto[] = []
    while (pila.length > 0) {
      const i = pila.pop()!
      const x = i % ancho, y = (i - x) / ancho
      suma += mapa[i]
      n++
      let interior = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy
          if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= ancho || ny >= alto) continue
          const j = ny * ancho + nx
          if (mapa[j] < UMBRAL_PIXEL) continue
          interior++
          if (!visto[j]) { visto[j] = 1; pila.push(j) }
        }
      }
      if (interior < 8) borde.push([x, y])
    }
    if (n < 12 || suma / n < UMBRAL_RENGLON) continue
    const r = rectanguloMinimo(borde)
    if (r.alto < 2) continue
    // El detector marca el centro de las letras: se amplía hasta cubrirlas.
    const d = (r.ancho * r.alto * EXPANSION) / (2 * (r.ancho + r.alto))
    renglones.push({
      cx: (r.cx + 0.5) * ex, cy: (r.cy + 0.5) * ey,
      ancho: (r.ancho + 2 * d) * ex, alto: (r.alto + 2 * d) * ey,
      angulo: r.angulo,
    })
  }
  return renglones
}

/** Recorta y endereza un renglón para el reconocedor. */
export function tensorRenglon(f: Foto, r: Renglon): { datos: Float32Array; ancho: number } {
  const ancho = Math.max(32, Math.min(ANCHO_LINEA_MAX, Math.round((ALTO_LINEA * r.ancho) / r.alto)))
  const datos = new Float32Array(3 * ALTO_LINEA * ancho)
  const ux = Math.cos(r.angulo), uy = Math.sin(r.angulo)
  const eu = r.ancho / ancho, ev = r.alto / ALTO_LINEA
  const n = Math.max(1, Math.min(4, Math.round(ev)))
  const s = [0, 0, 0]
  for (let y = 0; y < ALTO_LINEA; y++) {
    for (let x = 0; x < ancho; x++) {
      const u = (x + 0.5) * eu - r.ancho / 2
      const v = (y + 0.5) * ev - r.alto / 2
      muestrear(f, r.cx + u * ux - v * uy, r.cy + u * uy + v * ux, ux, uy, ev, n, s)
      for (let c = 0; c < 3; c++) datos[(c * ALTO_LINEA + y) * ancho + x] = s[2 - c] / 127.5 - 1
    }
  }
  return { datos, ancho }
}

export interface Alfabeto {
  caracteres: string[]
  /** Posiciones que se aceptan: el modelo también sabe chino, que en un envase solo aparece por error. */
  permitidos: number[]
}

export function crearAlfabeto(texto: string): Alfabeto {
  // La posición 0 es «sin letra» y la última, el espacio.
  const caracteres = ['', ...texto.replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' ']
  const permitidos = caracteres.flatMap((c, i) => (i === 0 || /^[ -~°®½¼éÉáÁóÓíÍúÚñÑüÜ]$/.test(c) ? [i] : []))
  return { caracteres, permitidos }
}

/** Pasa la salida del reconocedor a texto, quitando repeticiones y vacíos (CTC). */
export function descifrar(datos: Float32Array, pasos: number, clases: number, a: Alfabeto): { texto: string; confianza: number } {
  let texto = '', suma = 0, n = 0, previo = 0
  for (let t = 0; t < pasos; t++) {
    let mejor = 0, p = -1
    for (const k of a.permitidos) {
      const v = datos[t * clases + k]
      if (v > p) { p = v; mejor = k }
    }
    if (mejor !== 0 && mejor !== previo) { texto += a.caracteres[mejor]; suma += p; n++ }
    previo = mejor
  }
  return { texto: texto.trim(), confianza: n ? suma / n : 0 }
}

const normal = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Dirección de la mayoría de los renglones largos, sin saber todavía si están cabeza abajo. */
export function direccionComun(rs: Renglon[]): number {
  const largos = rs.filter((r) => r.ancho > 2.5 * r.alto)
  let c = 0, s = 0
  // Con el ángulo doblado, un renglón y el mismo cabeza abajo cuentan igual.
  for (const r of largos) { c += r.ancho * Math.cos(2 * r.angulo); s += r.ancho * Math.sin(2 * r.angulo) }
  return largos.length === 0 ? 0 : Math.atan2(s, c) / 2
}

/** Gira el eje del renglón para que se lea en la dirección dada. */
export function orientar(r: Renglon, direccion: number): Renglon {
  let mejor = r, dif = Infinity
  for (let q = 0; q < 4; q++) {
    const g = girarEje(r, q)
    const d = Math.abs(normal(g.angulo - direccion))
    if (d < dif) { dif = d; mejor = g }
  }
  return mejor
}

/** Lee todo el texto de la foto. `avance` recibe cuántos renglones van y cuántos hay. */
export async function leerTexto(
  f: Foto, detectar: Modelo, reconocer: Modelo, a: Alfabeto, avance: (hechos: number, total: number) => void = () => {},
): Promise<LineaLeida[]> {
  const e = tensorDeteccion(f)
  const mapa = await detectar(e.datos, e.alto, e.ancho)
  const renglones = buscarRenglones(mapa.datos, e.ancho, e.alto, f)
  if (renglones.length === 0) return []

  const leer = async (r: Renglon) => {
    const { datos, ancho } = tensorRenglon(f, r)
    const s = await reconocer(datos, ALTO_LINEA, ancho)
    return descifrar(s.datos, s.dims[1], s.dims[2], a)
  }

  // ¿Está cabeza abajo? Se leen los renglones más largos de las dos maneras y se vota.
  let direccion = direccionComun(renglones)
  const muestra = renglones.filter((r) => r.ancho > 2.5 * r.alto).sort((p, q) => q.ancho - p.ancho).slice(0, 5)
  let votos = 0
  for (const r of muestra) {
    const derecho = await leer(orientar(r, direccion))
    const reves = await leer(orientar(r, direccion + Math.PI))
    votos += derecho.confianza - reves.confianza
  }
  if (votos < 0) direccion = normal(direccion + Math.PI)

  const c = Math.cos(direccion), s = Math.sin(direccion)
  const unidad = 100 / Math.max(f.width, f.height)
  const lineas: LineaLeida[] = []
  for (const [i, r] of renglones.entries()) {
    avance(i, renglones.length)
    let g = orientar(r, direccion)
    let l: { texto: string; confianza: number }
    if (g.alto > 2.5 * g.ancho) {
      // Un renglón atravesado: se prueba de los dos lados.
      const g1 = girarEje(g, 1), g2 = girarEje(g, -1)
      const l1 = await leer(g1), l2 = await leer(g2)
      ;[g, l] = l1.confianza >= l2.confianza ? [g1, l1] : [g2, l2]
    } else l = await leer(g)
    if (l.confianza < CONFIANZA_MIN || l.texto === '') continue

    const cu = Math.cos(g.angulo), su = Math.sin(g.angulo)
    const esquinas = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([p, q]) => {
      const u = (p * g.ancho) / 2, v = (q * g.alto) / 2
      return [g.cx + u * cu - v * su, g.cy + u * su + v * cu] as Punto
    })
    // La caja se mide con el envase derecho, para saber qué está a la derecha y qué abajo.
    const us = esquinas.map(([x, y]) => (x * c + y * s) * unidad)
    const vs = esquinas.map(([x, y]) => (-x * s + y * c) * unidad)
    lineas.push({
      ...l,
      caja: { x: Math.min(...us), y: Math.min(...vs), ancho: Math.max(...us) - Math.min(...us), alto: Math.max(...vs) - Math.min(...vs) },
      esquinas: esquinas.map(([x, y]) => [(100 * x) / f.width, (100 * y) / f.height]),
    })
  }
  avance(renglones.length, renglones.length)
  return lineas.sort((p, q) => p.caja.y - q.caja.y || p.caja.x - q.caja.x)
}
