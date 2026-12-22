import type { Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { modeloAguja, pasada, V } from './geometria'
import {
  anudar,
  contexto,
  Guion,
  mirar,
  pasarAguja,
  type Animacion,
  type Contexto,
  type Herida,
  type Lazada,
  type Pasada,
  type ResultadoPasada,
} from './motor'

// Guiones de las animaciones del primer lote. Cada uno describe con medidas
// lo que hace la mano: dónde entra la aguja, a qué distancia del borde,
// cuántas lazadas y en qué sentido. Los textos de cada paso están en
// src/content/tecnicas.json, con el mismo id de paso.
//
// Medidas de ejemplo para piel: entrada a 5 mm del borde, perpendicular, con
// una aguja 3/8 de círculo de 13 mm (cortante reversa). Son valores docentes
// dentro de los rangos de las fuentes; no reemplazan el criterio clínico.

/** Aguja de ejemplo para piel: 3/8 de círculo, 13 mm, cortante reversa. */
export const AGUJA_PIEL: ParametrosAguja = {
  forma: '3/8',
  largoMm: 13,
  diametroMm: 0.45,
  punta: 'cortante_reversa',
  cuerpo: 'triangular',
  union: 'engarzada',
}

/** Aguja más grande para los colchoneros (mordidas lejanas): 3/8, 19 mm. */
export const AGUJA_COLCHONERO: ParametrosAguja = { ...AGUJA_PIEL, largoMm: 19, diametroMm: 0.55 }

const APERTURA = 1.6
const BORDE = APERTURA / 2
const ABAJO = V(0, -1, 0)

/** Pasada de borde a borde en x, de derecha (+z) a izquierda (−z) si sentido = 1, a `d` mm del borde. */
function deBordeABorde(x: number, d: number, profundidad = d + BORDE, sentido: 1 | -1 = 1): Pasada {
  const z = (BORDE + d) * sentido
  return pasada(V(x, 0, z), V(x, 0, -z), ABAJO, profundidad)
}

/** Lazadas de un nudo: la primera puede ser doble; las demás alternan el sentido. */
function lazadas(n: number, primeraDoble: boolean, prefijo = 'lazada'): Lazada[] {
  return Array.from({ length: n }, (_, i) => ({
    vueltas: (i === 0 && primeraDoble ? 2 : 1) as 1 | 2,
    sentido: (i % 2 === 0 ? 1 : -1) as 1 | -1,
    paso: `${prefijo}-${i + 1}`,
  }))
}

const PASOS_PASADA = { cargar: 'cargar', entrar: 'entrar', atravesar: 'atravesar', extraer: 'extraer', tirar: 'tirar' }
const RAPIDO = { cargar: 0.6, entrar: 0.9, atravesar: 1.1, soltar: 0.7, extraer: 0.9, tirar: 1.2 }

/** Primer punto de una técnica, con el cabo corto sobre la piel a la derecha. */
function primeraPasada(cx: Contexto, x: number, d: number, pasos: Partial<typeof PASOS_PASADA> & { entrar: string; extraer: string }, rapido = false) {
  const P = deBordeABorde(x, d)
  const r = pasarAguja(cx, P, {
    pasos,
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 45, largoFinal: 18 },
    marcas: !rapido,
    criticos: rapido ? undefined : { angulo: 90, distancia: d },
    tiempos: rapido ? RAPIDO : undefined,
  })
  return { P, r }
}

/** Nudo sobre un punto simple ya pasado (cabo corto a la derecha). */
function nudoSobrePunto(cx: Contexto, P: Pasada, r: ResultadoPasada, lz: Lazada[], ritmoLazadas = 1) {
  return anudar(cx, {
    en: V(P.entrada.x, 0.7, BORDE + 2.6),
    ladoCorto: 1,
    lazadas: lz,
    corto: { tipo: 'cabo', entrada: P.entrada },
    tejido: r.tejido,
    salida: P.salida,
    aguja: r.final,
    cierre: lz.map((_, i) => (i === 0 ? 0.85 : 1)),
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas,
  })
}

const HERIDA_CORTA: Herida = { desde: -11, hasta: 11, apertura: APERTURA }
const HERIDA_LARGA: Herida = { desde: -17, hasta: 17, apertura: APERTURA }

// ─── 1 y 2. Nudos instrumentales ────────────────────────────────────────────

function nudoInstrumental(id: string, primeraDoble: boolean): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const { P, r } = primeraPasada(cx, 0, 5, { cargar: 'preparar', entrar: 'preparar', extraer: 'preparar' }, true)
  nudoSobrePunto(cx, P, r, lazadas(3, primeraDoble))
  mirar(cx, 'resultado', 3)
  return g.terminar(id, HERIDA_CORTA, AGUJA_PIEL)
}

// ─── 3. Punto simple ────────────────────────────────────────────────────────

function puntoSimple(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const { P, r } = primeraPasada(cx, 0, 5, PASOS_PASADA)
  nudoSobrePunto(cx, P, r, lazadas(3, true), 0.8)
  mirar(cx, 'resultado', 3)
  return g.terminar('punto-simple', HERIDA_CORTA, AGUJA_PIEL)
}

// ─── 4 y 7. Continuas (simple y bloqueada) ──────────────────────────────────

function continua(id: string, bloqueada: boolean): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_LARGA)
  const d = 4
  const sep = 6
  const xs = [-12, -6, 0, 6, 12]
  const z = BORDE + d

  // Punto inicial y nudo de anclaje: se corta solo el cabo corto.
  const P0 = deBordeABorde(xs[0], d)
  const r0 = pasarAguja(cx, P0, {
    pasos: { cargar: 'anclaje', entrar: 'anclaje', extraer: 'anclaje' },
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 40, largoFinal: 18 },
    marcas: true,
    criticos: { angulo: 90, distancia: d },
    tiempos: { cargar: 1.4, entrar: 1.8, atravesar: 2, soltar: 1.2, extraer: 1.6, tirar: 1.6 },
  })
  const nudo = anudar(cx, {
    en: V(xs[0], 0.7, BORDE + 2.2),
    ladoCorto: 1,
    lazadas: lazadas(3, true, 'nudo-inicial'),
    corto: { tipo: 'cabo', entrada: P0.entrada },
    tejido: r0.tejido,
    salida: P0.salida,
    aguja: r0.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'nudo-inicial-3', corto: true, largo: false, largoCabo: 6 },
    ritmoLazadas: 0.6,
  })

  let desde = nudo.aguja
  let salidaAnterior = P0.salida
  cx.ritmo = 0.75
  for (let i = 1; i < xs.length; i++) {
    const ultimo = i === xs.length - 1
    const P = deBordeABorde(xs[i], d)
    let via: Vector3[]
    if (ultimo) {
      // En la última pasada no se tira del todo: queda un asa del lado de la entrada.
      via = [V(xs[i] - 2, 4, 2), V(xs[i] - 2.5, 7, z + 5), V(xs[i] - 1, 2, z + 1.5)]
    } else if (bloqueada && i > 1) {
      // Traba: el hilo pasa por debajo del tramo anterior, corre junto al borde izquierdo y cruza recto.
      via = [V(xs[i - 1] + 0.6, 0.12, -z + 0.9), V(xs[i - 1] + 1.4, 0.3, -z - 0.9), V(xs[i] - 0.4, 0.35, -z - 0.6), V(xs[i], 0.85, -z + 0.6), V(xs[i], 0.7, 0)]
    } else if (bloqueada) {
      via = [V(xs[i] - 1, 0.35, -z - 0.6), V(xs[i], 0.85, -z + 0.6), V(xs[i], 0.7, 0)]
    } else {
      // Continua simple: el hilo cruza la herida en diagonal por encima.
      via = [V((xs[i - 1] + xs[i]) / 2, 0.6, 0)]
    }
    const previo = cx.mundo.hilo.slice()
    const paso = ultimo ? 'ultima-pasada' : `pasada-${i + 1}`
    const r = pasarAguja(cx, P, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      via,
      desde,
      cierre: ultimo ? 0.6 : 0.95,
      marcas: i === 1,
      criticos: i === 1 ? { angulo: 90, distancia: d } : undefined,
    })
    if (i === 1) {
      g.critico({ tipo: 'separacion', texto: 'Separación entre una pasada y la siguiente.', medido: xs[1] - xs[0], objetivo: sep, tolerancia: 0.5, unidad: 'mm' }, g.t - 4)
    }
    desde = r.final
    if (ultimo) {
      anudar(cx, {
        en: V(xs[i] - 1, 0.7, BORDE + 2.2),
        ladoCorto: 1,
        lazadas: lazadas(3, true, 'nudo-final'),
        corto: { tipo: 'asa', desde: salidaAnterior, entrada: P.entrada },
        previo,
        tejido: r.tejido,
        salida: P.salida,
        aguja: r.final,
        cierre: [0.9, 1, 1],
        cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
        ritmoLazadas: 0.6,
      })
    }
    salidaAnterior = P.salida
  }
  mirar(cx, 'resultado', 3)
  return g.terminar(id, HERIDA_LARGA, AGUJA_PIEL)
}

// ─── 5. Colchonero vertical ─────────────────────────────────────────────────

function colchoneroVertical(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_COLCHONERO, HERIDA_CORTA)
  // Lejos-lejos: 6 mm del borde y profundo. Cerca-cerca: 2 mm y superficial; su arco es casi
  // el de la propia aguja (más cerrado, la aguja tendría que girar de más para salir).
  const lejos = pasada(V(0, 0, BORDE + 6), V(0, 0, -(BORDE + 6)), ABAJO, 6.8)
  const r1 = pasarAguja(cx, lejos, {
    pasos: { cargar: 'cargar', entrar: 'lejos-lejos', extraer: 'extraer-lejos' },
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 40, largoFinal: 18 },
    marcas: true,
    criticos: { angulo: 90, distancia: 6 },
    destino: V(-6, 12, -16),
  })
  const Rc = modeloAguja(AGUJA_COLCHONERO).radio * 0.85
  const dc = BORDE + 2
  const cerca = pasada(V(0.6, 0, -dc), V(0.6, 0, dc), ABAJO, Rc - Math.sqrt(Rc * Rc - dc * dc))
  const via = [V(0.3, 0.35, -(BORDE + 4))]
  const r2 = pasarAguja(cx, cerca, {
    pasos: { cargar: 'invertir', entrar: 'cerca-cerca', extraer: 'extraer-cerca' },
    via,
    desde: r1.final,
    marcas: true,
    criticos: { distancia: 2 },
    cierre: 0.5,
  })
  anudar(cx, {
    en: V(0.3, 0.8, BORDE + 3.6),
    ladoCorto: 1,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: lejos.entrada },
    tejido: [...r1.tejido, ...via, ...r2.tejido],
    salida: cerca.salida,
    aguja: r2.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3)
  return g.terminar('colchonero-vertical', HERIDA_CORTA, AGUJA_COLCHONERO)
}

// ─── 6. Colchonero horizontal ───────────────────────────────────────────────

function colchoneroHorizontal(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const ida = deBordeABorde(-3, 5)
  const r1 = pasarAguja(cx, ida, {
    pasos: { cargar: 'cargar', entrar: 'primera-pasada', extraer: 'primera-pasada' },
    cola: { direccion: V(-1, 0, 0.5), largoInicial: 40, largoFinal: 16 },
    marcas: true,
    criticos: { angulo: 90, distancia: 5 },
    destino: V(2, 12, -14),
  })
  // Vuelta: 6 mm más allá sobre el mismo borde, paralela a la primera.
  const vuelta = deBordeABorde(3, 5, undefined, -1)
  const via = [V(0, 0.3, -(BORDE + 5.3))]
  const r2 = pasarAguja(cx, vuelta, {
    pasos: { cargar: 'invertir', entrar: 'segunda-pasada', extraer: 'segunda-pasada' },
    via,
    desde: r1.final,
    marcas: true,
    criticos: { angulo: 90, distancia: 5 },
    cierre: 0.6,
    destino: V(8, 12, 16),
  })
  g.critico({ tipo: 'separacion', texto: 'Las dos pasadas son paralelas y están separadas 6 mm a lo largo del borde.', medido: vuelta.entrada.x - ida.entrada.x, objetivo: 6, tolerancia: 0.5, unidad: 'mm' }, g.t - 6)
  anudar(cx, {
    en: V(0, 0.7, BORDE + 5),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: ida.entrada },
    tejido: [...r1.tejido, ...via, ...r2.tejido],
    salida: vuelta.salida,
    aguja: r2.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3)
  return g.terminar('colchonero-horizontal', HERIDA_CORTA, AGUJA_PIEL)
}

// ─── 8. Intradérmica ────────────────────────────────────────────────────────

function intradermica(): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -13, hasta: 13, apertura: APERTURA }
  const cx = contexto(g, AGUJA_PIEL, herida, V(0.3, -1, 0.15))
  const prof = 1.5
  const largoMordida = 6
  const retroceso = 1.5
  // Cada mordida sigue la curva de la aguja: la flecha del arco sale de su radio y del largo de la mordida.
  const R = modeloAguja(AGUJA_PIEL).radio
  const flecha = (cuerda: number) => R - Math.sqrt(R * R - (cuerda * cuerda) / 4)

  // Entra por la piel fuera del extremo de la herida y sale en la dermis del vértice.
  const e0 = V(herida.desde - 6, 0, 0)
  const s0 = V(herida.desde, -prof, 0)
  const inicio = pasada(e0, s0, ABAJO, flecha(e0.distanceTo(s0)))
  let r = pasarAguja(cx, inicio, {
    pasos: { cargar: 'cargar', entrar: 'entrada-vertice', extraer: 'entrada-vertice' },
    cola: { direccion: V(-1, 0, 0.3), largoInicial: 30, largoFinal: 18 },
    destino: V(herida.desde - 2, 10, 8),
    tiempos: { atravesar: 2.4, tirar: 1.6 },
  })

  let x = herida.desde + 0.5
  let lado: 1 | -1 = 1
  let n = 0
  cx.ritmo = 0.8
  while (x + largoMordida <= herida.hasta - 0.5) {
    const z = lado * BORDE
    const P = pasada(V(x, -prof, z), V(x + largoMordida, -prof, z), V(0, 0, lado), flecha(largoMordida))
    const paso = n === 0 ? 'primera-mordida' : 'mordidas'
    r = pasarAguja(cx, P, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      desde: r.final,
      marcas: n === 0,
      criticos: n === 0 ? { profundidad: prof } : undefined,
      cierre: 0.55,
      destino: V(x + largoMordida, 9, -lado * 8),
      tiempos: { cargar: 1.6, entrar: 1.8, atravesar: 2.2, soltar: 1.2, extraer: 1.6, tirar: 1.4 },
    })
    if (n === 1) {
      g.critico({ tipo: 'separacion', texto: 'Cada mordida empieza 1,5 mm por detrás de la salida del lado opuesto.', medido: retroceso, objetivo: 1.5, tolerancia: 0.5, unidad: 'mm' }, g.t - 6)
    }
    x = x + largoMordida - retroceso
    lado = -lado as 1 | -1
    n++
  }

  // Sale por la piel fuera del otro extremo.
  const e1 = V(herida.hasta, -prof, 0)
  const s1 = V(herida.hasta + 6, 0, 0)
  const fin = pasada(e1, s1, ABAJO, flecha(e1.distanceTo(s1)))
  pasarAguja(cx, fin, {
    pasos: { cargar: 'salida-vertice', entrar: 'salida-vertice', extraer: 'salida-vertice' },
    desde: r.final,
    destino: V(herida.hasta + 14, 8, 4),
  })

  // Ajustar: se tira de los dos extremos y los bordes se juntan en toda la herida.
  const e = g.clips[g.clips.length - 1].f(1)
  const xs = [-10, -5, 0, 5, 10]
  g.empezar('ajustar')
  g.clip(2.5, (u) => ({ ...e, porta: null, cierre: [...e.cierre, ...xs.map((xx) => ({ x: xx, f: u }))] }))
  const cerrado = { ...e, porta: null, cierre: [...e.cierre, ...xs.map((xx) => ({ x: xx, f: 1 }))] }
  g.empezar('resultado')
  g.clip(3, () => cerrado)
  return g.terminar('intradermica', herida, AGUJA_PIEL)
}

/** Las animaciones del primer lote, por id de técnica. */
export const GUIONES: Record<string, () => Animacion> = {
  'nudo-instrumental': () => nudoInstrumental('nudo-instrumental', false),
  'nudo-cirujano': () => nudoInstrumental('nudo-cirujano', true),
  'punto-simple': puntoSimple,
  'continua-simple': () => continua('continua-simple', false),
  'colchonero-vertical': colchoneroVertical,
  'colchonero-horizontal': colchoneroHorizontal,
  'continua-bloqueada': () => continua('continua-bloqueada', true),
  intradermica,
}

const cache = new Map<string, Animacion>()

/** La animación de una técnica (se arma una sola vez). */
export function animacion(id: string): Animacion {
  let a = cache.get(id)
  if (!a) {
    const f = GUIONES[id]
    if (!f) throw new Error(`Sin animación: ${id}`)
    a = f()
    cache.set(id, a)
  }
  return a
}
