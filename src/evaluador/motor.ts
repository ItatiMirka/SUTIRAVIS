import type {
  Capa,
  Escenario,
  EstadoHerida,
  Evaluador,
  FichaHilo,
  FiltroHilo,
  OpcionSutura,
  Regla,
  Tension,
} from '../content/schema'

export interface Entrada {
  region: string
  capa: Capa
  estado: EstadoHerida
  tension: Tension
}

export interface OpcionEvaluada {
  opcion: OpcionSutura
  hilo: FichaHilo
  /** Reglas que la dejan en la lista, pero con una advertencia. */
  advertencias: Regla[]
}

export interface Descartada {
  hilo: FichaHilo
  motivo: string
  /** La regla que la descartó; null si el escenario ya la desaconseja. */
  regla: Regla | null
}

export interface Resultado {
  escenario: Escenario
  /** Primero las opciones sin advertencias; el orden dentro de cada grupo es el del escenario. */
  opciones: OpcionEvaluada[]
  descartadas: Descartada[]
  avisos: Regla[]
  /** Ids de todas las reglas que se aplicaron, en orden. */
  reglas: string[]
  /** Ids de las fuentes de todo lo que se muestra, sin repetir. */
  fuentes: string[]
}

/** ¿La regla se aplica a esta herida? Una condición vacía vale para todo. */
export function seAplica(r: Regla, e: Entrada): boolean {
  const { si } = r
  return (
    (!si.estado || si.estado.includes(e.estado)) &&
    (!si.tension || si.tension.includes(e.tension)) &&
    (!si.capa || si.capa.includes(e.capa)) &&
    (!si.region || si.region.includes(e.region))
  )
}

/** ¿El filtro de una regla alcanza a este hilo? Todas sus condiciones deben cumplirse. */
export function alcanza(f: FiltroHilo, h: FichaHilo): boolean {
  return (
    (f.absorbible === undefined || f.absorbible === h.absorbible) &&
    (!f.estructura || f.estructura.includes(h.estructura)) &&
    (f.mitadFuerzaHastaDias === undefined ||
      (h.mitadFuerzaDias !== null && h.mitadFuerzaDias.max <= f.mitadFuerzaHastaDias)) &&
    (!f.ids || f.ids.includes(h.id))
  )
}

/** Combinaciones de región y plano que el evaluador conoce. */
export function capasDe(ev: Evaluador, region: string): Capa[] {
  return ev.escenarios.filter((s) => s.region === region).map((s) => s.capa)
}

/**
 * Evalúa una herida con reglas fijas, sin puntajes: el escenario propone
 * opciones y las reglas las descartan, las advierten o agregan avisos.
 * Devuelve null si la combinación de región y plano no existe.
 */
export function evaluar(ev: Evaluador, hilos: FichaHilo[], e: Entrada): Resultado | null {
  const escenario = ev.escenarios.find((s) => s.region === e.region && s.capa === e.capa)
  if (!escenario) return null

  const hilo = (id: string) => {
    const h = hilos.find((x) => x.id === id)
    if (!h) throw new Error(`Hilo desconocido en el evaluador: ${id}`)
    return h
  }

  const aplicadas = ev.reglas.filter((r) => seAplica(r, e))
  const usadas = new Set<string>()
  const opciones: OpcionEvaluada[] = []
  const descartadas: Descartada[] = escenario.evitar.map((x) => ({ hilo: hilo(x.hilo), motivo: x.motivo, regla: null }))

  for (const opcion of escenario.opciones) {
    const h = hilo(opcion.hilo)
    const descarta = aplicadas.find((r) => r.efecto === 'descartar' && alcanza(r.filtro!, h))
    if (descarta) {
      usadas.add(descarta.id)
      descartadas.push({ hilo: h, motivo: descarta.texto, regla: descarta })
      continue
    }
    const advertencias = aplicadas.filter((r) => r.efecto === 'advertir' && alcanza(r.filtro!, h))
    advertencias.forEach((r) => usadas.add(r.id))
    opciones.push({ opcion, hilo: h, advertencias })
  }

  // Sin advertencias primero; sort es estable y conserva el orden del escenario.
  opciones.sort((a, b) => Number(a.advertencias.length > 0) - Number(b.advertencias.length > 0))

  const avisos = aplicadas.filter((r) => r.efecto === 'aviso')
  avisos.forEach((r) => usadas.add(r.id))
  const reglas = aplicadas.filter((r) => usadas.has(r.id))

  const fuentes = [
    ...escenario.fuentes,
    ...reglas.flatMap((r) => r.fuentes),
  ].filter((id, i, todas) => todas.indexOf(id) === i)

  return { escenario, opciones, descartadas, avisos, reglas: reglas.map((r) => r.id), fuentes }
}
