import { Matrix4, Quaternion, Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import type { Mano } from './mano'
import { mediaApertura, seccion } from './tejido'
import {
  ARRIBA,
  arcoPasada,
  anguloEntrada,
  avancePasada,
  hiloLibre,
  largo as largoPoli,
  lerp,
  lerpV,
  modeloAguja,
  puntoPasada,
  recortar,
  suavizar,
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

/** Hundimiento (f < 0) o carpa (f > 0) que hace la aguja al empujar la superficie (mm). */
export interface Empuje {
  x: number
  z: number
  f: number
}

/** Corte del tejido delante de un plano x, para ver las capas: f = 0 cerrado, 1 = franja completa. */
export interface Corte {
  x: number
  f: number
  /** 1 = superficie traslúcida: en las pasadas que corren a lo largo del borde un corte no las mostraría. */
  tenue?: number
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
  /** Tijera de hilo, al cortar los cabos. */
  tijera: Porta | null
  /** El hilo, desde el cabo corto hasta el engarce de la aguja (más de un trozo si se cortó). */
  hilo: TrozoHilo[]
  cierre: Cierre[]
  empuje: Empuje[]
  corte: Corte
  marcas: Marca[]
  /** En los nudos a mano: las manos de quien anuda (el primer trozo de hilo es el cabo corto y el segundo, el largo). */
  manos?: { izq: Mano; der: Mano }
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

export type Tejido = 'piel' | 'encia' | 'intestino' | 'aponeurosis' | 'tendon' | 'higado' | 'vaso'

/** Por dónde perfora la superficie la aguja: queda un orificio con su punto de sangre desde el segundo `t`. */
export interface Puncion {
  p: Vector3
  /** Hacia afuera de la superficie. */
  normal: Vector3
  t: number
}

/** Un tubo apoyado en el tejido o que sale de él: un drenaje, un capitón. */
export interface Tubo {
  recorrido: Vector3[]
  radio: number
  color: string
  /** Se mueve con el borde cuando la herida se cierra. */
  sigue?: boolean
}

/** Corona de un diente, apoyada en la encía (mm). */
export interface Diente {
  x: number
  z: number
  /** Medidas en X (mesiodistal), Z (vestibulolingual) y altura. */
  ancho: number
  fondo: number
  alto: number
}

export interface Herida {
  /** Extremos de la herida sobre el eje X (mm). */
  desde: number
  hasta: number
  /** Separación de los bordes antes de suturar (mm). */
  apertura: number
  tejido?: Tejido
  /**
   * Lineal (por defecto), ovalada (un alvéolo), circular (bolsa de tabaco: se
   * frunce hacia el centro), en esquina (la herida se quiebra en V y el lado
   * lejano es la punta de un colgajo) o transversal (un tendón o un vaso cortado, a lo largo de Z).
   */
  forma?: 'lineal' | 'ovalada' | 'circular' | 'esquina' | 'transversal'
  /** Altura de los bordes al cerrar: > 0 se evierten, < 0 se invierten (mm). */
  relieve?: number
  /** Al ajustar, los bordes invertidos tapan el hilo que cruza la herida. */
  entierra?: boolean
  /** Profundidad a la que los bordes ya están juntos (mm, negativa). */
  fondoHerida?: number
  dientes?: Diente[]
  tubos?: Tubo[]
  /** Coágulo en el fondo de la herida, a esta altura (mm, negativa). */
  coagulo?: number
  /** Desde dónde mira la cámara que sigue el paso. */
  vista?: Vector3
  /** Otra dirección para pasos concretos. */
  vistas?: Record<string, Vector3>
}

export interface Animacion {
  id: string
  duracion: number
  clips: Clip[]
  pasos: { id: string; inicio: number; fin: number }[]
  criticos: Critico[]
  /** Radio de cada pasada frente al de la aguja: si la pasada es más cerrada, la aguja tendría que girar de más. */
  pasadas: { paso: string; radioPasada: number; radioAguja: number }[]
  punciones: Puncion[]
  herida: Herida
  aguja: ParametrosAguja
  /** Con instrumentos laparoscópicos y visto por la óptica, sin campo de tela. */
  laparoscopia?: boolean
  /** Se anuda a mano sobre un tubo de práctica, sin aguja ni tejido. */
  aMano?: boolean
  /** En los nudos a mano, sobre qué se anuda: un tubo (por defecto), un vaso cortado con su pinza o un tubo en el fondo de una caja. */
  escenario?: 'tubo' | 'vaso' | 'continuo' | 'profundo'
}

export class Guion {
  clips: Clip[] = []
  criticos: Critico[] = []
  pasadas: Animacion['pasadas'] = []
  punciones: Puncion[] = []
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
    return { id, duracion: this.t, clips: this.clips, pasos, criticos: this.criticos, pasadas: this.pasadas, punciones: this.punciones, herida, aguja }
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
  corte: Corte
  /** Puntos separados ya terminados y cortados. */
  sueltos: Vector3[][]
}

function copia(m: Mundo): Mundo {
  return { hilo: m.hilo.slice(), resaltado: m.resaltado.slice(), cierre: m.cierre.map((c) => ({ ...c })), corte: { ...m.corte }, sueltos: m.sueltos.slice() }
}

/** Los puntos ya terminados, como trozos de hilo aparte. */
export const trozosSueltos = (m: Mundo): TrozoHilo[] => m.sueltos.map((p) => ({ p, r: p.map(() => 0) }))

/** El punto que se acaba de cortar queda fijo y el próximo empieza con otro hilo. */
export function apartarHilo(cx: Contexto) {
  const e = cx.g.clips[cx.g.clips.length - 1].f(1)
  cx.mundo.sueltos = e.hilo.map((h) => h.p)
  cx.mundo.hilo = []
  cx.mundo.resaltado = []
}

function escena(
  m: Mundo,
  o: { aguja?: Transformacion | null; porta?: Porta | null; pinza?: Porta | null; antes?: Vector3[]; despues?: Vector3[]; cierreExtra?: Cierre | null; empuje?: Empuje[]; corte?: Corte; marcas?: Marca[] },
): Escena {
  const antes = o.antes ?? []
  const despues = o.despues ?? []
  return {
    aguja: o.aguja ?? null,
    porta: o.porta ?? null,
    pinza: o.pinza ?? null,
    tijera: null,
    hilo: [{ p: [...antes, ...m.hilo, ...despues], r: [...antes.map(() => 0), ...m.resaltado, ...despues.map(() => 0)] }, ...trozosSueltos(m)],
    cierre: o.cierreExtra ? [...m.cierre, o.cierreExtra] : m.cierre,
    empuje: o.empuje ?? [],
    corte: o.corte ?? m.corte,
    marcas: o.marcas ?? [],
  }
}

// ─── Portaagujas ────────────────────────────────────────────────────────────

/** Orientación del portaagujas: X hacia la punta, Y en el sentido en que cierran las mandíbulas. */
export function orientacion(x: Vector3, y: Vector3): Quaternion {
  const X = x.clone().normalize()
  const Y = y.clone().sub(X.clone().multiplyScalar(y.dot(X))).normalize()
  const Z = X.clone().cross(Y)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(X, Y, Z))
}

/** Portaagujas apuntando hacia +X (lejos de quien sutura) con las mandíbulas en vertical. */
export const Q_PORTA = orientacion(V(1, 0, 0), V(0, 1, 0))

/** El portaagujas tomando la aguja a la fracción f (0 = unión, 1 = punta). */
function portaEnAguja(a: AgujaUbicada, f: number, preferencia: Vector3, desdeArriba = false): Porta {
  const g = a.punto(f)
  const x = a.eje.clone()
  if (x.dot(preferencia) < 0) x.negate()
  // En las pasadas horizontales el portaagujas no queda parado: se inclina hacia quien sutura.
  if (Math.abs(x.y) > 0.8) x.add(V(1.1, 0, 0)).normalize()
  // En la boca el mango llega desde arriba, por encima de los dientes.
  if (desdeArriba) x.addScaledVector(ARRIBA, -0.95).normalize()
  return { p: g, q: orientacion(x, g.clone().sub(a.centro)), apertura: 0 }
}

export function mezclaPorta(a: Porta, b: Porta, t: number): Porta {
  return { p: lerpV(a.p, b.p, t), q: a.q.clone().slerp(b.q, t), apertura: lerp(a.apertura, b.apertura, t) }
}

export function portaLibre(p: Vector3, apertura = 0, q = Q_PORTA): Porta {
  return { p, q: q.clone(), apertura }
}

/** La misma aguja, trasladada. */
export function trasladar(a: AgujaUbicada, d: Vector3): AgujaUbicada {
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
  return { g, mundo: { hilo: [], resaltado: [], cierre: [], corte: { x: (herida.desde + herida.hasta) / 2, f: 0 }, sueltos: [] }, aguja: modeloAguja(aguja), herida, preferencia, ritmo: 1 }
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
  /** Hacia dónde apunta el portaagujas en esta pasada (por defecto, la del contexto). */
  preferencia?: Vector3
  /** Sin pinza de disección (cuando taparía lo que se quiere mostrar). */
  sinPinza?: boolean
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

/** Cabo corto apoyado sobre la piel, que termina en la entrada (o que sale de la herida, si la entrada está dentro). */
function cola(entrada: Vector3, dir: Vector3, l: number): Vector3[] {
  const d = dir.clone().setY(0).normalize()
  if (entrada.y < -1) {
    const fin = V(entrada.x, 1.4, 0).addScaledVector(d, l)
    const boca = V(entrada.x, entrada.y * 0.3, 0).addScaledVector(d, Math.min(4, l * 0.3))
    return [...hiloLibre(fin, boca, null, null, 8), entrada.clone()]
  }
  const fin = entrada.clone().addScaledVector(d, l).setY(0.22)
  const medio = entrada.clone().addScaledVector(d, Math.min(1.2, l * 0.3)).setY(0.22)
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
  const pref = o.preferencia ?? cx.preferencia
  const boca = Boolean(cx.herida.dientes)
  // En la boca y en el tendón un corte escondería lo que importa: se ve a través.
  const traslucido = boca || cx.herida.forma === 'transversal'
  const vertical = esVertical(P)
  const normalEntrada = vertical ? ARRIBA : V(0, 0, Math.sign(P.entrada.z) || 1)
  const borde = mediaApertura(cx.herida, [], P.entrada.x, 0)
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

  const conPinza = (p: Porta) => (o.sinPinza ? null : p)

  // El corte de la piel acompaña a la pasada: quieto si cruza la herida, o detrás de la punta si corre a lo largo.
  const aLoLargo = Math.abs(P.salida.x - P.entrada.x) > 1
  const corteEn = (phi: number): Corte => ({ x: aLoLargo ? puntoPasada(P, Math.min(P.barrido, Math.max(0, phi))).x : P.entrada.x, f: aLoLargo || traslucido ? 0 : 1, tenue: aLoLargo || traslucido ? 1 : 0 })
  const corte0 = cx.mundo.corte
  const cortePrevio = (u: number): Corte => {
    const c = corteEn(0)
    const k = tramo(u, 0.1, 0.9)
    return { x: corte0.f > 0.01 && c.f > 0 ? lerp(corte0.x, c.x, k) : corte0.f > 0.01 ? corte0.x : c.x, f: lerp(corte0.f, c.f, k), tenue: lerp(corte0.tenue ?? 0, c.tenue ?? 0, k) }
  }

  // La superficie se hunde donde apoya la punta y se levanta donde está por asomar.
  const enSuperficie = (q: Vector3) => vertical && q.y > -0.3
  const empujeEn = (phi: number): Empuje[] => {
    const l: Empuje[] = []
    if (enSuperficie(P.entrada)) {
      const d = phi * P.radio
      const f = d < 0 ? -0.55 * tramo(d, -0.7, 0) : -0.55 * (1 - tramo(d, 0, 1.6))
      if (f < -0.01) l.push({ x: P.entrada.x, z: P.entrada.z, f })
    }
    if (enSuperficie(P.salida)) {
      const d = (phi - P.barrido) * P.radio
      const f = d < 0 ? 0.75 * tramo(d, -2, 0) : lerp(0.75, 0.2, tramo(d, 0, 1.2)) * (1 - tramo(d, m.abarca * m.radio - 1, m.abarca * m.radio + 1))
      if (f > 0.01) l.push({ x: P.salida.x, z: P.salida.z, f })
    }
    return l
  }

  // 1. Cargar la aguja en el portaagujas (o traerla desde la pasada anterior).
  const inicio = enPhi(phi0)
  const desde = o.desde ?? null
  if (o.pasos.cargar) g.empezar(o.pasos.cargar)
  g.clip(T('cargar'), (u) => {
    const k = tramo(u, 0, 0.9)
    let a = desde ? mezclaAguja(desde, inicio, k) : inicio
    // La aguja viaja por encima de la piel.
    if (desde) a = trasladar(a, V(0, Math.sin(k * Math.PI) * 5, 0))
    const h = hiloEn(a, -10)
    const pz = pinzaEntre(pinza(reposo, dirE, 0.6), pinzaE(0.6), tramo(u, 0.3, 1))
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE, pref, boca), pinza: conPinza(pz), antes: h.antes, despues: h.despues, corte: cortePrevio(u), marcas: u > 0.4 ? marcasEntrada(false) : [] })
  })

  // 2. Entrar: la punta toca la piel y entra.
  g.empezar(o.pasos.entrar)
  const phiE = 0.12
  g.clip(T('entrar'), (u) => {
    const phi = lerp(phi0, phiE, tramo(u, 0, 0.85))
    const a = enPhi(phi)
    const h = hiloEn(a, phi)
    const pz = pinzaE(0.6 * (1 - tramo(u, 0, 0.15)), 0.8 * tramo(u, 0.15, 0.5))
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE, pref, boca), pinza: conPinza(pz), antes: h.antes, despues: h.despues, empuje: empujeEn(phi), corte: corteEn(phi), marcas: marcasEntrada(phi >= -0.06) })
  })
  // Instante en que la punta cruza la superficie.
  const tEntrada = g.t - T('entrar') + T('entrar') * cruce(phi0, phiE, 0, 0.85)
  const perfora = (q: Vector3, t: number) => {
    const normal = normalEn(cx.herida, q)
    if (normal) g.punciones.push({ p: q.clone(), normal, t })
  }
  perfora(P.entrada, tEntrada)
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
  perfora(P.salida, g.t + T('atravesar') * cruce(phiE - P.barrido, phi1 - P.barrido, 0, 1))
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
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE, pref, boca), pinza: conPinza(pz), antes: h.antes, despues: h.despues, empuje: empujeEn(phi), corte: corteEn(phi), marcas })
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
  const portaAtras = portaEnAguja(a1, AGARRE, pref, boca)
  const portaPunta = portaEnAguja(a1, AGARRE_PUNTA, pref, boca)
  g.clip(T('soltar'), (u) => {
    const viaje = tramo(u, 0.2, 0.8)
    const p = mezclaPorta(portaAtras, portaPunta, viaje)
    p.p.addScaledVector(ARRIBA, Math.sin(viaje * Math.PI) * 4)
    p.apertura = 0.45 * (tramo(u, 0, 0.25) - tramo(u, 0.75, 1))
    const h = hiloEn(a1, phi1)
    return escena(mundo, { aguja: a1.t, porta: p, pinza: conPinza(pinzaS(0, 0.6)), antes: h.antes, despues: h.despues, empuje: empujeEn(phi1), corte: corteEn(phi1) })
  })
  g.clip(T('extraer'), (u) => {
    const phi = lerp(phi1, phi2, tramo(u, 0, 1))
    const a = enPhi(phi)
    const h = hiloEn(a, phi)
    const pz = pinzaEntre(pinzaS(0, 0.6), pinza(bordeS.clone().add(V(-20, 14, ladoS * 8)), dirS, 0.6), tramo(u, 0.55, 1))
    return escena(mundo, { aguja: a.t, porta: portaEnAguja(a, AGARRE_PUNTA, pref, boca), pinza: conPinza(pz), antes: h.antes, despues: h.despues, empuje: empujeEn(phi), corte: corteEn(phi) })
  })

  // 5. Tirar del hilo hasta dejar el cabo corto o hasta que el punto quede justo.
  const a2 = enPhi(phi2)
  const portaFin = portaEnAguja(a2, AGARRE_PUNTA, pref, boca)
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
      corte: corteEn(phi2),
      cierreExtra: cierreFinal > 0 ? { x: xCierre, f: cierreFinal * tramo(u, 0.5, 1) } : null,
    })
  })

  // Queda fijo: la cola (si la hay), el tramo de llegada y el recorrido dentro del tejido.
  const fijo = [...(o.cola ? cola(P.entrada, o.cola.direccion, o.cola.largoFinal) : []), ...via, ...tejido]
  cx.mundo.hilo.push(...fijo)
  cx.mundo.resaltado.push(...fijo.map(() => 0))
  if (cierreFinal > 0) cx.mundo.cierre.push({ x: xCierre, f: cierreFinal })
  cx.mundo.corte = corteEn(phi2)
  return { final: trasladar(a2, delta), porta: { ...portaFin, p: portaFin.p.clone().add(delta) }, tejido }
}

/** Hacia afuera de la superficie en `q`, o null si `q` está dentro de la herida o del tejido. */
function normalEn(h: Herida, q: Vector3): Vector3 | null {
  if (Math.abs(q.z) < mediaApertura(h, [], q.x, 0) + 0.3) return null
  if (h.forma !== 'transversal') return q.y > -0.3 ? ARRIBA.clone() : null
  const { rx, ry } = seccion(h)
  const n = V(q.x / rx, (q.y + ry) / ry, 0)
  return n.length() > 0.93 ? V(n.x / rx, n.y / ry, 0).normalize() : null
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

/**
 * Rodea algo con el hilo (un diente): el engarce recorre `puntos`, un poco por
 * encima, y el hilo va quedando apoyado detrás.
 */
export function rodear(cx: Contexto, desde: AgujaUbicada, puntos: Vector3[], o: { paso: string; dur: number; altura?: number; cierre?: Cierre }): AgujaUbicada {
  const { g } = cx
  const mundo = copia(cx.mundo)
  const camino = suavizar(puntos, puntos.map(() => 0), 3).p
  const total = largoPoli(camino)
  const e0 = desde.punto(0)
  const alto = o.altura ?? 4
  const porta = (a: AgujaUbicada) => portaEnAguja(a, AGARRE_PUNTA, cx.preferencia, Boolean(cx.herida.dientes))
  g.empezar(o.paso)
  const pose = (u: number) => {
    // Primero va hasta el comienzo del camino, y después lo recorre.
    const llega = tramo(u, 0, 0.15)
    const k = tramo(u, 0.12, 1)
    const puesto = recortar(camino, Math.max(1e-3, total * k))
    const cabeza = puesto[puesto.length - 1]
    const guia = cabeza.clone().addScaledVector(ARRIBA, alto)
    const a = trasladar(desde, lerpV(e0, guia, llega).sub(e0))
    return { a, puesto: k > 0 ? puesto : [camino[0]] }
  }
  g.clip(o.dur * cx.ritmo, (u) => {
    const { a, puesto } = pose(u)
    const cierreExtra = o.cierre ? { x: o.cierre.x, f: o.cierre.f * tramo(u, 0.6, 1) } : null
    const despues = [...puesto, ...hiloLibre(puesto[puesto.length - 1], a.punto(0), null, null, 10).slice(1)]
    return escena(mundo, { aguja: a.t, porta: porta(a), despues, cierreExtra, corte: apagar(mundo.corte, tramo(u, 0, 0.3)) })
  })
  cx.mundo.hilo.push(...camino)
  cx.mundo.resaltado.push(...camino.map(() => 0))
  if (o.cierre) cx.mundo.cierre.push(o.cierre)
  cx.mundo.corte = apagar(mundo.corte, 1)
  return pose(1).a
}

/** El corte (o la transparencia) que se va cerrando. */
export function apagar(c: Corte, k: number): Corte {
  return { x: c.x, f: c.f * (1 - k), tenue: (c.tenue ?? 0) * (1 - k) }
}

/**
 * Escena final: primero el resultado como se ve por fuera y después, con
 * `corteX`, el corte (o la piel traslúcida) que muestra por dónde quedó el hilo.
 */
export function mirar(cx: Contexto, paso: string, dur: number, corteX: number | 'tenue' | null = cx.mundo.corte.x, marcas: Marca[] = []) {
  const ultimo = cx.g.clips[cx.g.clips.length - 1]
  const e = ultimo.f(1)
  cx.g.empezar(paso)
  cx.g.clip(corteX === null ? dur : dur + 3, (u) => ({
    ...e,
    porta: null,
    pinza: null,
    tijera: null,
    empuje: [],
    corte:
      corteX === null ? apagar(e.corte, tramo(u, 0, 0.3))
      : corteX === 'tenue' ? { x: e.corte.x, f: 0, tenue: Math.max((e.corte.tenue ?? 0) * (1 - tramo(u, 0, 0.15)), tramo(u, 0.5, 0.7)) }
      : { x: corteX, f: tramo(u, 0.5, 0.7) },
    marcas,
  }))
}

export type { AgujaUbicada, Pasada }
