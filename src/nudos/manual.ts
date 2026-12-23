import { CatmullRomCurve3, Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { lerpV, recortar, suave, V, vueltasEntre } from './geometria'
import { manoEn, mezclaMano, puntoMano, type Gesto, type Lado, type Mano, type NombrePunto } from './mano'
import { Guion, type Animacion, type Escena, type Marca } from './motor'

// Nudos a mano, vistos por quien anuda: X a su derecha, Y hacia arriba y Z
// hacia su cuerpo. El hilo rodea un tubo de práctica acostado de izquierda a
// derecha; un cabo sale por delante (cerca de quien opera) y el otro por detrás.
//
// Una lazada es siempre lo mismo, con una o con dos manos: el cabo corto pasa
// por encima del largo, forma un asa y vuelve por dentro de ella. Son vuelta y
// media de un cabo alrededor del otro. La siguiente es su espejo (los cabos
// empiezan al revés), y por eso el nudo queda cuadrado.

/** Radio del tubo de práctica y altura de su eje. */
export const TUBO = { radio: 2.2, y: 9 }
/** El cordón se dibuja como uno de práctica, de casi 3 mm. */
export const RADIO_CORDON = 0.27
const LARGO_CORTO = 62

/** Dirección en el sistema de quien anuda: a su derecha, arriba y hacia adelante (se aleja). */
const D = (derecha: number, arriba: number, adelante: number) => V(derecha, arriba, -adelante)
/** Punto en ese mismo sistema, con la altura contada desde lo alto del tubo. */
const P = (derecha: number, arriba: number, adelante: number) => V(derecha, TUBO.y + TUBO.radio + arriba, -adelante)

// ─── Gestos ─────────────────────────────────────────────────────────────────

/** Medio, anular y meñique cerrados sobre el hilo. */
const PUNO = { medio: [66, 88, 45], anular: [72, 92, 50], menique: [76, 90, 50] } satisfies Partial<Gesto>
const SUELTOS = { medio: [30, 32, 15], anular: [36, 36, 18], menique: [38, 38, 18] } satisfies Partial<Gesto>

const G = {
  /** Pulgar e índice tomando el hilo; los demás dedos sueltos. */
  pinza: { pulgar: [25, -9, 3, 17, 13], indice: [52, 59, 19, -2], ...SUELTOS },
  pinzaAbierta: { pulgar: [8, -14, 0, 6, 4], indice: [34, 38, 12, 0], ...SUELTOS },
  /** Lo mismo, con el cabo largo guardado en el puño. */
  pinzaPuno: { pulgar: [24, -8, 3, 17, 13], indice: [52, 59, 24, -3], ...PUNO },
  /** «C» con el pulgar y el índice, y el hilo en el puño. */
  ce: { pulgar: [2, -8, 0, 4, 6], indice: [26, 42, 20, 2], ...PUNO },
  /** El pulgar empuja el hilo. */
  pulgar: { pulgar: [12, 2, 4, 0, -4], indice: [22, 46, 26, 2], ...PUNO },
  /** El índice empuja el hilo. */
  indice: { pulgar: [16, -18, 0, 22, 24], indice: [30, 14, 6, 0], ...PUNO },
  /** Pulgar y medio toman el hilo y el índice queda libre. */
  pinzaMedio: { pulgar: [31, -16, 7, 30, 12], indice: [12, 14, 6, 4], medio: [61, 59, 21], anular: [66, 62, 30], menique: [68, 60, 30] },
  /** El índice se flexiona detrás del hilo. */
  indiceGancho: { pulgar: [31, -16, 7, 30, 12], indice: [58, 74, 40, 2], medio: [61, 59, 21], anular: [66, 62, 30], menique: [68, 60, 30] },
  /** El índice se estira y el medio lo aprieta: el hilo queda entre los dos. */
  tijera: { pulgar: [2, -10, 0, 6, 10], indice: [19, 12, 2, 9], medio: [28, 26, 1, -12], anular: [58, 58, 30], menique: [62, 58, 30] },
  /** Pulgar e índice toman el hilo; medio y anular quedan estirados detrás. */
  pinzaLibre: { pulgar: [25, -9, 3, 17, 13], indice: [52, 59, 19, -2], medio: [16, 16, 8], anular: [20, 18, 8], menique: [34, 36, 18] },
  /** El medio se flexiona y pasa detrás del hilo. */
  medioGancho: { pulgar: [25, -9, 3, 17, 13], indice: [50, 58, 19, -2], medio: [60, 78, 42], anular: [26, 22, 10], menique: [40, 40, 20] },
  /** Medio y anular aprietan el hilo entre los dos. */
  pinzaAnular: { pulgar: [2, -10, 0, 6, 10], indice: [10, 14, 8, 6], medio: [29, 30, 5, 12], anular: [20, 12, 2, -8], menique: [45, 50, 30] },
} satisfies Record<string, Gesto>

// ─── El recorrido del hilo ──────────────────────────────────────────────────

/** Un punto del recorrido: fijo, o pegado a una mano. */
type Ancla = { lado: Lado; punto: NombrePunto; d?: Vector3 }
/** Relleno: a la fracción f entre otros dos puntos del recorrido (a = null: desde donde termina lo anudado). */
type Relleno = { a: Fijable | null; b: Fijable; f: number }
type Fijable = Vector3 | Ancla
type Sitio = Fijable | Relleno
const en = (lado: Lado, punto: NombrePunto, d?: Vector3): Ancla => ({ lado, punto, d })

type Manos = Record<Lado, Mano>

function donde(s: Sitio, manos: Manos, origen = V(0, 0, 0)): Vector3 {
  if (s instanceof Vector3) return s.clone()
  if ('f' in s) return lerpV(s.a ? donde(s.a, manos) : origen, donde(s.b, manos), s.f)
  const p = puntoMano(manos[s.lado], s.lado, s.punto)
  return s.d ? p.add(s.d) : p
}
const esAncla = (s: Sitio): s is Ancla => !(s instanceof Vector3) && 'lado' in s
const mismaAncla = (a: Sitio, b: Sitio) => esAncla(a) && esAncla(b) && a.lado === b.lado && a.punto === b.punto

/**
 * Lleva el recorrido más corto al largo del otro. Si los dos terminan en la
 * misma mano, los puntos que faltan se reparten en el tramo antes de ella;
 * si no, se juntan todos en su último punto.
 */
function emparejar(corto: Fijable[], n: number, otro: Fijable[]): Sitio[] {
  const faltan = n - corto.length
  if (faltan <= 0) return corto
  let igualesAlFinal = 0
  while (igualesAlFinal < corto.length && mismaAncla(corto[corto.length - 1 - igualesAlFinal], otro[otro.length - 1 - igualesAlFinal])) igualesAlFinal++
  if (igualesAlFinal === 0) return [...corto, ...Array.from({ length: faltan }, () => corto[corto.length - 1])]
  const i = corto.length - igualesAlFinal
  const relleno = Array.from({ length: faltan }, (_, j): Relleno => ({ a: i > 0 ? corto[i - 1] : null, b: corto[i], f: (j + 1) / (faltan + 1) }))
  return [...corto.slice(0, i), ...relleno, ...corto.slice(i)]
}

function curva(p: Vector3[], porTramo = 9): Vector3[] {
  const limpios = p.filter((q, i) => i === 0 || q.distanceTo(p[i - 1]) > 0.05)
  if (limpios.length < 3) return limpios
  const c = new CatmullRomCurve3(limpios, false, 'centripetal')
  return c.getPoints((limpios.length - 1) * porTramo)
}

/** Vuelta y media (o dos y media) apretada: recorrido de un cabo alrededor del otro. */
interface Apretada {
  centro: Vector3
  radio: number
  /** Medio largo, en la dirección en que tiran los cabos. */
  medio: number
}

/** Punto s (0 a 1) del cabo en una lazada apretada. m = 1: el corto va de atrás hacia adelante de quien opera. */
function enLazada(a: Apretada, cabo: 'corto' | 'largo', m: 1 | -1, cuartos: number, s: number): Vector3 {
  const avance = cabo === 'corto' ? s : 1 - s
  const ang = (avance * cuartos * Math.PI) / 2 + (cabo === 'corto' ? 0 : Math.PI)
  return a.centro.clone().add(D(-Math.sin(ang) * a.radio, Math.cos(ang) * a.radio, m * (0.5 - avance) * 2 * a.medio))
}

const lazadaEntera = (a: Apretada, cabo: 'corto' | 'largo', m: 1 | -1, cuartos: number) =>
  Array.from({ length: cuartos + 1 }, (_, i) => enLazada(a, cabo, m, cuartos, i / cuartos))

/** Del fondo del tubo al costado por donde sale el cabo. */
function alrededor(m: 1 | -1): Vector3[] {
  const r = TUBO.radio + RADIO_CORDON
  return [0, 0.2, 0.4, 0.6].map((f) => {
    const a = f * Math.PI
    return D(0, TUBO.y - Math.cos(a) * r, m * Math.sin(a) * r)
  })
}

const cima = (i: number) => P(0, RADIO_CORDON * (2 + i * 2.7), 0)
const APRETADA = (i: number): Apretada => ({ centro: cima(i), radio: RADIO_CORDON * 1.04, medio: 0.85 })

// ─── La coreografía ─────────────────────────────────────────────────────────

interface Cuadro {
  manos: Manos
  corto: Fijable[]
  largo: Fijable[]
}

class Coreografia {
  g = new Guion()
  actual: Cuadro
  /** Lo que ya está anudado, desde el fondo del tubo. */
  hecho: { corto: Vector3[]; largo: Vector3[] } = { corto: alrededor(1), largo: alrededor(-1) }
  /** Hacia dónde se enrolló cada lazada ya ajustada, medido sobre el hilo. */
  sentidos: number[] = []

  constructor(inicio: Cuadro) {
    this.actual = inicio
  }

  /** Mueve las manos y el hilo hasta el cuadro dado. Lo que no se indica sigue igual. */
  a(dur: number, c: Partial<Omit<Cuadro, 'manos'>> & { izq?: Mano; der?: Mano }, o: { arco?: number; marcas?: Marca[] } = {}) {
    const A = this.actual
    const B: Cuadro = { manos: { izq: c.izq ?? A.manos.izq, der: c.der ?? A.manos.der }, corto: c.corto ?? A.corto, largo: c.largo ?? A.largo }
    const hecho = this.hecho
    const marcas = o.marcas ?? []
    const cuadro = (u: number): Escena => {
      const k = suave(u)
      const manos: Manos = { izq: mezclaMano(A.manos.izq, B.manos.izq, k), der: mezclaMano(A.manos.der, B.manos.der, k) }
      if (o.arco) for (const l of ['izq', 'der'] as const) if (c[l]) manos[l].p.y += Math.sin(k * Math.PI) * o.arco
      const cabo = (a: Fijable[], b: Fijable[], fijo: Vector3[], esCorto: boolean) => {
        const n = Math.max(a.length, b.length)
        const x = emparejar(a, n, b)
        const y = emparejar(b, n, a)
        const origen = fijo[fijo.length - 1]
        const p = x.map((s, i) => {
          const t = y[i]
          if (esAncla(s) && esAncla(t) && mismaAncla(s, t)) {
            return puntoMano(manos[s.lado], s.lado, s.punto).add(lerpV(s.d ?? V(0, 0, 0), t.d ?? V(0, 0, 0), k))
          }
          // De la mano a un punto fijo: el hilo se queda donde la mano lo dejó.
          const desde = esAncla(s) && t instanceof Vector3 ? donde(s, A.manos) : donde(s, manos, origen)
          return lerpV(desde, donde(t, manos, origen), k)
        })
        return this.conCola([...fijo, ...p], esCorto)
      }
      return {
        aguja: null, porta: null, pinza: null, tijera: null, cierre: [], empuje: [], corte: { x: 0, f: 0 }, marcas,
        hilo: [cabo(A.corto, B.corto, hecho.corto, true), cabo(A.largo, B.largo, hecho.largo, false)].map((q) => ({ p: q, r: q.map(() => 0) })),
        manos,
      }
    }
    this.g.clip(dur, cuadro)
    this.actual = B
  }

  /** Lo que sobra después de la última mano cuelga. */
  private conCola(p: Vector3[], esCorto: boolean): Vector3[] {
    const c = curva(p)
    let l = 0
    for (let i = 1; i < c.length; i++) l += c[i].distanceTo(c[i - 1])
    const cuelga = esCorto ? Math.min(11, Math.max(4, LARGO_CORTO - l)) : 17
    const fin = c[c.length - 1]
    // Cae casi a plomo hasta la mesa y, si alcanza, se acuesta sobre ella.
    const suelo = RADIO_CORDON
    const caida = Math.max(0.5, fin.y - suelo)
    const cola = curva([
      fin,
      fin.clone().add(V(0.15, -Math.min(1.5, caida * 0.3), 0.15)),
      V(fin.x + 0.3, fin.y - caida * 0.6, fin.z + 0.4),
      V(fin.x + 0.4, suelo + 0.6, fin.z + 0.9),
      V(fin.x + 0.8, suelo, fin.z + 3),
      V(fin.x + 2, suelo, fin.z + 14),
    ], 6)
    for (const q of cola) q.y = Math.max(suelo, q.y)
    return [...c, ...recortar(cola, cuelga).slice(1)]
  }

  espera(dur: number, marcas?: Marca[]) {
    this.a(dur, {}, { marcas })
  }

  /** La lazada i ya está ajustada: pasa a formar parte de lo hecho. */
  fijar(i: number, m: 1 | -1, cuartos: number) {
    const a = APRETADA(i)
    const corto = lazadaEntera(a, 'corto', m, cuartos)
    const largo = lazadaEntera(a, 'largo', m, cuartos)
    this.sentidos.push(Math.sign(vueltasEntre(curva(corto), curva(largo))))
    this.hecho = { corto: [...this.hecho.corto, ...corto], largo: [...this.hecho.largo, ...largo] }
    const n = cuartos + 1
    this.actual = { ...this.actual, corto: this.actual.corto.slice(n), largo: this.actual.largo.slice(n) }
  }
}

// Orientaciones de la mano: dedos y palma.
const mano = (lado: Lado, g: Gesto, punto: NombrePunto, donde: Vector3, dedos: Vector3, palma: Vector3) => manoEn(lado, g, punto, donde, dedos, palma)

/** Los antebrazos llegan desde el lado de quien opera, con las palmas hacia abajo: los pulgares se miran. */
const DEDOS = { izq: D(0.55, -0.3, 0.78), der: D(-0.55, -0.3, 0.78) }
const PALMA = { izq: D(0.25, -0.9, -0.3), der: D(-0.25, -0.9, -0.3) }

/** Pinza de una mano en un punto del campo. Cerca de quien opera entra de costado y con la palma vuelta, para no tapar el nudo. */
function pinzaEn(lado: Lado, gesto: Gesto, derecha: number, alto: number, adelante: number): Mano {
  const s = lado === 'izq' ? 1 : -1
  const cerca = adelante < -4
  return mano(lado, gesto, 'pinza', P(derecha, alto, adelante), cerca ? D(s * 0.93, -0.25, 0.05) : DEDOS[lado], cerca ? D(s * 0.1, -0.35, -0.93) : PALMA[lado])
}

const nota = (p: Vector3, texto: string): Marca => ({ tipo: 'nota', en: p, texto })

interface OpcionesLazada {
  i: number
  /** 1: el cabo corto empieza lejos de quien opera; −1: empieza cerca. */
  m: 1 | -1
  /** Vueltas del corto por el asa: 1, o 2 en la primera del nudo de cirujano. */
  veces?: 1 | 2
  pasos: { asa: string; pasar: string; ajustar: string }
  ritmo: number
}

/** Los cabos, después de ajustar: el corto termina del lado contrario al que empezó. */
function tension(m: 1 | -1, lejos: number, alto: number): Manos {
  return {
    der: pinzaEn('der', G.pinza, 1 + lejos * 0.12, alto, -m * lejos),
    izq: pinzaEn('izq', G.pinzaPuno, -1 - lejos * 0.12, alto, m * lejos),
  }
}

/** Manos y cabos listos para empezar una lazada. */
function preparados(m: 1 | -1, der: Gesto, punto: NombrePunto): Manos {
  return {
    der: mano('der', der, punto, P(8, 9, m * 5), DEDOS.der, PALMA.der),
    izq: mano('izq', G.ce, 'puno', P(-9, 9, -m * 4), DEDOS.izq, PALMA.izq),
  }
}

// ─── A dos manos ────────────────────────────────────────────────────────────

/**
 * Una lazada a dos manos: la izquierda guarda el largo en el puño y trabaja con
 * el pulgar y el índice; la derecha lleva el corto y lo vuelve a tomar.
 */
function lazadaDosManos(c: Coreografia, o: OpcionesLazada) {
  const { m } = o
  const veces = o.veces ?? 1
  const cuartos = veces === 2 ? 10 : 6
  const T = (s: number) => s * o.ritmo
  const empuja: NombrePunto = m === 1 ? 'puntaPulgar' : 'puntaIndice'
  const dorso: NombrePunto = m === 1 ? 'dorsoPulgar' : 'dorsoIndice'

  c.g.empezar(o.pasos.asa)
  // El dedo se mete por debajo del cabo largo y lo empuja a la derecha.
  const izq1 = mano('izq', m === 1 ? G.pulgar : G.indice, empuja, P(2.5, 11, -m * 2), m === 1 ? D(0.45, -0.2, 0.85) : D(0.9, -0.1, 0.3), D(0.1, -0.95, -0.25))
  c.a(T(1.6), { izq: izq1, largo: [P(1, 5, -m * 2.8), en('izq', empuja, V(0.6, 0, 0)), en('izq', dorso, V(0, 0.2, 0)), en('izq', 'puno')] })
  // El cabo corto cruza por encima del largo: se forma el asa.
  const der1 = pinzaEn('der', G.pinza, 1, 9, -m * 9)
  const previo0: Fijable[] = [P(0.4, 6, m * 3), P(-0.6, 13.4, -m * 1.6)]
  c.a(T(1.8), { der: der1, corto: [...previo0, en('der', 'pinza')] }, { arco: 5 })
  c.espera(T(0.5), [nota(P(0.5, 5.5, 0), 'asa')])

  for (let v = 0; v < veces; v++) {
    c.g.empezar(o.pasos.pasar)
    // La izquierda pinza el corto con el pulgar y el índice.
    const previos = c.actual.corto.slice(0, 2 + v * 4)
    const izq2 = mano('izq', G.pinzaPuno, 'pinza', P(-2.4, 7.4, -m * 5.5), D(0.72, -0.3, 0.62), D(0.15, -0.93, -0.3))
    const largoSobre: Fijable[] = [P(1.6, 5, -m * 2.8), P(3, 10.6, -m * 1.8), P(-1.5, 12.2, -m * 2), en('izq', 'puno')]
    const der2 = pinzaEn('der', G.pinza, 1.4, 6.6, -m * 9.5)
    c.a(T(1.5), { izq: izq2, der: der2, largo: largoSobre, corto: [...previos, P(-1.6, 11, -m * 4.6), en('izq', 'pinza'), en('der', 'pinza')] })
    const derLibre = mano('der', G.pinzaAbierta, 'pinza', P(9, 9, -m * 4), DEDOS.der, PALMA.der)
    c.a(T(0.9), { der: derLibre, corto: [...previos, P(-1.6, 11, -m * 4.6), en('izq', 'pinza')] })
    // Y lo pasa por dentro del asa, hacia la derecha.
    const izq3 = mano('izq', G.pinzaPuno, 'pinza', P(0.6, 6.6, -m * 0.2), D(0.8, -0.2, 0.55), D(0.15, -0.95, -0.2))
    c.a(T(1.1), { izq: izq3, corto: [...previos, P(-1.8, 10.6, -m * 4.4), P(-3, 7.6, -m * 3.4), en('izq', 'pinza')] })
    const izq4 = mano('izq', G.pinzaPuno, 'pinza', P(5.6, 8.6, m * 1.2), D(0.88, -0.05, 0.45), D(0.05, -0.97, -0.2))
    const der4 = mano('der', G.pinzaAbierta, 'pinza', P(8, 9.6, m * 1.6), DEDOS.der, PALMA.der)
    const pasado: Fijable[] = [...previos, P(-1.8, 10.6, -m * 4.4), P(-3, 7.6, -m * 2.6), P(0.8, 6.4, m * 0.3)]
    c.a(T(1.4), { izq: izq4, der: der4, corto: [...pasado, en('izq', 'pinza')] })
    // La derecha lo vuelve a tomar del otro lado.
    const der5 = mano('der', G.pinza, 'pinza', P(7.2, 9, m * 1.4), DEDOS.der, PALMA.der)
    c.a(T(0.9), { der: der5, corto: [...pasado, en('izq', 'pinza'), en('der', 'pinza')] })
    if (v + 1 < veces) {
      // Otra vuelta: el corto cruza de nuevo por encima del largo.
      const izqV = mano('izq', G.ce, 'pinza', P(-5, 8, -m * 2), DEDOS.izq, PALMA.izq)
      c.a(T(1.1), { izq: izqV, der: mano('der', G.pinza, 'pinza', P(6, 13, m * 1), DEDOS.der, PALMA.der), corto: [...pasado, P(3.6, 9, m * 1.2), en('der', 'pinza')] })
      c.a(T(1.4), { der: der1, corto: [...pasado, P(3.6, 9.4, m * 1), P(0.8, 13.6, -m * 1.6), en('der', 'pinza')] }, { arco: 4 })
    }
  }

  ajustar(c, o, cuartos)
}

// ─── A una mano ─────────────────────────────────────────────────────────────

/** La izquierda solo sostiene el cabo largo, tenso y quieto. */
const sostener = (m: 1 | -1) => mano('izq', G.pinzaPuno, 'pinza', P(-4.8, 13, -m * 3), DEDOS.izq, PALMA.izq)

/**
 * Una lazada con la mano derecha sola: un dedo empuja el corto sobre el largo,
 * se flexiona por dentro del asa, lo engancha por detrás y lo saca estirándose.
 * La primera es con el índice y la segunda, con el medio.
 */
function lazadaUnaMano(c: Coreografia, o: OpcionesLazada) {
  const { m } = o
  const T = (s: number) => s * o.ritmo
  const f = m === 1
    ? { toma: 'pinzaMedio', gesto: G.pinzaMedio, gancho: G.indiceGancho, yema: 'yemaIndice', dorso: 'dorsoIndice', cierra: 'tijera', cerrado: G.tijera } as const
    : { toma: 'pinza', gesto: G.pinzaLibre, gancho: G.medioGancho, yema: 'yemaMedio', dorso: 'dorsoMedio', cierra: 'pinzaAnular', cerrado: G.pinzaAnular } as const
  const largo: Fijable[] = [en('izq', 'pinza'), en('izq', 'puno')]
  const cruce = P(-1.2, 9.6, -m * 0.8)
  const bajo = P(0.4, 5, m * 2.8)

  c.g.empezar(o.pasos.asa)
  // La palma se vuelve un poco hacia quien opera, para ver los dedos que trabajan.
  const dedos = D(-0.85, -0.12, 0.5)
  const palma = D(0, -0.75, -0.65)
  const der1 = mano('der', f.gesto, f.toma, P(-3.4, 8.4, -m * 6), dedos, palma)
  c.a(T(2.2), { izq: sostener(m), der: der1, largo, corto: [bajo, cruce, en('der', f.toma)] }, { arco: 3 })
  c.espera(T(0.6), [nota(P(-0.6, 4.6, 0), 'asa')])

  c.g.empezar(o.pasos.pasar)
  // El dedo se flexiona por dentro del asa y rueda detrás del corto.
  const cerca = P(-3.2, 9, -m * 4)
  const der2 = mano('der', f.gancho, f.toma, P(-3, 7.6, -m * 5.4), dedos, palma)
  c.a(T(1.6), { der: der2, corto: [bajo, cruce, cerca, en('der', f.toma)] })
  // Lo levanta por el asa; el pulgar suelta la punta.
  const vuelta: Fijable[] = [bajo, cruce, P(-2.8, 9, -m * 3.8), P(-3, 6.8, -m * 2.2), P(-0.8, 5.8, m * 0.1)]
  const der3 = mano('der', f.cerrado, f.cierra, P(2, 7, m * 0.8), D(-0.8, -0.1, 0.6), palma)
  c.a(T(1.6), { der: der3, corto: [...vuelta, en('der', f.dorso), P(-0.9, 5.4, -m * 0.4), P(-3, 5.6, -m * 3)] })
  // El dedo de al lado lo aprieta y la punta termina de salir.
  const der4 = mano('der', f.cerrado, f.cierra, P(6, 8.6, m * 1.4), D(-0.8, 0, 0.6), palma)
  c.a(T(1.3), { der: der4, corto: [...vuelta, en('der', f.cierra)] })
  const der5 = mano('der', G.pinza, 'pinza', P(6.4, 8.6, m * 1.4), DEDOS.der, PALMA.der)
  c.a(T(1), { der: der5, corto: [...vuelta, en('der', 'pinza')] })
  ajustar(c, o, 6)
}

/** Nudo cuadrado con la mano derecha: primero con el índice y después con el medio. */
export function unaMano(id: string, aguja: ParametrosAguja): Animacion {
  const c = comenzar(G.pinzaMedio, 'pinzaMedio')
  const entre = (m: 1 | -1, r: number) => {
    const der = m === 1 ? preparados(m, G.pinzaMedio, 'pinzaMedio').der : preparados(m, G.pinzaLibre, 'pinza').der
    c.a(1.3 * r, { der, izq: sostener(m), corto: [en('der', m === 1 ? 'pinzaMedio' : 'pinza')], largo: [en('izq', 'pinza'), en('izq', 'puno')] })
  }
  lazadaUnaMano(c, { i: 0, m: 1, pasos: pasosDe(1), ritmo: 1 })
  c.g.empezar('lazada-2-asa')
  entre(-1, 1)
  lazadaUnaMano(c, { i: 1, m: -1, pasos: pasosDe(2), ritmo: 1 })
  alternancia(c, 1)
  c.g.empezar('lazada-3')
  entre(1, 0.8)
  lazadaUnaMano(c, { i: 2, m: 1, pasos: TERCERA, ritmo: 0.75 })
  alternancia(c, 2)
  return terminar(c, id, aguja)
}

/** Las manos se cruzan, la lazada baja y se aprieta tirando en horizontal hacia lados opuestos. */
function ajustar(c: Coreografia, o: OpcionesLazada, cuartos: number) {
  const { i, m } = o
  const T = (s: number) => s * o.ritmo
  c.g.empezar(o.pasos.ajustar)
  const floja: Apretada = { centro: P(0, 6, 0), radio: 1.7, medio: 2.6 }
  const media: Apretada = { centro: P(0, 4, 0), radio: 0.8, medio: 1.8 }
  c.a(T(1.7), {
    ...tension(m, 8, 8.5),
    corto: [...lazadaEntera(floja, 'corto', m, cuartos), en('der', 'pinza')],
    largo: [...lazadaEntera(floja, 'largo', m, cuartos), en('izq', 'pinza'), en('izq', 'puno')],
  })
  c.a(T(1), {
    ...tension(m, 11, 5.5),
    corto: [...lazadaEntera(media, 'corto', m, cuartos), en('der', 'pinza')],
    largo: [...lazadaEntera(media, 'largo', m, cuartos), en('izq', 'pinza'), en('izq', 'puno')],
  })
  const fin = APRETADA(i)
  c.a(T(1.3), {
    ...tension(m, 16, 2),
    corto: [...lazadaEntera(fin, 'corto', m, cuartos), en('der', 'pinza')],
    largo: [...lazadaEntera(fin, 'largo', m, cuartos), en('izq', 'pinza'), en('izq', 'puno')],
  })
  c.espera(T(0.8))
  c.fijar(i, m, cuartos)
}

// ─── Armado de cada técnica ─────────────────────────────────────────────────

function comenzar(gestoDer: Gesto, puntoDer: NombrePunto): Coreografia {
  const manos = preparados(1, gestoDer, puntoDer)
  const c = new Coreografia({ manos, corto: [en('der', puntoDer)], largo: [en('izq', 'puno')] })
  c.g.empezar('posicion')
  c.espera(2.6, [nota(P(5.4, 5, 5), 'cabo corto'), nota(P(-6, 4, -4), 'cabo largo')])
  return c
}

function terminar(c: Coreografia, id: string, aguja: ParametrosAguja): Animacion {
  c.g.empezar('resultado')
  const lejos = {
    der: mano('der', G.pinzaAbierta, 'pinza', P(20, 6, -8), DEDOS.der, PALMA.der),
    izq: mano('izq', G.ce, 'pinza', P(-20, 6, -8), DEDOS.izq, PALMA.izq),
  }
  const s = Math.sign(donde(c.actual.corto[0], c.actual.manos).z) as 1 | -1
  c.a(2, { ...lejos, corto: [P(0.6, 0.9, -s * 4.2), P(1.2, -2, -s * 6)], largo: [P(-0.6, 0.9, s * 4.2), P(-1.2, -2, s * 6)] })
  c.espera(2.5)
  return { ...c.g.terminar(id, { desde: -8, hasta: 8, apertura: 0 }, aguja), aMano: true }
}

function alternancia(c: Coreografia, i: number) {
  c.g.critico({
    tipo: 'alternancia', texto: `La lazada ${i + 1} es el espejo de la ${i}: los cabos cambian de lado y el nudo queda plano.`,
    medido: c.sentidos[i] === -c.sentidos[i - 1] ? 1 : 0, objetivo: 1, tolerancia: 0, unidad: '',
  }, c.g.t - 0.2)
}

const pasosDe = (k: number) => ({ asa: `lazada-${k}-asa`, pasar: `lazada-${k}-pasar`, ajustar: `lazada-${k}-ajustar` })
const TERCERA = { asa: 'lazada-3', pasar: 'lazada-3', ajustar: 'lazada-3' }

/** Nudo cuadrado (o de cirujano) a dos manos. La aguja no se dibuja, pero toda animación lleva una. */
export function dosManos(id: string, cirujano: boolean, aguja: ParametrosAguja): Animacion {
  const c = comenzar(G.pinza, 'pinza')
  lazadaDosManos(c, { i: 0, m: 1, veces: cirujano ? 2 : 1, pasos: pasosDe(1), ritmo: 1 })
  const entre = (m: 1 | -1, r: number) => c.a(1.2 * r, { ...preparados(m, G.pinza, 'pinza'), corto: [en('der', 'pinza')], largo: [en('izq', 'puno')] })
  c.g.empezar('lazada-2-asa')
  entre(-1, 1)
  lazadaDosManos(c, { i: 1, m: -1, pasos: pasosDe(2), ritmo: 1 })
  alternancia(c, 1)
  c.g.empezar('lazada-3')
  entre(1, 0.8)
  lazadaDosManos(c, { i: 2, m: 1, pasos: TERCERA, ritmo: 0.7 })
  alternancia(c, 2)
  return terminar(c, id, aguja)
}
