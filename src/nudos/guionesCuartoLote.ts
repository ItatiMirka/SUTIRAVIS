import type { Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { ARRIBA, hiloLibre, largo as largoPoli, lerp, lerpV, pasada, recortar, remuestrear, tramo, V } from './geometria'
import {
  apagar, apartarHilo, contexto, Guion, mezclaPorta, mirar, orientacion, pasarAguja, portaLibre, rodear, trasladar, trozosSueltos,
  type AgujaUbicada, type Animacion, type Contexto, type Diente, type Escena, type Herida, type Pasada, type Porta, type TrozoHilo,
} from './motor'
import { anudar } from './anudar'
import {
  ABAJO, AGUJA_COLCHONERO, AGUJA_CORTA, AGUJA_INTESTINO, AGUJA_MEDIANA, AGUJA_PIEL, arcoDe, BORDE, deBordeABorde, HERIDA_CORTA, lazadas, porEncima, RITMO_CORTO,
} from './comunes'
import { seccion } from './tejido'

// Cuarto lote. Medidas de ejemplo, dentro de los rangos de las fuentes de cada ficha.

const conica = (forma: ParametrosAguja['forma'], largoMm: number, diametroMm: number): ParametrosAguja => ({ forma, largoMm, diametroMm, punta: 'conica', cuerpo: 'redondo', union: 'engarzada' })

// ─── Piel ───────────────────────────────────────────────────────────────────

/** Punto cruzado: dos pasadas paralelas con el mismo hilo; por fuera queda una X. */
export function puntoCruzado(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const d = 5
  const x = 4
  const P1 = deBordeABorde(-x, d)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'primera-pasada', extraer: 'primera-pasada' },
    cola: { direccion: V(-0.5, 0, 1), largoInicial: 44, largoFinal: 14 },
    marcas: true,
    criticos: { angulo: 90, distancia: d },
    destino: V(2, 13, -8),
  })
  const P2 = deBordeABorde(x, d)
  const via = porEncima(P1.salida, P2.entrada)
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'cruzar', entrar: 'segunda-pasada', extraer: 'segunda-pasada' },
    via,
    desde: r1.final,
    marcas: true,
    criticos: { angulo: 90, distancia: d },
    cierre: 0.5,
    destino: V(6, 13, -14),
  })
  g.critico({ tipo: 'separacion', texto: 'La segunda pasada es paralela a la primera, unos milímetros más allá.', medido: P2.entrada.x - P1.entrada.x, objetivo: 8, tolerancia: 2, unidad: 'mm' }, g.t - 6)
  anudar(cx, {
    en: V(0, 0.62, 0.6),
    ladoCorto: 1,
    lazadas: lazadas(4, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...via, ...r2.tejido],
    salida: P2.salida,
    aguja: r2.final,
    cierre: [0.88, 1, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.65,
  })
  mirar(cx, 'resultado', 4)
  return g.terminar('punto-cruzado', HERIDA_CORTA, AGUJA_PIEL)
}

/** Colchonero horizontal con capitones: el hilo pasa por dentro de un tubito a cada lado. */
export function colchoneroCapitones(): Animacion {
  const g = new Guion()
  const d = 6
  const z = BORDE + d
  const x = 3.4
  const r = 1.2
  const tubo = (lado: 1 | -1) => ({ recorrido: [-2.7, -0.9, 0.9, 2.7].map((q) => V(q, r + 0.05, lado * z)), radio: r, color: '#e8b04a', sigue: true })
  const herida: Herida = { ...HERIDA_CORTA, relieve: 0.9, tubos: [tubo(1), tubo(-1)], vista: V(0.7, 1.05, 0.95).normalize() }
  const cx = contexto(g, AGUJA_COLCHONERO, herida)
  const ida = deBordeABorde(-x, d)
  const r1 = pasarAguja(cx, ida, {
    pasos: { cargar: 'cargar', entrar: 'primera-pasada', extraer: 'primera-pasada' },
    cola: { direccion: V(-1, 0, 0.5), largoInicial: 46, largoFinal: 16 },
    marcas: true,
    criticos: { angulo: 90, distancia: d },
    destino: V(2, 13, -14),
  })
  const dentro = [V(-x, 0.6, -z), V(-2.9, r, -z), V(-1, r, -z), V(1, r, -z), V(2.9, r, -z), V(x, 0.6, -z)]
  const a1 = rodear(cx, r1.final, dentro, { paso: 'primer-capiton', dur: 4, altura: 6 })
  const vuelta = deBordeABorde(x, d, undefined, -1)
  const r2 = pasarAguja(cx, vuelta, {
    pasos: { cargar: 'segunda-pasada', entrar: 'segunda-pasada', extraer: 'segunda-pasada' },
    desde: a1,
    marcas: true,
    criticos: { distancia: d },
    cierre: 0.5,
    destino: V(8, 13, 16),
  })
  g.critico({ tipo: 'separacion', texto: 'El capitón es apenas más corto que la distancia entre los dos orificios.', medido: vuelta.entrada.x - ida.entrada.x, objetivo: 6.8, tolerancia: 0.5, unidad: 'mm' }, g.t - 6)
  anudar(cx, {
    en: V(0, 2 * r + 0.55, z),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    alturaCabos: 2.2,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: ida.entrada },
    tejido: [...r1.tejido, ...dentro, ...r2.tejido],
    salida: vuelta.salida,
    aguja: r2.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('colchonero-capitones', herida, AGUJA_COLCHONERO)
}

/** Fijación de un drenaje: un punto en la piel y el hilo que sube cruzado alrededor del tubo. */
export function fijacionDrenaje(): Animacion {
  const g = new Guion()
  const R = 2.1
  const eje = V(0, 0.62, -0.78).normalize()
  const sobre = V(0, 0.78, 0.62).normalize()
  const lateral = V(1, 0, 0)
  const largoTubo = 34
  const herida: Herida = {
    desde: -2.7, hasta: 2.7, apertura: 5.2, forma: 'ovalada', relieve: 0,
    tubos: [{ recorrido: [V(0, -7, 1), V(0, -3, 0.8), V(0, 0, 0), ...[4, 10, 18, 26, largoTubo].map((s) => eje.clone().multiplyScalar(s))], radio: R, color: '#bcd9e2' }],
    vista: V(0.95, 0.75, 0.75).normalize(),
  }
  const cx = contexto(g, AGUJA_CORTA, herida)
  const zp = 5.6
  // Una mordida ancha de piel, al lado del tubo y sin tocarlo.
  const P = arcoDe(AGUJA_CORTA, V(-3, 0, zp), V(3, 0, zp), ABAJO)
  const r = pasarAguja(cx, P, {
    pasos: { cargar: 'cargar', entrar: 'punto-piel', extraer: 'punto-piel' },
    cola: { direccion: V(-1, 0, 0.3), largoInicial: 60, largoFinal: 24 },
    criticos: { profundidad: P.profundidad },
    preferencia: V(0, 0, -1),
    sinPinza: true,
    destino: V(9, 13, 12),
  })
  const K1 = V(0, 0.45, zp)
  const nudo = anudar(cx, {
    en: K1,
    ladoCorto: -1,
    ejeLados: lateral,
    lazadas: lazadas(3, false, 'nudo-piel'),
    corto: { tipo: 'cabo', entrada: P.entrada },
    tejido: r.tejido,
    salida: P.salida,
    aguja: r.final,
    cierre: [0, 0, 0],
    ritmoLazadas: 0.65,
  })
  // El cabo largo sube en espiral alrededor del tubo.
  const vueltas = 3
  const s0 = 3
  const s1 = 11
  const espiral: Vector3[] = []
  const N = 60
  for (let i = 0; i <= N; i++) {
    const k = i / N
    const a = k ** 1.2 * vueltas * 2 * Math.PI
    espiral.push(eje.clone().multiplyScalar(lerp(s0, s1, k)).addScaledVector(sobre, Math.cos(a) * (R + 0.2)).addScaledVector(lateral, Math.sin(a) * (R + 0.2)))
  }
  const camino = [V(1.2, 0.8, zp - 0.5), V(0.7, 2.2, 2.4), ...espiral]
  // Del nudo en la piel sale también el cabo corto, que espera por delante del tubo.
  const hilo = cx.mundo.hilo
  let corte = 0
  while (corte < hilo.length - 1 && hilo[corte].distanceTo(K1) > 1.9) corte++
  const a = rodear(cx, nudo.aguja, camino, { paso: 'rodear', dur: 9, altura: 5 })
  const K2 = eje.clone().multiplyScalar(s1 + 0.6).addScaledVector(sobre, R + 0.5)
  g.critico({ tipo: 'separacion', texto: 'Vueltas alrededor del tubo antes de anudar.', medido: vueltas, objetivo: 3, tolerancia: 0, unidad: 'vueltas' }, g.t - 1)
  const nudoYPiel = hilo.slice(corte, hilo.length)
  anudar(cx, {
    en: K2,
    ladoCorto: -1,
    ejeLados: lateral,
    alturaCabos: K2.y + 0.4,
    lazadas: lazadas(3, true, 'nudo-tubo'),
    corto: { tipo: 'cabo', entrada: nudoYPiel[0] },
    tejido: [...nudoYPiel, ...camino],
    salida: camino[camino.length - 1],
    aguja: a,
    cierre: [0, 0, 0],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.65,
  })
  mirar(cx, 'resultado', 4, null)
  return g.terminar('fijacion-drenaje', herida, AGUJA_CORTA)
}

// ─── Boca ───────────────────────────────────────────────────────────────────

const diente = (x: number, z: number, ancho: number, fondo: number, alto = 7): Diente => ({ x, z, ancho, fondo, alto })

/** Interdental en ocho: las dos papilas se perforan desde afuera y el hilo queda cruzado entre ellas. */
export function interdentalOcho(): Animacion {
  const g = new Guion()
  const arriba = V(0.1, 1.7, 0.5).normalize()
  const herida: Herida = {
    desde: -14, hasta: 14, apertura: 1.8, tejido: 'encia', relieve: 0.25, fondoHerida: -4,
    dientes: [diente(-6.8, 0, 8, 8.6), diente(7, 0, 8.4, 8.8)],
    vista: V(0.12, 1.15, 1).normalize(),
    vistas: { 'pasar-lingual': arriba, 'papila-lingual': arriba, volver: arriba },
  }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_CORTA, herida)
  const d = 3
  const prof = 1.7
  const comun = { sinPinza: true, tiempos: RITMO_CORTO }
  const P1 = arcoDe(AGUJA_CORTA, V(-0.3, 0, b + d), V(-0.3, -prof, b), ABAJO, 0.82)
  const r1 = pasarAguja(cx, P1, {
    ...comun,
    pasos: { cargar: 'cargar', entrar: 'papila-vestibular', extraer: 'papila-vestibular' },
    cola: { direccion: V(-0.3, 0, 1), largoInicial: 34, largoFinal: 12 },
    marcas: true,
    criticos: { distancia: d },
    destino: V(0, 12, 2),
  })
  // Pasa bajo el punto de contacto, por encima de la papila lingual, hasta su cara externa.
  const P2 = arcoDe(AGUJA_CORTA, V(0.3, 0, -(b + d)), V(0.3, -prof, -b), ABAJO, 0.82)
  const ida = [V(-0.3, -0.6, 0.2), V(-0.2, 0.2, -b), V(0.1, 0.22, -(b + d * 0.6))]
  const a1 = rodear(cx, r1.final, ida, { paso: 'pasar-lingual', dur: 3, altura: 9 })
  const r2 = pasarAguja(cx, P2, {
    ...comun,
    pasos: { cargar: 'papila-lingual', entrar: 'papila-lingual', extraer: 'papila-lingual' },
    desde: a1,
    destino: V(0, 12, -3),
  })
  g.critico({ tipo: 'distancia', texto: 'La papila lingual se perfora a la misma distancia del borde que la vestibular, y también desde afuera.', medido: -P2.entrada.z - b, objetivo: d, tolerancia: 0.5, unidad: 'mm' }, g.t - 4)
  const vuelta = [V(0.35, -0.7, -0.1), V(0.5, 0.2, b + 0.3), V(0.5, 0.25, b + 0.9)]
  const a2 = rodear(cx, r2.final, vuelta, { paso: 'volver', dur: 3, altura: 9, cierre: { x: 0, f: 0.4 } })
  anudar(cx, {
    en: V(0, 0.45, b + 2),
    ladoCorto: 1,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...ida, ...r2.tejido, ...vuelta],
    salida: vuelta[vuelta.length - 1],
    aguja: a2,
    cierre: [0.75, 0.85, 0.85],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 4 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('interdental-ocho', herida, AGUJA_CORTA)
}

// ─── Intestino ──────────────────────────────────────────────────────────────

/** Gambee: un punto en un plano que deja el nudo por fuera y la mucosa hacia adentro. */
export function gambee(): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -13, hasta: 13, apertura: 2.4, tejido: 'intestino', relieve: -0.5, vista: V(1, 0.6, 0.5).normalize(), vistas: { 'lazada-1': V(0.8, 1.25, 1).normalize(), 'lazada-2': V(0.8, 1.25, 1).normalize(), 'lazada-3': V(0.8, 1.25, 1).normalize() } }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_INTESTINO, herida)
  const luz = -4.25
  const sub = -2.3
  const d = 3
  const comun = { sinPinza: true, tiempos: RITMO_CORTO }
  const arco = (p: Vector3, q: Vector3, hacia: Vector3) => arcoDe(AGUJA_INTESTINO, p, q, hacia, 0.82)
  const A1 = arco(V(0, 0, b + d), V(0, luz, b + d - 0.6), V(0, 0, 1))
  const r1 = pasarAguja(cx, A1, {
    ...comun,
    pasos: { cargar: 'cargar', entrar: 'pared-1', extraer: 'pared-1' },
    cola: { direccion: V(-0.3, 0, 1), largoInicial: 40, largoFinal: 12 },
    criticos: { distancia: d },
    destino: V(2, -6.5, 0.6),
  })
  const A2 = arco(V(0.15, luz, b + 1.3), V(0.15, sub, b), V(0, 0, 1))
  const v2 = [V(0.08, luz - 0.25, b + 1.9)]
  const r2 = pasarAguja(cx, A2, { ...comun, pasos: { cargar: 'mucosa-1', entrar: 'mucosa-1', extraer: 'mucosa-1' }, via: v2, desde: r1.final, destino: V(2, 8, -1) })
  const A3 = arco(V(0.15, sub, -b), V(0.15, luz, -(b + 1.3)), V(0, 0, -1))
  const r3 = pasarAguja(cx, A3, { ...comun, pasos: { cargar: 'mucosa-2', entrar: 'mucosa-2', extraer: 'mucosa-2' }, desde: r2.final, destino: V(2, -6.5, -2) })
  const A4 = arco(V(0, luz, -(b + d - 0.6)), V(0, 0, -(b + d)), V(0, 0, -1))
  const v4 = [V(0.08, luz - 0.25, -(b + 1.9))]
  const r4 = pasarAguja(cx, A4, { ...comun, pasos: { cargar: 'pared-2', entrar: 'pared-2', extraer: 'pared-2' }, via: v4, desde: r3.final, cierre: 0.4 })
  g.critico({ tipo: 'distancia', texto: 'La salida en la serosa queda a la misma distancia del borde que la entrada.', medido: -A4.salida.z - b, objetivo: d, tolerancia: 0.5, unidad: 'mm' }, g.t - 2)
  g.critico({ tipo: 'profundidad', texto: 'La segunda mordida de cada lado asoma en la submucosa y deja la mucosa hacia la luz.', medido: -A2.salida.y, objetivo: 2.35, tolerancia: 0.45, unidad: 'mm' }, g.t - 18)
  anudar(cx, {
    en: V(0, 0.45, b + 1),
    ladoCorto: 1,
    lazadas: lazadas(3, false),
    corto: { tipo: 'cabo', entrada: A1.entrada },
    tejido: [...r1.tejido, ...v2, ...r2.tejido, ...r3.tejido, ...v4, ...r4.tejido],
    salida: A4.salida,
    aguja: r4.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 3.5 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 4, 0.1)
  return g.terminar('gambee', herida, AGUJA_INTESTINO)
}

/** Lembert continua: mordidas seromusculares perpendiculares al borde, una de cada lado, con un solo hilo. */
export function lembertContinua(): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -13, hasta: 13, apertura: 0.5, tejido: 'intestino', relieve: -1.9, fondoHerida: -3.6, entierra: true }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_INTESTINO, herida)
  const lejos = 5.4
  const cerca = 1.2
  const xs = [-9.5, -4.8, 0, 4.8, 9.5]
  const mordida = (x: number, za: number, zb: number) => arcoDe(AGUJA_INTESTINO, V(x, 0, za), V(x, 0, zb), ABAJO, 0.82)
  let desde: AgujaUbicada | null = null
  let anterior: Vector3 | null = null
  xs.forEach((x, i) => {
    const primero = i === 0
    const ultimo = i === xs.length - 1
    const D = mordida(x, b + lejos, b + cerca)
    const I = mordida(x, -(b + cerca), -(b + lejos))
    const paso = primero ? 'anclaje' : i === 1 ? 'segunda-vuelta' : ultimo ? 'ultima-vuelta' : 'avanzar'
    cx.ritmo = primero ? 0.9 : i === 1 ? 0.7 : 0.42
    const previo = cx.mundo.hilo.slice()
    const entre = anterior ? (ultimo ? [V(x - 2.5, 4, 2), V(x - 2.6, 6.5, lejos + 3), V(x - 0.8, 2, lejos + 1.6)] : porEncima(anterior, D.entrada)) : []
    const r1 = pasarAguja(cx, D, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      cola: primero ? { direccion: V(-0.4, 0, 1), largoInicial: 48, largoFinal: 12 } : undefined,
      via: entre,
      desde,
      marcas: i < 2,
      criticos: primero ? { distancia: lejos, profundidad: D.profundidad } : undefined,
      destino: V(x + 2, 11, 2),
      sinPinza: i > 1,
      tiempos: RITMO_CORTO,
    })
    const via = porEncima(D.salida, I.entrada)
    const r2 = pasarAguja(cx, I, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      via,
      desde: r1.final,
      marcas: i < 2,
      cierre: primero ? 0 : 0.9,
      sinPinza: i > 1,
      tiempos: RITMO_CORTO,
    })
    if (i === 1) g.critico({ tipo: 'separacion', texto: 'Avance entre una vuelta y la siguiente.', medido: x - xs[0], objetivo: 4.7, tolerancia: 0.5, unidad: 'mm' }, g.t - 3)
    desde = r2.final
    if (primero || ultimo) {
      cx.ritmo = 0.8
      const n = anudar(cx, {
        en: V(x, 0.45, b + 3.4),
        ladoCorto: 1,
        lazadas: lazadas(3, false, primero ? 'nudo-inicial' : 'nudo-final'),
        corto: primero ? { tipo: 'cabo', entrada: D.entrada } : { tipo: 'asa', desde: anterior!, entrada: D.entrada },
        previo: primero ? undefined : previo,
        tejido: [...r1.tejido, ...via, ...r2.tejido],
        salida: I.salida,
        aguja: r2.final,
        cierre: [0.85, 1, 1],
        cortar: primero ? { paso: 'nudo-inicial-3', corto: true, largo: false, largoCabo: 3.5 } : { paso: 'cortar', corto: true, largo: true, largoCabo: 3.5 },
        ritmoLazadas: 0.55,
      })
      desde = n.aguja
    }
    anterior = I.salida
  })
  cx.ritmo = 1
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('lembert-continua', herida, AGUJA_INTESTINO)
}

// ─── Hígado ─────────────────────────────────────────────────────────────────

/** Punto en U hepático: un colchonero horizontal profundo, con aguja grande de punta roma. */
export function puntoHepatico(): Animacion {
  const g = new Guion()
  const aguja: ParametrosAguja = { ...conica('1/2', 36, 0.9), punta: 'roma' }
  const herida: Herida = { desde: -13, hasta: 13, apertura: 4.5, tejido: 'higado', relieve: 0.3, fondoHerida: -7 }
  const b = herida.apertura / 2
  const cx = contexto(g, aguja, herida)
  const d = 8
  const z = b + d
  const x = 4
  const P1 = pasada(V(-x, 0, z), V(-x, 0, -z), ABAJO, 7.6)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'primera-pasada', extraer: 'primera-pasada' },
    cola: { direccion: V(-1, 0, 0.4), largoInicial: 60, largoFinal: 18 },
    marcas: true,
    criticos: { distancia: d, profundidad: 7.6 },
    destino: V(2, 16, -16),
  })
  const P2 = pasada(V(x, 0, -z), V(x, 0, z), ABAJO, 7.6)
  const via = porEncima(P1.salida, P2.entrada)
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'volver', entrar: 'segunda-pasada', extraer: 'segunda-pasada' },
    via,
    desde: r1.final,
    marcas: true,
    criticos: { distancia: d },
    cierre: 0.4,
    destino: V(9, 15, 20),
  })
  g.critico({ tipo: 'separacion', texto: 'Las dos pasadas son paralelas.', medido: P2.entrada.x - P1.entrada.x, objetivo: 8, tolerancia: 1, unidad: 'mm' }, g.t - 5)
  anudar(cx, {
    en: V(0, 0.45, z),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    lazadas: lazadas(4, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...via, ...r2.tejido],
    salida: P2.salida,
    aguja: r2.final,
    cierre: [0.85, 0.95, 0.95, 0.95],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.65,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('punto-hepatico', herida, aguja)
}

// ─── Aponeurosis ────────────────────────────────────────────────────────────

/** Smead-Jones: lejos-cerca-cerca-lejos en la aponeurosis, con mordidas anchas. */
export function smeadJones(): Animacion {
  const g = new Guion()
  const aguja = conica('1/2', 32, 0.8)
  const herida: Herida = { desde: -14, hasta: 14, apertura: 3, tejido: 'aponeurosis', relieve: 0.2, fondoHerida: -7 }
  const b = herida.apertura / 2
  const cx = contexto(g, aguja, herida)
  const lejos = 10
  const cerca = 4
  const x = 2
  const P1 = pasada(V(-x, 0, b + lejos), V(-x, 0, -(b + cerca)), ABAJO, 6.6)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'lejos-cerca', extraer: 'lejos-cerca' },
    cola: { direccion: V(-0.4, 0, 1), largoInicial: 56, largoFinal: 14 },
    marcas: true,
    criticos: { distancia: lejos },
    destino: V(1, 15, -10),
  })
  const P2 = pasada(V(x, 0, b + cerca), V(x, 0, -(b + lejos)), ABAJO, 6.6)
  const via = porEncima(P1.salida, P2.entrada)
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'volver', entrar: 'cerca-lejos', extraer: 'cerca-lejos' },
    via,
    desde: r1.final,
    marcas: true,
    criticos: { distancia: cerca },
    cierre: 0.6,
    destino: V(4, 15, -18),
  })
  anudar(cx, {
    en: V(0, 0.45, b + 5.5),
    ladoCorto: 1,
    lazadas: lazadas(4, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...via, ...r2.tejido],
    salida: P2.salida,
    aguja: r2.final,
    cierre: [0.9, 1, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 5 },
    ritmoLazadas: 0.65,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('smead-jones', herida, aguja)
}

// ─── Alrededor de un cilindro: tendón y vaso ────────────────────────────────

/** Punto de la superficie a `grados` de lo más alto, `fuera` mm por encima de ella. */
function enCilindro(h: Herida, grados: number, z: number, fuera = 0): Vector3 {
  const { rx, ry } = seccion(h)
  const a = (grados * Math.PI) / 180
  return V(Math.sin(a) * (rx + fuera), -ry + Math.cos(a) * (ry + fuera), z)
}

const haciaElCentro = (grados: number) => V(-Math.sin((grados * Math.PI) / 180), -Math.cos((grados * Math.PI) / 180), 0)

/** Continua que da la vuelta por la cara de adelante, de un costado al otro, con nudo en los dos extremos. */
function continuaCircular(cx: Contexto, o: { aguja: ParametrosAguja; angulos: number[]; d: number; k: number; textoSeparacion: string; cabo: number }) {
  const { g, herida } = cx
  const b = herida.apertura / 2
  const z = b + o.d
  const arco = (ang: number): Pasada => arcoDe(o.aguja, enCilindro(herida, ang, z), enCilindro(herida, ang, -z), haciaElCentro(ang), o.k)
  const lado = (ang: number) => V(ang < 0 ? 0.75 : -0.75, -0.55, -0.2)
  let desde: AgujaUbicada | null = null
  let anterior: Vector3 | null = null
  o.angulos.forEach((ang, i) => {
    const primero = i === 0
    const ultimo = i === o.angulos.length - 1
    const P = arco(ang)
    const paso = primero ? 'anclaje' : i === 1 ? 'segunda-pasada' : ultimo ? 'ultima-pasada' : 'pasadas'
    cx.ritmo = primero ? 0.9 : i === 1 ? 0.75 : 0.45
    const previo = cx.mundo.hilo.slice()
    const ang0 = o.angulos[i - 1]
    const cruza = [0.12, 0.35, 0.65, 0.88].map((k) => enCilindro(herida, lerp(ang0, ang, k), lerp(-z, z, k), 0.2))
    const suelta = enCilindro(herida, ang, 0, 6)
    const r = pasarAguja(cx, P, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      cola: primero ? { direccion: V(-1, 0, 0.4), largoInicial: 46, largoFinal: 13 } : undefined,
      via: anterior ? (ultimo ? [suelta.clone().setZ(1), suelta.clone().setZ(z + 3), enCilindro(herida, ang, z + 0.8, 1.6)] : cruza) : [],
      desde,
      preferencia: lado(ang),
      criticos: primero ? { distancia: o.d, profundidad: undefined } : undefined,
      cierre: primero ? 0 : ultimo ? 0.9 : 0.95,
      destino: enCilindro(herida, ang, -z - 4, 13),
      sinPinza: true,
      tiempos: RITMO_CORTO,
    })
    if (i === 1) g.critico({ tipo: 'separacion', texto: o.textoSeparacion, medido: P.entrada.distanceTo(enCilindro(herida, ang0, z)), objetivo: P.entrada.distanceTo(enCilindro(herida, ang0, z)), tolerancia: 0.3, unidad: 'mm' }, g.t - 3)
    desde = r.final
    if (primero || ultimo) {
      cx.ritmo = 0.8
      const n = anudar(cx, {
        en: enCilindro(herida, ang, b + 0.6, 0.5),
        ladoCorto: 1,
        alturaCabos: enCilindro(herida, ang, 0, 0.7).y,
        lazadas: lazadas(primero ? 3 : 4, false, primero ? 'nudo-inicial' : 'nudo-final'),
        corto: primero ? { tipo: 'cabo', entrada: P.entrada } : { tipo: 'asa', desde: anterior!, entrada: P.entrada },
        previo: primero ? undefined : previo,
        tejido: r.tejido,
        salida: P.salida,
        aguja: r.final,
        cierre: [0.9, 0.95, 0.95, 0.95],
        cortar: primero ? { paso: 'nudo-inicial-3', corto: true, largo: false, largoCabo: o.cabo } : { paso: 'cortar', corto: true, largo: true, largoCabo: o.cabo },
        ritmoLazadas: 0.55,
      })
      desde = n.aguja
    }
    anterior = P.salida
  })
  cx.ritmo = 1
}

/** Epitendinosa: continua fina y superficial que alisa la unión, después de la sutura central. */
export function epitendinosa(): Animacion {
  const g = new Guion()
  const aguja = conica('3/8', 9, 0.3)
  const herida: Herida = { desde: -9, hasta: 9, apertura: 0.8, tejido: 'tendon', forma: 'transversal', vista: V(0.75, 1.1, 0.35).normalize() }
  const cx = contexto(g, aguja, herida)
  continuaCircular(cx, { aguja, angulos: [-64, -43, -22, 0, 22, 43, 64], d: 2, k: 0.85, textoSeparacion: 'Separación entre una pasada y la siguiente.', cabo: 1.2 })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('epitendinosa', herida, aguja)
}

/** Anastomosis vascular término-terminal: un punto de sostén y una continua por la cara anterior. */
export function anastomosisVascular(): Animacion {
  const g = new Guion()
  const aguja = conica('1/2', 8, 0.3)
  const herida: Herida = { desde: -9, hasta: 9, apertura: 1, tejido: 'vaso', forma: 'transversal', vista: V(0.7, 1.05, 0.55).normalize() }
  const b = herida.apertura / 2
  const cx = contexto(g, aguja, herida)
  const d = 1.4
  const z = b + d
  const ang = 74
  const S = arcoDe(aguja, enCilindro(herida, ang, z), enCilindro(herida, ang, -z), haciaElCentro(ang), 0.82)
  cx.ritmo = 0.75
  const r = pasarAguja(cx, S, {
    pasos: { cargar: 'cargar', entrar: 'punto-sosten', extraer: 'punto-sosten' },
    cola: { direccion: V(0.8, 0, 0.6), largoInicial: 36, largoFinal: 12 },
    preferencia: V(-0.75, -0.55, -0.2),
    criticos: { distancia: d },
    destino: enCilindro(herida, ang, -z - 4, 13),
    sinPinza: true,
    tiempos: RITMO_CORTO,
  })
  anudar(cx, {
    en: enCilindro(herida, ang, b + 0.4, 0.5),
    ladoCorto: 1,
    alturaCabos: enCilindro(herida, ang, 0, 0.7).y,
    lazadas: lazadas(3, false).map((l) => ({ ...l, paso: 'nudo-sosten' })),
    corto: { tipo: 'cabo', entrada: S.entrada },
    tejido: r.tejido,
    salida: S.salida,
    aguja: r.final,
    cierre: [0.45, 0.45, 0.45],
    cortar: { paso: 'cortar-sosten', corto: true, largo: true, largoCabo: 9 },
    ritmoLazadas: 0.55,
  })
  apartarHilo(cx)
  continuaCircular(cx, { aguja, angulos: [-76, -56, -37, -18, 1, 20, 39, 57], d, k: 0.82, textoSeparacion: 'Separación entre puntos, pareja y parecida a la distancia al borde.', cabo: 2 })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('anastomosis-vascular', herida, aguja)
}

// ─── Nudo de Aberdeen ───────────────────────────────────────────────────────

const N_MEZCLA = 90
/** Pasa de un recorrido a otro con los mismos extremos. */
function mezclarLineas(a: Vector3[], b: Vector3[], k: number): Vector3[] {
  if (k <= 0) return a
  if (k >= 1) return b
  const de = (l: Vector3[]) => {
    const p = new Float32Array(N_MEZCLA * 3)
    remuestrear(l, l.map(() => 0), N_MEZCLA, p, new Uint8Array(N_MEZCLA))
    return p
  }
  const [pa, pb] = [de(a), de(b)]
  return Array.from({ length: N_MEZCLA }, (_, i) => V(lerp(pa[i * 3], pb[i * 3], k), lerp(pa[i * 3 + 1], pb[i * 3 + 1], k), lerp(pa[i * 3 + 2], pb[i * 3 + 2], k)))
}

/**
 * Nudo de Aberdeen al final de una continua: por el asa de la última pasada se
 * saca otra asa, y así varias veces, como una cadeneta; al final pasa el cabo.
 */
export function nudoAberdeen(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const d = 5
  const z = BORDE + d
  const rapido = { cargar: 0.6, entrar: 0.9, atravesar: 1.1, soltar: 0.7, extraer: 0.9, tirar: 1.2 }
  const P1 = deBordeABorde(-5, d)
  const r1 = pasarAguja(cx, P1, { pasos: { cargar: 'preparar', entrar: 'preparar', extraer: 'preparar' }, cola: { direccion: V(-1, 0, 0.6), largoInicial: 60, largoFinal: 18 }, cierre: 0.9, tiempos: rapido })
  const P2 = deBordeABorde(0.5, d)
  const via = [V(-2, 4, 2), V(-2, 7, z + 4), V(-0.5, 2, z + 1.5)]
  const previo = cx.mundo.hilo.slice()
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'dejar-asa', entrar: 'dejar-asa', extraer: 'dejar-asa' },
    via, desde: r1.final, cierre: 0.8, marcas: true, criticos: { angulo: 90, distancia: d }, tiempos: RITMO_CORTO, destino: V(5, 13, -13),
  })

  // La cadeneta crece hacia arriba desde K. F es el lado de adelante y S, el costado.
  const K = V(0.5, 0.5, -2)
  const F = V(1, 0, 0)
  const S = V(0, 0, 1)
  const PASO = 0.62
  const ABIERTA = 7.5
  const JUSTA = PASO + 0.34
  const base = (i: number) => K.clone().addScaledVector(ARRIBA, i * PASO)
  const en = (i: number, arriba: number, frente: number, lado: number) => base(i).addScaledVector(ARRIBA, arriba).addScaledVector(F, frente).addScaledVector(S, lado)
  /** El asa i con altura h: sube por delante, dobla y baja; sus pies pasan por dentro del asa anterior. */
  const asa = (i: number, h: number): Vector3[] => {
    const w = lerp(0.17, 1.7, Math.max(0, (h - JUSTA) / (ABIERTA - JUSTA)))
    const mitad = (s: number) => [en(i, 0.02, 0.24, s * 0.17), en(i, h * 0.35, 0.3, s * lerp(0.17, w, 0.6)), en(i, h * 0.7, 0.26, s * w), en(i, h * 0.93, 0.2, s * w * 0.72)]
    return [...mitad(-1), en(i, h, 0.16, 0), ...mitad(1).reverse()]
  }
  const atras = (i: number, s: number) => en(i, -0.08, -0.26, s * 0.17)
  const alturas = [ABIERTA]
  const cabeza = (i: number) => en(i, alturas[i], 0.16, 0)
  const inicioAguja = r2.final.punto(0)
  const cierre0 = cx.mundo.cierre.map((c) => ({ ...c }))
  const corte0 = cx.mundo.corte
  const q = orientacion(V(0.5, -0.72, -0.48), V(0.8, 0.5, 0))

  /** Todo el hilo con las asas en `hs`; `cola` es lo que sigue después de la última. */
  const linea = (hs: number[], cola: (desde: Vector3) => Vector3[]): Vector3[] => {
    const primera = [P1.salida.clone(), ...hiloLibre(P1.salida, en(0, -0.1, 0.1, -0.3), V(0.6, 0.5, 0), V(0, 1, 0), 8).slice(1), ...asa(0, hs[0]), ...hiloLibre(en(0, -0.1, 0.1, 0.3), P2.entrada, V(0, -0.4, 1), null, 10)]
    const l = [...previo, ...primera, ...r2.tejido, ...hiloLibre(P2.salida, atras(1, -1), V(0, 0.7, 0.3), V(0, 0.4, 1), 10).slice(1)]
    for (let i = 1; i < hs.length; i++) {
      if (i > 1) l.push(atras(i, -1))
      l.push(...asa(i, hs[i]), atras(i, 1))
    }
    return [...l, ...cola(hs.length > 1 ? atras(hs.length - 1, 1) : atras(1, -1))]
  }
  const mano = V(6, 11, -12)
  const aLaMano = (p: Vector3) => (desde: Vector3) => hiloLibre(desde, p, V(-0.5, 0.2, -1), null, 12).slice(1)
  const cuadro = (hilo: Vector3[], a: AgujaUbicada | null, porta: Porta | null, cierre: number, extra: Partial<Escena> = {}): Escena => {
    const trozos: TrozoHilo[] = [{ p: hilo, r: hilo.map(() => 0) }, ...trozosSueltos(cx.mundo)]
    return { aguja: a?.t ?? null, porta, pinza: null, tijera: null, hilo: trozos, cierre: [...cierre0, { x: K.x, f: cierre }], empuje: [], corte: apagar(corte0, 1), marcas: [], ...extra }
  }
  const conMano = (p: Vector3) => trasladar(r2.final, p.clone().sub(inicioAguja))
  const antes = g.clips[g.clips.length - 1].f(1).hilo[0].p
  const lejos = portaLibre(V(-16, 24, 14), 0.3, q)

  // El asa de la última pasada se acomoda y el portaagujas entra por ella.
  const abierta0 = linea([ABIERTA], aLaMano(mano))
  g.clip(2.2, (u) => {
    const k = tramo(u, 0, 0.8)
    const p = mezclaPorta(lejos, portaLibre(en(1, 1.2, 0.8, 0), 0.4, q), tramo(u, 0.3, 1))
    return cuadro(mezclarLineas(antes, abierta0, k), conMano(lerpV(inicioAguja, mano, k)), p, 0.8, { corte: apagar(corte0, tramo(u, 0, 0.5)) })
  })

  const veces = 4
  let porta: Porta = portaLibre(en(1, 1.2, 0.8, 0), 0.4, q)
  for (let n = 1; n <= veces; n++) {
    const r = n <= 2 ? 1 : 0.7
    g.empezar(n === 1 ? 'primera-asa' : n === 2 ? 'segunda-asa' : 'repetir')
    const hs = alturas.slice()
    const p0 = porta
    // a) Toma el cabo largo por detrás y lo trae doblado a través del asa.
    const toma = portaLibre(en(n, 0.3, -0.3, 0), 0.4, q)
    const suelta0 = linea(hs, aLaMano(mano))
    const nace = linea([...hs, 0.3], aLaMano(mano))
    g.clip(1.5 * r, (u) => {
      const p = mezclaPorta(p0, toma, tramo(u, 0, 0.7))
      p.apertura = 0.45 * (1 - tramo(u, 0.75, 1))
      return cuadro(mezclarLineas(suelta0, nace, tramo(u, 0.3, 1)), conMano(mano), p, 0.8)
    })
    // b) El asa nueva crece mientras la anterior se va cerrando a su alrededor.
    g.clip(3 * r, (u) => {
      const h = lerp(0.3, ABIERTA, tramo(u, 0, 0.6))
      const ajusta = lerp(ABIERTA, JUSTA, tramo(u, 0.45, 1))
      const todas = [...hs.slice(0, -1), ajusta, h]
      const p = portaLibre(en(n, h - 0.2, 0.16, 0), 0, q)
      return cuadro(linea(todas, aLaMano(mano)), conMano(mano), p, lerp(0.8, 1, n === 1 ? tramo(u, 0.45, 1) : 1), {
        marcas: u > 0.5 ? [{ tipo: 'nota', en: en(n, h + 2.5, 0, 0), texto: `Asa ${n} de ${veces}` }] : [],
      })
    })
    alturas[n - 1] = JUSTA
    alturas.push(ABIERTA)
    // c) Suelta y se prepara para volver a entrar.
    const vuelve = portaLibre(en(n + 1, 1.2, 0.8, 0), 0.4, q)
    const deAhi = portaLibre(cabeza(n).addScaledVector(ARRIBA, -0.2), 0, q)
    const hs2 = alturas.slice()
    g.clip(1.2 * r, (u) => {
      const p = mezclaPorta(deAhi, vuelve, tramo(u, 0.3, 1))
      p.apertura = 0.45 * tramo(u, 0, 0.3)
      p.p.addScaledVector(F, Math.sin(tramo(u, 0.3, 1) * Math.PI) * 4)
      return cuadro(linea(hs2, aLaMano(mano)), conMano(mano), p, 1)
    })
    porta = vuelve
  }
  g.critico({ tipo: 'separacion', texto: 'Asas encadenadas antes de pasar el cabo.', medido: veces, objetivo: 4, tolerancia: 1, unidad: 'asas' }, g.t - 1)

  // d) Por la última asa pasa el cabo entero, con su aguja, y se ajusta.
  g.empezar('bloquear')
  const n = veces
  const centro = (h: number) => en(n + 1, Math.min(1.6, h * 0.25), 0, 0)
  const detras = V(-8, 7, 0.5)
  const delante = en(n, 5, 12, 0)
  const tiraFinal = V(9, 15, -3)
  const paso = (h: number, p: Vector3, dentro: boolean) => linea([...alturas.slice(0, n), h], (desde) => {
    if (!dentro) return hiloLibre(desde, p, V(-0.8, 0.2, -0.3), null, 14).slice(1)
    const c = centro(h)
    return [en(n, 0.4, -0.35, 0.1), c, ...hiloLibre(c, p, V(1, 0.5, 0), null, 12).slice(1)]
  })
  const quieta = porta
  g.clip(5, (u) => {
    const a = tramo(u, 0, 0.42)
    const b = tramo(u, 0.4, 0.7)
    const c = tramo(u, 0.68, 1)
    const p = b <= 0 ? lerpV(mano, detras, a).add(V(-2, 5, 0).multiplyScalar(Math.sin(a * Math.PI))) : c > 0 ? lerpV(delante, tiraFinal, c) : b < 0.5 ? lerpV(detras, centro(ABIERTA), b * 2) : lerpV(centro(ABIERTA), delante, b * 2 - 1)
    const h = ABIERTA
    const aguja = conMano(p)
    const sigue = portaLibre(aguja.punto(0.8), 0, q)
    return cuadro(paso(h, p, b >= 0.5), aguja, mezclaPorta(quieta, sigue, tramo(u, 0, 0.16)), 1)
  })
  g.clip(2.6, (u) => {
    const k = tramo(u, 0, 0.85)
    const aguja = conMano(lerpV(tiraFinal, tiraFinal.clone().add(V(1, 4, -1)), k))
    return cuadro(paso(lerp(ABIERTA, JUSTA, k), aguja.punto(0), true), aguja, portaLibre(aguja.punto(0.8), 0, q), 1)
  })

  g.empezar('cortar')
  const alFinal = tiraFinal.clone().add(V(1, 4, -1))
  const entero = paso(JUSTA, alFinal, true)
  const hastaNudo = largoPoli(linea([...alturas.slice(0, n), JUSTA], (desde) => [desde, en(n, 0.4, -0.35, 0.1), centro(JUSTA)]))
  const cortado = recortar(entero, hastaNudo + 5)
  const punta = cortado[cortado.length - 1]
  const xt = V(0.45, -0.4, -0.8).normalize()
  const qt = orientacion(xt, ARRIBA)
  const fuera: Porta = { p: punta.clone().addScaledVector(xt, -28), q: qt, apertura: 0.5 }
  const ahi: Porta = { p: punta.clone(), q: qt, apertura: 0.5 }
  g.clip(3, (u) => {
    const t = u < 0.75 ? mezclaPorta(fuera, ahi, tramo(u, 0, 0.45)) : mezclaPorta(ahi, fuera, tramo(u, 0.75, 1))
    t.apertura = 0.5 * (1 - tramo(u, 0.48, 0.6))
    const hecho = u > 0.6
    const aguja = conMano(alFinal)
    return cuadro(hecho ? cortado : entero, hecho ? null : aguja, hecho ? null : portaLibre(aguja.punto(0.8), 0, q), 1, { tijera: t, marcas: hecho ? [{ tipo: 'nota', en: K.clone().add(V(0, 8, 0)), texto: 'Cabo de 5 mm' }] : [] })
  })
  cx.mundo.corte = apagar(corte0, 1)
  mirar(cx, 'resultado', 4, null)
  const herida: Herida = { ...HERIDA_CORTA, vistas: Object.fromEntries(['primera-asa', 'segunda-asa', 'repetir', 'bloquear'].map((p) => [p, V(1, 0.55, 0.6).normalize()])) }
  return g.terminar('nudo-aberdeen', herida, AGUJA_PIEL)
}

// ─── Nudo intracorpóreo ─────────────────────────────────────────────────────

/** El nudo instrumental hecho dentro del abdomen: la pinza izquierda sostiene el cabo largo, porque no hay manos. */
export function nudoIntracorporeo(): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -11, hasta: 11, apertura: 1.6, tejido: 'intestino', relieve: 0.2, fondoHerida: -4 }
  const aguja = AGUJA_MEDIANA
  const cx = contexto(g, aguja, herida)
  const d = 5
  const P = deBordeABorde(0, d)
  const r = pasarAguja(cx, P, {
    pasos: { cargar: 'cargar', entrar: 'pasar-aguja', extraer: 'pasar-aguja' },
    cola: { direccion: V(-0.3, 0, 1), largoInicial: 44, largoFinal: 15 },
    marcas: true,
    criticos: { distancia: d },
    sinPinza: true,
    tiempos: RITMO_CORTO,
  })
  anudar(cx, {
    en: V(0, 0.45, BORDE + 2.2),
    ladoCorto: 1,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: P.entrada },
    tejido: r.tejido,
    salida: P.salida,
    aguja: r.final,
    cierre: [0.9, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
  })
  mirar(cx, 'resultado', 3)
  const a = g.terminar('nudo-intracorporeo', herida, aguja)
  // En las lazadas, la pinza de la mano izquierda lleva el cabo largo junto a la aguja.
  const lazos = a.pasos.filter((p) => p.id.startsWith('lazada'))
  const [t0, t1] = [lazos[0].inicio, lazos[lazos.length - 1].fin]
  const qi = orientacion(V(0.62, -0.66, 0.42), V(0.5, 0.75, 0.4))
  const clips = a.clips.map((c) => ({
    ...c,
    f: (u: number): Escena => {
      const e = c.f(u)
      const t = c.inicio + u * c.dur
      if (t < t0 - 1.2 || t > t1 + 1.6) return e
      const hilo = e.hilo[0].p
      const toma = portaLibre(hilo[hilo.length - 1], 0, qi)
      const llega = tramo(t, t0 - 1.2, t0)
      const sale = tramo(t, t1, t1 + 1.6)
      const k = llega * (1 - sale)
      const p = mezclaPorta(portaLibre(toma.p.clone().add(V(-20, 22, -14)), 0.6, qi), toma, k)
      return { ...e, pinza: p }
    },
  }))
  return { ...a, clips, laparoscopia: true }
}
