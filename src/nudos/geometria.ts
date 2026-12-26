import { Matrix4, Quaternion, Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { colocar, lineaCentral, tramosDe } from '../three/arco'

// Geometría de las animaciones de nudos y suturas, sin dibujar nada: aquí se
// calcula dónde está cada cosa (aguja, hilo, puntos de entrada). Así se puede
// probar con números lo que después se ve en 3D.
//
// Ejes de la escena (milímetros): la herida corre a lo largo de X; Y es la
// altura (la superficie de la piel está en y = 0) y Z va de un borde al otro.
// Quien sutura mira la herida desde −X, así que +Z queda a su derecha.

export const V = (x: number, y: number, z: number) => new Vector3(x, y, z)
export const ARRIBA = V(0, 1, 0)

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}
export function lerpV(a: Vector3, b: Vector3, t: number) {
  return a.clone().lerp(b, t)
}
export function clamp01(t: number) {
  return Math.min(1, Math.max(0, t))
}
/** Curva suave de 0 a 1 (arranca y frena despacio). */
export function suave(t: number) {
  const u = clamp01(t)
  return u * u * (3 - 2 * u)
}
/** Tramo de un intervalo: 0 antes de a, 1 después de b, suave en el medio. */
export function tramo(u: number, a: number, b: number) {
  return suave((u - a) / (b - a))
}

// ─── La aguja ───────────────────────────────────────────────────────────────

export interface ModeloAguja {
  parametros: ParametrosAguja
  /** Radio de curvatura (mm). */
  radio: number
  /** Centro de la curva en el sistema propio de la aguja (plano XY). */
  centro: [number, number]
  /** Ángulo (alrededor del centro) del extremo de unión. */
  anguloUnion: number
  /** Ángulo de la punta. */
  anguloPunta: number
  /** +1 si de la unión a la punta se gira en sentido antihorario alrededor de +Z. */
  sentido: 1 | -1
  /** Ángulo que abarca la aguja (rad). */
  abarca: number
}

/** Mide una aguja curva tal como la dibuja el generador 3D. */
export function modeloAguja(parametros: ParametrosAguja): ModeloAguja {
  const tramos = tramosDe(parametros.forma, parametros.largoMm)
  const p = colocar(lineaCentral(tramos, 60), tramos)
  const a = p[0]
  const b = p[30]
  const c = p[60]
  const centro = circuncentro([a.x, a.y], [b.x, b.y], [c.x, c.y])
  const ang = (q: { x: number; y: number }) => Math.atan2(q.y - centro[1], q.x - centro[0])
  const anguloUnion = ang(a)
  const medio = ang(b)
  // Se elige el sentido de giro que pasa por el punto medio.
  const sentido: 1 | -1 = vueltaPositiva(medio - anguloUnion) < Math.PI ? 1 : -1
  const abarca = vueltaPositiva((ang(c) - anguloUnion) * sentido)
  return {
    parametros,
    radio: Math.hypot(a.x - centro[0], a.y - centro[1]),
    centro,
    anguloUnion,
    anguloPunta: anguloUnion + sentido * abarca,
    sentido,
    abarca,
  }
}

function vueltaPositiva(a: number) {
  let d = a % (2 * Math.PI)
  if (d < 0) d += 2 * Math.PI
  return d
}

function circuncentro(a: [number, number], b: [number, number], c: [number, number]): [number, number] {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]))
  const a2 = a[0] ** 2 + a[1] ** 2
  const b2 = b[0] ** 2 + b[1] ** 2
  const c2 = c[0] ** 2 + c[1] ** 2
  return [
    (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d,
    (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d,
  ]
}

export interface Transformacion {
  p: Vector3
  q: Quaternion
}

export interface AgujaUbicada {
  t: Transformacion
  centro: Vector3
  /** Eje de giro de la aguja. */
  eje: Vector3
  /** Punto de la aguja a una fracción f del largo: 0 = unión (donde va el hilo), 1 = punta. */
  punto: (f: number) => Vector3
}

/**
 * Ubica la aguja con la punta en `punta`, avanzando hacia `avance` y con el
 * centro de su curva hacia `adentro`.
 */
export function ubicarAguja(m: ModeloAguja, punta: Vector3, avance: Vector3, adentro: Vector3): AgujaUbicada {
  const T = avance.clone().normalize()
  const N = adentro.clone().sub(T.clone().multiplyScalar(adentro.dot(T))).normalize()
  const U = N.clone().negate() // del centro hacia la punta
  const W = U.clone().cross(T) // girar alrededor de W hace avanzar la punta
  const centro = punta.clone().addScaledVector(N, m.radio)
  // Un vector propio a un ángulo α del centro queda a φ = s·α + δ (φ = 0 en la punta).
  const s = m.sentido
  const delta = -s * m.anguloPunta
  const Ud = U.clone().multiplyScalar(Math.cos(delta)).addScaledVector(T, Math.sin(delta))
  const Vd = U.clone().multiplyScalar(-Math.sin(delta)).addScaledVector(T, Math.cos(delta)).multiplyScalar(s)
  const Wd = W.clone().multiplyScalar(s)
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(Ud, Vd, Wd))
  const p = centro.clone().sub(V(m.centro[0], m.centro[1], 0).applyQuaternion(q))
  const punto = (f: number) => {
    const a = m.anguloUnion + m.sentido * m.abarca * f
    return V(m.centro[0] + Math.cos(a) * m.radio, m.centro[1] + Math.sin(a) * m.radio, 0).applyQuaternion(q).add(p)
  }
  return { t: { p, q }, centro, eje: W, punto }
}

// ─── Pasadas a través del tejido ────────────────────────────────────────────

/**
 * Recorrido de la aguja dentro del tejido: un arco de círculo que entra en
 * `entrada`, sale en `salida` y se aleja de la cuerda hacia `hacia` hasta la
 * profundidad pedida. Fuera de esos extremos el círculo continúa: por ahí
 * llega la punta antes de entrar y por ahí sale al extraer la aguja.
 */
export interface Pasada {
  entrada: Vector3
  salida: Vector3
  centro: Vector3
  radio: number
  /** Girar la entrada alrededor de este eje lleva hacia la salida. */
  eje: Vector3
  /** Ángulo recorrido dentro del tejido (rad). */
  barrido: number
  /** Hacia dónde se hunde el arco. */
  hacia: Vector3
  profundidad: number
}

export function pasada(entrada: Vector3, salida: Vector3, hacia: Vector3, profundidad: number): Pasada {
  const cuerda = salida.clone().sub(entrada)
  const d = cuerda.length() / 2
  const D = hacia.clone().sub(cuerda.clone().multiplyScalar(hacia.dot(cuerda) / cuerda.lengthSq())).normalize()
  const h = profundidad
  const R = (d * d + h * h) / (2 * h)
  const medio = entrada.clone().add(salida).multiplyScalar(0.5)
  const centro = medio.clone().addScaledVector(D, h - R)
  const a = entrada.clone().sub(centro)
  const b = salida.clone().sub(centro)
  // Eje tal que girar desde la entrada pase primero por el fondo del arco.
  const eje = a.clone().cross(D).normalize()
  let barrido = Math.acos(Math.min(1, Math.max(-1, a.dot(b) / (a.length() * b.length()))))
  if (h > R) barrido = 2 * Math.PI - barrido
  return { entrada, salida, centro, radio: R, eje, barrido, hacia: D, profundidad }
}

/** Punto del círculo de la pasada a un ángulo φ desde la entrada (φ < 0: antes de entrar). */
export function puntoPasada(p: Pasada, phi: number): Vector3 {
  return p.entrada.clone().sub(p.centro).applyAxisAngle(p.eje, phi).add(p.centro)
}

/** Dirección de avance de la punta en el ángulo φ. */
export function avancePasada(p: Pasada, phi: number): Vector3 {
  return p.eje.clone().cross(puntoPasada(p, phi).sub(p.centro)).normalize()
}

/** Puntos del arco entre dos ángulos. */
export function arcoPasada(p: Pasada, desde: number, hasta: number, n = 24): Vector3[] {
  const l: Vector3[] = []
  for (let i = 0; i <= n; i++) l.push(puntoPasada(p, lerp(desde, hasta, i / n)))
  return l
}

/**
 * Ángulo de entrada: entre la dirección de la aguja al cruzar la superficie
 * y el plano de la piel (90° = perpendicular). En las pasadas intradérmicas,
 * que corren paralelas a la piel, se mide respecto de la pared de la herida.
 */
export function anguloEntrada(p: Pasada, normalSuperficie = ARRIBA): number {
  const s = Math.abs(avancePasada(p, 0).dot(normalSuperficie))
  return (Math.asin(Math.min(1, s)) * 180) / Math.PI
}

// ─── Curvas de hilo ─────────────────────────────────────────────────────────

/** Bézier cúbica. */
export function bezier(a: Vector3, c1: Vector3, c2: Vector3, b: Vector3, n = 16): Vector3[] {
  const l: Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    l.push(
      a.clone().multiplyScalar(u * u * u)
        .addScaledVector(c1, 3 * u * u * t)
        .addScaledVector(c2, 3 * u * t * t)
        .addScaledVector(b, t * t * t),
    )
  }
  return l
}

/** Hilo suelto entre dos puntos: sale de `a` hacia `da` y llega a `b` viniendo desde `db`. */
export function hiloLibre(a: Vector3, b: Vector3, da?: Vector3 | null, db?: Vector3 | null, n = 16, tension = 0.35): Vector3[] {
  const k = a.distanceTo(b) * tension
  const c1 = da ? a.clone().addScaledVector(da.clone().normalize(), k) : lerpV(a, b, 0.33)
  const c2 = db ? b.clone().addScaledVector(db.clone().normalize(), -k) : lerpV(a, b, 0.66)
  return bezier(a, c1, c2, b, n)
}

/** Largo de una polilínea. */
export function largo(l: Vector3[]): number {
  let s = 0
  for (let i = 1; i < l.length; i++) s += l[i].distanceTo(l[i - 1])
  return s
}

/** Recorta una polilínea a un largo máximo contado desde su comienzo. */
export function recortar(l: Vector3[], max: number): Vector3[] {
  const r: Vector3[] = [l[0]]
  let s = 0
  for (let i = 1; i < l.length; i++) {
    const d = l[i].distanceTo(l[i - 1])
    if (s + d >= max) {
      r.push(lerpV(l[i - 1], l[i], d > 0 ? (max - s) / d : 0))
      return r
    }
    s += d
    r.push(l[i])
  }
  return r
}

/**
 * Una hebra que se retuerce con otra: hélice que avanza por `eje` (de −w a +w
 * alrededor de `centro`), da `vueltas` giros y empieza abajo. La quiralidad
 * depende solo de `sentido`. Dos hebras que recorren el mismo eje en sentidos
 * contrarios, con un número de vueltas terminado en ½, quedan siempre opuestas:
 * es la forma real de una media lazada.
 */
export function trenza(centro: Vector3, eje: Vector3, arriba: Vector3, radio: number, vueltas: number, w: number, sentido: 1 | -1, desvio = 0): Vector3[] {
  const e = eje.clone().normalize()
  const b = arriba.clone().sub(e.clone().multiplyScalar(arriba.dot(e))).normalize()
  const a = b.clone().cross(e)
  const m = Math.max(10, Math.ceil(vueltas * 22))
  const l: Vector3[] = []
  for (let i = 0; i <= m; i++) {
    const s = i / m
    const ang = -Math.PI / 2 + sentido * s * vueltas * 2 * Math.PI
    const c = Math.cos(ang)
    const n = Math.sin(ang)
    l.push(
      centro.clone()
        .addScaledVector(e, (2 * s - 1) * w)
        .addScaledVector(a, c * radio - n * desvio)
        .addScaledVector(b, n * radio + c * desvio),
    )
  }
  return l
}

/** Redondea las esquinas de una polilínea (Chaikin); los extremos no se mueven. */
export function suavizar(l: Vector3[], marca: number[], pasadas = 2): { p: Vector3[]; r: number[] } {
  let p = l
  let r = marca
  for (let k = 0; k < pasadas; k++) {
    if (p.length < 3) break
    const q: Vector3[] = [p[0]]
    const s: number[] = [r[0]]
    for (let i = 0; i < p.length - 1; i++) {
      if (i > 0) {
        q.push(lerpV(p[i], p[i + 1], 0.25))
        s.push(r[i])
      }
      if (i < p.length - 2) {
        q.push(lerpV(p[i], p[i + 1], 0.75))
        s.push(r[i + 1])
      }
    }
    q.push(p[p.length - 1])
    s.push(r[r.length - 1])
    p = q
    r = s
  }
  return { p, r }
}

/** Milímetros de recta que «valen» lo mismo que un radián de curva al repartir los puntos. */
const PESO_CURVA = 0.45

/**
 * Reparte n puntos sobre la polilínea, más juntos donde se curva (los nudos), y
 * los escribe en `destino` (x, y, z seguidos). `marca` acompaña a cada punto.
 */
export function remuestrear(l: Vector3[], marca: Uint8Array | number[], n: number, destino: Float32Array, marcas: Uint8Array) {
  const acum = new Float64Array(l.length)
  let ax = 0
  let ay = 0
  let az = 0
  for (let i = 1; i < l.length; i++) {
    let x = l[i].x - l[i - 1].x
    let y = l[i].y - l[i - 1].y
    let z = l[i].z - l[i - 1].z
    const d = Math.hypot(x, y, z)
    let giro = 0
    if (d > 1e-9) {
      x /= d
      y /= d
      z /= d
      if (ax || ay || az) giro = Math.acos(Math.min(1, Math.max(-1, x * ax + y * ay + z * az)))
      ax = x
      ay = y
      az = z
    }
    acum[i] = acum[i - 1] + d + PESO_CURVA * giro
  }
  const total = acum[l.length - 1] || 1
  let j = 0
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * total
    while (j < l.length - 2 && acum[j + 1] < s) j++
    const k = Math.min(j + 1, l.length - 1)
    const d = acum[k] - acum[j]
    const t = d > 1e-9 ? Math.min(1, Math.max(0, (s - acum[j]) / d)) : 0
    const a = l[j]
    const b = l[k]
    destino[i * 3] = a.x + (b.x - a.x) * t
    destino[i * 3 + 1] = a.y + (b.y - a.y) * t
    destino[i * 3 + 2] = a.z + (b.z - a.z) * t
    marcas[i] = marca[t < 0.5 ? j : k] ?? 0
  }
}

/**
 * Cuántas vueltas da un hilo alrededor de otro, con signo (integral de Gauss).
 * El signo dice hacia qué lado se enrollan: en un nudo cuadrado, cada lazada lo
 * tiene contrario a la anterior; en uno de abuela, igual.
 */
export function vueltasEntre(a: Vector3[], b: Vector3[]): number {
  let s = 0
  for (let i = 1; i < a.length; i++) {
    const da = a[i].clone().sub(a[i - 1])
    const ma = lerpV(a[i], a[i - 1], 0.5)
    for (let j = 1; j < b.length; j++) {
      const r = ma.clone().sub(lerpV(b[j], b[j - 1], 0.5))
      const d = r.length()
      if (d > 1e-6) s += da.clone().cross(b[j].clone().sub(b[j - 1])).dot(r) / d ** 3
    }
  }
  return s / (4 * Math.PI)
}
