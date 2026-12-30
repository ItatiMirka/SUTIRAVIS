import { ErrorFoto, motivoDeFallo, revisarFoto } from './archivo'
import type { Imagen } from './detectar'

/** Lado mayor con que se trabaja: alcanza para 0,1 mm y no agota la memoria del celular. */
const LADO_MAX = 3000

/** Abre la foto en el dispositivo, ya girada según indica la cámara. Si no se puede, lanza ErrorFoto con el aviso. */
export async function abrirFoto(archivo: Blob): Promise<Imagen> {
  const motivo = await revisarFoto(archivo)
  if (motivo) throw new ErrorFoto(motivo)
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  } catch {
    throw new ErrorFoto(await motivoDeFallo(archivo))
  }
  try {
    const k = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height))
    const lienzo = document.createElement('canvas')
    lienzo.width = Math.round(bmp.width * k)
    lienzo.height = Math.round(bmp.height * k)
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Sin lienzo')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bmp, 0, 0, lienzo.width, lienzo.height)
    return ctx.getImageData(0, 0, lienzo.width, lienzo.height)
  } finally {
    bmp.close()
  }
}

const CLAVE_ESCALA = 'suturavis:linea-control-mm'

/** Lo que midió con regla la línea de 100 mm de la hoja impresa; null si no se anotó. */
export function leerLineaControl(): number | null {
  try {
    const v = Number(localStorage.getItem(CLAVE_ESCALA))
    return esLineaPosible(v) ? v : null
  } catch {
    return null
  }
}

export function guardarLineaControl(mm: number) {
  try {
    localStorage.setItem(CLAVE_ESCALA, String(mm))
  } catch {
    // Sin almacenamiento vale solo para esta visita.
  }
}

/** Fuera de este rango es un error de lectura o la hoja se imprimió en otro tamaño. */
export function esLineaPosible(mm: number): boolean {
  return mm >= 85 && mm <= 110
}
