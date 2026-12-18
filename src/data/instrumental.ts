import type { ModeloInstrumento } from '../content/schema'

/** Qué hace el control de apertura en cada familia de instrumento (null: no se mueve). */
export const MOVIMIENTO: Record<ModeloInstrumento['tipo'], string | null> = {
  anillas: 'Abrir y cerrar',
  pinza: 'Apretar y soltar',
  resorte: 'Apretar y soltar',
  bisturi: 'Montar y retirar la hoja',
  separador: null,
}

/** Apertura con la que se muestra cada familia al abrir la ficha (0 cerrado, 1 abierto). */
export const APERTURA_INICIAL: Record<ModeloInstrumento['tipo'], number> = {
  anillas: 0.45,
  pinza: 1,
  resorte: 1,
  bisturi: 0,
  separador: 0,
}
