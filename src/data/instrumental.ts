import type { FichaInstrumento, ModeloInstrumento } from '../content/schema'

/** Qué hace el control de apertura en cada familia de instrumento (null: no se mueve). */
export const MOVIMIENTO: Record<ModeloInstrumento['tipo'], string | null> = {
  anillas: 'Abrir y cerrar',
  pinza: 'Apretar y soltar',
  resorte: 'Apretar y soltar',
  bisturi: 'Montar y retirar la hoja',
  separador: null,
  mango: null,
  forceps: 'Abrir y cerrar',
  jeringa: 'Empujar el émbolo',
  canula: null,
  bloque: null,
}

/** Apertura con la que se muestra cada familia al abrir la ficha (0 cerrado, 1 abierto). */
export const APERTURA_INICIAL: Record<ModeloInstrumento['tipo'], number> = {
  anillas: 0.45,
  pinza: 1,
  resorte: 1,
  bisturi: 0,
  separador: 0,
  mango: 0,
  forceps: 0.5,
  jeringa: 0,
  canula: 0,
  bloque: 0,
}

/** Partes que conviene ver de cerca, de la más a la menos característica. */
const PARTES_DE_CERCA = ['punta-trabajo', 'espejo', 'cuchara', 'cabeza', 'bola', 'filos', 'extremo-punta', 'oliva', 'hoja', 'puntas', 'punta']

/** Ancla de la punta de trabajo de un instrumento, para acercar la cámara; null si no tiene. */
export function anclaDeCerca(ficha: FichaInstrumento): string | null {
  return PARTES_DE_CERCA.find((id) => ficha.partes.some((p) => p.ancla === id)) ?? null
}
