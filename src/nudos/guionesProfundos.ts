import type { Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { pasada, V } from './geometria'
import { contexto, Guion, mirar, pasarAguja, type Animacion, type Herida } from './motor'
import { anudar } from './anudar'
import { ABAJO, AGUJA_INTESTINO, arcoDe, lazadas, porEncima, RITMO_CORTO } from './comunes'
import { TENDON } from './tejido'

// Suturas de planos profundos: intestino en un plano que invierte los bordes,
// aponeurosis de la pared abdominal y tendón. Medidas de ejemplo, dentro de los
// rangos de las fuentes de cada ficha.

// ─── Intestino: Cushing y Connell ───────────────────────────────────────────

/**
 * Continua que invierte: mordidas paralelas al borde, una de cada lado, y el
 * hilo cruza la herida en ángulo recto. `profundidad` null = la que da la curva
 * de la aguja (seromuscular); si no, la mordida llega a la luz.
 */
function invaginante(id: string, profundidad: number | null): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -9.5, hasta: 9.5, apertura: 1, tejido: 'intestino', relieve: -1.7, fondoHerida: -3.8, entierra: true }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_INTESTINO, herida)
  const d = 3
  const z = b + d
  const largo = 4.4
  const cruzada = (x: number, sentido: 1 | -1) => arcoDe(AGUJA_INTESTINO, V(x, 0, 2.4 * sentido), V(x, 0, -2.4 * sentido), ABAJO, 0.82)

  // El hilo se ancla apenas por fuera del extremo de la herida.
  const x0 = herida.desde - 1.6
  const P0 = cruzada(x0, 1)
  const r0 = pasarAguja(cx, P0, {
    pasos: { cargar: 'anclaje', entrar: 'anclaje', extraer: 'anclaje' },
    cola: { direccion: V(-0.4, 0, 1), largoInicial: 40, largoFinal: 12 },
    tiempos: RITMO_CORTO,
  })
  const nudo = anudar(cx, {
    en: V(x0, 0.45, 1),
    ladoCorto: 1,
    lazadas: lazadas(3, false, 'nudo-inicial'),
    corto: { tipo: 'cabo', entrada: P0.entrada },
    tejido: r0.tejido,
    salida: P0.salida,
    aguja: r0.final,
    cierre: [0.2, 0.3, 0.3],
    cortar: { paso: 'nudo-inicial-3', corto: true, largo: false, largoCabo: 3.5 },
    ritmoLazadas: 0.55,
  })

  let desde = nudo.aguja
  let anterior = V(x0, 0, 1)
  let x = herida.desde + 1.1
  const mordidas = 4
  cx.ritmo = 0.85
  for (let i = 0; i < mordidas; i++) {
    const lado = (i % 2 === 0 ? 1 : -1) as 1 | -1
    const a = V(x, 0, lado * z)
    const s = V(x + largo, 0, lado * z)
    const P = profundidad === null ? arcoDe(AGUJA_INTESTINO, a, s, ABAJO, 0.82) : pasada(a, s, ABAJO, profundidad)
    const paso = i === 0 ? 'primera-mordida' : i === 1 ? 'segunda-mordida' : 'mordidas'
    const r = pasarAguja(cx, P, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      via: porEncima(anterior, a),
      desde,
      cierre: 0.9,
      marcas: i < 2,
      criticos: i === 0 ? { distancia: d, profundidad: profundidad ?? P.profundidad } : undefined,
      destino: V(x + largo + 2, 11, lado * 9),
      sinPinza: i > 1,
      tiempos: RITMO_CORTO,
    })
    if (i === 1) g.critico({ tipo: 'separacion', texto: 'La mordida empieza justo enfrente de donde salió la anterior: el hilo cruza en ángulo recto.', medido: a.x - anterior.x, objetivo: 0, tolerancia: 0.3, unidad: 'mm' }, g.t - 7)
    desde = r.final
    anterior = P.salida
    x += largo
  }

  // Última pasada, por fuera del otro extremo: queda un asa para anudar.
  const lado = Math.sign(anterior.z) as 1 | -1
  const xf = herida.hasta + 1.8
  const Pf = cruzada(xf, lado)
  const previo = cx.mundo.hilo.slice()
  const rf = pasarAguja(cx, Pf, {
    pasos: { cargar: 'ultima-pasada', entrar: 'ultima-pasada', extraer: 'ultima-pasada' },
    via: [V(xf - 3, 4, lado * (z + 1)), V(xf - 1.8, 7, lado * (z + 3)), V(xf - 0.4, 2, lado * (z + 0.4))],
    desde,
    cierre: 0.3,
    tiempos: RITMO_CORTO,
  })
  anudar(cx, {
    en: V(xf - 0.3, 0.45, lado),
    ladoCorto: lado,
    lazadas: lazadas(3, false, 'nudo-final'),
    corto: { tipo: 'asa', desde: anterior, entrada: Pf.entrada },
    previo,
    tejido: rf.tejido,
    salida: Pf.salida,
    aguja: rf.final,
    cierre: [0.3, 0.3, 0.3],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 3.5 },
    ritmoLazadas: 0.55,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar(id, herida, AGUJA_INTESTINO)
}

export const cushing = (id: string) => invaginante(id, null)
/** Como la de Cushing, pero cada mordida atraviesa toda la pared y asoma en la luz. */
export const connell = (id: string) => invaginante(id, 4.7)

// ─── Intestino: Halsted ─────────────────────────────────────────────────────

/** Punto de Halsted: dos Lembert paralelos hechos con un solo hilo. */
export function halsted(): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -14, hasta: 14, apertura: 0.5, tejido: 'intestino', relieve: -1.9, fondoHerida: -3.6, entierra: true }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_INTESTINO, herida)
  const lejos = 5.4
  const cerca = 1.2
  const x = 2.2
  const mordida = (xx: number, za: number, zb: number) => arcoDe(AGUJA_INTESTINO, V(xx, 0, za), V(xx, 0, zb), ABAJO, 0.82)
  const M1 = mordida(-x, b + lejos, b + cerca)
  const M2 = mordida(-x, -(b + cerca), -(b + lejos))
  const M3 = mordida(x, -(b + lejos), -(b + cerca))
  const M4 = mordida(x, b + cerca, b + lejos)
  const r1 = pasarAguja(cx, M1, {
    pasos: { cargar: 'cargar', entrar: 'ida-cerca', extraer: 'ida-cerca' },
    cola: { direccion: V(-1, 0, 0.6), largoInicial: 34, largoFinal: 12 },
    marcas: true,
    criticos: { distancia: lejos, profundidad: 1.2 },
    destino: V(0, 11, 2),
    tiempos: RITMO_CORTO,
  })
  const v2 = porEncima(M1.salida, M2.entrada)
  const r2 = pasarAguja(cx, M2, { pasos: { cargar: 'ida-lejos', entrar: 'ida-lejos', extraer: 'ida-lejos' }, via: v2, desde: r1.final, marcas: true, tiempos: RITMO_CORTO })
  const v3 = porEncima(M2.salida, M3.entrada)
  const r3 = pasarAguja(cx, M3, { pasos: { cargar: 'vuelta-lejos', entrar: 'vuelta-lejos', extraer: 'vuelta-lejos' }, via: v3, desde: r2.final, marcas: true, destino: V(4, 11, -2), tiempos: RITMO_CORTO })
  g.critico({ tipo: 'separacion', texto: 'La vuelta corre paralela a la ida.', medido: M3.entrada.x - M2.salida.x, objetivo: 4.4, tolerancia: 0.5, unidad: 'mm' }, g.t - 5)
  const v4 = porEncima(M3.salida, M4.entrada)
  const r4 = pasarAguja(cx, M4, { pasos: { cargar: 'vuelta-cerca', entrar: 'vuelta-cerca', extraer: 'vuelta-cerca' }, via: v4, desde: r3.final, marcas: true, cierre: 0.4, tiempos: RITMO_CORTO })
  anudar(cx, {
    en: V(0, 0.45, b + lejos),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    lazadas: lazadas(3, false),
    corto: { tipo: 'cabo', entrada: M1.entrada },
    tejido: [...r1.tejido, ...v2, ...r2.tejido, ...v3, ...r3.tejido, ...v4, ...r4.tejido],
    salida: M4.salida,
    aguja: r4.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 3.5 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('halsted', herida, AGUJA_INTESTINO)
}

// ─── Aponeurosis: continua con mordidas pequeñas ────────────────────────────

/** Media circunferencia de 22 mm y punta cónica, para aponeurosis. */
const AGUJA_APONEUROSIS: ParametrosAguja = { forma: '1/2', largoMm: 22, diametroMm: 0.7, punta: 'conica', cuerpo: 'redondo', union: 'engarzada' }

export function continuaAponeurosis(): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -17, hasta: 17, apertura: 3, tejido: 'aponeurosis', relieve: 0.2, fondoHerida: -6 }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_APONEUROSIS, herida)
  const d = 5
  const sep = 5
  const z = b + d
  const xs = [-14.5, -9.5, -4.5, 0.5, 5.5, 10.5]
  // Poco profunda: toma la aponeurosis y no la grasa ni el músculo.
  const cruzada = (x: number) => pasada(V(x, 0, z), V(x, 0, -z), ABAJO, 3.4)
  const P0 = cruzada(xs[0])
  const r0 = pasarAguja(cx, P0, {
    pasos: { cargar: 'anclaje', entrar: 'anclaje', extraer: 'anclaje' },
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 42, largoFinal: 13 },
    marcas: true,
    criticos: { distancia: d },
    tiempos: RITMO_CORTO,
  })
  const nudo = anudar(cx, {
    en: V(xs[0], 0.45, b + 2.4),
    ladoCorto: 1,
    lazadas: lazadas(4, true, 'nudo-inicial'),
    corto: { tipo: 'cabo', entrada: P0.entrada },
    tejido: r0.tejido,
    salida: P0.salida,
    aguja: r0.final,
    cierre: [0.85, 1, 1, 1],
    cortar: { paso: 'nudo-inicial-4', corto: true, largo: false, largoCabo: 5 },
    ritmoLazadas: 0.55,
  })
  let desde = nudo.aguja
  let anterior: Vector3 = P0.salida
  for (let i = 1; i < xs.length; i++) {
    const ultimo = i === xs.length - 1
    cx.ritmo = i === 1 ? 0.9 : 0.62
    const P = cruzada(xs[i])
    const previo = cx.mundo.hilo.slice()
    const paso = i === 1 ? 'segunda-pasada' : ultimo ? 'ultima-pasada' : 'pasadas'
    const r = pasarAguja(cx, P, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      via: ultimo ? [V(xs[i] - 2, 4, 2), V(xs[i] - 2.5, 7, z + 4), V(xs[i] - 0.8, 2, z + 1.2)] : porEncima(anterior, P.entrada),
      desde,
      cierre: ultimo ? 0.6 : 0.97,
      marcas: i === 1,
      criticos: i === 1 ? { distancia: d } : undefined,
      tiempos: RITMO_CORTO,
    })
    if (i === 1) g.critico({ tipo: 'separacion', texto: 'Separación entre una pasada y la siguiente.', medido: xs[1] - xs[0], objetivo: sep, tolerancia: 0.5, unidad: 'mm' }, g.t - 4)
    desde = r.final
    if (ultimo) {
      cx.ritmo = 0.8
      anudar(cx, {
        en: V(xs[i] - 0.8, 0.45, b + 2.4),
        ladoCorto: 1,
        lazadas: lazadas(4, true, 'nudo-final'),
        corto: { tipo: 'asa', desde: anterior, entrada: P.entrada },
        previo,
        tejido: r.tejido,
        salida: P.salida,
        aguja: r.final,
        cierre: [0.9, 1, 1, 1],
        cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 5 },
        ritmoLazadas: 0.55,
      })
    }
    anterior = P.salida
  }
  cx.ritmo = 1
  mirar(cx, 'resultado', 3, xs[3])
  return g.terminar('continua-aponeurosis', herida, AGUJA_APONEUROSIS)
}

// ─── Tendón: Kessler modificado ─────────────────────────────────────────────

/** 3/8 de 16 mm, cónica, para tendón. */
const AGUJA_TENDON: ParametrosAguja = { forma: '3/8', largoMm: 16, diametroMm: 0.45, punta: 'conica', cuerpo: 'redondo', union: 'engarzada' }

export function kessler(): Animacion {
  const g = new Guion()
  const deArriba = V(0.55, 1.2, 0.35).normalize()
  const herida: Herida = { desde: -9, hasta: 9, apertura: 5, tejido: 'tendon', forma: 'transversal', vista: V(0.85, 1, 0.3).normalize(), vistas: { 'lazada-1': deArriba, 'lazada-2': deArriba, 'lazada-3': deArriba, 'lazada-4': deArriba } }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_TENDON, herida, V(0.8, 0, -0.6))
  const x = 1.9
  const agarre = 9
  const hondo = -TENDON.ry
  const techo = (xx: number) => hondo + TENDON.ry * Math.sqrt(1 - (xx / TENDON.rx) ** 2)
  const costado = 3.2
  const cara = (xx: number, lado: 1 | -1) => V(xx, hondo, lado * b)
  const fuera = (xx: number, lado: 1 | -1) => V(xx, techo(xx), lado * (b + agarre))
  const lateral = (xx: number, lado: 1 | -1) => V(xx, techo(xx), lado * (b + agarre - 1.4))
  const arco = (p: Vector3, q: Vector3) => arcoDe(AGUJA_TENDON, p, q, ABAJO)
  const corto = (p: Vector3, q: Vector3) => [p.clone().lerp(q, 0.5).add(V(Math.sign(q.x) * 0.25, 0.25, 0))]
  const comun = { sinPinza: true, tiempos: RITMO_CORTO }

  const L1 = arco(cara(-x, 1), fuera(-x, 1))
  const r1 = pasarAguja(cx, L1, { ...comun, pasos: { cargar: 'cargar', entrar: 'cabo-1-ida', extraer: 'cabo-1-ida' }, cola: { direccion: V(-1, 0, 0), largoInicial: 32, largoFinal: 14 }, destino: V(-6, 10, 14) })
  g.critico({ tipo: 'distancia', texto: 'La aguja sale a unos 10 mm del extremo cortado del tendón.', medido: L1.salida.z - b, objetivo: 10, tolerancia: 2, unidad: 'mm' }, g.t - 3)
  const T1 = arco(lateral(-costado, 1), lateral(costado, 1))
  const v1 = corto(L1.salida, T1.entrada)
  const r2 = pasarAguja(cx, T1, { ...comun, pasos: { cargar: 'cabo-1-cruzar', entrar: 'cabo-1-cruzar', extraer: 'cabo-1-cruzar' }, via: v1, desde: r1.final, preferencia: V(0, 0, -1), destino: V(9, 10, 12) })
  const L2 = arco(fuera(x, 1), cara(x, 1))
  const v2 = corto(T1.salida, L2.entrada)
  const r3 = pasarAguja(cx, L2, { ...comun, pasos: { cargar: 'cabo-1-vuelta', entrar: 'cabo-1-vuelta', extraer: 'cabo-1-vuelta' }, via: v2, desde: r2.final, destino: V(6, 9, 0) })
  const L3 = arco(cara(x, -1), fuera(x, -1))
  const r4 = pasarAguja(cx, L3, { ...comun, pasos: { cargar: 'cabo-2-ida', entrar: 'cabo-2-ida', extraer: 'cabo-2-ida' }, desde: r3.final, destino: V(8, 10, -14) })
  const T2 = arco(lateral(costado, -1), lateral(-costado, -1))
  const v3 = corto(L3.salida, T2.entrada)
  const r5 = pasarAguja(cx, T2, { ...comun, pasos: { cargar: 'cabo-2-cruzar', entrar: 'cabo-2-cruzar', extraer: 'cabo-2-cruzar' }, via: v3, desde: r4.final, preferencia: V(0, 0, 1), destino: V(-9, 10, -12) })
  const L4 = arco(fuera(-x, -1), cara(-x, -1))
  const v4 = corto(T2.salida, L4.entrada)
  const r6 = pasarAguja(cx, L4, { ...comun, pasos: { cargar: 'cabo-2-vuelta', entrar: 'cabo-2-vuelta', extraer: 'cabo-2-vuelta' }, via: v4, desde: r5.final, destino: V(-2, 10, 4) })
  g.critico({ tipo: 'distancia', texto: 'Los dos extremos se toman a la misma distancia del corte.', medido: -L3.salida.z, objetivo: L1.salida.z, tolerancia: 0.5, unidad: 'mm' }, g.t - 4)
  anudar(cx, {
    en: V(-x, hondo - 0.9, 0),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    alturaCabos: 1.6,
    lazadas: lazadas(4, true),
    corto: { tipo: 'cabo', entrada: L1.entrada },
    tejido: [...r1.tejido, ...v1, ...r2.tejido, ...v2, ...r3.tejido, ...r4.tejido, ...v3, ...r5.tejido, ...v4, ...r6.tejido],
    salida: L4.salida,
    aguja: r6.final,
    cierre: [0.72, 0.8, 0.86, 0.9],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 0.8 },
    ritmoLazadas: 0.6,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('kessler-modificado', herida, AGUJA_TENDON)
}
