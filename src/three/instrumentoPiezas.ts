import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Path,
  Shape,
  TorusGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Piezas básicas con las que se arma todo el instrumental en 3D (en mm).

export type Material = 'acero' | 'hoja' | 'filo' | 'oscuro' | 'espejo' | 'goma' | 'plastico' | 'vidrio' | 'negro' | 'silicona' | 'pvc' | 'globo' | 'latex' | 'dorado' | 'azul' | 'amarillo' | 'luz'

export interface Pieza {
  grupo: string
  material: Material
  geometria: BufferGeometry
}

/** Un punto del instrumento donde se señala una parte o se apoya un dedo. */
export interface Ancla {
  grupo: string
  pos: [number, number, number]
}

export interface Pose {
  pivote: [number, number]
  angulo: number
  escala?: [number, number, number]
  desplazamiento?: [number, number, number]
}

export interface InstrumentoConstruido {
  piezas: Pieza[]
  anclas: Record<string, Ancla>
  grupos: string[]
  pose: (apertura: number) => Record<string, Pose>
  /** Giro del conjunto para apoyarlo sobre la mesa. */
  rotacionBase: [number, number, number]
  /** Altura a la que se levanta para que no atraviese la mesa. */
  elevacion: number
  /** Qué hace el control de apertura; null si el instrumento no se mueve. */
  movimiento: string | null
  /** Apertura con la que se muestra al abrir la ficha. */
  aperturaInicial: number
}

export type V2 = [number, number]
export type V3 = [number, number, number]

// ─── Piezas básicas ─────────────────────────────────────────────────────────

/**
 * Barre un rectángulo a lo largo de una línea en el plano XY.
 * `anchoN` es la medida perpendicular a la línea (en el plano) y `altoZ` la
 * medida en Z; ambas pueden variar a lo largo del recorrido (s de 0 a 1).
 */
export function barrido(
  n: number,
  centro: (s: number) => V2,
  anchoN: (s: number) => number,
  altoZ: (s: number) => number,
  zCentro = 0,
): BufferGeometry {
  const pts: V2[] = []
  for (let i = 0; i <= n; i++) pts.push(centro(i / n))
  return barridoPuntos(pts, pts.map((_, i) => anchoN(i / n)), pts.map((_, i) => altoZ(i / n)), zCentro)
}

/**
 * Rectángulo de semilados w y h con los cantos redondeados, en sentido
 * antihorario desde (+w, +h). El radio crece con la pieza, hasta 0,55 mm.
 */
export function cantosMatados(w: number, h: number): V2[] {
  const r = Math.min(0.55, Math.min(w, h) * 0.42)
  const pts: V2[] = []
  for (const [sx, sy, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) {
    for (const t of [0, 0.5, 1]) {
      const g = ((t0 + t) * Math.PI) / 2
      pts.push([sx * (w - r) + r * Math.cos(g), sy * (h - r) + r * Math.sin(g)])
    }
  }
  return pts
}

export function barridoPuntos(pts: V2[], anchos: number[], altos: number[], zCentro = 0): BufferGeometry {
  const m = pts.length
  // Normal en el plano de cada punto: perpendicular a la tangente media.
  const normales: V2[] = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(m - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    return [-dy / l, dx / l]
  })
  // Sección de cada punto: un rectángulo con los cantos matados, como en el acero
  // real. Las caras chicas del canto recogen el brillo a lo largo de la pieza.
  const secciones = pts.map((p, i) => {
    const [nx, ny] = normales[i]
    const w = Math.max(anchos[i], 1e-3) / 2
    const h = Math.max(altos[i], 1e-3) / 2
    return cantosMatados(w, h).map(([u, v]): V3 => [p[0] + nx * u, p[1] + ny * u, zCentro + v])
  })
  const k = secciones[0].length
  const pos: number[] = []
  const idx: number[] = []
  for (const r of secciones) for (const v of r) pos.push(...v)
  for (let i = 0; i < m - 1; i++) {
    for (let j = 0; j < k; j++) {
      const p = i * k + j
      const q = i * k + ((j + 1) % k)
      idx.push(p, q, p + k, q, q + k, p + k)
    }
  }
  // Tapas en los extremos.
  for (const [i, sentido] of [[0, -1], [m - 1, 1]] as const) {
    const base = pos.length / 3
    for (const e of secciones[i]) pos.push(...e)
    for (let j = 1; j < k - 1; j++) idx.push(base, ...(sentido > 0 ? [base + j, base + j + 1] : [base + j + 1, base + j]))
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Ancho de un extremo redondeado: 1 lejos de la punta y cae como un círculo al final. */
export function redondeo(s: number, inicio: number): number {
  if (s <= inicio) return 1
  const d = (s - inicio) / (1 - inicio)
  return Math.sqrt(Math.max(0, 1 - d * d)) * 0.85 + 0.15 * (1 - d)
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const suave = (t: number) => t * t * (3 - 2 * t)

/** Interpola por tramos: [[s, valor], ...] ordenados por s. */
export function tramos(puntos: [number, number][]): (s: number) => number {
  return (s) => {
    if (s <= puntos[0][0]) return puntos[0][1]
    for (let i = 1; i < puntos.length; i++) {
      const [s1, v1] = puntos[i]
      const [s0, v0] = puntos[i - 1]
      if (s <= s1) return lerp(v0, v1, suave((s - s0) / (s1 - s0 || 1)))
    }
    return puntos[puntos.length - 1][1]
  }
}

export function caja(ancho: number, alto: number, prof: number, x: number, y: number, z: number, giroZ = 0): BufferGeometry {
  // Las piezas grandes llevan los cantos redondeados; los dientes y las estrías, no.
  const menor = Math.min(ancho, alto, prof)
  const g = menor > 0.9 ? new RoundedBoxGeometry(ancho, alto, prof, 2, Math.min(0.6, menor * 0.18)) : new BoxGeometry(ancho, alto, prof)
  if (giroZ) g.rotateZ(giroZ)
  g.translate(x, y, z)
  return g
}

export function anillo(radio: number, tubo: number, x: number, y: number, z: number, aplanado = 0.75): BufferGeometry {
  const g = new TorusGeometry(radio, tubo, 18, 72)
  g.scale(1, 1, aplanado)
  g.translate(x, y, z)
  return g
}

/** Junta piezas del mismo grupo y material en una sola malla (menos llamadas de dibujo). */
function juntar(geos: BufferGeometry[]): BufferGeometry {
  if (geos.length === 1) return geos[0]
  for (const g of geos) if (g.hasAttribute('uv')) g.deleteAttribute('uv')
  // Las piezas extruidas vienen sin índice y no se pueden juntar con las demás.
  const mixtas = geos.some((g) => !g.index) && geos.some((g) => g.index)
  const r = mergeGeometries(mixtas ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos, false)
  if (!r) throw new Error('No se pudieron juntar las piezas del instrumento')
  geos.forEach((g) => g.dispose())
  return r
}

export class Armado {
  private porClave = new Map<string, BufferGeometry[]>()
  anclas: Record<string, Ancla> = {}

  agregar(grupo: string, material: Material, ...geos: BufferGeometry[]) {
    const k = `${grupo}|${material}`
    const l = this.porClave.get(k) ?? []
    l.push(...geos)
    this.porClave.set(k, l)
  }

  ancla(id: string, grupo: string, x: number, y: number, z: number) {
    this.anclas[id] = { grupo, pos: [x, y, z] }
  }

  piezas(): Pieza[] {
    return [...this.porClave.entries()].map(([k, geos]) => {
      const [grupo, material] = k.split('|') as [string, Material]
      return { grupo, material, geometria: juntar(geos) }
    })
  }
}

/**
 * Lámina curva de grosor parejo. `f` da el punto de la superficie media para
 * u y v entre 0 y 1; el grosor se reparte a los dos lados.
 */
export function lamina(f: (u: number, v: number) => V3, nu: number, nv: number, grosor: number): BufferGeometry {
  const en = (u: number, v: number) => new Vector3(...f(Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))))
  const d = 1e-3
  const caras: Vector3[][][] = [[], []]
  for (let i = 0; i <= nu; i++) {
    const filas: Vector3[][] = [[], []]
    for (let j = 0; j <= nv; j++) {
      const u = i / nu
      const v = j / nv
      const du = en(u + d, v).sub(en(u - d, v))
      const dv = en(u, v + d).sub(en(u, v - d))
      const n = du.cross(dv)
      if (n.lengthSq() > 0) n.normalize()
      filas[0].push(en(u, v).addScaledVector(n, grosor / 2))
      filas[1].push(en(u, v).addScaledVector(n, -grosor / 2))
    }
    caras[0].push(filas[0])
    caras[1].push(filas[1])
  }
  const pos: number[] = []
  const idx: number[] = []
  caras.forEach((cara, k) => {
    const base = pos.length / 3
    for (const fila of cara) for (const p of fila) pos.push(p.x, p.y, p.z)
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = base + i * (nv + 1) + j
        const b = a + nv + 1
        if (k === 0) idx.push(a, b, a + 1, a + 1, b, b + 1)
        else idx.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  })
  // Canto: une las dos caras por todo el borde.
  const borde: [number, number][] = []
  for (let j = 0; j < nv; j++) borde.push([0, j])
  for (let i = 0; i < nu; i++) borde.push([i, nv])
  for (let j = nv; j > 0; j--) borde.push([nu, j])
  for (let i = nu; i > 0; i--) borde.push([i, 0])
  const base = pos.length / 3
  for (const [i, j] of borde) for (const k of [0, 1]) { const p = caras[k][i][j]; pos.push(p.x, p.y, p.z) }
  for (let m = 0; m < borde.length; m++) {
    const a = base + m * 2
    const b = base + ((m + 1) % borde.length) * 2
    idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ─── Barras en el espacio ───────────────────────────────────────────────────

/** Sección circular (o elíptica, según el tamaño) de radio 1. */
export function circulo(lados = 16): V2[] {
  return Array.from({ length: lados }, (_, i) => {
    const t = (i / lados) * Math.PI * 2
    return [Math.cos(t), Math.sin(t)]
  })
}

/** Sección rectangular de semilados 1. */
export const CUADRADA: V2[] = [[1, -1], [1, 1], [-1, 1], [-1, -1]]

/** Media caña: cara plana de un lado y lomo redondeado hacia el otro (`lado` ±1 sobre el segundo eje). */
export function mediaCana(lado: 1 | -1, n = 10): V2[] {
  const pts: V2[] = Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * Math.PI
    return [Math.cos(t), Math.sin(t) * lado]
  })
  return lado > 0 ? pts : pts.reverse()
}

/** Línea suave que pasa por los puntos dados, con puntos repartidos de forma pareja. */
export function camino(control: V3[], n: number): V3[] {
  return new CatmullRomCurve3(control.map((p) => new Vector3(...p)), false, 'centripetal')
    .getSpacedPoints(n)
    .map((v) => [v.x, v.y, v.z])
}

interface OpcionesBarra {
  /** Contorno convexo de la sección, en sentido antihorario y de tamaño 1. */
  perfil?: V2[]
  /** Dirección del primer eje de la sección al comienzo. */
  ref?: V3
  /** Aristas vivas entre las caras de la sección. */
  aristas?: boolean
  /** Giro de la sección a lo largo del recorrido, en radianes. */
  torsion?: (s: number) => number
}

/**
 * Barre una sección a lo largo de una línea en el espacio. `tam` da los
 * semiejes de la sección en cada punto (s de 0 a 1): el primero sigue a
 * `ref` y el segundo es perpendicular a él.
 */
export function barra(pts: V3[], tam: (s: number) => [number, number], op: OpcionesBarra = {}): BufferGeometry {
  const { perfil = circulo(), ref = [0, 0, 1], aristas = false, torsion } = op
  const m = pts.length
  // Los rectángulos se dibujan con los cantos matados y sombreado suave.
  const rectangulo = aristas && perfil === CUADRADA
  const k = rectangulo ? 12 : perfil.length
  const P = pts.map((p) => new Vector3(...p))
  const N = new Vector3(...ref)
  const anillos = P.map((p, i) => {
    const T = P[Math.min(m - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize()
    // La sección acompaña a la línea sin girar sobre sí misma.
    N.addScaledVector(T, -N.dot(T)).normalize()
    const B = new Vector3().crossVectors(T, N)
    const s = i / (m - 1)
    const [w, h] = tam(s).map((x) => Math.max(x, 5e-3))
    const giro = torsion?.(s) ?? 0
    const [c, sn] = [Math.cos(giro), Math.sin(giro)]
    const seccion: V2[] = rectangulo ? cantosMatados(w, h).map(([u, v]) => [u / w, v / h]) : perfil
    return seccion.map(([u, v]) => {
      const a = (u * c - v * sn) * w
      const b = (u * sn + v * c) * h
      return p.clone().addScaledVector(N, a).addScaledVector(B, b)
    })
  })

  const pos: number[] = []
  const idx: number[] = []
  if (aristas && !rectangulo) {
    for (let j = 0; j < k; j++) {
      const base = pos.length / 3
      for (const r of anillos) pos.push(...r[j].toArray(), ...r[(j + 1) % k].toArray())
      for (let i = 0; i < m - 1; i++) {
        const a = base + i * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  } else {
    for (const r of anillos) for (const v of r) pos.push(...v.toArray())
    for (let i = 0; i < m - 1; i++) {
      for (let j = 0; j < k; j++) {
        const a = i * k + j
        const b = i * k + ((j + 1) % k)
        idx.push(a, b, a + k, b, b + k, a + k)
      }
    }
  }
  for (const [i, alFinal] of [[0, false], [m - 1, true]] as const) {
    const base = pos.length / 3
    for (const v of anillos[i]) pos.push(...v.toArray())
    for (let j = 1; j < k - 1; j++) idx.push(base, ...(alFinal ? [base + j, base + j + 1] : [base + j + 1, base + j]))
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ─── Cuerpos con una cara labrada ───────────────────────────────────────────

/** Un corte del cuerpo: el centro de la cara labrada, hacia dónde va su ancho y hacia dónde queda el lomo. */
export interface Corte {
  p: V3
  lado: V3
  lomo: V3
  /** Mitad del ancho de la cara. */
  semi: number
  /** Distancia de la cara al lomo. */
  alto: number
}

/**
 * Cuerpo de lomo redondeado con una cara plana en la que se tallan dientes,
 * estrías o surcos. `fondo` da la profundidad del tallado (mm hacia adentro)
 * para u de −1 a 1 y el número de corte. `cuadrado` acerca el lomo a un
 * rectángulo (0,2) o a media caña (1).
 */
export function cuerpoLabrado(cortes: Corte[], fondo: (u: number, i: number) => number, nu = 1, cuadrado = 0.6): BufferGeometry {
  const m = cortes.length
  const k = 17
  const punto = (c: Corte, u: number, v: number): V3 => [0, 1, 2].map((j) => c.p[j] + c.lado[j] * c.semi * u + c.lomo[j] * v) as V3
  const pot = (x: number) => Math.sign(x) * Math.abs(x) ** cuadrado
  const pos: number[] = []
  const idx: number[] = []
  // Lomo y costados, con sombreado suave.
  cortes.forEach((c, i) => {
    for (let j = 0; j < k; j++) {
      const t = (j / (k - 1)) * Math.PI
      const borde = j === 0 || j === k - 1
      const u = borde ? (j ? -1 : 1) : pot(Math.cos(t))
      pos.push(...punto(c, u, borde ? fondo(u, i) : Math.max(fondo(u, i), c.alto * pot(Math.sin(t)))))
    }
  })
  for (let i = 0; i < m - 1; i++) {
    for (let j = 0; j < k - 1; j++) {
      const a = i * k + j
      idx.push(a, a + 1, a + k, a + 1, a + k + 1, a + k)
    }
  }
  // Cara labrada: cada tramo lleva sus propios vértices, para que las aristas se vean vivas.
  for (let i = 0; i < m - 1; i++) {
    for (let j = 0; j < nu; j++) {
      const [u0, u1] = [1 - (2 * j) / nu, 1 - (2 * (j + 1)) / nu]
      const b = pos.length / 3
      for (const [q, u] of [[i, u0], [i, u1], [i + 1, u0], [i + 1, u1]] as const) pos.push(...punto(cortes[q], u, fondo(u, q)))
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
    }
  }
  for (const [i, final] of [[0, false], [m - 1, true]] as const) {
    const b = pos.length / 3
    pos.push(...pos.slice(i * k * 3, (i + 1) * k * 3))
    for (let j = 1; j < k - 1; j++) idx.push(b, ...(final ? [b + j, b + j + 1] : [b + j + 1, b + j]))
  }
  // Según cómo queden la cara y el lomo, el recorrido puede salir al revés.
  const c = cortes[Math.floor(m / 2)]
  const avance = new Vector3(...cortes[m - 1].p).sub(new Vector3(...cortes[0].p))
  if (new Vector3(...c.lado).cross(new Vector3(...c.lomo)).dot(avance) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Ventana alargada de una placa, centrada en z = 0. */
export interface Ventana { x0: number; x1: number; ancho: number }

/**
 * Placa acostada (el espesor va en Y) con ventanas de verdad y cantos
 * redondeados. `ancho` da la medida en Z para cada x.
 */
export function placaCalada(x0: number, x1: number, y: number, espesor: number, ancho: (x: number) => number, ventanas: Ventana[] = []): BufferGeometry {
  const b = Math.min(0.35, espesor * 0.25)
  const n = 40
  const forma = new Shape()
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n)
    if (i) forma.lineTo(x, -ancho(x) / 2 + b)
    else forma.moveTo(x, -ancho(x) / 2 + b)
  }
  for (let i = n; i >= 0; i--) forma.lineTo(lerp(x0, x1, i / n), ancho(lerp(x0, x1, i / n)) / 2 - b)
  forma.closePath()
  for (const v of ventanas) {
    const r = v.ancho / 2 + b
    const hueco = new Path()
    hueco.moveTo(v.x0 + r, -r)
    hueco.lineTo(v.x1 - r, -r)
    hueco.absarc(v.x1 - r, 0, r, -Math.PI / 2, Math.PI / 2, false)
    hueco.lineTo(v.x0 + r, r)
    hueco.absarc(v.x0 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false)
    forma.holes.push(hueco)
  }
  const g = new ExtrudeGeometry(forma, { depth: espesor - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 16 })
  g.rotateX(Math.PI / 2)
  g.translate(0, y + espesor / 2 - b, 0)
  return g
}

/** Diente de sierra de paso 1: 0 en la cresta y 1 en el fondo. */
export const sierra = (x: number) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2
