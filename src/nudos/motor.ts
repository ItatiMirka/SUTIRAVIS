import { Matrix4, Quaternion, Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import {
  ARRIBA,
  arcoPasada,
  anguloEntrada,
  avancePasada,
  helice,
  hiloLibre,
  largo as largoPoli,
  lerp,
  lerpV,
  modeloAguja,
  puntoPasada,
  recortar,
  tramo,
  ubicarAguja,
  V,
  type AgujaUbicada,
  type ModeloAguja,
  type Pasada,
  type Transformacion,
} from './geometria'

// Motor de las animaciones. Cada técnica se escribe como un guion de clips
// (tramos de tiempo); un clip es una función que, para u entre 0 y 1, dice
// dónde está todo. El reproductor pide la escena de cualquier instante: así
// se puede saltar a un paso, ir cuadro a cuadro o cambiar la velocidad.

// ─── Escena ─────────────────────────────────────────────────────────────────

export interface Porta extends Transformacion {
  /** 0 = mandíbulas cerradas, 1 = abiertas del todo. */
  apertura: number
}

export type Marca =
  /** Arco entre dos direcciones con su valor (ángulo de entrada). */
  | { tipo: 'angulo'; vertice: Vector3; a: Vector3; b: Vector3; texto: string }
  /** Regla entre dos puntos (distancia al borde, separación). */
  | { tipo: 'regla'; a: Vector3; b: Vector3; texto: string }
  /** Flecha circular: sentido de una lazada. */
  | { tipo: 'giro'; centro: Vector3; eje: Vector3; radio: number; sentido: 1 | -1; texto: string; color: string }
  /** Texto en un punto. */
  | { tipo: 'nota'; en: Vector3; texto: string }

export interface Cierre {
  x: number
  /** 0 = herida abierta, 1 = bordes juntos. */
  f: number
}

/** Un trozo de hilo: polilínea y, por punto, 1 si va resaltado. */
export interface TrozoHilo {
  p: Vector3[]
  r: number[]
}

export interface Escena {
  aguja: Transformacion | null
  porta: Porta | null
  /** Pinza de disección (Adson) en la otra mano, que toma y evierte el borde. */
  pinza: Porta | null
  /** El hilo, desde el cabo corto hasta el engarce de la aguja (más de un trozo si se cortó). */
  hilo: TrozoHilo[]
  cierre: Cierre[]
  marcas: Marca[]
}

// ─── Guion ──────────────────────────────────────────────────────────────────

export interface Clip {
  inicio: number
  dur: number
  paso: string
  f: (u: number) => Escena
}

export type TipoCritico = 'angulo' | 'distancia' | 'profundidad' | 'separacion' | 'alternancia'

export const NOMBRE_CRITICO: Record<TipoCritico, string> = {
  angulo: 'Ángulo de entrada',
  distancia: 'Distancia al borde',
  profundidad: 'Profundidad',
  separacion: 'Separación entre puntos',
  alternancia: 'Alternancia de lazadas',
}

/** Un punto que la revisora clínica debe mirar cuadro a cuadro. */
export interface Critico {
  tipo: TipoCritico
  paso: string
  /** Segundo de la animación donde se ve. */
  t: number
  texto: string
  medido: number
  objetivo: number
  tolerancia: number
  unidad: string
}

export interface Herida {
  /** Extremos de la herida sobre el eje X (mm). */
  desde: number
  hasta: number
  /** Separación de los bordes antes de suturar (mm). */
  apertura: number
}

export interface Animacion {
  id: string
  duracion: number
  clips: Clip[]
  pasos: { id: string; inicio: number; fin: number }[]
  criticos: Critico[]
  /** Radio de cada pasada frente al de la aguja: si la pasada es más cerrada, la aguja tendría que girar de más. */
  pasadas: { paso: string; radioPasada: number; radioAguja: number }[]
  herida: Herida
  aguja: ParametrosAguja
}

export class Guion {
  clips: Clip[] = []
  criticos: Critico[] = []
  pasadas: Animacion['pasadas'] = []
  t = 0
  private paso = 'inicio'

  empezar(paso: string) {
    this.paso = paso
  }
  clip(dur: number, f: (u: number) => Escena) {
    this.clips.push({ inicio: this.t, dur, paso: this.paso, f })
    this.t += dur
  }
  /** Marca un punto crítico en el instante `t` (por defecto, el final del último clip). */
  critico(c: Omit<Critico, 'paso' | 't'>, t = this.t, paso = this.paso) {
    this.criticos.push({ ...c, paso, t: Math.round(t * 100) / 100 })
  }

  terminar(id: string, herida: Herida, aguja: ParametrosAguja): Animacion {
    const pasos: Animacion['pasos'] = []
    for (const c of this.clips) {
      const ultimo = pasos[pasos.length - 1]
      if (ultimo && ultimo.id === c.paso) ultimo.fin = c.inicio + c.dur
      else pasos.push({ id: c.paso, inicio: c.inicio, fin: c.inicio + c.dur })
    }
    return { id, duracion: this.t, clips: this.clips, pasos, criticos: this.criticos, pasadas: this.pasadas, herida, aguja }
  }
}

/** La escena en el segundo t. */
export function evaluar(a: Animacion, t: number): Escena {
  const tt = Math.min(Math.max(t, 0), a.duracion)
  let lo = 0
  let hi = a.clips.length - 1
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1
    if (a.clips[m].inicio <= tt) lo = m
    else hi = m - 1
  }
  const c = a.clips[lo]
  return c.f(c.dur > 0 ? Math.min(1, (tt - c.inicio) / c.dur) : 1)
}

/** Índice del paso que se ve en el segundo t. */
export function pasoEn(a: Animacion, t: number): number {
  const i = a.pasos.findIndex((p) => t < p.fin - 1e-6)
  return i === -1 ? a.pasos.length - 1 : i
}

// ─── Mundo: lo que ya quedó hecho ───────────────────────────────────────────

/** Estado fijo entre clips: el hilo ya colocado y los puntos ya cerrados. */
export interface Mundo {
  /** Hilo fijo desde su comienzo; su último punto es por donde sigue. */
  hilo: Vector3[]
  resaltado: number[]
  cierre: Cierre[]
}

function copia(m: Mundo): Mundo {
  return { hilo: m.hilo.slice(), resaltado: m.resaltado.slice(), cierre: m.cierre.map((c) => ({ ...c })) }
}

function escena(
  m: Mundo,
  o: { aguja?: Transformacion | null; porta?: Porta | null; pinza?: Porta | null; antes?: Vector3[]; despues?: Vector3[]; cierreExtra?: Cierre | null; marcas?: Marca[] },
): Escena {
  const antes = o.antes ?? []
  const despues = o.despues ?? []
  return {
    aguja: o.aguja ?? null,
    porta: o.porta ?? null,
    pinza: o.pinza ?? null,
    hilo: [{ p: [...antes, ...m.hilo, ...despues], r: [...antes.map(() => 0), ...m.resaltado, ...despues.map(() => 0)] }],
    cierre: o.cierreExtra ? [...m.cierre, o.cierreExtra] : m.cierre,
    marcas: o.marcas ?? [],
  }
}

// ─── Portaagujas ────────────────────────────────────────────────────────────

/** Orientación del portaagujas: X hacia la punta, Y en el sentido en que cierran las mandíbulas. */
function orientacion(x: Vector3, y: Vector3): Quaternion {
  const X = x.clone().normalize()
  const Y = y.clone().sub(X.clone().multiplyScalar(y.dot(X))).normalize()
  const Z = X.clone().cross(Y)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(X, Y, Z))
}

/** Portaagujas apuntando hacia +X (lejos de quien sutura) con las mandíbulas en vertical. */
export const Q_PORTA = orientacion(V(1, 0, 0), V(0, 1, 0))

/** El portaagujas tomando la aguja a la fracción f (0 = unión, 1 = punta). */
function portaEnAguja(a: AgujaUbicada, f: number, preferencia: Vector3, apertura = 0): Porta {
  const g = a.punto(f)
  const x = a.eje.clone()
  if (x.dot(preferencia) < 0) x.negate()
  return { p: g, q: orientacion(x, g.clone().sub(a.centro)), apertura }
}

function mezclaPorta(a: Porta, b: Porta, t: number): Porta {
  return { p: lerpV(a.p, b.p, t), q: a.q.clone().slerp(b.q, t), apertura: lerp(a.apertura, b.apertura, t) }
}

function portaLibre(p: Vector3, apertura = 0, q = Q_PORTA): Porta {
  return { p, q: q.clone(), apertura }
}

/** La misma aguja, trasladada. */
function trasladar(a: AgujaUbicada, d: Vector3): AgujaUbicada {
  return {
    t: { p: a.t.p.clone().add(d), q: a.t.q },
    centro: a.centro.clone().add(d),
    eje: a.eje,
    punto: (f) => a.punto(f).add(d),
  }
}

/** Mezcla dos poses de la aguja (traslada y gira alrededor de su centro de masa aproximado). */
function mezclaAguja(a: AgujaUbicada, b: AgujaUbicada, k: number): AgujaUbicada {
  if (k <= 0) return a
  if (k >= 1) return b
  const q = a.t.q.clone().slerp(b.t.q, k)
  const p = lerpV(a.t.p, b.t.p, k)
  const inv = b.t.q.clone().invert()
  const local = (w: Vector3) => w.clone().sub(b.t.p).applyQuaternion(inv)
  const aWorld = (l: Vector3) => l.clone().applyQuaternion(q).add(p)
  return {
    t: { p, q },
    centro: aWorld(local(b.centro)),
    eje: b.eje.clone().applyQuaternion(inv).applyQuaternion(q),
    punto: (f) => aWorld(local(b.punto(f))),
  }
}

// ─── Pasar la aguja ─────────────────────────────────────────────────────────

export interface Contexto {
  g: Guion
  mundo: Mundo
  aguja: ModeloAguja
  herida: Herida
  /** Hacia dónde apunta el portaagujas (de la mano a la punta). */
  preferencia: Vector3
  /** Multiplica las duraciones. */
  ritmo: number
}

export function contexto(g: Guion, aguja: ParametrosAguja, herida: Herida, preferencia = V(1, 0, 0)): Contexto {
  return { g, mundo: { hilo: [], resaltado: [], cierre: [] }, aguja: modeloAguja(aguja), herida, preferencia, ritmo: 1 }
}

/** Se toma la aguja a 1/3 de su largo desde la unión (2/3 desde la punta). */
export const AGARRE = 1 / 3
const AGARRE_PUNTA = 0.82

export interface OpcionesPasada {
  /** Ids de los pasos. Los opcionales que falten se suman al paso anterior. */
  pasos: { cargar?: string; entrar: string; atravesar?: string; extraer: string; tirar?: string }
  /** Primera pasada: el cabo corto queda apoyado sobre la piel en esta dirección desde la entrada. */
  cola?: { direccion: Vector3; largoInicial: number; largoFinal: number }
  /** Puntos por los que pasa el hilo desde lo ya fijo hasta la entrada. */
  via?: Vector3[]
  /** Cuánto se cierra la herida al ajustar esta pasada (0 = nada). */
  cierre?: number
  /** Adónde se lleva el engarce de la aguja al terminar de tirar. */
  destino?: Vector3
  /** Muestra la regla de distancia al borde y el ángulo de entrada. */
  marcas?: boolean
  /** Puntos críticos a registrar: valores esperados. */
  criticos?: { angulo?: number; distancia?: number; profundidad?: number; tolerancia?: number }
  /** Pose de la aguja de la que se parte (la de la pasada anterior). */
  desde?: AgujaUbicada | null
  tiempos?: Partial<Record<'cargar' | 'entrar' | 'atravesar' | 'soltar' | 'extraer' | 'tirar', number>>
}

export interface ResultadoPasada {
  /** La aguja al terminar de tirar. */
  final: AgujaUbicada
  porta: Porta
  /** Recorrido del hilo dentro del tejido (entrada → salida). */
  tejido: Vector3[]
}

/** Cabo corto apoyado sobre la piel, que termina en la entrada. */
function cola(entrada: Vector3, dir: Vector3, l: number): Vector3[] {
  const d = dir.clone().setY(0).normalize()
  const fin = entrada.clone().addScaledVector(d, l).setY(0.22)
  const medio = entrada.clone().addScaledVector(d, Math.min(3, l * 0.3)).setY(0.22)
  return [...hiloLibre(fin, medio, null, d.clone().negate(), 10), entrada.clone()]
}

/** ¿La pasada va de un borde al otro (plano vertical)? Si no, es intradérmica (plano horizontal). */
const esVertical = (P: Pasada) => Math.abs(P.hacia.y) > 0.5

/**
 * Pasa la aguja de la entrada a la salida siguiendo su curva: cargar, entrar
 * perpendicular, atravesar con un giro de muñeca, soltar y tomar la punta,
 * extraer siguiendo la curva y tirar del hilo.
 */
export function pasarAguja(cx: Contexto, P: Pasada, o: OpcionesPasada): ResultadoPasada {
  const { g, aguja: m } = cx
  const mundo = copia(cx.mundo)
  const tiempos = { cargar: 2.2, entrar: 2.6, atravesar: 3.2, soltar: 1.8, extraer: 2.6, tirar: 2.4, ...o.tiempos }
  const T = (k: keyof typeof tiempos) => tiempos[k] * cx.ritmo
  g.pasadas.push({ paso: o.pasos.entrar, radioPasada: P.radio, radioAguja: m.radio })
  // Largo de la aguja expresado como ángulo del círculo de la pasada.
  const abarca = (m.abarca * m.radio) / P.radio
  const phi0 = -Math.min(1.1, abarca * 0.55) // la punta, antes de entrar
  const phi1 = P.barrido + 3 / P.radio // la punta asoma 3 mm
  const phi2 = P.barrido + abarca + 2.5 / P.radio // la aguja salió entera
  const enPhi = (phi: number) => {
    const q = puntoPasada(P, phi)
    return ubicarAguja(m, q, avancePasada(P, phi), P.centro.clone().sub(q))
  }
  const pref = cx.preferencia
  const vertical = esVertical(P)
  const normalEntrada = vertical ? ARRIBA : V(0, 0, Math.sign(P.entrada.z) || 1)
  const borde = cx.herida.apertura / 2
  const colaInicial = o.cola?.largoInicial ?? 0
  const via = o.via ?? []

  /** El hilo mientras la aguja recorre el círculo (punta en φ). */
  const hiloEn = (a: AgujaUbicada, phiPunta: number) => {
    const engarce = a.punto(0)
    const phiU = phiPunta - abarca
    const antes = o.cola ? cola(P.entrada, o.cola.direccion, colaInicial) : []
    const base = mundo.hilo.length ? mundo.hilo[mundo.hilo.length - 1] : antes.length ? P.entrada : null
    let despues: Vector3[]
    if (phiU <= 0 && antes.length && !mundo.hilo.length && !via.length) {
      // Primera pasada, antes de que entre el engarce: el cabo apoyado en la piel sube
      // suelto hasta la aguja (sin pasar todavía por la entrada).
      const medio = antes[antes.length - 2]
      return { antes: antes.slice(0, -1), despues: hiloLibre(medio, engarce, null, null, 14).slice(1) }
    }
    if (phiU <= 0) {
      // El engarce todavía no entró: el hilo va suelto hasta la aguja.
      const previo = via.length ? via[via.length - 1] : base
      despues = previo ? [...via, ...hiloLibre(previo, engarce, null, null, 12).slice(1)] : [engarce]
    } else {
      const dentro = arcoPasada(P, 0, Math.min(phiU, P.barrido), 24)
      const tras = phiU > P.barrido ? hiloLibre(P.salida, engarce, avancePasada(P, P.barrido), null, 12).slice(1) : [engarce]
      despues = [...via, ...dentro, ...tras]
    }
    return { antes, despues }
  }

  const regla = (q: Vector3, texto: string): Marca => ({
    tipo: 'regla',
    a: q.clone().setY(0.15),
    b: V(q.x, 0.15, (Math.sign(q.z) || 1) * borde),
    texto,
  })
  const marcasEntrada = (angulo: boolean): Marca[] => {
    if (!o.marcas) return []
    const l: Marca[] = []
    if (vertical) l.push(regla(P.entrada, `${fmt(Math.abs(P.entrada.z) - borde)} mm del borde`))
    if (angulo) {
      const sup = vertical ? V(0, 0, -(Math.sign(P.entrada.z) || 1)) : V(Math.sign(P.salida.x - P.entrada.x) || 1, 0, 0)
      l.push({ tipo: 'angulo', vertice: P.entrada.clone(), a: sup, b: avancePasada(P, 0), texto: `${Math.round(anguloEntrada(P, normalEntrada))}°` })
    }
    return l
  }

  // Pinza de disección: toma el borde de entrada mientras entra la aguja y
  // después el de salida, para dar contrapresión mientras asoma la punta.
  const lado = Math.sign(P.entrada.z) || 1
  const ladoS = Math.sign(P.salida.z) || -lado
  const bordeE = V(P.entrada.x, 0.35, lado * (borde + 0.4))
  const bordeS = V(P.salida.x, 0.35, ladoS * (borde + 0.4))
  const dirE = V(0.8, -0.5, lado * 0.3)
  const dirS = V(0.8, -0.5, ladoS * 0.3)
  const reposo = bordeE.clone().add(V(-22, 16, -lado * 8))
  const pinza = (p: Vector3, dir: Vector3, apertura: number, alza = 0): Porta => ({
    p: p.clone().addScaledVector(ARRIBA, alza),
    q: orientacion(dir, V(0, 0, 1)),
    apertura,
  })
  const pinzaE = (apertura: number, alza = 0) => pinza(bordeE, dirE, apertura, alza)
  const pinzaS = (apertura: number, alza = 0) => pinza(bordeS, dirS, apertura, alza)
  const pinzaEntre = (a: Porta, b: Porta, k: number): Porta => {
    const m = mezclaPorta(a, b, k)
    m.p.addScaledVector(ARRIBA, Math.sin(k * Math.PI) * 4)
    return m
  }

  // 1. Cargar la aguja en el portaagujas (o traerla desde la pasada anterior).
  const inicio = enPhi(phi0)
  const desde = o.desde ?? null
  if (o.pasos.cargar) g.empezar(o.pasos.cargar)
  g.clip(T('cargar'), (u) => {
    const k = tramo(u, 0, 0.9)
    const a = desde ? mezclaAguja(desde, inicio, k) : inicio
    const h = hiloEn(a, -10)
    const pz = pinzaEntre(pinza(reposo, dirE, 0.6), pinzaE(0.6), tramo(u, 0.3, 1))
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE, pref), pinza: pz, antes: h.antes, despues: h.despues, marcas: u > 0.4 ? marcasEntrada(false) : [] })
  })

  // 2. Entrar: la punta toca la piel y entra.
  g.empezar(o.pasos.entrar)
  const phiE = 0.12
  g.clip(T('entrar'), (u) => {
    const phi = lerp(phi0, phiE, tramo(u, 0, 0.85))
    const a = enPhi(phi)
    const h = hiloEn(a, phi)
    const pz = pinzaE(0.6 * (1 - tramo(u, 0, 0.15)), 0.8 * tramo(u, 0.15, 0.5))
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE, pref), pinza: pz, antes: h.antes, despues: h.despues, marcas: marcasEntrada(phi >= -0.06) })
  })
  // Instante en que la punta cruza la superficie.
  const tEntrada = g.t - T('entrar') + T('entrar') * cruce(phi0, phiE, 0, 0.85)
  if (o.criticos?.angulo !== undefined) {
    g.critico({
      tipo: 'angulo',
      texto: vertical ? 'La punta entra perpendicular a la piel.' : 'La punta entra en la dermis siguiendo la pared de la herida.',
      medido: anguloEntrada(P, normalEntrada),
      objetivo: o.criticos.angulo,
      tolerancia: o.criticos.tolerancia ?? 5,
      unidad: '°',
    }, tEntrada + 0.05)
  }
  if (o.criticos?.distancia !== undefined) {
    g.critico({
      tipo: 'distancia',
      texto: 'Entrada a la distancia indicada del borde.',
      medido: Math.abs(P.entrada.z) - borde,
      objetivo: o.criticos.distancia,
      tolerancia: 0.5,
      unidad: 'mm',
    }, tEntrada)
  }

  // 3. Atravesar con un giro de muñeca: la punta asoma del otro lado.
  if (o.pasos.atravesar) g.empezar(o.pasos.atravesar)
  g.clip(T('atravesar'), (u) => {
    const phi = lerp(phiE, phi1, tramo(u, 0, 1))
    const a = enPhi(phi)
    const h = hiloEn(a, phi)
    const marcas: Marca[] = o.marcas && vertical && u > 0.55 ? [regla(P.salida, `${fmt(Math.abs(P.salida.z) - borde)} mm`)] : []
    let pz: Porta
    if (u < 0.45) pz = pinzaE(0, 0.8)
    else if (u < 0.75) pz = pinzaEntre(pinzaE(0.6, 0.8), pinzaS(0.6), tramo(u, 0.45, 0.75))
    else pz = pinzaS(0.6 * (1 - tramo(u, 0.75, 0.9)), 0.6 * tramo(u, 0.8, 1))
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE, pref), pinza: pz, antes: h.antes, despues: h.despues, marcas })
  })
  if (o.criticos?.profundidad !== undefined) {
    g.critico({
      tipo: 'profundidad',
      texto: vertical ? 'Profundidad máxima del recorrido de la aguja.' : 'Profundidad de la pasada bajo la superficie (dermis).',
      medido: vertical ? P.profundidad : -P.entrada.y,
      objetivo: o.criticos.profundidad,
      tolerancia: 0.6,
      unidad: 'mm',
    }, g.t - T('atravesar') * 0.5)
  }

  // 4. Soltar, tomar la punta y extraer siguiendo la curva.
  g.empezar(o.pasos.extraer)
  const a1 = enPhi(phi1)
  const portaAtras = portaEnAguja(a1, AGARRE, pref)
  const portaPunta = portaEnAguja(a1, AGARRE_PUNTA, pref)
  g.clip(T('soltar'), (u) => {
    const viaje = tramo(u, 0.2, 0.8)
    const p = mezclaPorta(portaAtras, portaPunta, viaje)
    p.p.addScaledVector(ARRIBA, Math.sin(viaje * Math.PI) * 4)
    p.apertura = 0.45 * (tramo(u, 0, 0.25) - tramo(u, 0.75, 1))
    const h = hiloEn(a1, phi1)
    return escena(mundo, { aguja: a1.t, porta: p, pinza: pinzaS(0, 0.6), antes: h.antes, despues: h.despues })
  })
  g.clip(T('extraer'), (u) => {
    const phi = lerp(phi1, phi2, tramo(u, 0, 1))
    const a = enPhi(phi)
    const h = hiloEn(a, phi)
    const pz = pinzaEntre(pinzaS(0, 0.6), pinza(bordeS.clone().add(V(-20, 14, ladoS * 8)), dirS, 0.6), tramo(u, 0.55, 1))
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE_PUNTA, pref), pinza: pz, antes: h.antes, despues: h.despues })
  })

  // 5. Tirar del hilo hasta dejar el cabo corto o hasta que el punto quede justo.
  const a2 = enPhi(phi2)
  const portaFin = portaEnAguja(a2, AGARRE_PUNTA, pref)
  const destino = o.destino ?? P.salida.clone().add(V(-4, 16, 14 * (Math.sign(P.salida.z) || 1)))
  const delta = destino.clone().sub(a2.punto(0))
  const tejido = arcoPasada(P, 0, P.barrido, 24)
  const cierreFinal = o.cierre ?? 0
  const xCierre = (P.entrada.x + P.salida.x) / 2
  if (o.pasos.tirar) g.empezar(o.pasos.tirar)
  g.clip(T('tirar'), (u) => {
    const k = tramo(u, 0, 1)
    const a = trasladar(a2, delta.clone().multiplyScalar(k))
    const p = { ...portaFin, p: portaFin.p.clone().addScaledVector(delta, k) }
    const antes = o.cola ? cola(P.entrada, o.cola.direccion, lerp(colaInicial, o.cola.largoFinal, k)) : []
    const salida = hiloLibre(P.salida, a.punto(0), avancePasada(P, P.barrido), null, 14).slice(1)
    return escena(mundo, {
      aguja: a.t,
      porta: p,
      antes,
      despues: [...via, ...tejido, ...salida],
      cierreExtra: cierreFinal > 0 ? { x: xCierre, f: cierreFinal * tramo(u, 0.5, 1) } : null,
    })
  })

  // Queda fijo: la cola (si la hay), el tramo de llegada y el recorrido dentro del tejido.
  const fijo = [...(o.cola ? cola(P.entrada, o.cola.direccion, o.cola.largoFinal) : []), ...via, ...tejido]
  cx.mundo.hilo.push(...fijo)
  cx.mundo.resaltado.push(...fijo.map(() => 0))
  if (cierreFinal > 0) cx.mundo.cierre.push({ x: xCierre, f: cierreFinal })
  return { final: trasladar(a2, delta), porta: { ...portaFin, p: portaFin.p.clone().add(delta) }, tejido }
}

/** Fracción u en la que lerp(desde, hasta, tramo(u, a, b)) cruza cero. */
function cruce(desde: number, hasta: number, a: number, b: number) {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (lerp(desde, hasta, tramo(mid, a, b)) < 0) lo = mid
    else hi = mid
  }
  return hi
}

/** Cuadros por segundo de referencia (revisión cuadro a cuadro y videos). */
export const FPS = 30

export function fmt(n: number) {
  return (Math.round(n * 10) / 10).toString().replace('.', ',')
}

// ─── Nudo instrumental ──────────────────────────────────────────────────────

export interface Lazada {
  /** 1 = lazada simple; 2 = doble (lazada de cirujano). */
  vueltas: 1 | 2
  /** Sentido del enrollado alrededor del portaagujas: +1 o −1. */
  sentido: 1 | -1
  paso: string
}

export interface OpcionesNudo {
  /** Dónde queda el nudo (sobre la piel, a un lado de la herida). */
  en: Vector3
  /** Lado (signo de z) donde está el cabo corto al empezar. */
  ladoCorto: 1 | -1
  lazadas: Lazada[]
  /** El cabo corto: un extremo libre que sale de la entrada, o un asa del hilo anterior. */
  corto: { tipo: 'cabo'; entrada: Vector3 } | { tipo: 'asa'; desde: Vector3; entrada: Vector3 }
  /** Hilo fijo antes del cabo corto (en las continuas). */
  previo?: Vector3[]
  /** Recorrido del hilo dentro del tejido entre el cabo corto y el largo. */
  tejido: Vector3[]
  salida: Vector3
  /** La aguja que cuelga del cabo largo (la sostiene la otra mano). */
  aguja: AgujaUbicada
  /** Cierre de la herida después de cada lazada. */
  cierre: number[]
  cortar?: { paso: string; corto: boolean; largo: boolean; largoCabo: number }
  /** Registra la alternancia de lazadas como punto crítico. */
  criticos?: boolean
  /** Duración de las lazadas después de la primera (más rápidas). */
  ritmoLazadas?: number
  /** Eje sobre el que están los dos cabos, uno a cada lado (por defecto Z: un borde y el otro). */
  ejeLados?: Vector3
}

export interface ResultadoNudo {
  /** Hilo fijo hasta la salida del nudo por el cabo largo (para seguir suturando). */
  hiloHastaNudo: Vector3[]
  aguja: AgujaUbicada
  mano: Vector3
}

const R_ANILLO = 0.62
const SEP = 0.95

/**
 * Nudo instrumental: el cabo largo se enrolla alrededor del portaagujas, el
 * portaagujas toma el cabo corto y lo pasa por la lazada mientras las manos
 * se cruzan; cada lazada se ajusta plana y la siguiente se enrolla en sentido
 * contrario (así se forma un nudo cuadrado y no uno «de abuela»).
 *
 * Dibujo: cada lazada es un anillo del cabo largo alrededor del cabo corto;
 * los anillos se apilan y el cabo corto los atraviesa yendo y viniendo.
 */
export function anudar(cx: Contexto, o: OpcionesNudo): ResultadoNudo {
  const { g } = cx
  const cierreMundo = cx.mundo.cierre.map((c) => ({ ...c }))
  const K = o.en
  const Z = (o.ejeLados ?? V(0, 0, 1)).clone().normalize()
  // El portaagujas queda acostado, perpendicular a los cabos.
  const P = ARRIBA.clone().cross(Z).normalize()
  const qPorta = orientacion(P, ARRIBA)
  const xCierre = K.x
  const asa = o.corto.tipo === 'asa'
  const tiempos = { enrollar: 2.6, tomar: 1.8, pasar: 2.4, ajustar: 1.6 }
  const T = (k: keyof typeof tiempos, i: number) =>
    tiempos[k] * cx.ritmo * (k === 'enrollar' ? 0.75 + 0.25 * o.lazadas[i].vueltas : 1) * (i > 0 ? (o.ritmoLazadas ?? 1) : 1)

  const centro = (i: number) => K.clone().add(V(0, i * SEP, 0))
  /** Hacia dónde atraviesa el cabo corto el anillo i (cada lazada lo lleva al otro lado). */
  const dir = (i: number) => Z.clone().multiplyScalar(-o.ladoCorto * (i % 2 === 0 ? 1 : -1))
  const base = K.clone().add(V(0, -0.35, 0)).addScaledVector(dir(0), -2.2)
  const radioAsa = asa ? 0.5 : 0

  const anillo = (i: number, radio: number) =>
    helice(centro(i), dir(i), ARRIBA, radio + radioAsa, o.lazadas[i].vueltas, o.lazadas[i].sentido, 0.55, o.lazadas[i].vueltas * 20)

  const nucleo = (n: number, desvio = 0): Vector3[] => {
    const l: Vector3[] = [base.clone().addScaledVector(P, desvio)]
    for (let i = 0; i < n; i++) {
      const c = centro(i).addScaledVector(P, desvio)
      l.push(c.clone().addScaledVector(dir(i), -1.4), c, c.clone().addScaledVector(dir(i), 1.4))
    }
    return l
  }

  /** La lazada i enrollada en el portaagujas, cerca de la punta. */
  const helicePorta = (p: Porta, i: number, progreso: number) => {
    const X = P.clone()
    const lz = o.lazadas[i]
    const pr = Math.max(0.03, progreso)
    return helice(p.p.clone().addScaledVector(X, -3), X, ARRIBA, 1.5, lz.vueltas * pr, lz.sentido, 0.9, Math.max(4, Math.ceil(lz.vueltas * 20 * pr)))
  }

  interface Estado {
    hechas: number
    /** Anillo en curso (en el portaagujas o deslizándose al nudo). */
    enCurso: Vector3[] | null
    /** El cabo corto ya pasa por el anillo en curso. */
    nucleoEnCurso: boolean
    extremoCorto: Vector3
    mano: Vector3
    cortarCorto?: number
    cortarLargo?: number
  }

  /** Hilo completo para un estado del nudo. */
  const armar = (s: Estado): { trozos: TrozoHilo[]; hastaNudo: Vector3[] } => {
    const n = s.hechas + (s.nucleoEnCurso ? 1 : 0)
    // Cabo largo: de la salida a los anillos y de ahí a la mano.
    const largo: Vector3[] = [o.salida.clone()]
    const marcaL: number[] = [0]
    let ultimo = o.salida.clone()
    const agregar = (pts: Vector3[], r: number) => {
      const puente = hiloLibre(ultimo, pts[0], largo.length === 1 ? ARRIBA : null, null, 8).slice(1, -1)
      largo.push(...puente, ...pts)
      marcaL.push(...puente.map(() => r), ...pts.map(() => r))
      ultimo = pts[pts.length - 1]
    }
    for (let i = 0; i < s.hechas; i++) agregar(anillo(i, R_ANILLO), 0)
    if (s.enCurso) agregar(s.enCurso, 1)
    const hastaNudo = largo.slice()
    const hastaMano = hiloLibre(ultimo, s.mano, null, null, 14).slice(1)
    let largoFinal = [...largo, ...hastaMano]
    let marcaFinal = [...marcaL, ...hastaMano.map(() => (s.enCurso ? 1 : 0))]
    if (s.cortarLargo !== undefined) {
      largoFinal = recortar(largoFinal, largoPoli(largo) + s.cortarLargo)
      marcaFinal = largoFinal.map(() => 0)
    }

    // Cabo corto: sube desde la entrada, atraviesa los anillos y sale hacia su extremo.
    const nuc = nucleo(n, asa ? 0.45 : 0)
    const salidaNucleo = nuc[nuc.length - 1]
    const direccionSalida = n > 0 ? dir(n - 1) : null
    let extremo = hiloLibre(salidaNucleo, s.extremoCorto, direccionSalida, null, 12).slice(1)
    if (s.cortarCorto !== undefined) extremo = recortar([salidaNucleo, ...extremo], s.cortarCorto).slice(1)
    const previo = o.previo ?? []
    const tejidoYLargo = [...o.tejido, ...largoFinal.slice(1)]
    const marcaTL = [...o.tejido.map(() => 0), ...marcaFinal.slice(1)]
    const cero = (l: Vector3[]) => l.map(() => 0)

    if (o.corto.tipo === 'cabo') {
      const subida = hiloLibre(o.corto.entrada, nuc[0], ARRIBA, null, 8).slice(0, -1)
      const corto = [...subida, ...nuc, ...extremo].reverse()
      return {
        trozos: [{ p: [...previo, ...corto, ...tejidoYLargo], r: [...cero(previo), ...cero(corto), ...marcaTL] }],
        hastaNudo: [...previo, ...corto, ...o.tejido, ...hastaNudo.slice(1)],
      }
    }
    // Asa: el hilo anterior sube, atraviesa los anillos hasta el extremo del asa y vuelve a la entrada.
    const subida = hiloLibre(o.corto.desde, nuc[0], ARRIBA, null, 8).slice(1, -1)
    const nuc2 = nucleo(n, -0.45)
    const bajada = hiloLibre(nuc2[0], o.corto.entrada, null, ARRIBA.clone().negate(), 8).slice(1)
    if (s.cortarCorto !== undefined) {
      // Al cortar el asa quedan dos trozos.
      const vuelta = recortar([nuc2[nuc2.length - 1], ...hiloLibre(nuc2[nuc2.length - 1], s.extremoCorto, direccionSalida, null, 12).slice(1)], s.cortarCorto).reverse()
      const ida = [...previo, ...subida, ...nuc, ...extremo]
      const vuelta2 = [...vuelta, ...nuc2.slice().reverse().slice(1), ...bajada, ...tejidoYLargo]
      return {
        trozos: [
          { p: ida, r: cero(ida) },
          { p: vuelta2, r: [...cero(vuelta), ...cero(nuc2.slice(1)), ...cero(bajada), ...marcaTL] },
        ],
        hastaNudo: [],
      }
    }
    const vuelta = hiloLibre(s.extremoCorto, nuc2[nuc2.length - 1], null, direccionSalida ? direccionSalida.clone().negate() : null, 12).slice(1)
    const todo = [...previo, ...subida, ...nuc, ...extremo, ...vuelta, ...nuc2.slice().reverse().slice(1), ...bajada]
    return { trozos: [{ p: [...todo, ...tejidoYLargo], r: [...cero(todo), ...marcaTL] }], hastaNudo: [] }
  }

  // Posiciones de referencia.
  const alto = K.y + 7
  const enEjes = (lado: number, porta: number, y: number) => K.clone().setY(y).addScaledVector(Z, lado).addScaledVector(P, porta)
  const puntoCorto = (lado: number) => enEjes(lado * 15, -2, 0.22)
  const manoEn = (lado: number) => enEjes(lado * 20, -8, K.y + 12)
  const portaCentro = portaLibre(enEjes(0, 3, alto), 0, qPorta)
  const conAguja = (mano: Vector3): Transformacion => {
    const d = mano.clone().sub(o.aguja.punto(0))
    return { p: o.aguja.t.p.clone().add(d), q: o.aguja.t.q }
  }
  const escenaNudo = (s: Estado, porta: Porta | null, cierre: number, marcas: Marca[], aguja = true): Escena => ({
    aguja: aguja ? conAguja(s.mano) : null,
    porta,
    pinza: null,
    hilo: armar(s).trozos,
    cierre: [...cierreMundo, { x: xCierre, f: cierre }],
    marcas,
  })

  let ladoCorto: 1 | -1 = o.ladoCorto
  let cierre = 0
  let mano = o.aguja.punto(0)
  let porta: Porta = portaLibre(enEjes(-ladoCorto * 6, -6, alto + 10), 0, qPorta)

  o.lazadas.forEach((lz, i) => {
    g.empezar(lz.paso)
    const ladoC = ladoCorto
    const c0 = cierre
    const c1 = Math.max(cierre, o.cierre[i] ?? cierre)
    const p0 = porta
    const m0 = mano
    const pc = portaLibre(portaCentro.p.clone(), 0, qPorta)
    const ejeGiro = pc.p.clone().addScaledVector(P, -3)
    const anterior = o.lazadas[i - 1]
    const giro: Marca = {
      tipo: 'giro',
      centro: ejeGiro,
      eje: P.clone(),
      radio: 4.2,
      sentido: lz.sentido,
      texto: `Lazada ${i + 1}${lz.vueltas === 2 ? ' doble' : ''}${anterior ? (anterior.sentido !== lz.sentido ? ': sentido contrario a la anterior' : ': mismo sentido que la anterior') : ''}`,
      color: i % 2 === 0 ? '#d97706' : '#2563eb',
    }

    // a) Enrollar el cabo largo alrededor del portaagujas.
    const mFin = manoEn(-ladoC)
    const durEnrollar = T('enrollar', i)
    g.clip(durEnrollar, (u) => {
      const llegar = tramo(u, 0, 0.3)
      const p = mezclaPorta(p0, pc, llegar)
      const w = tramo(u, 0.3, 0.85)
      // La mano lleva el cabo largo en un círculo corto alrededor de la punta del portaagujas
      // (siempre por encima de la piel) y después vuelve a su lado.
      const radial = mFin.clone().sub(ejeGiro)
      radial.addScaledVector(P, -radial.dot(P)).normalize().multiplyScalar(5.5)
      const enCirculo = ejeGiro.clone().add(radial.applyAxisAngle(P, lz.sentido * w * lz.vueltas * 2 * Math.PI))
      const inicioCirculo = ejeGiro.clone().add(mFin.clone().sub(ejeGiro).projectOnPlane(P).normalize().multiplyScalar(5.5))
      const manoAhora = u < 0.3 ? lerpV(m0, inicioCirculo, llegar) : u < 0.85 ? enCirculo : lerpV(inicioCirculo, mFin, tramo(u, 0.85, 1))
      return escenaNudo(
        { hechas: i, enCurso: w > 0.01 ? helicePorta(p, i, w) : null, nucleoEnCurso: false, extremoCorto: puntoCorto(ladoC), mano: manoAhora },
        p,
        c0,
        w > 0.02 ? [giro] : [],
      )
    })
    if (o.criticos !== false && anterior) {
      g.critico({
        tipo: 'alternancia',
        texto: `La lazada ${i + 1} se enrolla en sentido contrario a la ${i}.`,
        medido: anterior.sentido !== lz.sentido ? 1 : 0,
        objetivo: 1,
        tolerancia: 0,
        unidad: '',
      }, g.t - durEnrollar * 0.3)
    }

    // b) Tomar el cabo corto con la punta del portaagujas.
    const pTomar = portaLibre(puntoCorto(ladoC).add(V(0, 0.4, 0)), 0, qPorta)
    g.clip(T('tomar', i), (u) => {
      const k = tramo(u, 0, 0.7)
      const p = mezclaPorta(pc, pTomar, k)
      p.p.addScaledVector(ARRIBA, Math.sin(k * Math.PI) * 3)
      p.apertura = 0.5 * (tramo(u, 0.1, 0.5) - tramo(u, 0.75, 1))
      return escenaNudo({ hechas: i, enCurso: helicePorta(p, i, 1), nucleoEnCurso: false, extremoCorto: puntoCorto(ladoC), mano: mFin }, p, c0, [giro])
    })

    // c) Pasar el cabo corto por la lazada mientras las manos se cruzan.
    const pDestino = portaLibre(puntoCorto(-ladoC).add(V(0, 3, 0)), 0, qPorta)
    const manoCruzada = manoEn(ladoC)
    g.clip(T('pasar', i), (u) => {
      const k = tramo(u, 0, 1)
      const p = mezclaPorta(pTomar, pDestino, k)
      p.p.addScaledVector(ARRIBA, Math.sin(k * Math.PI) * 5)
      const enPorta = helicePorta(p, i, 1)
      const enNudo = anillo(i, lerp(1.6, 1.15, k))
      const desliz = tramo(u, 0.15, 0.85)
      const actual = enPorta.map((q, j) => lerpV(q, enNudo[Math.min(j, enNudo.length - 1)], desliz))
      const manoAhora = lerpV(mFin, manoCruzada, k).add(V(0, Math.sin(k * Math.PI) * 6, 0))
      return escenaNudo({ hechas: i, enCurso: actual, nucleoEnCurso: desliz > 0.35, extremoCorto: p.p.clone(), mano: manoAhora }, p, c0, [giro])
    })

    // d) Ajustar: lazada plana, tensión pareja, manos bajas.
    const manoBaja = manoCruzada.clone().setY(K.y + 4)
    const pSuelta = portaLibre(pDestino.p.clone().addScaledVector(P, -4).add(V(0, 8, 0)), 0, qPorta)
    g.clip(T('ajustar', i), (u) => {
      const k = tramo(u, 0, 0.7)
      const p = mezclaPorta(pDestino, pSuelta, tramo(u, 0.65, 1))
      p.apertura = 0.5 * tramo(u, 0.6, 0.8)
      return escenaNudo(
        { hechas: i, enCurso: anillo(i, lerp(1.15, R_ANILLO, k)), nucleoEnCurso: true, extremoCorto: lerpV(pDestino.p, puntoCorto(-ladoC), k), mano: lerpV(manoCruzada, manoBaja, k) },
        p,
        lerp(c0, c1, k),
        [],
      )
    })

    cierre = c1
    ladoCorto = -ladoC as 1 | -1
    mano = manoBaja
    porta = pSuelta
  })

  const n = o.lazadas.length
  const final: Estado = { hechas: n, enCurso: null, nucleoEnCurso: false, extremoCorto: puntoCorto(ladoCorto), mano }
  const cierreFinal = cierre
  const portaFinal = porta
  if (o.cortar) {
    const c = o.cortar
    g.empezar(c.paso)
    g.clip(2.4 * cx.ritmo, (u) => {
      const cortado = u > 0.45
      const s: Estado = { ...final, cortarCorto: c.corto && cortado ? c.largoCabo : undefined, cortarLargo: c.largo && cortado ? c.largoCabo : undefined }
      return escenaNudo(s, u < 0.3 ? portaFinal : null, cierreFinal, u > 0.45 ? [{ tipo: 'nota', en: K.clone().add(V(0, 5, 0)), texto: `Cabos de ${fmt(c.largoCabo)} mm` }] : [], !(c.largo && cortado))
    })
  }

  cx.mundo.cierre.push({ x: xCierre, f: cierreFinal })
  const fijo = armar({ ...final, cortarCorto: o.cortar?.corto ? o.cortar.largoCabo : undefined })
  cx.mundo.hilo = fijo.hastaNudo
  cx.mundo.resaltado = fijo.hastaNudo.map(() => 0)
  const d = mano.clone().sub(o.aguja.punto(0))
  return { hiloHastaNudo: fijo.hastaNudo, aguja: trasladar(o.aguja, d), mano }
}

/** Escena final para mirar el resultado: la última del guion, quieta. */
export function mirar(cx: Contexto, paso: string, dur: number, marcas: Marca[] = []) {
  const ultimo = cx.g.clips[cx.g.clips.length - 1]
  const e = ultimo.f(1)
  cx.g.empezar(paso)
  cx.g.clip(dur, () => ({ ...e, porta: null, marcas }))
}

export type { AgujaUbicada, Pasada }
