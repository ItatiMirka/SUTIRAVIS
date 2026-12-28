import { BufferAttribute, BufferGeometry, Vector3, type CanvasTexture } from 'three'
import type { Cierre, Empuje, Herida, Tejido } from '../nudos/motor'
import { ANCHO_Z, CAPAS, deformar, fondo, seccion as seccionDe } from '../nudos/tejido'
import { azar, celdas, lienzo, mapaColor, mapaNormales, nubes, ruido, texturaDe, type Campo, type Textura } from './texturas'

// Mallas del tejido: la superficie de cada lado con la pared de la herida, y
// las caras de corte con sus capas. Todas se deforman con src/nudos/tejido.ts.

const MARGEN = 14

/** Una malla cuyos puntos se guardan en reposo (x, y, z0) y se recolocan al deformar. */
export interface Malla {
  geometria: BufferGeometry
  /** x, y, z0 de cada punto con la herida en reposo. */
  base: Float32Array
  lado: 1 | -1
}

const tmp = new Vector3()

export function deformarMalla(m: Malla, h: Herida, cierre: Cierre[], empuje: Empuje[], normales = true) {
  const pos = m.geometria.getAttribute('position') as BufferAttribute
  const a = pos.array as Float32Array
  const b = m.base
  for (let i = 0; i < a.length; i += 3) {
    deformar(h, cierre, empuje, b[i], b[i + 1], b[i + 2], m.lado, tmp)
    a[i] = tmp.x
    a[i + 1] = tmp.y
    a[i + 2] = tmp.z
  }
  pos.needsUpdate = true
  if (normales) m.geometria.computeVertexNormals()
  m.geometria.computeBoundingSphere()
}

/** Rejilla de nu × nv puntos; `punto` da x, y, z0 y `uv` la textura. */
function rejilla(nu: number, nv: number, lado: 1 | -1, invertir: boolean, punto: (i: number, j: number) => [number, number, number], uv: (p: [number, number, number]) => [number, number], color?: (p: [number, number, number]) => [number, number, number]): Malla {
  const base = new Float32Array(nu * nv * 3)
  const uvs = new Float32Array(nu * nv * 2)
  const colores = color ? new Float32Array(nu * nv * 3) : null
  const idx: number[] = []
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const k = i * nv + j
      const p = punto(i, j)
      base.set(p, k * 3)
      uvs.set(uv(p), k * 2)
      if (color) colores!.set(color(p), k * 3)
      if (i < nu - 1 && j < nv - 1) {
        const [a, b, c, d] = [k, k + 1, k + nv, k + nv + 1]
        if (invertir) idx.push(a, c, b, b, c, d)
        else idx.push(a, b, c, b, d, c)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(base.slice(), 3))
  g.setAttribute('uv', new BufferAttribute(uvs, 2))
  if (colores) g.setAttribute('color', new BufferAttribute(colores, 3))
  g.setIndex(idx)
  return { geometria: g, base, lado }
}

/** Distancias al borde, muy juntas cerca de la herida. */
const FILAS_Z = [0, 0.12, 0.28, 0.5, 0.8, 1.15, 1.55, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.6, 9.3, 10.2, 11.5, 13, 15, 17.5, 20, ANCHO_Z]

/** Cerca de la herida el tejido está enrojecido; lejos, el tono varía un poco para que la textura no se note repetida. */
function irritado(h: Herida, x: number, z: number): [number, number, number] {
  const fuera = Math.max(0, h.desde - x, x - h.hasta)
  const borde = h.forma === 'circular' || h.forma === 'ovalada' ? 0.3 : 0.55
  const vario = 0.5 + 0.25 * Math.sin(x * 0.31 + 1.3 * Math.sin(z * 0.17)) + 0.25 * Math.sin(z * 0.27 + 1.7 * Math.sin(x * 0.13 + 2))
  const d = Math.hypot(fuera, z)
  const rojo = borde * Math.exp(-((d / (2.1 + 1.1 * vario)) ** 2)) + 0.12 * vario
  const luz = 0.95 + 0.09 * vario
  return [luz * (1 - 0.1 * rojo), luz * (1 - 0.42 * rojo), luz * (1 - 0.4 * rojo)]
}

export interface MallasTejido {
  superficies: Malla[]
  /** Pared de la herida, cara externa y extremos: muestran las capas. */
  paredes: Malla[]
  /** Cara del corte, que se recoloca en x. */
  corte: Malla[]
  x0: number
  x1: number
}

/** Los dos cabos de un tendón o de un vaso cortado: un cilindro de cada lado, macizo o hueco, con su cara de corte. */
function construirCabos(h: Herida): MallasTejido {
  const nu = 49
  const superficies: Malla[] = []
  const paredes: Malla[] = []
  const { rx, ry, pared } = seccionDe(h)
  // En un vaso la cara de corte es un anillo y se ve la íntima por dentro.
  const luz = pared ? 1 - pared / rx : 0
  const en = (i: number, r: number): [number, number] => {
    const a = (i / (nu - 1)) * Math.PI * 2
    return [Math.cos(a) * rx * r, -ry + Math.sin(a) * ry * r]
  }
  for (const lado of [1, -1] as const) {
    superficies.push(rejilla(nu, FILAS_Z.length, lado, lado === 1, (i, j) => [...en(i, 1), FILAS_Z[j]], (p) => [Math.atan2(p[1] + ry, p[0]) / 2.1, (lado * p[2]) / 18], (p) => irritado(h, p[0] * 0.2, p[2])))
    paredes.push(rejilla(nu, 8, lado, lado === -1, (i, j) => [...en(i, luz + ((1 - luz) * j) / 7), 0], (p) => [0.5 + p[0] / 9, 0.5 + (p[1] + ry) / 9]))
    if (pared) paredes.push(rejilla(nu, FILAS_Z.length, lado, lado === -1, (i, j) => [...en(i, luz), FILAS_Z[j]], (p) => [Math.atan2(p[1] + ry, p[0]) / 6.2, (lado * p[2]) / 18]))
  }
  return { superficies, paredes, corte: [], x0: -17, x1: 17 }
}

export function construirTejido(h: Herida): MallasTejido {
  if (h.forma === 'transversal') return construirCabos(h)
  const x0 = h.desde - MARGEN
  const x1 = h.hasta + MARGEN
  const f = fondo(h)
  // Columnas más juntas sobre la herida.
  const xs: number[] = []
  for (let x = x0; x < h.desde - 2; x += 1.2) xs.push(x)
  for (let x = h.desde - 2; x < h.hasta + 2; x += 0.42) xs.push(x)
  for (let x = h.hasta + 2; x < x1; x += 1.2) xs.push(x)
  xs.push(x1)
  const ny = 12
  const alto = (j: number) => f * (j / (ny - 1)) ** 1.5
  const uvSup = (p: [number, number, number], lado: number): [number, number] => [p[0] / 18, (lado * p[2]) / 18]
  const uvCapa = (s: number, y: number): [number, number] => [s / 22, 1 - y / f]

  const superficies: Malla[] = []
  const paredes: Malla[] = []
  const corte: Malla[] = []
  for (const lado of [1, -1] as const) {
    superficies.push(rejilla(xs.length, FILAS_Z.length, lado, lado === -1, (i, j) => [xs[i], 0, FILAS_Z[j]], (p) => uvSup(p, lado), (p) => irritado(h, p[0], lado * p[2])))
    paredes.push(rejilla(xs.length, ny, lado, lado === 1, (i, j) => [xs[i], alto(j), 0], (p) => uvCapa(p[0], p[1])))
    paredes.push(rejilla(2, ny, lado, lado === -1, (i, j) => [i ? x1 : x0, alto(j), ANCHO_Z], (p) => uvCapa(p[0], p[1])))
    const seccion = (x: number, alReves: boolean) =>
      rejilla(FILAS_Z.length, ny, lado, (lado === 1) === alReves, (i, j) => [x, alto(j), FILAS_Z[i]], (p) => uvCapa(lado * p[2], p[1]))
    paredes.push(seccion(x1, false), seccion(x0, true))
    corte.push(seccion(0, false))
  }
  return { superficies, paredes, corte, x0, x1 }
}

/** Lleva la cara del corte al plano x. */
export function moverCorte(m: Malla, x: number) {
  for (let i = 0; i < m.base.length; i += 3) m.base[i] = x
}

// ─── Texturas (dibujadas por código) ────────────────────────────────────────

/** Capas del tejido de perfil: arriba la superficie, abajo el fondo. */
export function texturaCapas(tejido: Tejido): CanvasTexture {
  const W = 1024
  const H = 512
  const { c, ctx } = lienzo(W, H)
  const capas = CAPAS[tejido]
  const total = capas[capas.length - 1].hasta
  const r = azar(7)
  let y0 = 0
  if (tejido === 'vaso') {
    // La íntima: lisa, rosada, con vetas apenas visibles a lo largo.
    ctx.fillStyle = '#e2a596'
    ctx.fillRect(0, 0, W, H)
    for (let k = 0; k < 300; k++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,235,225,0.16)' : 'rgba(170,60,50,0.1)'
      ctx.fillRect(r() * W, 0, 2 + r() * 10, H)
    }
    return texturaDe(c)
  }
  if (tejido === 'tendon') {
    // De frente, el tendón es un haz de fascículos.
    ctx.fillStyle = '#c9b48e'
    ctx.fillRect(0, 0, W, H)
    for (let k = 0; k < 900; k++) {
      const x = r() * W
      const y = r() * H
      const R = 9 + r() * 15
      ctx.beginPath()
      ctx.ellipse(x, y, R, R * 0.5 * (0.8 + r() * 0.4), 0, 0, Math.PI * 2)
      ctx.fillStyle = ['#efe6cf', '#e6dabd', '#f3ecda', '#e0cfae'][Math.floor(r() * 4)]
      ctx.fill()
      ctx.strokeStyle = 'rgba(150,80,60,0.35)'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
    return texturaDe(c)
  }
  capas.forEach((capa, i) => {
    const y1 = (capa.hasta / total) * H
    ctx.fillStyle = capa.color
    ctx.fillRect(0, y0, W, y1 - y0 + 1)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y0, W, y1 - y0)
    ctx.clip()
    const ultima = i === capas.length - 1
    if ((tejido === 'piel' && ultima) || (tejido === 'aponeurosis' && i === 1)) {
      // Lóbulos de grasa separados por tabiques.
      for (let k = 0; k < 420; k++) {
        const x = r() * W
        const y = y0 + r() * (y1 - y0)
        const rx = 14 + r() * 22
        ctx.beginPath()
        ctx.ellipse(x, y, rx, rx * (0.6 + r() * 0.3), r() * 3, 0, Math.PI * 2)
        ctx.fillStyle = ['#e9b954', '#dfa93f', '#efc769', '#e6b34a'][Math.floor(r() * 4)]
        ctx.fill()
        ctx.strokeStyle = 'rgba(150,85,30,0.35)'
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
    } else if (tejido === 'encia' && ultima) {
      // Hueso esponjoso.
      for (let k = 0; k < 900; k++) {
        ctx.beginPath()
        ctx.ellipse(r() * W, y0 + 14 + r() * (y1 - y0), 2 + r() * 6, 2 + r() * 4, r() * 3, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(150,75,50,0.35)'
        ctx.fill()
      }
    } else if (tejido === 'higado' && ultima) {
      // Lobulillos: un mosaico fino, con espacios porta más claros.
      for (let k = 0; k < 2600; k++) {
        const R = 6 + r() * 7
        ctx.beginPath()
        ctx.ellipse(r() * W, y0 + r() * (y1 - y0), R, R * 0.85, r() * 3, 0, Math.PI * 2)
        ctx.fillStyle = ['#7d2f27', '#8a382e', '#6f261f', '#833229'][Math.floor(r() * 4)]
        ctx.fill()
        ctx.strokeStyle = 'rgba(190,110,90,0.22)'
        ctx.lineWidth = 1.2
        ctx.stroke()
      }
      for (let k = 0; k < 36; k++) {
        ctx.beginPath()
        ctx.ellipse(r() * W, y0 + r() * (y1 - y0), 3 + r() * 6, 3 + r() * 4, r() * 3, 0, Math.PI * 2)
        ctx.fillStyle = r() > 0.4 ? '#3f0d10' : '#c9a08a'
        ctx.fill()
      }
    } else {
      // Fibras y vasos.
      for (let k = 0; k < 260; k++) {
        const x = r() * W
        const y = y0 + r() * (y1 - y0)
        const l = 20 + r() * 60
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + l / 2, y + (r() - 0.5) * 12, x + l, y + (r() - 0.5) * 6)
        ctx.strokeStyle = r() > 0.5 ? 'rgba(255,225,205,0.22)' : 'rgba(110,20,20,0.18)'
        ctx.lineWidth = 1 + r() * 1.6
        ctx.stroke()
      }
    }
    ctx.restore()
    if (i > 0) {
      ctx.fillStyle = 'rgba(90,25,20,0.25)'
      ctx.fillRect(0, y0 - 1, W, 2.5)
    }
    y0 = y1
  })
  return texturaDe(c)
}

/** Color de la superficie: el tono de base, hacia dónde vira en las manchas y el de los surcos. */
const TONO: Record<Tejido, { base: number[]; mancha: number[]; surco: number }> = {
  piel: { base: [196, 134, 104], mancha: [184, 108, 86], surco: 0.07 },
  encia: { base: [196, 92, 98], mancha: [172, 66, 76], surco: 0.05 },
  intestino: { base: [198, 112, 98], mancha: [172, 78, 70], surco: 0.03 },
  aponeurosis: { base: [206, 194, 168], mancha: [196, 160, 134], surco: 0.3 },
  tendon: { base: [214, 202, 174], mancha: [206, 178, 146], surco: 0.22 },
  higado: { base: [118, 62, 50], mancha: [98, 44, 37], surco: 0.05 },
  vaso: { base: [206, 128, 112], mancha: [186, 92, 82], surco: 0.04 },
}

const N_SUP = 512

/** Alturas de la superficie: surcos y poros en la piel, punteado en la encía, pliegues suaves en el intestino. */
function alturas(tejido: Tejido): Campo {
  const N = N_SUP
  const h = new Float32Array(N * N)
  const grano = ruido(N, 128, 3)
  if (tejido === 'aponeurosis' || tejido === 'tendon') {
    // Haces de fibras: en el tendón corren a lo largo; en la aponeurosis se cruzan en diagonal.
    const n = nubes(N, 4, 4, 14)
    const fibras = (u: number) => 0.5 + 0.3 * Math.sin(u) + 0.2 * Math.sin(u * 2 + 1)
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = y * N + x
        const u = (x / N) * Math.PI * 2
        const v = (y / N) * Math.PI * 2
        const mueve = n[i] * 5
        h[i] = tejido === 'tendon'
          ? fibras(u * 16 + mueve) * 0.7 + 0.3 * fibras(u * 41 + mueve * 2)
          : Math.max(fibras(u * 34 + v * 11 + mueve), 0.86 * fibras(u * 34 - v * 11 - mueve + 2)) * 0.9 + grano[i] * 0.08
      }
    }
  } else if (tejido === 'piel') {
    // La piel está dividida en islotes por surcos finos; en los cruces hay poros.
    const chico = celdas(N, 38, 46, 1)
    const grande = celdas(N, 13, 17, 2)
    for (let i = 0; i < h.length; i++) h[i] = suaveHasta(chico[i], 0.5) * 0.5 + suaveHasta(grande[i], 0.3) * 0.35 + grano[i] * 0.2
  } else if (tejido === 'encia') {
    const punteado = celdas(N, 30, 30, 4)
    const lomas = nubes(N, 5, 3, 6)
    for (let i = 0; i < h.length; i++) h[i] = suaveHasta(punteado[i], 0.8) * 0.3 + lomas[i] * 1.6 + grano[i] * 0.05
  } else {
    const lomas = nubes(N, 5, 4, 8)
    for (let i = 0; i < h.length; i++) h[i] = lomas[i] * 2.4 + grano[i] * 0.06
  }
  return h
}

const suaveHasta = (v: number, tope: number) => {
  const t = Math.min(1, v / tope)
  return t * t * (3 - 2 * t)
}

/** Vasos finos que se ramifican, como un campo de 0 a 1. */
function vasos(N: number, cuantos: number, semilla: number): Campo {
  const { ctx } = lienzo(N, N)
  const r = azar(semilla)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, N, N)
  ctx.strokeStyle = '#fff'
  ctx.lineCap = 'round'
  const rama = (x: number, y: number, ang: number, ancho: number, largo: number) => {
    for (let j = 0; j < largo; j++) {
      const x2 = x + Math.cos(ang) * 6
      const y2 = y + Math.sin(ang) * 6
      ctx.lineWidth = ancho * (1 - (0.6 * j) / largo)
      ctx.globalAlpha = 0.35 + 0.4 * Math.min(1, ancho / 3)
      // Se repite en los bordes para que la textura no muestre costuras.
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
        ctx.beginPath()
        ctx.moveTo(x + dx, y + dy)
        ctx.lineTo(x2 + dx, y2 + dy)
        ctx.stroke()
      }
      x = (x2 + N) % N
      y = (y2 + N) % N
      ang += (r() - 0.5) * 0.7
      if (ancho > 1 && r() < 0.13) rama(x, y, ang + (r() > 0.5 ? 0.8 : -0.8), ancho * 0.55, largo * 0.5)
    }
  }
  for (let k = 0; k < cuantos; k++) rama(r() * N, r() * N, r() * 6.28, 1.4 + r() * 2, 26 + r() * 20)
  const d = ctx.getImageData(0, 0, N, N).data
  return Float32Array.from({ length: N * N }, (_, i) => d[i * 4] / 255)
}

/** Color y relieve fino de la superficie. */
export function texturaSuperficie(tejido: Tejido): Textura {
  const N = N_SUP
  const h = alturas(tejido)
  const { base, mancha, surco } = TONO[tejido]
  const n = nubes(N, 4, 5, 12)
  const v = tejido === 'intestino' ? vasos(N, 9, 5) : tejido === 'vaso' ? vasos(N, 4, 5) : null
  return {
    relieve: mapaNormales(h, N, tejido === 'piel' ? 1.05 : tejido === 'encia' ? 1 : 1.8),
    color: mapaColor(N, (i) => {
      const m = Math.min(1, Math.max(0, (n[i] - 0.36) * 2.6))
      const s = 1 - surco + surco * Math.min(1, h[i])
      const w = v ? v[i] * (tejido === 'vaso' ? 0.45 : 0.8) : 0
      return [0, 1, 2].map((c) => ((base[c] + (mancha[c] - base[c]) * m * 0.7) * (1 - w) + [140, 22, 30][c] * w) * s) as [number, number, number]
    }),
  }
}

// ─── Campo quirúrgico ───────────────────────────────────────────────────────

/** Tela fenestrada: el borde se apoya sobre el tejido y cae alrededor con pliegues. */
export function construirCampo(x0: number, x1: number, alto: number): BufferGeometry {
  const cx = (x0 + x1) / 2
  const semiX = (x1 - x0) / 2 - 2.4
  const semiZ = ANCHO_Z - 2.4
  const nv = 220
  const r = azar(17)
  const ondas = Array.from({ length: 9 }, () => ({ k: 2 + Math.floor(r() * 9), f: r() * 6.28, a: 0.35 + r() * 0.65 }))
  // Distancia hacia afuera desde el borde de la ventana.
  const afuera = [0, 0.25, 0.7, 1.4, 2.4, 3.2, 4.4, 6, 8, 11, 15, 20, 27, 36, 48, 64, 84, 110]
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= nv; i++) {
    const a = (i / nv) * Math.PI * 2
    // Rectángulo de esquinas redondeadas.
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const p = 9
    const q = (Math.abs(c / semiX) ** p + Math.abs(s / semiZ) ** p) ** (-1 / p)
    for (const [j, d] of afuera.entries()) {
      const x = cx + c * (q + d)
      const z = s * (q + d)
      // Mientras está sobre el bloque la tela apoya; fuera de él, cae.
      const vuela = Math.max(0, Math.abs(x - cx) - (x1 - x0) / 2, Math.abs(z) - ANCHO_Z)
      const cae = suaveHasta(vuela, 26)
      const pliegue = ondas.reduce((t, o) => t + o.a * Math.sin(o.k * a + o.f + d * 0.035 * o.k), 0) / 3
      const dobladillo = 0.13 * Math.exp(-(((d - 0.7) / 0.6) ** 2))
      pos.push(x, 0.03 + dobladillo - alto * cae + pliegue * 2.6 * suaveHasta(vuela, 22) * Math.max(0, 1 - vuela / 105), z)
      uv.push(x / 9, z / 9)
      if (i < nv && j < afuera.length - 1) {
        const k = i * afuera.length + j
        idx.push(k, k + afuera.length, k + 1, k + 1, k + afuera.length, k + afuera.length + 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Tela sobre una mesa, lisa en el centro y con ondas suaves alrededor. */
export function construirMesa(lado: number): BufferGeometry {
  const n = 90
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const x = (i / n - 0.5) * lado
      const z = (j / n - 0.5) * lado
      const lejos = suaveHasta(Math.max(0, Math.hypot(x / 1.3, z) - 14), 20)
      const onda = Math.sin(x * 0.16 + 1.6 * Math.sin(z * 0.07)) + Math.sin(z * 0.21 + x * 0.09 + 2) * 0.8 + Math.sin((x - z) * 0.31) * 0.3
      pos.push(x, lejos * (onda * 0.75 - 1.2), z)
      uv.push(x / 9, z / 9)
      const k = i * (n + 1) + j
      if (i < n && j < n) idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Alturas de la cara de masticar, en medidas de la corona (x, z de −1 a 1): cúspides, fosas y surcos. */
function oclusal(x: number, z: number, molar: boolean): number {
  const cuspides = molar ? [[-0.48, 0.5], [0.46, 0.5], [-0.46, -0.52], [0.48, -0.52]] : [[0, 0.52], [0, -0.5]]
  let h = -0.2
  for (const [cx, cz] of cuspides) h = Math.max(h, 0.62 - 1.05 * Math.hypot((x - cx) * (molar ? 1 : 0.62), z - cz))
  // Las crestas del borde cierran la fosa.
  return Math.max(h, 0.42 - 2.6 * Math.abs(Math.hypot(x, z) - 0.82))
}

/** Corona de un diente: cuello angosto, ecuador ancho y cúspides. */
export function construirCorona(d: { ancho: number; fondo: number; alto: number }): BufferGeometry {
  const nu = 96
  const nv = 54
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const molar = d.ancho > 7.6
  const cuadrada = (a: number) => {
    const p = 3.2
    return (Math.abs(Math.cos(a)) ** p + Math.abs(Math.sin(a)) ** p) ** (-1 / p)
  }
  for (let j = 0; j <= nv; j++) {
    const v = j / nv
    for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * Math.PI * 2
      let r: number
      let y: number
      // Costado (hasta 0,55) y cara de arriba.
      const costado = 0.55
      if (v < costado) {
        const t = v / costado
        r = 0.79 + 0.21 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) - 0.07 * Math.max(0, t - 0.55) ** 1.4
        y = t * 0.8
      } else {
        const t = (v - costado) / (1 - costado)
        const borde = 0.977
        r = borde * Math.cos((t * Math.PI) / 2) ** 0.8
        y = 0
      }
      const k = cuadrada(a)
      // Surco que baja por la cara de afuera del molar.
      const surco = molar ? 0.035 * Math.exp(-((Math.cos(a) / 0.12) ** 2)) * suaveHasta(v, 0.4) : 0
      const x = Math.cos(a) * k * (r - surco)
      const z = Math.sin(a) * k * (r - surco)
      if (v >= costado) {
        const t = (v - costado) / (1 - costado)
        const sube = 0.8 + 0.2 * oclusal(x, z, molar)
        y = 0.8 + (sube - 0.8) * suaveHasta(t, 0.3) + 0.07 * Math.sin(Math.min(1, t * 3) * Math.PI * 0.5)
      }
      pos.push((x * d.ancho) / 2, y * (d.alto + 1.4), (z * d.fondo) / 2)
      const cuello = 1 - suaveHasta(y, 0.5)
      const fosa = v >= costado ? Math.max(0, 0.1 - oclusal(x, z, molar)) * 0.55 : 0
      const luz = 1 - fosa
      col.push(luz, luz * (1 - 0.06 * cuello - fosa * 0.1), luz * (1 - 0.2 * cuello - fosa * 0.25))
      const q = j * (nu + 1) + i
      if (i < nu && j < nv) idx.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Rodete de encía que abraza el cuello del diente. */
export function construirRodete(d: { ancho: number; fondo: number }): BufferGeometry {
  const nu = 80
  const nv = 14
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= nu; i++) {
    const a = (i / nu) * Math.PI * 2
    const k = (Math.abs(Math.cos(a)) ** 3.2 + Math.abs(Math.sin(a)) ** 3.2) ** (-1 / 3.2)
    // La encía sube en las papilas (a los lados) y baja en el medio de cada cara.
    const alto = 0.75 + 0.5 * Math.cos(a) ** 4
    for (let j = 0; j <= nv; j++) {
      const t = j / nv
      const fuera = -0.12 + 1.5 * t
      const y = alto * (t < 0.2 ? Math.sin((t / 0.2) * Math.PI * 0.5) : (1 - suaveHasta(t - 0.2, 0.8))) - 0.03
      const x = Math.cos(a) * ((k * d.ancho * 0.84) / 2 + fuera)
      const z = Math.sin(a) * ((k * d.fondo * 0.84) / 2 + fuera)
      pos.push(x, y, z)
      uv.push(x / 18, z / 18)
      const q = i * (nv + 1) + j
      if (i < nu && j < nv) idx.push(q, q + 1, q + nv + 1, q + 1, q + nv + 2, q + nv + 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
