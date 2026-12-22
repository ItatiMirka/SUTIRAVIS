import type { Medidas } from './medidas'

/** Cuántas suturas de prueba pide el plan y cuánta diferencia se acepta con la regla. */
export const PRUEBAS_NECESARIAS = 20
export const TOLERANCIA_MM = 1
const CLAVE = 'suturavis:validacion-foto'

export interface Comparacion {
  /** «separacion» entre dos puntadas o distancia al «borde». */
  tipo: 'separacion' | 'borde'
  /** Por ejemplo «1-2» o «3 arriba». */
  donde: string
  app: number
  regla: number
}

export interface Prueba {
  id: string
  fecha: string
  tecnica: string
  comparaciones: Comparacion[]
}

/** Todo lo que se puede medir con regla en una sutura, en el orden en que se pide. */
export function medidasPorComparar(m: Medidas): Omit<Comparacion, 'regla'>[] {
  return [
    ...m.separaciones.map((v, i) => ({ tipo: 'separacion' as const, donde: `${i + 1}-${i + 2}`, app: v })),
    ...m.puntadas.flatMap((p, i) => [
      { tipo: 'borde' as const, donde: `${i + 1} arriba`, app: p.bordeA },
      { tipo: 'borde' as const, donde: `${i + 1} abajo`, app: p.bordeB },
    ]),
  ]
}

/** Lee un número escrito con coma o punto. Devuelve null si no es una medida posible. */
export function leerMm(texto: string): number | null {
  const v = Number(texto.trim().replace(',', '.'))
  return texto.trim() !== '' && Number.isFinite(v) && v >= 0 && v < 200 ? v : null
}

/** Una sutura coincide si ninguna medida se aparta de la regla más que la tolerancia. */
export function coincide(p: Prueba): boolean {
  return p.comparaciones.every((c) => Math.abs(c.app - c.regla) <= TOLERANCIA_MM + 1e-9)
}

export interface ResumenValidacion {
  n: number
  /** Promedio de foto menos regla: si no es cercano a 0, la foto mide de más o de menos siempre. */
  sesgo: number
  /** Promedio de la diferencia, sin signo. */
  error: number
  peor: number
}

export function resumirValidacion(pruebas: Prueba[], tipo: Comparacion['tipo']): ResumenValidacion | null {
  const d = pruebas.flatMap((p) => p.comparaciones.filter((c) => c.tipo === tipo).map((c) => c.app - c.regla))
  if (d.length === 0) return null
  return {
    n: d.length,
    sesgo: d.reduce((s, x) => s + x, 0) / d.length,
    error: d.reduce((s, x) => s + Math.abs(x), 0) / d.length,
    peor: Math.max(...d.map(Math.abs)),
  }
}

/** Tabla para abrir en una planilla: punto y coma y coma decimal, como la espera Excel en español. */
export function aCSV(pruebas: Prueba[]): string {
  const n = (v: number) => v.toFixed(2).replace('.', ',')
  const filas = pruebas.flatMap((p, i) =>
    p.comparaciones.map((c) => [i + 1, p.fecha, p.tecnica, c.tipo, c.donde, n(c.app), n(c.regla), n(c.app - c.regla)].join(';')),
  )
  return ['sutura;fecha;tecnica;medida;donde;foto_mm;regla_mm;diferencia_mm', ...filas].join('\r\n')
}

export function leerPruebas(): Prueba[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
    return Array.isArray(v) ? (v as Prueba[]) : []
  } catch {
    return []
  }
}

/** Devuelve false si el navegador no deja guardar. */
export function guardarPruebas(pruebas: Prueba[]): boolean {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(pruebas))
    return true
  } catch {
    return false
  }
}
