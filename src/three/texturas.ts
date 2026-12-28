import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three'

// Texturas dibujadas por código. Todo se calcula sobre campos de alturas que se
// repiten sin costura: del mismo campo salen el relieve (mapa de normales) y
// las sombras del color, así cada surco se ve donde se siente.

/** Azar con semilla: la textura sale igual en cada dibujo (y en los videos). */
export function azar(semilla: number) {
  let s = semilla
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Campo de N × N valores que se repite en los dos sentidos. */
export type Campo = Float32Array

const suave = (t: number) => t * t * (3 - 2 * t)

/** Ruido suave con `celdas` manchas por lado. */
export function ruido(N: number, celdas: number, semilla: number): Campo {
  const r = azar(semilla)
  const g = Float32Array.from({ length: celdas * celdas }, r)
  const f = new Float32Array(N * N)
  for (let y = 0; y < N; y++) {
    const v = (y / N) * celdas
    const j = Math.floor(v)
    const b = suave(v - j)
    const j1 = (j + 1) % celdas
    for (let x = 0; x < N; x++) {
      const u = (x / N) * celdas
      const i = Math.floor(u)
      const a = suave(u - i)
      const i1 = (i + 1) % celdas
      f[y * N + x] = (g[j * celdas + i] * (1 - a) + g[j * celdas + i1] * a) * (1 - b) + (g[j1 * celdas + i] * (1 - a) + g[j1 * celdas + i1] * a) * b
    }
  }
  return f
}

/** Ruido de varias escalas, de 0 a 1. */
export function nubes(N: number, celdas: number, octavas: number, semilla: number): Campo {
  const f = new Float32Array(N * N)
  let total = 0
  for (let o = 0; o < octavas; o++) {
    const k = 0.5 ** o
    const n = ruido(N, celdas * 2 ** o, semilla + o)
    total += k
    for (let i = 0; i < f.length; i++) f[i] += n[i] * k
  }
  for (let i = 0; i < f.length; i++) f[i] /= total
  return f
}

/** Distancia a la línea que separa dos celdas vecinas (0 en el surco), en celdas. */
export function celdas(N: number, cols: number, filas: number, semilla: number): Campo {
  const r = azar(semilla)
  const px = Float32Array.from({ length: cols * filas }, () => 0.12 + r() * 0.76)
  const py = Float32Array.from({ length: cols * filas }, () => 0.12 + r() * 0.76)
  const f = new Float32Array(N * N)
  for (let y = 0; y < N; y++) {
    const v = (y / N) * filas
    const j = Math.floor(v)
    for (let x = 0; x < N; x++) {
      const u = (x / N) * cols
      const i = Math.floor(u)
      let d1 = 9
      let d2 = 9
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const k = ((j + dj + filas) % filas) * cols + ((i + di + cols) % cols)
          const dx = i + di + px[k] - u
          const dy = j + dj + py[k] - v
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d < d1) [d1, d2] = [d, d1]
          else if (d < d2) d2 = d
        }
      }
      f[y * N + x] = d2 - d1
    }
  }
  return f
}

/** Mapa de normales de un campo de alturas. */
export function mapaNormales(h: Campo, N: number, fuerza: number): DataTexture {
  const d = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) {
    const arriba = ((y + 1) % N) * N
    const abajo = ((y + N - 1) % N) * N
    for (let x = 0; x < N; x++) {
      const nx = (h[y * N + ((x + N - 1) % N)] - h[y * N + ((x + 1) % N)]) * fuerza
      const ny = (h[abajo + x] - h[arriba + x]) * fuerza
      const l = 1 / Math.sqrt(nx * nx + ny * ny + 1)
      const k = (y * N + x) * 4
      d[k] = 127.5 + 127.5 * nx * l
      d[k + 1] = 127.5 + 127.5 * ny * l
      d[k + 2] = 127.5 + 127.5 * l
      d[k + 3] = 255
    }
  }
  return datos(d, N, false)
}

/** Textura de color a partir de una función por punto (r, g, b de 0 a 255). */
export function mapaColor(N: number, f: (i: number) => [number, number, number]): DataTexture {
  const d = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) {
    const [r, g, b] = f(i)
    d[i * 4] = Math.max(0, Math.min(255, r))
    d[i * 4 + 1] = Math.max(0, Math.min(255, g))
    d[i * 4 + 2] = Math.max(0, Math.min(255, b))
    d[i * 4 + 3] = 255
  }
  return datos(d, N, true)
}

function datos(d: Uint8Array<ArrayBuffer>, N: number, color: boolean): DataTexture {
  const t = new DataTexture(d, N, N, RGBAFormat)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (color) t.colorSpace = SRGBColorSpace
  t.needsUpdate = true
  return t
}

export function lienzo(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, ctx: c.getContext('2d')! }
}

export function texturaDe(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 8
  t.colorSpace = SRGBColorSpace
  return t
}

export interface Textura {
  color: DataTexture
  relieve: DataTexture
}

/** Hilo trenzado: hebras que se cruzan en diagonal. u da la vuelta al hilo; v corre a lo largo. */
export function texturaTrenza(): Textura {
  const N = 128
  const h = new Float32Array(N * N)
  const fino = ruido(N, 32, 5)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      // Dos familias de hebras; en damero, una pasa por encima de la otra.
      const a = ((x + y) / N) * 2
      const b = ((x - y + N) / N) * 2
      const encima = (Math.floor(a) + Math.floor(b)) % 2 === 0
      const s = encima ? a % 1 : b % 1
      const l = encima ? b % 1 : a % 1
      h[y * N + x] = Math.sin(s * Math.PI) ** 0.6 * (0.6 + 0.4 * Math.sin(l * Math.PI)) + 0.12 * Math.sin(s * Math.PI * 6) + 0.08 * fino[y * N + x]
    }
  }
  return {
    relieve: mapaNormales(h, N, 5),
    color: mapaColor(N, (i) => {
      const k = 150 + 105 * Math.min(1, Math.max(0, h[i]))
      return [k, k, k]
    }),
  }
}

/** Tela del campo quirúrgico: trama cruzada con alguna irregularidad. */
export function texturaTela(): Textura {
  const N = 256
  const n = nubes(N, 4, 4, 21)
  const h = new Float32Array(N * N)
  const hilos = 32
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x / N) * hilos
      const v = (y / N) * hilos
      const encima = (Math.floor(u) + Math.floor(v)) % 2 === 0
      h[y * N + x] = Math.sin((encima ? u : v) * Math.PI) ** 2 * 0.7 + 0.3 * Math.sin((encima ? v : u) * Math.PI) ** 2
    }
  }
  return {
    relieve: mapaNormales(h, N, 1.4),
    color: mapaColor(N, (i) => {
      const k = 0.78 + 0.22 * h[i] + (n[i] - 0.5) * 0.2
      return [62 * k, 108 * k, 114 * k]
    }),
  }
}

/** Arrugas finas de un guante ajustado. */
export function relieveGuante(): DataTexture {
  const N = 512
  const a = nubes(N, 6, 4, 31)
  const b = celdas(N, 90, 90, 32)
  const h = new Float32Array(N * N)
  for (let i = 0; i < h.length; i++) h[i] = Math.abs(a[i] - 0.5) * 9 + Math.min(0.35, b[i]) * 0.5
  return mapaNormales(h, N, 0.55)
}
