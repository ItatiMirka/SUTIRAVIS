import { Matrix4, Quaternion, Vector3 } from 'three'
import { lerp, lerpV } from './geometria'
import { REPOSO } from './manoReposo'

// Manos articuladas, sin dibujar nada: dados los ángulos de los dedos y dónde
// está la mano, calcula cada articulación y los puntos por donde pasa el hilo
// (yemas, dorso de un dedo, palma). El modelo 3D solo copia estas matrices.

export type Lado = 'izq' | 'der'
export type Dedo = 'indice' | 'medio' | 'anular' | 'menique'

/** Flexión de las tres articulaciones de un dedo (grados) y separación hacia el pulgar. */
export type Flexion = [mcf: number, ifp: number, ifd: number, separacion?: number]

export interface Gesto {
  /** Base del pulgar: flexión, separación y oposición; después, sus dos articulaciones (grados). */
  pulgar: [flexion: number, separacion: number, oposicion: number, mf: number, itf: number]
  indice: Flexion
  medio: Flexion
  anular: Flexion
  menique: Flexion
}

/** Una mano en la escena: dónde está la muñeca, hacia dónde apuntan los dedos y mira la palma. */
export interface Mano {
  gesto: Gesto
  p: Vector3
  q: Quaternion
}

/** Escala de la escena: la mano, de unos 19 cm, se dibuja de unas 28 unidades para usar las mismas cámaras y luces. */
export const ESCALA_MANO = 0.15

const PREFIJO: Record<Dedo, string> = { indice: 'index-finger', medio: 'middle-finger', anular: 'ring-finger', menique: 'pinky-finger' }
const DEDOS = Object.keys(PREFIJO) as Dedo[]
const RAD = Math.PI / 180

const posicion = (n: string) => new Vector3(REPOSO[n][0], REPOSO[n][1], REPOSO[n][2])
const giro = (n: string) => new Quaternion(REPOSO[n][3], REPOSO[n][4], REPOSO[n][5], REPOSO[n][6]).normalize()
const MUNECA = posicion('wrist')

/**
 * Giro de una articulación alrededor de sus propios ejes (convención WebXR:
 * −Z hacia la punta, +Y hacia el dorso, +X de costado), como movimiento de
 * todo lo que viene después.
 */
function girar(nombre: string, flexion: number, separacion: number, torsion = 0): Matrix4 {
  const r = giro(nombre)
  const local = new Quaternion()
    .setFromAxisAngle(new Vector3(0, 1, 0), separacion * RAD)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -flexion * RAD))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), torsion * RAD))
  const q = r.clone().multiply(local).multiply(r.clone().invert())
  const p = posicion(nombre)
  return new Matrix4().compose(p.clone().sub(p.clone().applyQuaternion(q)), q, new Vector3(1, 1, 1))
}

/** Cuánto se movió cada articulación desde el reposo (en el sistema del modelo, mm). */
export function articular(g: Gesto): Record<string, Matrix4> {
  const r: Record<string, Matrix4> = { wrist: new Matrix4() }
  const [f, s, o, mf, itf] = g.pulgar
  r['thumb-metacarpal'] = girar('thumb-metacarpal', f, s, o)
  r['thumb-phalanx-proximal'] = r['thumb-metacarpal'].clone().multiply(girar('thumb-phalanx-proximal', mf, 0))
  r['thumb-phalanx-distal'] = r['thumb-phalanx-proximal'].clone().multiply(girar('thumb-phalanx-distal', itf, 0))
  r['thumb-tip'] = r['thumb-phalanx-distal']
  for (const d of DEDOS) {
    const n = PREFIJO[d]
    const [a, b, c, sep = 0] = g[d]
    r[`${n}-metacarpal`] = new Matrix4()
    r[`${n}-phalanx-proximal`] = girar(`${n}-phalanx-proximal`, a, sep)
    r[`${n}-phalanx-intermediate`] = r[`${n}-phalanx-proximal`].clone().multiply(girar(`${n}-phalanx-intermediate`, b, 0))
    r[`${n}-phalanx-distal`] = r[`${n}-phalanx-intermediate`].clone().multiply(girar(`${n}-phalanx-distal`, c, 0))
    r[`${n}-tip`] = r[`${n}-phalanx-distal`]
  }
  return r
}

/** Matriz de la mano: del modelo (izquierda en reposo, mm) a la escena. La derecha es su espejo. */
export function matrizMano(m: Mano, lado: Lado): Matrix4 {
  const D = new Vector3(1, 0, 0).applyQuaternion(m.q)
  const N = new Vector3(0, 1, 0).applyQuaternion(m.q)
  const R = lado === 'izq' ? N.clone().cross(D) : D.clone().cross(N)
  // En el modelo la palma mira a +X, los dedos a −Y y el pulgar a −Z.
  return new Matrix4()
    .makeBasis(N, D.negate(), R.negate())
    .scale(new Vector3(ESCALA_MANO, ESCALA_MANO, ESCALA_MANO))
    .setPosition(m.p)
    .multiply(new Matrix4().makeTranslation(-MUNECA.x, -MUNECA.y, -MUNECA.z))
}

/** Orientación de la mano: hacia dónde apuntan los dedos y hacia dónde mira la palma. */
export function orientar(dedos: Vector3, palma: Vector3): Quaternion {
  const D = dedos.clone().normalize()
  const N = palma.clone().sub(D.clone().multiplyScalar(palma.dot(D))).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(D, N, D.clone().cross(N)))
}

// ─── Puntos de la mano por donde pasa el hilo ───────────────────────────────

/** Punto sobre la superficie: hueso, fracción hasta la articulación siguiente y salida en X, Y (dorso) y Z locales (mm). */
interface Punto {
  a: string
  b: string
  f: number
  /** mm hacia el dorso (> 0) o hacia la yema (< 0). */
  dorso: number
  /** mm hacia el lado del pulgar. */
  lado?: number
}

const yema = (n: string, dorso = -7): Punto => ({ a: `${n}-phalanx-distal`, b: `${n}-tip`, f: 0.55, dorso })

const PUNTOS = {
  yemaPulgar: yema('thumb', -8),
  yemaIndice: yema('index-finger'),
  yemaMedio: yema('middle-finger'),
  yemaAnular: yema('ring-finger'),
  /** Dorso de la última falange: donde el dedo empuja el hilo. */
  dorsoPulgar: { a: 'thumb-phalanx-distal', b: 'thumb-tip', f: 0.1, dorso: 10.5 },
  dorsoIndice: { a: 'index-finger-phalanx-distal', b: 'index-finger-tip', f: 0.15, dorso: 8.5 },
  dorsoMedio: { a: 'middle-finger-phalanx-distal', b: 'middle-finger-tip', f: 0.15, dorso: 8.5 },
  /** Lado de la yema por donde el hilo se apoya al empujarlo. */
  puntaPulgar: { a: 'thumb-phalanx-distal', b: 'thumb-tip', f: 1.05, dorso: 0 },
  puntaIndice: { a: 'index-finger-phalanx-distal', b: 'index-finger-tip', f: 1.05, dorso: 0 },
  puntaMedio: { a: 'middle-finger-phalanx-distal', b: 'middle-finger-tip', f: 1.05, dorso: 0 },
  /** El hilo dentro del puño, bajo el medio y el anular. */
  puno: { a: 'middle-finger-phalanx-intermediate', b: 'middle-finger-phalanx-distal', f: 0.5, dorso: -9 },
  punoFin: { a: 'pinky-finger-phalanx-intermediate', b: 'pinky-finger-phalanx-distal', f: 0.5, dorso: -8 },
} satisfies Record<string, Punto>

export type NombrePunto = keyof typeof PUNTOS | 'pinza' | 'pinzaMedio' | 'tijera' | 'pinzaAnular'

/** Pares de yemas que sostienen el hilo entre las dos. */
const PARES: Partial<Record<NombrePunto, [keyof typeof PUNTOS, keyof typeof PUNTOS]>> = {
  pinza: ['yemaPulgar', 'yemaIndice'],
  pinzaMedio: ['yemaPulgar', 'yemaMedio'],
  tijera: ['yemaIndice', 'dorsoMedio'],
  pinzaAnular: ['yemaAnular', 'dorsoMedio'],
}

/** Punto en el sistema del modelo. */
export function puntoLocal(g: Gesto, nombre: NombrePunto, art = articular(g)): Vector3 {
  const par = PARES[nombre]
  if (par) return puntoLocal(g, par[0], art).add(puntoLocal(g, par[1], art)).multiplyScalar(0.5)
  const d: Punto = PUNTOS[nombre as keyof typeof PUNTOS]
  const q = giro(d.a)
  return lerpV(posicion(d.a), posicion(d.b), d.f)
    .addScaledVector(new Vector3(0, 1, 0).applyQuaternion(q), d.dorso)
    .addScaledVector(new Vector3(1, 0, 0).applyQuaternion(q), d.lado ?? 0)
    .applyMatrix4(art[d.a])
}

/** Punto de la mano en la escena. */
export function puntoMano(m: Mano, lado: Lado, nombre: NombrePunto): Vector3 {
  return puntoLocal(m.gesto, nombre).applyMatrix4(matrizMano(m, lado))
}

/** Coloca la mano de modo que uno de sus puntos quede exactamente en `en`. */
export function manoEn(lado: Lado, gesto: Gesto, punto: NombrePunto, en: Vector3, dedos: Vector3, palma: Vector3): Mano {
  const m: Mano = { gesto, p: new Vector3(), q: orientar(dedos, palma) }
  m.p.subVectors(en, puntoMano(m, lado, punto))
  return m
}

const mezcla = <T extends readonly (number | undefined)[]>(a: T, b: T, k: number) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => lerp(a[i] ?? 0, b[i] ?? 0, k)) as unknown as T

export function mezclaGesto(a: Gesto, b: Gesto, k: number): Gesto {
  return {
    pulgar: mezcla(a.pulgar, b.pulgar, k),
    indice: mezcla<Flexion>(a.indice, b.indice, k),
    medio: mezcla<Flexion>(a.medio, b.medio, k),
    anular: mezcla<Flexion>(a.anular, b.anular, k),
    menique: mezcla<Flexion>(a.menique, b.menique, k),
  }
}

export function mezclaMano(a: Mano, b: Mano, k: number): Mano {
  return { gesto: mezclaGesto(a.gesto, b.gesto, k), p: lerpV(a.p, b.p, k), q: a.q.clone().slerp(b.q, k) }
}
