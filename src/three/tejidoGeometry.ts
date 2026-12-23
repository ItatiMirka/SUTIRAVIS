import { BufferAttribute, BufferGeometry, CanvasTexture, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three'
import type { Cierre, Empuje, Herida, Tejido } from '../nudos/motor'
import { ANCHO_Z, CAPAS, deformar, fondo } from '../nudos/tejido'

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
function rejilla(nu: number, nv: number, lado: 1 | -1, invertir: boolean, punto: (i: number, j: number) => [number, number, number], uv: (p: [number, number, number]) => [number, number]): Malla {
  const base = new Float32Array(nu * nv * 3)
  const uvs = new Float32Array(nu * nv * 2)
  const idx: number[] = []
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const k = i * nv + j
      const p = punto(i, j)
      base.set(p, k * 3)
      uvs.set(uv(p), k * 2)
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
  g.setIndex(idx)
  return { geometria: g, base, lado }
}

/** Distancias al borde, muy juntas cerca de la herida. */
const FILAS_Z = [0, 0.12, 0.28, 0.5, 0.8, 1.15, 1.55, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.6, 9.3, 10.2, 11.5, 13, 15, 17.5, 20, ANCHO_Z]

export interface MallasTejido {
  superficies: Malla[]
  /** Pared de la herida, cara externa y extremos: muestran las capas. */
  paredes: Malla[]
  /** Cara del corte, que se recoloca en x. */
  corte: Malla[]
  x0: number
  x1: number
}

export function construirTejido(h: Herida): MallasTejido {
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
    superficies.push(rejilla(xs.length, FILAS_Z.length, lado, lado === -1, (i, j) => [xs[i], 0, FILAS_Z[j]], (p) => uvSup(p, lado)))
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

/** Azar con semilla: la textura sale igual en cada dibujo (y en los videos). */
function azar(semilla: number) {
  let s = semilla
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function lienzo(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, ctx: c.getContext('2d')! }
}

function textura(c: HTMLCanvasElement, color: boolean) {
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 4
  if (color) t.colorSpace = SRGBColorSpace
  return t
}

/** Capas del tejido de perfil: arriba la superficie, abajo el fondo. */
export function texturaCapas(tejido: Tejido): CanvasTexture {
  const W = 1024
  const H = 512
  const { c, ctx } = lienzo(W, H)
  const capas = CAPAS[tejido]
  const total = capas[capas.length - 1].hasta
  const r = azar(7)
  let y0 = 0
  capas.forEach((capa, i) => {
    const y1 = (capa.hasta / total) * H
    ctx.fillStyle = capa.color
    ctx.fillRect(0, y0, W, y1 - y0 + 1)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y0, W, y1 - y0)
    ctx.clip()
    const ultima = i === capas.length - 1
    if (tejido === 'piel' && ultima) {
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
  return textura(c, true)
}

const TONO: Record<Tejido, { base: string; manchas: string[] }> = {
  piel: { base: '#c98767', manchas: ['#d39474', '#bb7558', '#cf8d6c', '#c07c60'] },
  encia: { base: '#c4555f', manchas: ['#cf666f', '#b54751', '#ca5e68', '#bb4d57'] },
  intestino: { base: '#c46a5d', manchas: ['#cf7a6d', '#b85c50', '#c97165', '#bd6256'] },
}

/** Color y relieve fino de la superficie: poros en la piel, punteado en la encía, vasos en el intestino. */
export function texturaSuperficie(tejido: Tejido): { color: CanvasTexture; relieve: CanvasTexture } {
  const N = 512
  const a = lienzo(N, N)
  const b = lienzo(N, N)
  const r = azar(11)
  const tono = TONO[tejido]
  a.ctx.fillStyle = tono.base
  a.ctx.fillRect(0, 0, N, N)
  b.ctx.fillStyle = '#808080'
  b.ctx.fillRect(0, 0, N, N)
  // Se repite en los bordes para que la textura no muestre costuras.
  const enMosaico = (x: number, y: number, m: number, f: (x: number, y: number) => void) => {
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) if (x + dx > -m && x + dx < N + m && y + dy > -m && y + dy < N + m) f(x + dx, y + dy)
  }
  for (let k = 0; k < 130; k++) {
    const R = 30 + r() * 70
    const color = tono.manchas[Math.floor(r() * tono.manchas.length)]
    enMosaico(r() * N, r() * N, R, (x, y) => {
      const g = a.ctx.createRadialGradient(x, y, 0, x, y, R)
      g.addColorStop(0, `${color}88`)
      g.addColorStop(1, `${color}00`)
      a.ctx.fillStyle = g
      a.ctx.fillRect(x - R, y - R, 2 * R, 2 * R)
    })
  }
  if (tejido === 'intestino') {
    for (let k = 0; k < 16; k++) {
      let x = r() * N
      let y = r() * N
      let ang = r() * 6.28
      a.ctx.lineWidth = 0.8 + r() * 1.6
      for (let j = 0; j < 26; j++) {
        const x2 = x + Math.cos(ang) * 9
        const y2 = y + Math.sin(ang) * 9
        const [xa, ya] = [x, y]
        enMosaico(x, y, 20, (px, py) => {
          a.ctx.strokeStyle = 'rgba(150,25,30,0.4)'
          a.ctx.beginPath()
          a.ctx.moveTo(px, py)
          a.ctx.lineTo(px + x2 - xa, py + y2 - ya)
          a.ctx.stroke()
        })
        x = (x2 + N) % N
        y = (y2 + N) % N
        ang += (r() - 0.5) * 0.9
      }
    }
  } else {
    const n = tejido === 'piel' ? 1500 : 900
    for (let k = 0; k < n; k++) {
      const R = tejido === 'piel' ? 1.2 + r() * 2 : 2.5 + r() * 2.5
      enMosaico(r() * N, r() * N, R, (x, y) => {
        b.ctx.fillStyle = `rgba(30,30,30,${0.25 + r() * 0.3})`
        b.ctx.beginPath()
        b.ctx.arc(x, y, R, 0, 7)
        b.ctx.fill()
      })
    }
    if (tejido === 'piel') {
      // Pliegues finos cruzados.
      for (let k = 0; k < 420; k++) {
        const ang = (r() > 0.5 ? 0.6 : -0.7) + (r() - 0.5) * 0.4
        const l = 20 + r() * 40
        enMosaico(r() * N, r() * N, 60, (x, y) => {
          b.ctx.strokeStyle = 'rgba(40,40,40,0.22)'
          b.ctx.beginPath()
          b.ctx.moveTo(x, y)
          b.ctx.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l)
          b.ctx.stroke()
        })
      }
    }
  }
  return { color: textura(a.c, true), relieve: textura(b.c, false) }
}

/** Trama del campo quirúrgico. */
export function texturaCampo(): CanvasTexture {
  const N = 128
  const { c, ctx } = lienzo(N, N)
  const r = azar(3)
  ctx.fillStyle = '#1f6a66'
  ctx.fillRect(0, 0, N, N)
  // Hilos de la trama, apenas más claros y más oscuros.
  for (let i = 0; i < N; i += 2) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.05})`
    ctx.fillRect(i, 0, 1, N)
    ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`
    ctx.fillRect(0, i, N, 1)
  }
  return textura(c, true)
}
