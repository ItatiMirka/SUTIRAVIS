import type { CriterioRubrica } from '../content/schema'
import type { Medidas } from '../medicion/medidas'

/** Un criterio evaluado, ya listo para mostrar en un historial. */
export interface CriterioPractica {
  id: string
  nombre: string
  /** Medida; null si el criterio no se mide o si no se pudo medir. */
  valor: number | null
  unidad: 'mm' | '°' | null
  /** null: no se ve en el video, o es una medida sin juicio. */
  logrado: boolean | null
}

/**
 * Resumen de una práctica. Es lo único que puede salir de estas páginas: nunca
 * lleva video, foto ni puntos de la mano.
 */
export interface Practica {
  version: 1
  /** Id de tecnicas.json. */
  tecnica: string
  /** Fecha ISO. */
  inicio: string
  duracionS: number | null
  modo: 'grabacion' | 'foto'
  /** Sin puntaje hasta validar las mediciones contra la regla. */
  puntaje: null
  criterios: CriterioPractica[]
  errores: string[]
  notas: string | null
}

export type Respuesta = 'si' | 'no' | 'no-se-ve'

/** Criterios de la rúbrica que valen para una técnica, en el orden en que ocurren sus pasos. */
export function criteriosDe(criterios: CriterioRubrica[], tecnica: string, ordenPasos: string[]): CriterioRubrica[] {
  const orden = (c: CriterioRubrica) => ordenPasos.indexOf(c.pasos[tecnica])
  return criterios.filter((c) => tecnica in c.pasos).sort((a, b) => orden(a) - orden(b))
}

/** Cuenta solo lo que se pudo ver: «no se ve» no suma ni resta. */
export function contar(respuestas: (Respuesta | undefined)[]): { logrados: number; evaluados: number } {
  return {
    logrados: respuestas.filter((r) => r === 'si').length,
    evaluados: respuestas.filter((r) => r === 'si' || r === 'no').length,
  }
}

export function practicaDeVideo(d: {
  tecnica: string
  inicio: Date
  duracionS: number | null
  criterios: CriterioRubrica[]
  respuestas: Record<string, Respuesta | undefined>
  notas: string
}): Practica {
  const logrado = (r: Respuesta | undefined) => (r === 'si' ? true : r === 'no' ? false : null)
  return {
    version: 1,
    tecnica: d.tecnica,
    inicio: d.inicio.toISOString(),
    duracionS: d.duracionS === null ? null : Math.round(d.duracionS),
    modo: 'grabacion',
    puntaje: null,
    criterios: d.criterios.map((c) => ({ id: c.id, nombre: c.nombre, valor: null, unidad: null, logrado: logrado(d.respuestas[c.id]) })),
    errores: d.criterios.filter((c) => d.respuestas[c.id] === 'no').map((c) => c.id),
    notas: d.notas.trim() || null,
  }
}

const decimo = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v * 10) / 10)

export function practicaDeFoto(tecnica: string, inicio: Date, m: Medidas): Practica {
  const criterio = (id: string, nombre: string, valor: number | null | undefined, unidad: 'mm' | '°'): CriterioPractica => ({
    id,
    nombre,
    valor: decimo(valor),
    unidad,
    logrado: null,
  })
  return {
    version: 1,
    tecnica,
    inicio: inicio.toISOString(),
    duracionS: null,
    modo: 'foto',
    puntaje: null,
    criterios: [
      criterio('separacion-media', 'Separación media entre puntos', m.separacion?.media, 'mm'),
      criterio('separacion-variacion', 'Diferencia entre la mayor y la menor separación', m.separacion && m.separacion.max - m.separacion.min, 'mm'),
      criterio('borde-medio', 'Distancia media al borde', m.borde?.media, 'mm'),
      criterio('borde-asimetria', 'Diferencia media entre los dos bordes', m.asimetriaMedia, 'mm'),
      criterio('inclinacion-media', 'Inclinación media respecto de la perpendicular', m.inclinacionMedia, '°'),
    ],
    errores: [],
    notas: null,
  }
}
