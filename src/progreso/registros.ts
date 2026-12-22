import { z } from 'zod'

/** Lo que la web recuerda de cada estudiante, en su propio dispositivo: quizzes y prácticas. */

export const Respuesta = z.object({
  /** Id de lo que se mostró (p. ej. el instrumento). */
  pregunta: z.string().min(1),
  /** Id de lo que eligió el estudiante. */
  elegida: z.string().min(1),
})
export type Respuesta = z.infer<typeof Respuesta>

/** Un aspecto de una práctica: de la rúbrica (logrado o no) o medido en una foto (valor y unidad). */
export const Criterio = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  /** null: no se pudo medir, o el criterio no se mide. */
  valor: z.number().nullable(),
  unidad: z.enum(['mm', '°']).nullable(),
  /** null: no se ve en el video o no se evalúa; no cuenta en el total. */
  logrado: z.boolean().nullable(),
})
export type Criterio = z.infer<typeof Criterio>

/** Resumen de una práctica con cámara. Nunca incluye el video, la foto ni la posición de las manos. */
export const DatosPractica = z.object({
  version: z.literal(1),
  /** Id de tecnicas.json. */
  tecnica: z.string().min(1),
  inicio: z.iso.datetime(),
  /** null cuando se analiza una foto. */
  duracionS: z.number().min(0).nullable(),
  modo: z.enum(['grabacion', 'foto']),
  /** Siempre null hasta validar las mediciones: no se muestra ningún puntaje. */
  puntaje: z.null(),
  criterios: z.array(Criterio),
  errores: z.array(z.string().min(1)),
  notas: z.string().nullable(),
})
export type DatosPractica = z.infer<typeof DatosPractica>

export const Registro = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('quiz'),
    id: z.string().min(1),
    actividad: z.enum(['reconocer-instrumentos']),
    inicio: z.iso.datetime(),
    /** Cuántas preguntas tiene la ronda completa; puede quedar a medias. */
    total: z.number().int().positive(),
    respuestas: z.array(Respuesta),
  }),
  DatosPractica.extend({ tipo: z.literal('practica'), id: z.string().min(1) }),
])
export type Registro = z.infer<typeof Registro>
export type RegistroQuiz = Extract<Registro, { tipo: 'quiz' }>
export type RegistroPractica = Extract<Registro, { tipo: 'practica' }>

export const esAcierto = (r: Respuesta) => r.pregunta === r.elegida
export const contarAciertos = (r: RegistroQuiz) => r.respuestas.filter(esAcierto).length
export const porcentaje = (bien: number, total: number) => (total === 0 ? 0 : Math.round((bien / total) * 100))

/** «Logrados de evaluados»: lo que no se vio en el video no cuenta. */
export function contarLogrados(criterios: Criterio[]) {
  const evaluados = criterios.filter((c) => c.logrado !== null)
  return { logrados: evaluados.filter((c) => c.logrado).length, evaluados: evaluados.length }
}

export interface Conteo {
  bien: number
  total: number
}

export interface Resumen {
  /** Rondas con al menos una respuesta, de la más antigua a la más reciente. */
  rondas: RegistroQuiz[]
  practicas: RegistroPractica[]
  respuestas: Conteo
  /** Aciertos por cada cosa preguntada. */
  porPregunta: Map<string, Conteo>
  /** Confusiones, de la más a la menos frecuente. */
  confusiones: (Respuesta & { veces: number })[]
}

/** Las cuentas del panel, a partir de los registros en cualquier orden. */
export function resumir(registros: Registro[]): Resumen {
  const enOrden = [...registros].sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio))
  const rondas = enOrden.filter((r) => r.tipo === 'quiz').filter((r) => r.respuestas.length > 0)
  const respuestas: Conteo = { bien: 0, total: 0 }
  const porPregunta: Resumen['porPregunta'] = new Map()
  const confusiones = new Map<string, Respuesta & { veces: number }>()

  for (const r of rondas.flatMap((x) => x.respuestas)) {
    const conteo = porPregunta.get(r.pregunta) ?? { bien: 0, total: 0 }
    porPregunta.set(r.pregunta, conteo)
    for (const c of [respuestas, conteo]) {
      c.total++
      if (esAcierto(r)) c.bien++
    }
    if (!esAcierto(r)) {
      const clave = `${r.pregunta} ${r.elegida}`
      confusiones.set(clave, { ...r, veces: (confusiones.get(clave)?.veces ?? 0) + 1 })
    }
  }
  return {
    rondas,
    practicas: enOrden.filter((r) => r.tipo === 'practica'),
    respuestas,
    porPregunta,
    confusiones: [...confusiones.values()].sort((a, b) => b.veces - a.veces),
  }
}
