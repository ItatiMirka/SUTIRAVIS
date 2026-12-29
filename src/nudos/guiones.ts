import { dosManos, enContinuidad, enEspejo, unaMano } from './manual'
import type { Vector3 } from 'three'
import { largo, modeloAguja, pasada, recortar, V } from './geometria'
import { continuaAponeurosis, connell, cushing, halsted, kessler } from './guionesProfundos'
import {
  anastomosisVascular, colchoneroCapitones, epitendinosa, fijacionDrenaje, gambee, interdentalOcho, lembertContinua, nudoAberdeen, nudoIntracorporeo, puntoCruzado, puntoHepatico, smeadJones,
} from './guionesCuartoLote'
import {
  ABAJO, AGUJA_COLCHONERO, AGUJA_CORTA, AGUJA_INTESTINO, AGUJA_MEDIANA, AGUJA_PIEL, APERTURA, arcoDe, BORDE, deBordeABorde,
  HERIDA_CORTA, HERIDA_LARGA, lazadas, porEncima, RITMO_CORTO,
} from './comunes'
import {
  contexto,
  Guion,
  mirar,
  pasarAguja,
  apartarHilo,
  rodear,
  type Animacion,
  type Contexto,
  type Diente,
  type Herida,
  type Pasada,
  type ResultadoPasada,
} from './motor'
import { anudar, type Lazada } from './anudar'

// Guiones de las animaciones del primer lote. Cada uno describe con medidas
// lo que hace la mano: dónde entra la aguja, a qué distancia del borde,
// cuántas lazadas y en qué sentido. Los textos de cada paso están en
// src/content/tecnicas.json, con el mismo id de paso.
//
// Medidas de ejemplo para piel: entrada a 5 mm del borde, perpendicular, con
// una aguja 3/8 de círculo de 13 mm (cortante reversa). Son valores docentes
// dentro de los rangos de las fuentes; no reemplazan el criterio clínico.

const PASOS_PASADA = { cargar: 'cargar', entrar: 'entrar', atravesar: 'atravesar', extraer: 'extraer', tirar: 'tirar' }
const RAPIDO = { cargar: 0.6, entrar: 0.9, atravesar: 1.1, soltar: 0.7, extraer: 0.9, tirar: 1.2 }

/** Primer punto de una técnica, con el cabo corto sobre la piel a la derecha. */
function primeraPasada(cx: Contexto, x: number, d: number, pasos: Partial<typeof PASOS_PASADA> & { entrar: string; extraer: string }, rapido = false) {
  const P = deBordeABorde(x, d)
  const r = pasarAguja(cx, P, {
    pasos,
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 45, largoFinal: 14 },
    marcas: !rapido,
    criticos: rapido ? undefined : { angulo: 90, distancia: d },
    tiempos: rapido ? RAPIDO : undefined,
  })
  return { P, r }
}

/** Nudo sobre un punto simple ya pasado (cabo corto a la derecha). */
function nudoSobrePunto(cx: Contexto, P: Pasada, r: ResultadoPasada, lz: Lazada[], ritmoLazadas = 1) {
  return anudar(cx, {
    en: V(P.entrada.x, 0.45, BORDE + 2.6),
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

// ─── 1 y 2. Nudos instrumentales ────────────────────────────────────────────

function nudoInstrumental(id: string, primeraDoble: boolean, cuantas = 3): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const { P, r } = primeraPasada(cx, 0, 5, { cargar: 'preparar', entrar: 'preparar', extraer: 'preparar' }, true)
  nudoSobrePunto(cx, P, r, lazadas(cuantas, primeraDoble), cuantas > 3 ? 0.75 : 1)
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
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 40, largoFinal: 14 },
    marcas: true,
    criticos: { angulo: 90, distancia: d },
    tiempos: { cargar: 1.4, entrar: 1.8, atravesar: 2, soltar: 1.2, extraer: 1.6, tirar: 1.6 },
  })
  const nudo = anudar(cx, {
    en: V(xs[0], 0.45, BORDE + 2.2),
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
      via = porEncima(V(xs[i - 1], 0, -z), V(xs[i], 0, z))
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
        en: V(xs[i] - 1, 0.45, BORDE + 2.2),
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
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 40, largoFinal: 14 },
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
    en: V(0.3, 0.45, BORDE + 3.6),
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
    en: V(0, 0.45, BORDE + 5),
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
    cola: { direccion: V(-1, 0, 0.3), largoInicial: 26, largoFinal: 7 },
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
  const antes = g.clips[g.clips.length - 1].f(1)
  const e = { ...antes, porta: null }
  const xs = [-10, -5, 0, 5, 10]
  g.empezar('ajustar')
  g.clip(2.5, (u) => ({ ...e, porta: null, cierre: [...e.cierre, ...xs.map((xx) => ({ x: xx, f: u }))] }))
  // Para el resultado se corta el hilo al ras de lo que sobra.
  const hilo = e.hilo[0]
  const recto = recortar(hilo.p, largo(hilo.p) - e.aguja!.p.distanceTo(s1) + 7)
  const listo = { ...g.clips[g.clips.length - 1].f(1), aguja: null, hilo: [{ p: recto, r: recto.map(() => 0) }] }
  g.empezar('resultado')
  g.clip(0.5, () => listo)
  mirar(cx, 'resultado', 3, 'tenue')
  return g.terminar('intradermica', herida, AGUJA_PIEL)
}

// ─── Segundo lote ───────────────────────────────────────────────────────────

// ─── 9. Nudo de abuela ──────────────────────────────────────────────────────

function nudoAbuela(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const { P, r } = primeraPasada(cx, 0, 5, { cargar: 'preparar', entrar: 'preparar', extraer: 'preparar' }, true)
  anudar(cx, {
    en: V(0, 0.45, BORDE + 2.6),
    ladoCorto: 1,
    lazadas: [
      { vueltas: 1, sentido: 1, paso: 'lazada-1' },
      { vueltas: 1, sentido: 1, paso: 'lazada-2', repite: true },
    ],
    corto: { tipo: 'cabo', entrada: P.entrada },
    tejido: r.tejido,
    salida: P.salida,
    aguja: r.final,
    cierre: [0.85, 1],
    correr: { paso: 'se-corre', cierre: 0 },
  })
  mirar(cx, 'resultado', 3.5, null)
  return g.terminar('nudo-abuela', HERIDA_CORTA, AGUJA_PIEL)
}

// ─── 10. Nudo corredizo asegurado ───────────────────────────────────────────

function nudoCorredizo(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const { P, r } = primeraPasada(cx, 0, 5, { cargar: 'preparar', entrar: 'preparar', extraer: 'preparar' }, true)
  anudar(cx, {
    en: V(0, 0.45, BORDE + 2.6),
    ladoCorto: 1,
    lazadas: [
      { vueltas: 1, sentido: 1, paso: 'lazada-1' },
      { vueltas: 1, sentido: 1, paso: 'lazada-2', repite: true },
      { vueltas: 1, sentido: -1, paso: 'lazada-3' },
      { vueltas: 1, sentido: 1, paso: 'lazada-4' },
    ],
    corto: { tipo: 'cabo', entrada: P.entrada },
    tejido: r.tejido,
    salida: P.salida,
    aguja: r.final,
    cierre: [0, 0, 1, 1],
    bajar: { paso: 'bajar', altura: 4.5, cierre: 0.95 },
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.85,
  })
  mirar(cx, 'resultado', 3)
  return g.terminar('nudo-corredizo', HERIDA_CORTA, AGUJA_PIEL)
}

// ─── 11. Punto dérmico invertido ────────────────────────────────────────────

function dermicoInvertido(): Animacion {
  const g = new Guion()
  const apertura = 5
  const b = apertura / 2
  const herida: Herida = { desde: -11, hasta: 11, apertura, fondoHerida: -8, relieve: 0.8, vista: V(1, 0.75, 0.45).normalize(), vistas: { 'lazada-1': V(1, 1.35, 0.55).normalize(), 'lazada-2': V(1, 1.35, 0.55).normalize(), 'lazada-3': V(1, 1.35, 0.55).normalize() } }
  const cx = contexto(g, AGUJA_INTESTINO, herida)
  const hondo = -3.6
  const alto = -0.9
  // Primer borde: de la profundidad hacia la unión dermoepidérmica.
  const sube = arcoDe(AGUJA_INTESTINO, V(0, hondo, b), V(0, alto, b), V(0, 0, 1))
  const r1 = pasarAguja(cx, sube, {
    pasos: { cargar: 'cargar', entrar: 'primer-borde', extraer: 'primer-borde' },
    cola: { direccion: V(-1, 0, 0), largoInicial: 26, largoFinal: 14 },
    destino: V(3, 9, -6),
    sinPinza: true,
  })
  // Segundo borde: entra enfrente, superficial, y sale en la profundidad.
  const baja = arcoDe(AGUJA_INTESTINO, V(0, alto, -b), V(0, hondo, -b), V(0, 0, -1))
  const r2 = pasarAguja(cx, baja, {
    pasos: { cargar: 'segundo-borde', entrar: 'segundo-borde', extraer: 'segundo-borde' },
    desde: r1.final,
    destino: V(7, 9, 4),
    sinPinza: true,
  })
  g.critico({ tipo: 'profundidad', texto: 'Los dos bordes se toman a la misma altura: la mordida alta queda bajo la unión dermoepidérmica.', medido: -baja.entrada.y, objetivo: -sube.salida.y, tolerancia: 0.3, unidad: 'mm' }, g.t - 5)
  anudar(cx, {
    en: V(0, hondo - 0.4, 0),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    alturaCabos: 2.4,
    lazadas: lazadas(3, false),
    corto: { tipo: 'cabo', entrada: sube.entrada },
    tejido: [...r1.tejido, ...r2.tejido],
    salida: baja.salida,
    aguja: r2.final,
    cierre: [0.6, 0.9, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 3 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3, 0)
  return g.terminar('dermico-invertido', herida, AGUJA_INTESTINO)
}

// ─── 12. Colchonero horizontal semienterrado ────────────────────────────────

/** Con la herida recta es el colchonero semienterrado; quebrada en V, el punto de esquina en la punta de un colgajo. */
function semienterrado(id: string, forma: Herida['forma'] = 'lineal'): Animacion {
  const g = new Guion()
  const herida: Herida = { ...HERIDA_CORTA, forma, vista: V(0.8, 1.05, 0.85).normalize() }
  const cx = contexto(g, AGUJA_CORTA, herida)
  const prof = 1.9
  const d = 4.6
  const x = 2.4
  const P1 = arcoDe(AGUJA_CORTA, V(-x, 0, BORDE + d), V(-x, -prof, BORDE), ABAJO, 0.82)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'entrada-piel', extraer: 'entrada-piel' },
    cola: { direccion: V(-1, 0, 0.5), largoInicial: 36, largoFinal: 13 },
    marcas: true,
    criticos: { distancia: d },
    destino: V(-5, 9, 5),
  })
  // Del otro lado solo se toma la dermis: la aguja no sale a la piel.
  const P2 = arcoDe(AGUJA_CORTA, V(-x, -prof, -BORDE), V(x, -prof, -BORDE), V(0, 0, -1), 0.82)
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'mordida-dermica', entrar: 'mordida-dermica', extraer: 'mordida-dermica' },
    desde: r1.final,
    criticos: { profundidad: prof },
    destino: V(5, 9, -6),
    sinPinza: true,
  })
  const P3 = arcoDe(AGUJA_CORTA, V(x, -prof, BORDE), V(x, 0, BORDE + d), ABAJO, 0.82)
  const r3 = pasarAguja(cx, P3, {
    pasos: { cargar: 'salida-piel', entrar: 'salida-piel', extraer: 'salida-piel' },
    desde: r2.final,
    cierre: 0.5,
    destino: V(7, 11, 15),
  })
  g.critico({ tipo: 'separacion', texto: 'La salida queda a la misma distancia del borde que la entrada, unos milímetros más allá.', medido: P3.salida.x - P1.entrada.x, objetivo: 5, tolerancia: 0.5, unidad: 'mm' }, g.t - 1)
  anudar(cx, {
    en: V(0, 0.45, BORDE + d),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...r2.tejido, ...r3.tejido],
    salida: P3.salida,
    aguja: r3.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3, 'tenue')
  return g.terminar(id, herida, AGUJA_CORTA)
}

// ─── 13. Colchonero horizontal continuo ─────────────────────────────────────

function colchoneroContinuo(): Animacion {
  const g = new Guion()
  const herida: Herida = { ...HERIDA_LARGA, relieve: 1 }
  const cx = contexto(g, AGUJA_PIEL, herida)
  const d = 4
  const z = BORDE + d
  const xs = [-12, -7, -2, 3, 8]
  const P0 = deBordeABorde(xs[0], d)
  const r0 = pasarAguja(cx, P0, {
    pasos: { cargar: 'anclaje', entrar: 'anclaje', extraer: 'anclaje' },
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 40, largoFinal: 14 },
    marcas: true,
    criticos: { angulo: 90, distancia: d },
    tiempos: RITMO_CORTO,
  })
  const nudo = anudar(cx, {
    en: V(xs[0], 0.45, BORDE + 2.2),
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
  let salidaAnterior = V(xs[0], 0, BORDE + 2.2)
  cx.ritmo = 0.75
  for (let i = 1; i < xs.length; i++) {
    const ultimo = i === xs.length - 1
    // Cada pasada vuelve por donde llegó la anterior: el hilo de afuera corre paralelo a la herida.
    const sentido = (i % 2 === 1 ? 1 : -1) as 1 | -1
    const P = deBordeABorde(xs[i], d, undefined, sentido)
    const via = ultimo
      ? [V(xs[i] - 4, 4, sentido * (z + 1)), V(xs[i] - 2.5, 7, sentido * (z + 4)), V(xs[i] - 0.6, 2, sentido * (z + 0.8))]
      : porEncima(salidaAnterior, P.entrada)
    const previo = cx.mundo.hilo.slice()
    const paso = ultimo ? 'ultima-pasada' : `pasada-${i + 1}`
    const r = pasarAguja(cx, P, {
      pasos: { cargar: paso, entrar: paso, extraer: paso },
      via,
      desde,
      cierre: ultimo ? 0.6 : 0.95,
      marcas: i <= 2,
      criticos: i === 2 ? { angulo: 90, distancia: d } : undefined,
      tiempos: RITMO_CORTO,
    })
    if (i === 2) g.critico({ tipo: 'separacion', texto: 'Tramo de hilo por fuera, paralelo a la herida, entre una pasada y la siguiente.', medido: xs[2] - xs[1], objetivo: 5, tolerancia: 0.5, unidad: 'mm' }, g.t - 4)
    desde = r.final
    if (ultimo) {
      anudar(cx, {
        en: V(xs[i] - 0.5, 0.45, sentido * (BORDE + 2.2)),
        ladoCorto: sentido,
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
  mirar(cx, 'resultado', 3, 'tenue')
  return g.terminar('colchonero-continuo', herida, AGUJA_PIEL)
}

// ─── 14. Lejos-cerca-cerca-lejos ────────────────────────────────────────────

function lejosCerca(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_MEDIANA, HERIDA_CORTA)
  const lejos = 6.5
  const cerca = 3
  const x = 1.4
  const P1 = arcoDe(AGUJA_MEDIANA, V(-x, 0, BORDE + lejos), V(-x, 0, -(BORDE + cerca)), ABAJO)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'lejos-cerca', extraer: 'lejos-cerca' },
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 40, largoFinal: 12 },
    marcas: true,
    criticos: { distancia: lejos },
    destino: V(1, 12, -10),
  })
  const P2 = arcoDe(AGUJA_MEDIANA, V(x, 0, BORDE + cerca), V(x, 0, -(BORDE + lejos)), ABAJO)
  const via = porEncima(P1.salida, P2.entrada)
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'volver', entrar: 'cerca-lejos', extraer: 'cerca-lejos' },
    via,
    desde: r1.final,
    marcas: true,
    criticos: { distancia: cerca },
    cierre: 0.7,
  })
  anudar(cx, {
    en: V(0, 0.45, BORDE + 3.4),
    ladoCorto: 1,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...via, ...r2.tejido],
    salida: P2.salida,
    aguja: r2.final,
    cierre: [0.9, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3, 'tenue')
  return g.terminar('lejos-cerca-cerca-lejos', HERIDA_CORTA, AGUJA_MEDIANA)
}

// ─── 15. Punto en ocho sobre el alvéolo ─────────────────────────────────────

const diente = (x: number, z: number, ancho: number, fondo: number, alto = 7): Diente => ({ x, z, ancho, fondo, alto })

function ochoAlveolo(): Animacion {
  const g = new Guion()
  const herida: Herida = {
    desde: -4.4, hasta: 4.4, apertura: 7, tejido: 'encia', forma: 'ovalada', fondoHerida: -8, coagulo: -2, relieve: 0.1,
    dientes: [diente(-9.6, 0, 8, 9), diente(9.9, 0, 8.4, 9)],
    vista: V(0.28, 1.25, 1).normalize(),
  }
  const cx = contexto(g, AGUJA_CORTA, herida, V(1, 0, 0))
  const x = 2.4
  const b = (herida.apertura / 2) * Math.sqrt(1 - (x / 4.4) ** 2)
  const d = 3
  const prof = 1.7
  const mitad = (xx: number, lado: 1 | -1, haciaAdentro: boolean) => {
    const piel = V(xx, 0, lado * (b + d))
    const pared = V(xx, -prof, lado * b)
    return arcoDe(AGUJA_CORTA, haciaAdentro ? piel : pared, haciaAdentro ? pared : piel, ABAJO, 0.82)
  }
  const V1 = mitad(-x, 1, true)
  const L1 = mitad(-x, -1, false)
  const V2 = mitad(x, 1, true)
  const L2 = mitad(x, -1, false)
  const base = { tiempos: RITMO_CORTO, sinPinza: true }
  const r1 = pasarAguja(cx, V1, { ...base, pasos: { cargar: 'cargar', entrar: 'vestibular-1', extraer: 'vestibular-1' }, cola: { direccion: V(-0.2, 0, 1), largoInicial: 34, largoFinal: 12 }, marcas: true, criticos: { distancia: d }, destino: V(-2, 11, 0) })
  const r2 = pasarAguja(cx, L1, { ...base, pasos: { cargar: 'lingual-1', entrar: 'lingual-1', extraer: 'lingual-1' }, desde: r1.final, destino: V(1, 12, -8) })
  const cruza = porEncima(L1.salida, V2.entrada)
  const r3 = pasarAguja(cx, V2, { ...base, pasos: { cargar: 'cruzar', entrar: 'cruzar', extraer: 'cruzar' }, via: cruza, desde: r2.final, marcas: true, destino: V(4, 11, 0) })
  const r4 = pasarAguja(cx, L2, { ...base, pasos: { cargar: 'lingual-2', entrar: 'lingual-2', extraer: 'lingual-2' }, desde: r3.final, destino: V(4, 13, -12) })
  anudar(cx, {
    en: V(-3.5, 0.45, b + 1.9),
    ejeLados: V(1, 0, 0),
    ladoCorto: -1,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: V1.entrada },
    tejido: [...r1.tejido, ...r2.tejido, ...cruza, ...r3.tejido, ...r4.tejido],
    salida: L2.salida,
    aguja: r4.final,
    cierre: [0.25, 0.32, 0.32],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 4 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('ocho-alveolo', herida, AGUJA_CORTA)
}

// ─── 16. Suspensorio (alrededor de un diente) ───────────────────────────────

function suspensorio(): Animacion {
  const g = new Guion()
  // La línea de la herida es el margen del colgajo vestibular; los dientes quedan por detrás.
  const herida: Herida = {
    desde: -13, hasta: 13, apertura: 1.6, tejido: 'encia', relieve: 0.15, fondoHerida: -4,
    dientes: [diente(0, -4.6, 7.4, 7), diente(-10.6, -4.6, 8, 7), diente(10.8, -4.6, 8.2, 7)],
    vista: V(0.25, 1.05, 1).normalize(),
    vistas: { rodear: V(0.35, 1.7, 0.25).normalize(), volver: V(0.35, 1.7, 0.25).normalize() },
  }
  const cx = contexto(g, AGUJA_CORTA, herida)
  const x = 5.1
  const d = 3
  const prof = 1.7
  const P1 = arcoDe(AGUJA_CORTA, V(-x, 0, BORDE + d), V(-x, -prof, BORDE), ABAJO, 0.82)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'primera-papila', extraer: 'primera-papila' },
    cola: { direccion: V(-0.3, 0, 1), largoInicial: 34, largoFinal: 12 },
    marcas: true,
    criticos: { distancia: d },
    destino: V(-x, 10, 3),
    sinPinza: true,
    tiempos: RITMO_CORTO,
  })
  const atras = (s: 1 | -1) => [V(s * x, 0.3, -1.2), V(s * 4.7, 1, -4.6), V(s * 4.3, 1, -8), V(s * 2.6, 1, -8.9), V(0, 1, -9)]
  const ida = [...atras(-1), ...atras(1).reverse().slice(1)]
  const a1 = rodear(cx, r1.final, ida, { paso: 'rodear', dur: 5.5, altura: 7.5 })
  // Se toma la segunda papila de adentro hacia afuera.
  const P2 = arcoDe(AGUJA_CORTA, V(x, -prof, BORDE), V(x, 0, BORDE + d), ABAJO, 0.82)
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'segunda-papila', entrar: 'segunda-papila', extraer: 'segunda-papila' },
    desde: a1,
    destino: V(x, 9, 9),
    sinPinza: true,
    tiempos: RITMO_CORTO,
  })
  const vuelta = [...porEncima(P2.salida, V(x + 0.2, 0, 0)), ...ida.slice().reverse(), V(-x, 0.3, 0.6)]
  const a2 = rodear(cx, r2.final, vuelta, { paso: 'volver', dur: 6, altura: 7.5, cierre: { x: 0, f: 0.7 } })
  anudar(cx, {
    en: V(-x, 0.45, BORDE + 2),
    ejeLados: V(1, 0, 0),
    ladoCorto: -1,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...ida, ...r2.tejido, ...vuelta],
    salida: V(-x, 0.3, 0.6),
    aguja: a2,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 4 },
    ritmoLazadas: 0.7,
  })
  const e = g.clips[g.clips.length - 1].f(1)
  g.empezar('resultado')
  // El diente sostiene todo el colgajo: los bordes quedan apoyados también en la segunda papila.
  g.clip(4, () => e)
  return g.terminar('suspensorio', herida, AGUJA_CORTA)
}

// ─── 17. Lembert ────────────────────────────────────────────────────────────

function lembert(): Animacion {
  const g = new Guion()
  const herida: Herida = { desde: -14, hasta: 14, apertura: 0.5, tejido: 'intestino', relieve: -1.9, fondoHerida: -3.6 }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_INTESTINO, herida)
  const lejos = 5.4
  const cerca = 1.2
  const xs = [-4, 0, 4]
  xs.forEach((x, i) => {
    const primero = i === 0
    const paso = (id: string) => (primero ? id : 'siguientes')
    cx.ritmo = primero ? 1 : 0.55
    const D = arcoDe(AGUJA_INTESTINO, V(x, 0, b + lejos), V(x, 0, b + cerca), ABAJO, 0.82)
    const r1 = pasarAguja(cx, D, {
      pasos: { cargar: paso('cargar'), entrar: paso('primer-lado'), extraer: paso('primer-lado') },
      cola: { direccion: V(-0.3, 0, 1), largoInicial: 34, largoFinal: 11 },
      marcas: primero,
      criticos: primero ? { distancia: lejos, profundidad: 1.2, tolerancia: 5 } : undefined,
      destino: V(x + 2, 11, 2),
      tiempos: RITMO_CORTO,
    })
    const I = arcoDe(AGUJA_INTESTINO, V(x, 0, -(b + cerca)), V(x, 0, -(b + lejos)), ABAJO, 0.82)
    const via = porEncima(D.salida, I.entrada)
    const r2 = pasarAguja(cx, I, {
      pasos: { cargar: paso('segundo-lado'), entrar: paso('segundo-lado'), extraer: paso('segundo-lado') },
      via,
      desde: r1.final,
      marcas: primero,
      tiempos: RITMO_CORTO,
    })
    anudar(cx, {
      en: V(x, 0.45, b + 3.6),
      ladoCorto: 1,
      lazadas: lazadas(3, false).map((l) => ({ ...l, paso: paso(l.paso) })),
      corto: { tipo: 'cabo', entrada: D.entrada },
      tejido: [...r1.tejido, ...via, ...r2.tejido],
      salida: I.salida,
      aguja: r2.final,
      cierre: [0.8, 1, 1],
      cortar: { paso: paso('cortar'), corto: true, largo: true, largoCabo: 3.5 },
      ritmoLazadas: 0.7,
    })
    if (i === 1) g.critico({ tipo: 'separacion', texto: 'Separación entre un punto y el siguiente.', medido: xs[1] - xs[0], objetivo: 4, tolerancia: 1, unidad: 'mm' }, g.t - 1)
    // El punto terminado queda aparte y el siguiente empieza con otro hilo.
    apartarHilo(cx)
  })
  // El corte va por el último punto, así no deja a ninguno en el aire.
  mirar(cx, 'resultado', 4, xs[2])
  return g.terminar('lembert', herida, AGUJA_INTESTINO)
}

// ─── 18. Bolsa de tabaco ────────────────────────────────────────────────────

function bolsaTabaco(): Animacion {
  const g = new Guion()
  const R = 4
  const herida: Herida = { desde: -R, hasta: R, apertura: 2 * R, tejido: 'intestino', forma: 'circular', fondoHerida: -4, vista: V(0.75, 1.5, 0.75).normalize() }
  const cx = contexto(g, AGUJA_INTESTINO, herida)
  const n = 6
  const rr = R + 3
  const en = (ang: number, y = 0) => V(Math.cos(ang) * rr, y, Math.sin(ang) * rr)
  const paso = (2 * Math.PI) / n
  const mordida = 2 * Math.asin(4.3 / 2 / rr)
  // Empieza a la derecha de quien sutura y da la vuelta completa.
  const a0 = Math.PI / 2 + mordida / 2 + 0.15
  let desde: ResultadoPasada['final'] | null = null
  let anterior: Vector3 | null = null
  const tejido: Vector3[] = []
  let primera: Vector3 | null = null
  let r!: ResultadoPasada
  for (let i = 0; i < n; i++) {
    const a = a0 + i * paso
    const P = arcoDe(AGUJA_INTESTINO, en(a), en(a + mordida), ABAJO, 0.82)
    const id = i === 0 ? 'primera-mordida' : i === n - 1 ? 'ultima-mordida' : 'alrededor'
    const radial = V(Math.cos(a), 0, Math.sin(a))
    const via: Vector3[] = anterior ? porEncima(anterior, P.entrada) : []
    cx.ritmo = i === 0 ? 1 : 0.62
    r = pasarAguja(cx, P, {
      pasos: { cargar: i === 0 ? 'cargar' : id, entrar: id, extraer: id },
      cola: i === 0 ? { direccion: V(-0.2, 0, 1), largoInicial: 60, largoFinal: 14 } : undefined,
      via,
      desde,
      preferencia: radial.multiplyScalar(-1),
      sinPinza: true,
      criticos: i === 0 ? { profundidad: 1.2 } : undefined,
      destino: en(a + paso).multiplyScalar(1.1).setY(10),
      tiempos: RITMO_CORTO,
    })
    if (i === 1) g.critico({ tipo: 'distancia', texto: 'Todas las mordidas van a la misma distancia del borde.', medido: P.entrada.length() - R, objetivo: 3, tolerancia: 0.5, unidad: 'mm' }, g.t - 4)
    if (i === 0) primera = P.entrada
    tejido.push(...via, ...r.tejido)
    anterior = P.salida
    desde = r.final
  }
  cx.ritmo = 1
  // Al ajustar la primera lazada la bolsa se cierra: el nudo queda donde terminan los dos cabos.
  anudar(cx, {
    en: V(-0.4, 0.45, rr + 1),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: primera! },
    tejido,
    salida: anterior!,
    aguja: r.final,
    cierre: [0.9, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 5 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 4, 'tenue')
  return g.terminar('bolsa-tabaco', herida, AGUJA_INTESTINO)
}

// ─── Tercer lote ────────────────────────────────────────────────────────────

// Nudo final con asa: el que cierra una sutura continua.
function nudoFinalAsa(): Animacion {
  const g = new Guion()
  const cx = contexto(g, AGUJA_PIEL, HERIDA_CORTA)
  const d = 5
  const z = BORDE + d
  const P1 = deBordeABorde(-4, d)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'preparar', entrar: 'preparar', extraer: 'preparar' },
    cola: { direccion: V(-1, 0, 0.6), largoInicial: 45, largoFinal: 16 },
    cierre: 0.8,
    tiempos: RAPIDO,
  })
  // En la última pasada no se tira del todo: queda un asa del lado de la entrada.
  const P2 = deBordeABorde(2, d)
  const previo = cx.mundo.hilo.slice()
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'dejar-asa', entrar: 'dejar-asa', extraer: 'dejar-asa' },
    via: [V(0, 4, 2), V(-0.5, 7, z + 5), V(1, 2, z + 1.5)],
    desde: r1.final,
    cierre: 0.6,
    marcas: true,
    criticos: { angulo: 90, distancia: d },
    tiempos: RITMO_CORTO,
  })
  anudar(cx, {
    en: V(1, 0.45, BORDE + 2.4),
    ladoCorto: 1,
    lazadas: lazadas(4, true),
    corto: { tipo: 'asa', desde: P1.salida, entrada: P2.entrada },
    previo,
    tejido: r2.tejido,
    salida: P2.salida,
    aguja: r2.final,
    cierre: [0.9, 1, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.8,
  })
  mirar(cx, 'resultado', 3)
  return g.terminar('nudo-final-asa', HERIDA_CORTA, AGUJA_PIEL)
}

/** Allgöwer-Donati: un colchonero vertical que del otro lado solo toma la dermis. */
function allgowerDonati(): Animacion {
  const g = new Guion()
  const herida: Herida = { ...HERIDA_CORTA, vista: V(1, 1.05, 0.6).normalize() }
  const cx = contexto(g, AGUJA_CORTA, herida)
  const lejos = 6
  const cerca = 2
  const hondo = -3.8
  const alto = -1.1
  const P1 = arcoDe(AGUJA_CORTA, V(0, 0, BORDE + lejos), V(0, hondo, BORDE), ABAJO)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'entrada-lejos', extraer: 'entrada-lejos' },
    cola: { direccion: V(-0.25, 0, 1), largoInicial: 36, largoFinal: 12 },
    marcas: true,
    criticos: { distancia: lejos },
    destino: V(3, 11, 4),
  })
  // Enfrente entra profundo y sale en la dermis: la piel de ese lado no se perfora.
  const P2 = arcoDe(AGUJA_CORTA, V(0.2, hondo, -BORDE), V(0.3, alto, -BORDE), V(0, 0, -1))
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'mordida-dermica', entrar: 'mordida-dermica', extraer: 'mordida-dermica' },
    desde: r1.final,
    destino: V(5, 11, -5),
    sinPinza: true,
  })
  const P3 = arcoDe(AGUJA_CORTA, V(0.5, alto, BORDE), V(0.6, 0, BORDE + cerca), ABAJO)
  const r3 = pasarAguja(cx, P3, {
    pasos: { cargar: 'salida-cerca', entrar: 'salida-cerca', extraer: 'salida-cerca' },
    desde: r2.final,
    cierre: 0.5,
    marcas: true,
    destino: V(4, 12, 14),
  })
  g.critico({ tipo: 'distancia', texto: 'La salida queda cerca del borde, del mismo lado y en línea con la entrada.', medido: P3.salida.z - BORDE, objetivo: cerca, tolerancia: 0.5, unidad: 'mm' }, g.t - 2)
  g.critico({ tipo: 'profundidad', texto: 'La mordida dérmica del lado opuesto sale a la misma altura a la que vuelve a entrar el lado de los nudos.', medido: -P2.salida.y, objetivo: -P3.entrada.y, tolerancia: 0.3, unidad: 'mm' }, g.t - 6)
  anudar(cx, {
    en: V(0.3, 0.45, BORDE + 4),
    ladoCorto: 1,
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...r2.tejido, ...r3.tejido],
    salida: P3.salida,
    aguja: r3.final,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 6 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3, 0.2)
  return g.terminar('allgower-donati', herida, AGUJA_CORTA)
}

/** Colchonero horizontal interno: toda el asa y el nudo quedan en la dermis. */
function colchoneroInterno(): Animacion {
  const g = new Guion()
  const apertura = 4
  const b = apertura / 2
  const arriba = V(0.55, 1.35, 0.75).normalize()
  const herida: Herida = { desde: -11, hasta: 11, apertura, fondoHerida: -8, relieve: 0.8, vista: arriba }
  const cx = contexto(g, AGUJA_CORTA, herida)
  const prof = 1.7
  const x = 2.6
  const P1 = arcoDe(AGUJA_CORTA, V(-x, -prof, b), V(x, -prof, b), V(0, 0, 1), 0.82)
  const r1 = pasarAguja(cx, P1, {
    pasos: { cargar: 'cargar', entrar: 'primer-borde', extraer: 'primer-borde' },
    cola: { direccion: V(-1, 0, 0), largoInicial: 28, largoFinal: 14 },
    criticos: { profundidad: prof },
    destino: V(6, 10, -2),
    sinPinza: true,
  })
  const P2 = arcoDe(AGUJA_CORTA, V(x, -prof, -b), V(-x, -prof, -b), V(0, 0, -1), 0.82)
  const r2 = pasarAguja(cx, P2, {
    pasos: { cargar: 'segundo-borde', entrar: 'segundo-borde', extraer: 'segundo-borde' },
    desde: r1.final,
    criticos: { profundidad: prof },
    destino: V(-4, 10, 8),
    sinPinza: true,
  })
  anudar(cx, {
    en: V(-x, -prof - 1, 0),
    ladoCorto: -1,
    ejeLados: V(1, 0, 0),
    alturaCabos: 2.2,
    lazadas: lazadas(3, false),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...r2.tejido],
    salida: P2.salida,
    aguja: r2.final,
    cierre: [0.7, 0.95, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 2.5 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3, 'tenue')
  return g.terminar('colchonero-interno', herida, AGUJA_CORTA)
}

/** Punto interdental simple (asa directa): une las dos papilas y vuelve por debajo del punto de contacto. */
function interdental(): Animacion {
  const g = new Guion()
  const herida: Herida = {
    desde: -14, hasta: 14, apertura: 1.8, tejido: 'encia', relieve: 0.25, fondoHerida: -4,
    dientes: [diente(-6.6, 0, 8, 8.6), diente(6.8, 0, 8.4, 8.8)],
    vista: V(0.12, 1.15, 1).normalize(),
    vistas: { 'papila-lingual': V(0.1, 1.7, 0.5).normalize(), volver: V(0.1, 1.7, 0.5).normalize() },
  }
  const b = herida.apertura / 2
  const cx = contexto(g, AGUJA_CORTA, herida)
  const d = 3
  const prof = 1.7
  const comun = { sinPinza: true, tiempos: RITMO_CORTO }
  const P1 = arcoDe(AGUJA_CORTA, V(0, 0, b + d), V(0, -prof, b), ABAJO, 0.82)
  const r1 = pasarAguja(cx, P1, {
    ...comun,
    pasos: { cargar: 'cargar', entrar: 'papila-vestibular', extraer: 'papila-vestibular' },
    cola: { direccion: V(-0.3, 0, 1), largoInicial: 34, largoFinal: 12 },
    marcas: true,
    criticos: { distancia: d },
    destino: V(0, 12, 2),
  })
  const P2 = arcoDe(AGUJA_CORTA, V(0, -prof, -b), V(0, 0, -(b + d)), ABAJO, 0.82)
  const r2 = pasarAguja(cx, P2, {
    ...comun,
    pasos: { cargar: 'papila-lingual', entrar: 'papila-lingual', extraer: 'papila-lingual' },
    desde: r1.final,
    destino: V(0, 12, -9),
  })
  g.critico({ tipo: 'distancia', texto: 'La papila lingual se toma a la misma distancia del borde que la vestibular.', medido: -P2.salida.z - b, objetivo: d, tolerancia: 0.5, unidad: 'mm' }, g.t - 2)
  const vuelta = [...porEncima(P2.salida, V(0.5, 0, b + 0.6)), V(0.5, 0.25, b + 0.9)]
  const a = rodear(cx, r2.final, vuelta, { paso: 'volver', dur: 3.6, altura: 9, cierre: { x: 0, f: 0.5 } })
  anudar(cx, {
    en: V(0, 0.45, b + 2),
    ladoCorto: 1,
    ejeLados: V(0, 0, 1),
    lazadas: lazadas(3, true),
    corto: { tipo: 'cabo', entrada: P1.entrada },
    tejido: [...r1.tejido, ...r2.tejido, ...vuelta],
    salida: vuelta[vuelta.length - 1],
    aguja: a,
    cierre: [0.85, 1, 1],
    cortar: { paso: 'cortar', corto: true, largo: true, largoCabo: 4 },
    ritmoLazadas: 0.7,
  })
  mirar(cx, 'resultado', 3, 'tenue')
  return g.terminar('interdental', herida, AGUJA_CORTA)
}

/** Todas las animaciones, por id de técnica. */
export const GUIONES: Record<string, () => Animacion> = {
  'nudo-instrumental': () => nudoInstrumental('nudo-instrumental', false),
  'nudo-cirujano': () => nudoInstrumental('nudo-cirujano', true),
  'punto-simple': puntoSimple,
  'continua-simple': () => continua('continua-simple', false),
  'colchonero-vertical': colchoneroVertical,
  'colchonero-horizontal': colchoneroHorizontal,
  'continua-bloqueada': () => continua('continua-bloqueada', true),
  intradermica,
  'nudo-corredizo': nudoCorredizo,
  'nudo-abuela': nudoAbuela,
  'dermico-invertido': dermicoInvertido,
  'colchonero-semienterrado': () => semienterrado('colchonero-semienterrado'),
  'colchonero-continuo': colchoneroContinuo,
  'lejos-cerca-cerca-lejos': lejosCerca,
  'ocho-alveolo': ochoAlveolo,
  suspensorio,
  lembert,
  'bolsa-tabaco': bolsaTabaco,
  'nudo-monofilamento': () => nudoInstrumental('nudo-monofilamento', true, 5),
  'nudo-final-asa': nudoFinalAsa,
  'allgower-donati': allgowerDonati,
  'punto-esquina': () => semienterrado('punto-esquina', 'esquina'),
  'colchonero-interno': colchoneroInterno,
  interdental,
  cushing: () => cushing('cushing'),
  connell: () => connell('connell'),
  halsted,
  'continua-aponeurosis': continuaAponeurosis,
  'kessler-modificado': kessler,
  'punto-cruzado': puntoCruzado,
  'colchonero-capitones': colchoneroCapitones,
  'fijacion-drenaje': fijacionDrenaje,
  'interdental-ocho': interdentalOcho,
  gambee,
  'lembert-continua': lembertContinua,
  'punto-hepatico': puntoHepatico,
  'smead-jones': smeadJones,
  epitendinosa,
  'anastomosis-vascular': anastomosisVascular,
  'nudo-aberdeen': nudoAberdeen,
  'nudo-intracorporeo': nudoIntracorporeo,
  'mano-continuidad': () => enContinuidad(dosManos('mano-continuidad', false, AGUJA_PIEL)),
  'mano-dos-manos': () => dosManos('mano-dos-manos', false, AGUJA_PIEL),
  'mano-una-mano': () => unaMano('mano-una-mano', AGUJA_PIEL),
  'mano-cirujano': () => dosManos('mano-cirujano', true, AGUJA_PIEL),
  'mano-una-izquierda': () => enEspejo(unaMano('mano-una-izquierda', AGUJA_PIEL)),
  'mano-ligadura-pinza': () => dosManos('mano-ligadura-pinza', false, AGUJA_PIEL, 'vaso'),
  'mano-profundidad': () => dosManos('mano-profundidad', false, AGUJA_PIEL, 'profundo'),
}

export { AGUJA_PIEL } from './comunes'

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
