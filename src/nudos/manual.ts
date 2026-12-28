import { CatmullRomCurve3, Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { apoyar, capsulas, type Capsula } from './contacto'
import { lerp, lerpV, recortar, suave, V, vueltasEntre } from './geometria'
import { haciaMano, manoEn, orientar, mezclaMano, puntoMano, type Flexion, type Gesto, type Lado, type Mano, type NombrePunto } from './mano'
import { Guion, orientacion, type Porta, type Animacion, type Escena, type Marca } from './motor'

// Nudos a mano, vistos por quien anuda: X a su derecha, Y hacia arriba y Z
// hacia su cuerpo. El hilo rodea un tubo de práctica adeFrente de izquierda a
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

/** Dirección en el sistema de quien anuda: a su derecha, arriba y hacia adelante (se aleja). */
const D = (derecha: number, arriba: number, adelante: number) => V(derecha, arriba, -adelante)
/** Punto en ese mismo sistema, con la altura contada desde lo alto del tubo. */
const P = (derecha: number, arriba: number, adelante: number) => V(derecha, TUBO.y + TUBO.radio + arriba, -adelante)

// ─── Gestos ─────────────────────────────────────────────────────────────────

/** Medio, anular y meñique cerrados sobre el hilo. */
const PUNO = { medio: [66, 88, 45], anular: [72, 92, 50], menique: [76, 90, 50] } satisfies Partial<Gesto>
/** Los mismos dedos recogidos, sin apretar nada. */
const RECOGIDOS = { medio: [56, 74, 36], anular: [62, 78, 40], menique: [66, 78, 40] } satisfies Partial<Gesto>
const PINZA = { pulgar: [27, -22, 9, 20, 12], indice: [54, 45, 15, -7] } satisfies Partial<Gesto>
const APENAS = { pulgar: [20, -22, 6, 14, 9], indice: [47, 42, 15, -7] } satisfies Partial<Gesto>
const ABIERTA = { pulgar: [14, -22, 4, 8, 6], indice: [38, 38, 14, -5] } satisfies Partial<Gesto>
/** Pulgar y medio en pinza. */
const PINZA_MEDIO = { pulgar: [34, -22, 23, 34, 12], medio: [56, 53, 13, -7], anular: [64, 70, 34], menique: [68, 72, 36] } satisfies Partial<Gesto>
const ESTIRADO: Flexion = [8, 10, 5, 3]
const GANCHO: Flexion = [14, 100, 62, 3]

const G = {
  /** Pulgar e índice tomando el hilo; los demás dedos recogidos. */
  pinza: { ...PINZA, ...RECOGIDOS },
  abierta: { ...ABIERTA, ...RECOGIDOS },
  /** Lo mismo, con el cabo largo guardado en el puño. */
  pinzaPuno: { ...PINZA, ...PUNO },
  /** La mano abierta, ya sin hilo. */
  palma: { ...ABIERTA, indice: [22, 22, 8, -3], medio: [20, 22, 8], anular: [22, 24, 10], menique: [24, 26, 12] },
  /** Afloja las yemas lo justo para soltar. */
  apenas: { ...APENAS, ...RECOGIDOS },
  apenasPuno: { ...APENAS, ...PUNO },
  abiertaPuno: { ...ABIERTA, ...PUNO },
  /** Pulgar y medio toman el hilo; el índice, estirado, doblado en gancho o ya con el pulgar abierto. */
  indiceRecogido: { ...PINZA_MEDIO, indice: [30, 70, 40, 3] },
  indiceEstirado: { ...PINZA_MEDIO, indice: ESTIRADO },
  indiceGancho: { ...PINZA_MEDIO, indice: GANCHO },
  indiceSuelta: { ...PINZA_MEDIO, pulgar: [12, -22, 6, 12, 6], indice: GANCHO },
  pinzaMedio: { ...PINZA_MEDIO, indice: [40, 50, 20, 3] },
  /** Pulgar e índice toman el hilo; el medio hace el mismo recorrido. */
  medioRecogido: { ...PINZA, ...RECOGIDOS },
  medioEstirado: { ...PINZA, ...RECOGIDOS, medio: ESTIRADO },
  medioGancho: { ...PINZA, ...RECOGIDOS, medio: GANCHO },
  medioSuelta: { ...PINZA, pulgar: ABIERTA.pulgar, ...RECOGIDOS, medio: GANCHO },
  apenasMedio: { ...PINZA_MEDIO, pulgar: [24, -22, 16, 24, 9], medio: [46, 48, 13, -7], indice: [40, 50, 20, 3] },
} satisfies Record<string, Gesto>

// ─── El recorrido del hilo ──────────────────────────────────────────────────

/** Un punto del recorrido: fijo, o pegado a una mano (l: corrimiento en los ejes de la mano: dedos, palma, pulgar). */
type Ancla = { lado: Lado; punto: NombrePunto; l?: [number, number, number] }
type Fijable = Vector3 | Ancla
const en = (lado: Lado, punto: NombrePunto, l?: [number, number, number]): Ancla => ({ lado, punto, l })

type Manos = Record<Lado, Mano>

function donde(s: Fijable, manos: Manos): Vector3 {
  if (s instanceof Vector3) return s.clone()
  const p = puntoMano(manos[s.lado], s.lado, s.punto)
  return s.l ? p.add(haciaMano(manos[s.lado], s.lado, s.l)) : p
}
const esAncla = (s: Fijable): s is Ancla => !(s instanceof Vector3)
const mismoSitio = (a: Fijable, b: Fijable) =>
  esAncla(a) ? esAncla(b) && a.lado === b.lado && a.punto === b.punto && String(a.l) === String(b.l) : !esAncla(b) && a.distanceTo(b) < 1e-6
/** Dónde el hilo va apretado y no puede correrse: entre dos yemas o dentro del puño. */
const esPinza = (s: Fijable) => esAncla(s) && !s.l && s.punto.startsWith('pinza')
const esPuno = (s: Fijable) => esAncla(s) && s.punto.startsWith('puno')

function curva(p: Vector3[], porTramo = 9): Vector3[] {
  return new CatmullRomCurve3(p, false, 'centripetal').getPoints((p.length - 1) * porTramo)
}

/** Puntos cada `paso` unidades, para que el hilo se apoye parejo sobre los dedos. */
function parejo(l: Vector3[], paso: number): Vector3[] {
  const r = [l[0]]
  for (let i = 1; i < l.length; i++) {
    const n = Math.max(1, Math.round(l[i].distanceTo(l[i - 1]) / paso))
    for (let k = 1; k <= n; k++) r.push(lerpV(l[i - 1], l[i], k / n))
  }
  return r
}

/** Un cordón no hace esquinas: cada punto se acerca a la mitad de sus vecinos. */
function redondear(l: Vector3[], veces: number): Vector3[] {
  let r = l
  for (let v = 0; v < veces; v++) r = r.map((q, i) => (i === 0 || i === r.length - 1 ? q : q.clone().multiplyScalar(0.5).addScaledVector(r[i - 1], 0.25).addScaledVector(r[i + 1], 0.25)))
  return r
}

/** n + 1 puntos a la misma distancia entre sí sobre el tramo i0 a i1 de una curva. */
function repartir(l: Vector3[], i0: number, i1: number, n: number): Vector3[] {
  const s = [0]
  for (let i = i0 + 1; i <= i1; i++) s.push(s[s.length - 1] + l[i].distanceTo(l[i - 1]))
  const r: Vector3[] = []
  let j = 1
  for (let k = 0; k <= n; k++) {
    const x = (s[s.length - 1] * k) / n
    while (j < s.length - 1 && s[j] < x) j++
    if (s.length === 1) r.push(l[i0].clone())
    else r.push(lerpV(l[i0 + j - 1], l[i0 + j], s[j] > s[j - 1] ? (x - s[j - 1]) / (s[j] - s[j - 1]) : 0))
  }
  return r
}

const TRAMO = 9
/**
 * Pasa de un recorrido a otro. Los sitios que están en los dos (un punto fijo, la
 * misma pinza) se corresponden; entre ellos, cada curva se recorre a su largo.
 */
function mezclarCurvas(a: Fijable[], b: Fijable[], pa: Vector3[], pb: Vector3[], k: number): Vector3[] {
  const ca = curva(pa, TRAMO)
  const cb = curva(pb, TRAMO)
  const nudos: [number, number][] = [[0, 0]]
  a.forEach((s, i) => {
    const j = b.findIndex((t, x) => x + 1 > nudos[nudos.length - 1][1] && mismoSitio(s, t))
    if (j >= 0) nudos.push([i + 1, j + 1])
  })
  const [ua, ub] = nudos[nudos.length - 1]
  if (ua < a.length || ub < b.length) nudos.push([a.length, b.length])
  const r = [ca[0].clone()]
  for (let i = 1; i < nudos.length; i++) {
    const [a0, b0] = nudos[i - 1]
    const [a1, b1] = nudos[i]
    const n = Math.max(1, a1 - a0, b1 - b0) * TRAMO
    const x = repartir(ca, a0 * TRAMO, a1 * TRAMO, n)
    const y = repartir(cb, b0 * TRAMO, b1 * TRAMO, n)
    for (let q = 1; q <= n; q++) r.push(lerpV(x[q], y[q], k))
  }
  return r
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

/** Del fondo del tubo al deFrente por donde sale el cabo. */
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

/** Lo que sobra después de la última mano: cuánto mide y si apunta hacia adelante (1) o cuelga (0). */
interface Cola { largo: number; firme: number }

interface Cuadro {
  manos: Manos
  corto: Fijable[]
  largo: Fijable[]
  colaCorto: Cola
  colaLargo: Cola
}

const CUELGA: Cola = { largo: 6.5, firme: 0 }
/** La punta que asoma entre las yemas y entra primero por el asa. */
const PUNTA: Cola = { largo: 5.6, firme: 1 }

const EJE_TUBO: Capsula = { a: V(-15, TUBO.y, 0), b: V(15, TUBO.y, 0), ra: TUBO.radio, rb: TUBO.radio, hueso: 'tubo' }

class Coreografia {
  g = new Guion()
  actual: Cuadro
  /** Lo que ya está anudado, desde el fondo del tubo. */
  hecho: { corto: Vector3[]; largo: Vector3[] } = { corto: alrededor(1), largo: alrededor(-1) }
  /** Altura extra a la que trabajan las manos y se arma el asa (nudo en profundidad). */
  alza = 0
  /** Hacia dónde se enrolló cada lazada ya ajustada, medido sobre el hilo. */
  sentidos: number[] = []
  /** La lazada se arma arriba y el índice la baja hasta el fondo. */
  bajar = false

  constructor(inicio: Cuadro) {
    this.actual = inicio
  }

  /** Mueve las manos y el hilo hasta el cuadro dado. Lo que no se indica sigue igual. */
  a(dur: number, c: Partial<Omit<Cuadro, 'manos'>> & { izq?: Mano; der?: Mano }, o: { desvio?: Partial<Record<Lado, Vector3>>; marcas?: Marca[] } = {}) {
    const A = this.actual
    const sube = (l?: Fijable[]) => l?.map((s) => this.subir(s))
    const B: Cuadro = {
      manos: { izq: c.izq ? this.subirMano(c.izq) : A.manos.izq, der: c.der ? this.subirMano(c.der) : A.manos.der },
      corto: sube(c.corto) ?? A.corto, largo: sube(c.largo) ?? A.largo,
      colaCorto: c.colaCorto ?? A.colaCorto, colaLargo: c.colaLargo ?? A.colaLargo,
    }
    const hecho = this.hecho
    const marcas = (o.marcas ?? []).map((m) => (m.tipo === 'nota' ? { ...m, en: m.en.clone().add(V(0, this.alza, 0)) } : m))
    const cuadro = (u: number): Escena => {
      const k = suave(u)
      const manos: Manos = {
        izq: mezclaMano(A.manos.izq, B.manos.izq, k, 'izq', o.desvio?.izq),
        der: mezclaMano(A.manos.der, B.manos.der, k, 'der', o.desvio?.der),
      }
      const caps = [...capsulas(manos.izq, 'izq'), ...capsulas(manos.der, 'der'), EJE_TUBO]
      const cabo = (a: Fijable[], b: Fijable[], fijo: Vector3[], ca: Cola, cb: Cola) => {
        const origen = fijo[fijo.length - 1]
        // Si una mano deja el hilo, el hilo se queda donde ella lo dejó.
        const sigue = (l: Lado) => b.some((s) => esAncla(s) && s.lado === l)
        const pa = a.map((s) => donde(s, esAncla(s) && !sigue(s.lado) ? A.manos : manos))
        const pb = b.map((s) => donde(s, manos))
        const guia = mezclarCurvas(a, b, [origen, ...pa], [origen, ...pb], k)
        const punta = (l: Fijable[], cola: Cola) => {
          const u = l[l.length - 1]
          if (!esAncla(u)) return V(0, -1, 0)
          const m = manos[u.lado]
          if (esPuno(u)) return haciaMano(m, u.lado, [-0.2, -1, -0.25])
          if (u.punto.startsWith('gancho')) return haciaMano(m, u.lado, [1, 0.6, 0])
          // Con la palma hacia arriba, la punta cae por delante de los dedos y no sobre la mano.
          const arriba = suave(haciaMano(m, u.lado, [0, 1, 0]).y / 0.6)
          return haciaMano(m, u.lado, [2.6 * arriba, 2.1 - 1.1 * cola.firme, -0.3 * (1 - cola.firme) * (1 - arriba)])
        }
        const cola = colgar(guia[guia.length - 1], lerpV(punta(a, ca), punta(b, cb), k), lerp(ca.largo, cb.largo, k), lerp(ca.firme, cb.firme, k))
        const libre = redondear([...parejo(guia, 0.4), ...parejo(cola, 0.4).slice(1)], 3)
        const pinzas = [...a.map((s, i) => ({ s, q: pa[i], f: 1 - k })), ...b.map((s, i) => ({ s, q: pb[i], f: k }))]
          .filter((z) => esPinza(z.s))
          .map((z) => (a.some((s) => mismoSitio(s, z.s)) && b.some((s) => mismoSitio(s, z.s)) ? { ...z, f: 1 } : z))
        const puno = b.some(esPuno) ? pb.filter((_, i) => esPuno(b[i])) : pa.filter((_, i) => esPuno(a[i]))
        const peso = libre.map((q, i) => {
          let w = Math.min(1, i / 4)
          for (const z of pinzas) w = Math.min(w, 1 - z.f * (1 - suave((q.distanceTo(z.q) - 0.35) / 0.8)))
          for (let j = 1; j < puno.length; j++) w = Math.min(w, suave((aTramo(q, puno[j - 1], puno[j]) - 0.35) / 0.8))
          return w
        })
        return [...curva(fijo), ...redondear(apoyar(libre, peso, caps, RADIO_CORDON), 1).slice(1)]
      }
      return {
        aguja: null, porta: null, pinza: null, tijera: null, cierre: [], empuje: [], corte: { x: 0, f: 0 }, marcas,
        hilo: [cabo(A.corto, B.corto, hecho.corto, A.colaCorto, B.colaCorto), cabo(A.largo, B.largo, hecho.largo, A.colaLargo, B.colaLargo)].map((q) => ({ p: q, r: q.map(() => 0) })),
        manos,
      }
    }
    this.g.clip(dur, cuadro)
    this.actual = B
  }

  subir(s: Fijable): Fijable {
    return esAncla(s) || !this.alza ? s : s.clone().add(V(0, this.alza, 0))
  }
  subirMano(m: Mano): Mano {
    return this.alza ? { ...m, p: m.p.clone().add(V(0, this.alza, 0)) } : m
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

function aTramo(q: Vector3, a: Vector3, b: Vector3): number {
  const d = b.clone().sub(a)
  const f = Math.min(1, Math.max(0, q.clone().sub(a).dot(d) / (d.lengthSq() || 1)))
  return q.distanceTo(d.multiplyScalar(f).add(a))
}

/** El cabo que sobra: sale en la dirección dada y cae a plomo hasta la mesa, o sigue derecho si es corto y firme. */
function colgar(fin: Vector3, hacia: Vector3, largo: number, firme: number): Vector3[] {
  const suelo = RADIO_CORDON
  const caida = Math.max(0.5, fin.y - suelo)
  const sale = fin.clone().addScaledVector(hacia, Math.min(1.1, caida * 0.3))
  const cae = curva([
    fin, sale,
    V(sale.x + 0.2, fin.y - caida * 0.6, sale.z + 0.3),
    V(sale.x + 0.3, suelo + 0.6, sale.z + 0.8),
    V(sale.x + 0.8, suelo, sale.z + 3),
    V(sale.x + 2, suelo, sale.z + 14),
  ], 6)
  const N = 14
  const puntos = (l: Vector3[]) => Array.from({ length: N + 1 }, (_, i) => (i === 0 ? l[0].clone() : recortar(l, (largo * i) / N).at(-1)!))
  const a = puntos(cae)
  if (firme === 0) return a.map((q) => V(q.x, Math.max(suelo, q.y), q.z))
  return a.map((q, i) => {
    const s = (largo * i) / N
    return lerpV(V(q.x, Math.max(suelo, q.y), q.z), fin.clone().addScaledVector(hacia, s).add(V(0, -0.02 * s * s, 0)), firme)
  })
}

// Los antebrazos llegan desde el lado de quien opera, con los pulgares hacia
// arriba y las palmas enfrentadas: así las dos pinzas se miran.
const DEDOS = { izq: D(0.1, -0.3, 1), der: D(-0.1, -0.3, 1) }
const PALMA = { izq: D(1, 0, 0), der: D(-1, 0, 0) }

const pinzaEn = (lado: Lado, gesto: Gesto, derecha: number, alto: number, adelante: number, punto: NombrePunto = 'pinza') =>
  manoEn(lado, gesto, punto, P(derecha, alto, adelante), DEDOS[lado], PALMA[lado])

/**
 * Por dónde va el largo entre el puño izquierdo y el nudo. Sale por entre el
 * índice y el medio y pasa por encima de las yemas (m = 1), o sale por debajo del
 * pulgar y también pasa por encima (m = −1): en los dos casos las yemas quedan
 * debajo del hilo, listas para empujarlo sin cruzarlo.
 */
const enPuno = [en('izq', 'punoBoca'), en('izq', 'punoMedio'), en('izq', 'punoMenique'), en('izq', 'punoSale')]
const sobre = (l: [number, number, number]) => en('izq', 'pinza', l)
const RUTA: Record<1 | -1, Fijable[]> = {
  1: [sobre([0.4, 2.4, 1.4]), sobre([2.5, -2.4, 2.4]), sobre([5, -3.6, 0.9]), sobre([4.7, -5.1, -1.6]), ...enPuno],
  [-1]: [sobre([1.4, -0.8, 3]), sobre([-2.6, -1, 3.1]), sobre([-4, 0, -0.4]), sobre([-2, -1.8, -1.2]), ...enPuno],
}
/** Lo mismo cuando el nudo queda detrás o al deFrente de la mano: el hilo baja directo al puño, sin pasar por encima de las yemas. */
const RUTA_LADO: Record<1 | -1, Fijable[]> = {
  1: [sobre([5.4, -4.2, 2.2]), ...RUTA[1].slice(3)],
  [-1]: [sobre([-3.4, -4.2, 3.6]), sobre([-6, -3, 0.8]), sobre([-3, -1.5, -1.4]), ...enPuno],
}
/** Con la mano del otro lado del nudo, el largo le llega por el lado del pulgar (m = −1) o del índice (m = 1). */
const RUTA_LEJOS: Record<1 | -1, Fijable[]> = {
  1: RUTA_LADO[1],
  [-1]: [sobre([-5.6, 2, 1]), sobre([-4, 0, -1.2]), ...enPuno],
}
/** Al sacar las yemas del asa (m = −1), el largo resbala por delante de ellas. */
const POR_DELANTE: Fijable[] = [sobre([-0.6, 3.4, 2]), sobre([-4.4, 2.6, 0.8]), sobre([-4, 0, -1.2]), ...enPuno]
/** Entre una y otra, el hilo resbala por delante de las yemas y queda debajo de ellas. */
const POR_LA_PUNTA: Record<1 | -1, Fijable[]> = {
  1: [sobre([0.5, 6, 1.2]), sobre([2.4, 3, 1.6]), sobre([4.6, 0.8, 0.4]), sobre([4.7, -4, -1.6]), ...enPuno],
  [-1]: [sobre([1.5, 6, 1.2]), sobre([-1.4, 3, 1.6]), sobre([-3.6, 1.2, 0]), sobre([-2, -1.8, -1.2]), ...enPuno],
}
const DELANTE: Record<1 | -1, Fijable[]> = {
  1: [sobre([1.5, 6, 0]), sobre([2.8, 3.4, -0.8]), sobre([4, 0, -1.6]), sobre([4.2, -3.5, -1.7]), ...enPuno],
  [-1]: [sobre([0.5, 6, 0]), sobre([-0.8, 3.4, -1]), sobre([-1.8, 0.5, -1.5]), sobre([-1.8, -2.5, -1.4]), ...enPuno],
}

const nota = (p: Vector3, texto: string): Marca => ({ tipo: 'nota', en: p, texto })

/** Cómo sostiene cada mano su cabo mientras se ajusta. */
interface Agarre { der: Gesto; punto: NombrePunto; izq: Gesto; largo: Fijable[] }

interface OpcionesLazada {
  i: number
  /** 1: el cabo corto empieza lejos de quien opera; −1: empieza cerca. */
  m: 1 | -1
  /** Vueltas del corto por el asa: 1, o 2 en la primera del nudo de cirujano. */
  veces?: 1 | 2
  pasos: { asa: string; pasar: string; ajustar: string }
  ritmo: number
}

// ─── El asa ─────────────────────────────────────────────────────────────────

/**
 * Los dos cabos con el asa formada, a escala e (1: abierta, para que pasen los
 * dedos; menos, a medida que se ajusta). El corto cruza por encima del largo,
 * baja por la izquierda, entra en el asa y sale por la derecha.
 */
function enAsa(m: 1 | -1, veces: number, e: number, base = 0) {
  const Q = (derecha: number, alto: number, adelante: number) => P(derecha * e, base + (alto - base) * e, adelante * m * e)
  // Si hay otra vuelta por delante, la ya hecha sube y deja libre el centro del asa.
  const vuelta = (v: number) => {
    const sube = v < veces - 1 ? 1 : 0
    return [Q(0.3 + v * 0.7, 15.8 + v * 0.9, 0), Q(-2 - v * 0.7, 12.2 + sube * 0.9, -1.7 - v * 0.8), Q(-1.6 - v * 0.6, 9.6 + sube * 2.6, -0.6 - v * 0.3), Q(1.6, 9.2 + sube * 3.1, 0)]
  }
  const corto = [Q(0.6, 4.5, 5), Q(0.9, 11.5, 5.6)]
  for (let v = 0; v < veces; v++) {
    if (v > 0) corto.push(Q(3.6, 13.2, 0.6))
    corto.push(...vuelta(v))
  }
  return { corto, largo: [Q(0.6, 4.5, -5), Q(0.6, 11.5, -5.4), Q(0.3, 14.3, 0), Q(-2, 13.9, 0.5)] }
}

/** El hilo llega a la pinza desde adelante y arriba, sin pasar por encima de las yemas. */
const llega = (lado: Lado, punto: NombrePunto = 'pinza', l: [number, number, number] = [0, 1.5, 0.9]): Fijable[] => [en(lado, punto, l), en(lado, punto)]
const LLEGA = { izq: llega('izq'), der: llega('der', 'pinza', [0.2, 2.2, 0]) }
/** De una pinza a la otra, con las yemas enfrentadas. */
const DE_FRENTE: Fijable[] = [en('izq', 'pinza', [0, 1.6, -0.2]), ...llega('der', 'pinza', [0, 1.6, 0])]

// ─── A dos manos ────────────────────────────────────────────────────────────

/** Manos y cabos listos para empezar una lazada. */
const listas = (m: 1 | -1): Manos => ({ der: pinzaEn('der', G.pinza, 11, 12, m * 4), izq: pinzaEn('izq', G.apenasPuno, -8, 12, -m * 2) })
const ALTO = D(0, 5, 0)

/**
 * Una lazada a dos manos: la izquierda guarda el largo en el puño y trabaja con
 * el pulgar y el índice; la derecha lleva el corto y lo vuelve a tomar.
 */
function lazadaDosManos(c: Coreografia, o: OpcionesLazada) {
  const { m } = o
  const veces = o.veces ?? 1
  const cuartos = veces === 2 ? 10 : 6
  const T = (s: number) => s * o.ritmo
  const ruta = RUTA[m]
  const izq = (g: Gesto, x: number, alto: number, z: number) => pinzaEn('izq', g, x, alto, z)

  c.g.empezar(o.pasos.asa)
  const asa = enAsa(m, 1, 1)
  // Las yemas entran por debajo del cabo largo y lo empujan a la derecha.
  c.a(T(1.6), { izq: izq(G.apenasPuno, 1, 10.2, 0), largo: [asa.largo[0], asa.largo[1], ...ruta] })
  // El cabo corto cruza por encima del largo: se forma el asa.
  const alLado = (alto: number) => pinzaEn('der', G.pinza, 8, alto, -m * 9)
  const encima = pinzaEn('der', G.pinza, 5, 20, 0)
  c.a(T(1.2), { der: encima, corto: [asa.corto[0], asa.corto[1], P(1.5, 17.5, m * 1.5), ...LLEGA.der] })
  c.a(T(1.1), { der: alLado(13.5), corto: [...asa.corto.slice(0, 3), ...LLEGA.der] })
  c.espera(T(0.5), [nota(P(0.5, 5.5, 0), 'asa')])

  for (let v = 0; v < veces; v++) {
    const asa = enAsa(m, v + 1, 1)
    const n = 2 + v * 5
    const cruzado = asa.corto.slice(0, n + 1)
    const baja = asa.corto.slice(0, n + 2)
    const pasado = asa.corto.slice(0, n + 4)
    c.g.empezar(o.pasos.pasar)
    // La izquierda sale del asa y va a buscar el corto, que pasa entre las yemas abiertas.
    c.a(T(1), { izq: izq(G.apenasPuno, -6, 10.6, -m * 1.5), der: alLado(11), largo: [...asa.largo, ...(m === 1 ? RUTA_LADO[1] : POR_DELANTE)] })
    c.a(T(0.9), { izq: izq(G.abiertaPuno, -5, 10.6, -m * 8.5), largo: [...asa.largo, ...RUTA_LEJOS[m]] })
    c.a(T(0.9), { izq: izq(G.abiertaPuno, -1.6, 10.6, -m * 8.8), corto: [...cruzado, ...LLEGA.izq, ...LLEGA.der] })
    c.a(T(0.6), { izq: izq(G.pinzaPuno, -1.6, 10.6, -m * 8.8) })
    c.a(T(0.4), { der: pinzaEn('der', G.apenas, 8, 11, -m * 9) })
    c.a(T(0.8), { der: pinzaEn('der', G.abierta, 14, 12, -m * 8), izq: izq(G.pinzaPuno, -6.2, 10.6, -m * 8.4), corto: [...cruzado, ...LLEGA.izq], colaCorto: PUNTA })
    // Lo lleva frente al asa y lo pasa por dentro, hacia la derecha.
    c.a(T(1.2), { izq: izq(G.pinzaPuno, -6, 9.6, 0), der: pinzaEn('der', G.abierta, 14, 9.5, 0), corto: [...baja, ...LLEGA.izq], largo: [...asa.largo, ...RUTA_LADO[m]] })
    c.a(T(1.3), { izq: izq(G.pinzaPuno, 2.6, 9.2, 0) })
    // La derecha toma la punta del otro lado, y la izquierda suelta y retrocede.
    c.a(T(0.8), { der: pinzaEn('der', G.abierta, 7.8, 9.2, 0) })
    c.a(T(0.5), { der: pinzaEn('der', G.pinza, 7.8, 9.2, 0), corto: [...baja, ...LLEGA.izq, ...DE_FRENTE], colaCorto: { largo: 1.6, firme: 0 } })
    c.a(T(0.6), { izq: izq(G.apenasPuno, 2.4, 7.4, 0) })
    c.a(T(1.1), { izq: izq(G.apenasPuno, -7, 7.4, 0), der: pinzaEn('der', G.pinza, 9, 10, 0), corto: [...pasado, ...DE_FRENTE.slice(1)], colaCorto: CUELGA })
    if (v + 1 < veces) {
      // Otra vuelta: el corto cruza de nuevo por encima del largo.
      const otra = enAsa(m, v + 2, 1)
      c.a(T(1.2), { der: encima, corto: [...otra.corto.slice(0, n + 5), P(2.5, 18, m), ...LLEGA.der] })
      c.a(T(1.1), { der: alLado(13.5), corto: [...otra.corto.slice(0, n + 6), ...LLEGA.der] })
    }
  }
  ajustar(c, o, cuartos, { der: G.pinza, punto: 'pinza', izq: G.pinzaPuno, largo: ruta })
}

/** Nudo cuadrado (o de cirujano) a dos manos. La aguja no se dibuja, pero toda animación lleva una. */
export function dosManos(id: string, cirujano: boolean, aguja: ParametrosAguja, escenario: 'tubo' | 'vaso' | 'profundo' = 'tubo'): Animacion {
  const c = comenzar(listas(1), LLEGA.der, RUTA[1], { largo: 3.5, firme: 0.75 }, escenario === 'profundo' ? HONDURA : 0)
  if (escenario === 'profundo') c.bajar = true
  // El cabo largo cambia de lado de las yemas izquierdas sin soltarse del puño.
  const entre = (m: 1 | -1, r: number) => {
    const otro = -m as 1 | -1
    const a = (x: number, z: number) => pinzaEn('izq', G.apenasPuno, x, 14, z)
    c.a(1.2 * r, { izq: a(-8, -m * 9), largo: RUTA[otro], der: pinzaEn('der', G.pinza, 13, 12, m * 7) })
    c.a(0.7 * r, { izq: a(-10, -m * 6), largo: POR_LA_PUNTA[otro] })
    c.a(0.7 * r, { largo: DELANTE[otro] })
    c.a(0.7 * r, { izq: a(-10, -m * 3), largo: DELANTE[m] })
    c.a(0.7 * r, { largo: POR_LA_PUNTA[m] })
    c.a(0.7 * r, { ...listas(m), largo: ruta(m) })
  }
  const ruta = (m: 1 | -1) => RUTA[m]
  lazadaDosManos(c, { i: 0, m: 1, veces: cirujano ? 2 : 1, pasos: pasosDe(1), ritmo: 1 })
  if (escenario === 'vaso') {
    // Con la primera lazada ya apretada, quien ayuda afloja la pinza y la retira.
    c.g.empezar('soltar-pinza')
    c.espera(4.2, [nota(P(7, 3.5, 3), 'la pinza se abre despacio')])
  }
  c.g.empezar('lazada-2-asa')
  entre(-1, 1)
  lazadaDosManos(c, { i: 1, m: -1, pasos: pasosDe(2), ritmo: 1 })
  alternancia(c, 1)
  c.g.empezar('lazada-3')
  entre(1, 0.8)
  lazadaDosManos(c, { i: 2, m: 1, pasos: TERCERA, ritmo: 0.7 })
  alternancia(c, 2)
  const a = terminar(c, id, aguja, G.abierta, 'pinza')
  if (escenario === 'vaso') return ligarVaso(a)
  if (escenario === 'tubo') return a
  // Más de frente que desde los ojos de quien opera, para ver el índice dentro de la caja.
  const deFrente = V(0.15, 0.4, 0.9).normalize()
  return { ...a, escenario, herida: { ...a.herida, vistas: { 'lazada-1-ajustar': deFrente, 'lazada-2-ajustar': deFrente } } }
}

// ─── A una mano ─────────────────────────────────────────────────────────────

/** La izquierda solo sostiene el cabo largo, tenso y quieto. */
const sostener = (m: 1 | -1) => pinzaEn('izq', G.pinza, -11, 16, m * 2)

/** La derecha entra de deFrente: con el índice, la palma mira a quien opera; con el medio, mira hacia arriba. */
const DEDOS_UNA = D(-1, -0.08, 0.1)
const PALMA_UNA = { 1: D(0, -0.25, -1), [-1]: D(0, 0.75, 0.65) }
const UNA = {
  1: { toma: 'pinzaMedio', recogido: G.indiceRecogido, estirado: G.indiceEstirado, gancho: G.indiceGancho, suelta: G.indiceSuelta, engancha: 'ganchoIndice', casi: G.apenas, despues: G.pinza, retoma: 'pinza' },
  [-1]: { toma: 'pinza', recogido: G.medioRecogido, estirado: G.medioEstirado, gancho: G.medioGancho, suelta: G.medioSuelta, engancha: 'ganchoMedio', casi: G.apenasMedio, despues: G.pinzaMedio, retoma: 'pinzaMedio' },
} as const

/** El hilo rodea por delante la punta del dedo que hace pinza con el pulgar. */
const llegaUna = (m: 1 | -1): Fijable[] => [en('der', UNA[m].toma, [3.2, 2.5, 0]), en('der', UNA[m].toma, [0.2, 2.2, 0]), en('der', UNA[m].toma)]

const listasUna = (m: 1 | -1): Manos => ({
  der: manoEn('der', UNA[m].recogido, UNA[m].toma, P(12, 12, m * 5), DEDOS_UNA, PALMA_UNA[m]),
  izq: sostener(m),
})

/**
 * Una lazada con la mano derecha sola: un dedo entra en el asa, se flexiona
 * por detrás del cabo corto, lo engancha y lo saca. La primera es con el índice
 * y la segunda, con el medio.
 */
function lazadaUnaMano(c: Coreografia, o: OpcionesLazada) {
  const { m } = o
  const T = (s: number) => s * o.ritmo
  const f = UNA[m]
  const abierta = enAsa(m, 1, 1)
  const asa = { corto: abierta.corto, largo: [P(0.6, 4.5, -m * 4.6), P(0.6, 10, -m * 4.8), ...abierta.largo.slice(2)] }
  const toma = llegaUna(m)
  // Con la palma hacia arriba, el dorso de la mano queda por debajo de las yemas: se trabaja más alto.
  const h = m === 1 ? 8 : 12
  const der = (g: Gesto, x: number, alto: number, z: number) => manoEn('der', g, f.toma, P(x, alto, z), DEDOS_UNA, PALMA_UNA[m])

  c.g.empezar(o.pasos.asa)
  // La punta cruza por encima del largo; la palma se vuelve para que el dedo que trabaja quede frente al asa.
  c.a(T(1.2), { der: der(f.recogido, 10, 20, 0), izq: sostener(m), largo: [...asa.largo, ...LLEGA.izq], corto: [asa.corto[0], asa.corto[1], P(1.5, 17.5, m * 1.5), ...toma] })
  c.a(T(1.2), { der: der(f.recogido, 12, h, -m * 6), corto: [...asa.corto.slice(0, 3), ...toma] })
  // El corto baja por el lado del largo que mira a la mano.
  const junto = P(-1.3, 13.8, -m * 1.7)
  const izquierda = P(-4.6, 11, -m * 1.6)
  const afuera = P(-1.6, h, -m * 7.6)
  c.a(T(0.7), { der: der(f.recogido, 12, h, -m * 5.8), corto: [...asa.corto.slice(0, 3), P(-0.6, 16.5, -m * 3.4), P(1, 12.5, -m * 8.4), ...toma] })
  c.a(T(0.9), { der: der(f.estirado, 12, h, -m * 5.6), corto: [...asa.corto.slice(0, 3), junto, izquierda, afuera, ...toma] })
  c.espera(T(0.5), [nota(P(-0.6, 6, 0), 'asa')])

  c.g.empezar(o.pasos.pasar)
  // El dedo entra en el asa, se flexiona y engancha el corto.
  c.a(T(1.3), { der: der(f.estirado, 4.4, h, -m * 5.6) })
  const engancha = [en('der', f.engancha, [2.4, 0.4, 2.1 * m]), en('der', f.engancha, [0, 0, 1.6 * m]), en('der', f.engancha), en('der', f.engancha, [0, 0, -1.5 * m]), en('der', f.engancha, [2, 0.4, -1.9 * m])]
  const pie = [...asa.corto.slice(0, 3), junto]
  c.a(T(1.2), { der: der(f.gancho, 4.4, h, -m * 5.6), corto: [...pie, ...engancha, afuera, ...toma] })
  c.a(T(0.4), { der: der(f.suelta, 4.4, h, -m * 5.6) })
  // La punta resbala hacia adelante, sale de entre las yemas y queda libre.
  c.a(T(0.4), { corto: [...pie, ...engancha, afuera, en('der', f.toma, [3.6, 3.6, 0]), en('der', f.toma, [0.4, 4, 0])], colaCorto: { largo: 3, firme: 0 } })
  c.a(T(0.5), { corto: [...pie, ...engancha, afuera, P(1, h - 0.4, -m * 8.4), P(2.5, h - 1, -m * 8.8)], colaCorto: { largo: 2, firme: 0 } })
  // Lo saca por dentro del asa; la punta lo sigue.
  const saca = (x: number, alto: number, z: number) => manoEn('der', f.suelta, f.engancha, P(x, alto, z), DEDOS_UNA, PALMA_UNA[m])
  const pasado = [...pie, ...asa.corto.slice(3, 6)]
  c.a(T(1.3), { der: saca(4.5, 9, m * 0.6), corto: [...pasado, ...engancha, P(0.4, 7.6, m === 1 ? 0 : 0.8), P(-2.4, 7.4, -m * 1.4)] })
  c.a(T(1), { der: m === 1 ? saca(9, 9.6, 0.8) : saca(9, 10, 3), corto: [...pasado, ...engancha], colaCorto: { largo: 4.5, firme: 0.3 } })
  // El pulgar vuelve a tomar la punta contra el mismo dedo, y la mano gira para tirar.
  const frente = [en('der', f.retoma, [1, 0.8, 1.8 * m]), en('der', f.retoma)]
  // El hilo tiene que llegar por el deFrente libre del dedo, sin cruzarle la punta.
  const [alto, lado] = m === 1 ? [8.8, 0.8] : [12, 4]
  const retoma = (g: Gesto) => manoEn('der', g, f.retoma, P(9, alto, lado), DEDOS_UNA, PALMA_UNA[m])
  c.a(T(0.7), { der: retoma(f.casi), corto: [...pasado, frente[0], en('der', f.retoma, [0, 0.001, 0])], colaCorto: CUELGA })
  c.a(T(0.4), { der: retoma(f.despues), corto: [...pasado, ...frente] })
  c.a(T(0.9), { der: pinzaEn('der', f.despues, 10, 12, m * 0.8, f.retoma) })
  ajustar(c, o, 6, { der: f.despues, punto: f.retoma, izq: G.pinza, largo: LLEGA.izq })
}

/** Nudo cuadrado con la mano derecha: primero con el índice y después con el medio. */
export function unaMano(id: string, aguja: ParametrosAguja): Animacion {
  const c = comenzar(listasUna(1), llegaUna(1), LLEGA.izq)
  const entre = (m: 1 | -1, r: number) => {
    const { izq, der } = listasUna(m)
    c.a(1.5 * r, { der, izq })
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
  return terminar(c, id, aguja, G.abierta, 'pinza')
}

// ─── Ajustar y armar cada técnica ───────────────────────────────────────────

/** Las manos se cruzan, la lazada baja y se aprieta tirando en horizontal hacia lados opuestos. */
function ajustar(c: Coreografia, o: OpcionesLazada, cuartos: number, a: Agarre) {
  const { i, m } = o
  const T = (s: number) => s * o.ritmo
  c.g.empezar(o.pasos.ajustar)
  // Después de ajustar, el corto termina del lado contrario al que empezó.
  const agarre = llega('der', a.punto, [0.2, 2.2, 0])
  const tirar = (dur: number, l: { corto: Vector3[]; largo: Vector3[] }, lejos: number, alto: number, desvio?: Vector3) => c.a(T(dur), {
    der: pinzaEn('der', a.der, 1.5 + lejos * 0.12, alto, -m * lejos, a.punto),
    izq: pinzaEn('izq', a.izq, -1.5 - lejos * 0.12, alto, m * lejos),
    corto: [...l.corto, ...agarre],
    largo: [...l.largo, ...a.largo],
  }, { desvio: { izq: desvio } })
  const veces = o.veces ?? 1
  const fin = APRETADA(i)
  tirar(1.6, enAsa(m, veces, 0.8, 0), 10, 12, ALTO)
  tirar(1.1, enAsa(m, veces, 0.3, cima(i).y - P(0, 0, 0).y), c.bajar ? 9 : 13, 8)
  if (c.bajar) {
    bajarConIndice(c, o, cuartos, a)
    return
  }
  tirar(1.3, { corto: lazadaEntera(fin, 'corto', m, cuartos), largo: lazadaEntera(fin, 'largo', m, cuartos) }, 16, 6)
  c.espera(T(0.8))
  c.fijar(i, m, cuartos)
}

function comenzar(manos: Manos, corto: Fijable[], largo: Fijable[], colaLargo = CUELGA, alza = 0): Coreografia {
  const c = new Coreografia({ manos, corto, largo, colaCorto: CUELGA, colaLargo })
  c.alza = alza
  c.actual = { ...c.actual, manos: { izq: c.subirMano(manos.izq), der: c.subirMano(manos.der) } }
  c.g.empezar('posicion')
  c.espera(2.6, [nota(P(5.4, 5, 5), 'cabo corto'), nota(P(-6, 4, -4), 'cabo largo')])
  return c
}

/** Abre los dedos, retira las manos y deja los cabos sobre el campo. */
function terminar(c: Coreografia, id: string, aguja: ParametrosAguja, der: Gesto, punto: NombrePunto): Animacion {
  c.g.empezar('resultado')
  c.alza = 0
  const s = Math.sign(donde(c.actual.corto[0], c.actual.manos).z) as 1 | -1
  const { manos } = c.actual
  const suelta = (lado: Lado, g: Gesto, x: number): Mano => {
    const m = pinzaEn(lado, g, 0, 0, 0, punto)
    return { ...m, p: puntoMano(manos[lado], lado, punto).add(V(x, x ? 1 : 0, 0)).sub(puntoMano({ ...m, p: V(0, 0, 0) }, lado, punto)) }
  }
  const afloja = (lado: Lado, g: Gesto) => suelta(lado, g, 0)
  // Primero se abren los dedos; recién cuando el hilo está libre se retiran las manos.
  if (c.actual.largo.some(esPuno)) {
    const nudo = c.actual.largo.slice(0, -RUTA[1].length)
    c.a(0.6, { largo: [...nudo, ...POR_LA_PUNTA[1]] })
    c.a(0.6, { largo: [...nudo, ...DELANTE[1]] })
  }
  c.a(0.7, { der: afloja('der', der), izq: afloja('izq', G.palma) })
  c.a(1.5, {
    der: suelta('der', der, 9), izq: suelta('izq', G.palma, -9),
    corto: [P(0.6, 0.9, -s * 4.2), P(1.2, -2, -s * 6)], largo: [P(-0.6, 0.9, s * 4.2), P(-1.2, -2, s * 6)],
    ...(c.bajar ? { colaCorto: CORTITA, colaLargo: CORTITA } : { colaCorto: CUELGA, colaLargo: CUELGA }),
  })
  c.a(1.2, { der: pinzaEn('der', G.abierta, 24, 6, -8), izq: pinzaEn('izq', G.palma, -24, 6, -8) })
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


// ─── Nudo en profundidad ────────────────────────────────────────────────────

/** Cuánto más arriba que el vaso trabajan las manos. */
export const HONDURA = 9
const CORTITA: Cola = { largo: 2.5, firme: 0 }
const EMPUJA: Gesto = { ...G.abiertaPuno, indice: ESTIRADO }

/**
 * El asa se achica arriba y el índice izquierdo la acompaña hasta el fondo: la
 * yema va sobre el cabo largo, junto al nudo, y sigue de largo para apretar. La
 * derecha solo mantiene tenso el cabo corto.
 */
function bajarConIndice(c: Coreografia, o: OpcionesLazada, cuartos: number, a: Agarre) {
  const { i, m } = o
  const T = (s: number) => s * o.ritmo
  const H = c.alza
  c.alza = 0
  const agarre = llega('der', a.punto, [0.2, 2.2, 0])
  const izq = (z: number, alto: number) => manoEn('izq', EMPUJA, 'yemaIndice', P(-0.4, alto, m * z), D(0.35, -1, 0.75), D(0.8, 0.3, m === 1 ? -0.6 : 0.5))
  const por: Fijable[] = [en('izq', 'yemaIndice', [1.2, 0.2, 0]), en('izq', 'yemaIndice', [-0.6, 0.6, 0]), en('izq', 'yemaIndice', [-4, 1.4, 0]), ...enPuno]
  const der = (alto: number) => pinzaEn('der', a.der, 5, alto, -m * 10, a.punto)
  const achicada = (alto: number) => enAsa(m, o.veces ?? 1, 0.3, alto)
  const fin = APRETADA(i)
  const base = cima(i).y - P(0, 0, 0).y
  // Primero el hilo resbala por delante de las yemas y queda del lado de la palma.
  const arriba = achicada(H + base)
  c.a(T(0.7), { largo: [...arriba.largo, ...POR_LA_PUNTA[m]] })
  c.a(T(0.7), { largo: [...arriba.largo, ...DELANTE[m]] })
  c.a(T(1.6), { izq: izq(2.2, H + base + 1.4), der: der(H + 9), corto: [...arriba.corto, ...agarre], largo: [...arriba.largo, ...por] })
  c.a(T(2), { izq: izq(2.4, base + 1.6), der: der(H + 8), corto: [...achicada(base + 0.6).corto, ...agarre], largo: [...achicada(base + 0.6).largo, ...por] })
  c.a(T(1.2), { izq: izq(3.6, base + 0.2), corto: [...lazadaEntera(fin, 'corto', m, cuartos), ...agarre], largo: [...lazadaEntera(fin, 'largo', m, cuartos), ...por] })
  c.espera(T(0.8), i === 0 ? [nota(P(-3, 5, 0), 'el índice pasa el nudo')] : [])
  c.fijar(i, m, cuartos)
  c.a(T(1), { izq: izq(5, H + 5) })
  c.alza = H
  c.a(T(1.2), { izq: pinzaEn('izq', a.izq, -5, 9, m * 6), largo: DELANTE[m] })
  c.a(T(0.6), { largo: POR_LA_PUNTA[m] })
}

// ─── Ligadura de un vaso pinzado ────────────────────────────────────────────

/** Adónde llega el muñón del vaso y desde dónde lo toma la pinza. */
export const VASO = { fin: 4.2, pinza: 2.6 }

/** La pinza hemostática que cierra el vaso: apoyada sobre el campo, hacia la derecha y adelante. */
function pinzaVaso(sale: number, apertura: number): Porta {
  const x = V(-1, 0.2, 0.42).normalize()
  return { p: V(VASO.pinza - 0.9, TUBO.y, 0.3).addScaledVector(x, -30 * sale), q: orientacion(x, V(0, 1, 0)), apertura }
}

/** Suma la pinza a la escena y estrecha el vaso (y el hilo con él) cuando se aprieta la primera lazada. */
function ligarVaso(a: Animacion): Animacion {
  const aprieta = a.pasos.find((p) => p.id === 'lazada-1-ajustar')!
  const suelta = a.pasos.find((p) => p.id === 'soltar-pinza')!
  const clips = a.clips.map((c) => ({
    ...c,
    f: (u: number): Escena => {
      const e = c.f(u)
      const t = c.inicio + u * c.dur
      const k = suave((t - (aprieta.fin - 2.4)) / 1.6)
      const abre = suave((t - suelta.inicio - 0.6) / 1.6)
      const sale = suave((t - suelta.inicio - 2.4) / 1.6)
      return {
        ...e,
        porta: sale < 1 ? pinzaVaso(sale, 0.55 * abre) : null,
        cierre: [{ x: 0, f: k }],
        hilo: e.hilo.map((h) => ({ ...h, p: k > 0 ? h.p.map((q) => estrechar(q, k)) : h.p })),
      }
    },
  }))
  return { ...a, clips, escenario: 'vaso' }
}

/** Cuánto se estrecha el vaso bajo la ligadura. */
export const ESTRECHA = 0.85
function estrechar(q: Vector3, k: number): Vector3 {
  const y = q.y - TUBO.y
  const r = Math.hypot(y, q.z)
  const f = k * ESTRECHA * (1 - suave((r - TUBO.radio - 1.6) / 4))
  return f > 0 && r > 0.1 ? V(q.x, TUBO.y + (y * (r - f)) / r, (q.z * (r - f)) / r) : q
}

// ─── Ligadura en continuidad ────────────────────────────────────────────────

/** Punta de una pinza en ángulo recto que asoma por debajo del vaso y trae el hilo. */
export const PASAHILO = { dur: 7 }

/**
 * Antes de anudar, una pinza en ángulo recto pasa por detrás del vaso entero y
 * trae el cabo; las manos esperan. Con la primera lazada el vaso se estrecha.
 */
export function enContinuidad(a: Animacion): Animacion {
  const D0 = PASAHILO.dur
  const inicial = a.clips[0].f(0)
  const aprieta = a.pasos.find((p) => p.id === 'lazada-1-ajustar')!
  const quieta = inicial.manos!.der
  // La mano derecha llega abierta, desde donde apuntan sus dedos hacia atrás, y toma la punta.
  const abierta = pinzaEn('der', G.abierta, 11, 12, 4)
  const lejos = { ...abierta, p: abierta.p.clone().add(haciaMano(abierta, 'der', [-22, 0, 0])) }
  const corto = inicial.hilo[0].p
  const total = corto.reduce((s, p, i) => (i ? s + p.distanceTo(corto[i - 1]) : 0), 0)
  const yemas = puntoMano(quieta, 'der', 'pinza')
  const hastaYemas = corto.reduce((m, p, i) => (p.distanceTo(yemas) < corto[m].distanceTo(yemas) ? i : m), 0)
  const justo = corto.slice(1, hastaYemas + 1).reduce((s, p, i) => s + p.distanceTo(corto[i]), 0)
  // La pinza viene desde atrás, con la punta doblada hacia abajo: así pasa por debajo del vaso.
  const cuerpo = V(-0.12, -0.42, 0.9).normalize()
  const qp = orientacion(cuerpo, V(0, -0.9, -0.42))
  const pasar = (u: number): Escena => {
    const k = suave((u - 0.26) / 0.42)
    const trae = recortar(corto, Math.max(0.6, lerp(justo * lerp(0.03, 1, k), total, suave((u - 0.93) / 0.07))))
    const punta = trae[trae.length - 1]
    const entra = suave(u / 0.3)
    const sale = suave((u - 0.93) / 0.07)
    const p = punta.clone().addScaledVector(cuerpo, -34 * (1 - entra) - 30 * sale)
    return {
      ...inicial,
      hilo: [{ p: trae, r: trae.map(() => 0) }, inicial.hilo[1]],
      manos: { ...inicial.manos!, der: u < 0.88 ? mezclaMano(lejos, abierta, suave((u - 0.6) / 0.26), 'der') : mezclaMano(abierta, quieta, suave((u - 0.88) / 0.05), 'der') },
      porta: { p, q: qp, apertura: 0.4 * suave((u - 0.92) / 0.03) },
      marcas: [{ tipo: 'nota', en: P(7, 3, 4), texto: 'la pinza trae el hilo por detrás' }],
    }
  }
  const clips = a.clips.map((c) => ({
    ...c,
    inicio: c.inicio + D0,
    f: (u: number): Escena => {
      const e = c.f(u)
      const k = suave((c.inicio + u * c.dur - (aprieta.fin - 2.4)) / 1.6)
      return { ...e, cierre: [{ x: 0, f: k }], hilo: e.hilo.map((h) => ({ ...h, p: k > 0 ? h.p.map((q) => estrechar(q, k)) : h.p })) }
    },
  }))
  return {
    ...a,
    escenario: 'continuo',
    duracion: a.duracion + D0,
    clips: [{ inicio: 0, dur: D0, paso: 'pasar-hilo', f: pasar }, ...clips],
    pasos: [{ id: 'pasar-hilo', inicio: 0, fin: D0 }, ...a.pasos.map((p) => ({ ...p, inicio: p.inicio + D0, fin: p.fin + D0 }))],
    criticos: a.criticos.map((c) => ({ ...c, t: c.t + D0 })),
  }
}

// ─── Con la otra mano ───────────────────────────────────────────────────────

/** La misma técnica vista en un espejo: lo que hacía la derecha lo hace la izquierda. */
export function enEspejo(a: Animacion): Animacion {
  const punto = (p: Vector3) => V(-p.x, p.y, p.z)
  const mano = (m: Mano): Mano => ({
    gesto: m.gesto, p: punto(m.p),
    q: orientar(punto(V(1, 0, 0).applyQuaternion(m.q)), punto(V(0, 1, 0).applyQuaternion(m.q))),
  })
  return {
    ...a,
    clips: a.clips.map((c) => ({
      ...c,
      f: (u: number): Escena => {
        const e = c.f(u)
        return {
          ...e,
          hilo: e.hilo.map((h) => ({ ...h, p: h.p.map(punto) })),
          marcas: e.marcas.map((m) => (m.tipo === 'nota' ? { ...m, en: punto(m.en) } : m)),
          manos: e.manos && { izq: mano(e.manos.der), der: mano(e.manos.izq) },
        }
      },
    })),
  }
}
