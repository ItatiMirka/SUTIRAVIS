/** Bastante más que una foto de celular (3 a 25 MB). */
export const MAX_MB = 50
/** Los celulares llegan a 108. Abierta, cada millón de píxeles ocupa 4 MB de memoria. */
export const MAX_MEGAPIXELES = 120
/** El tamaño de un JPEG va después de los datos de la cámara y su miniatura. */
const CABECERA = 1024 * 1024

export type MotivoFoto = 'danada' | 'no-es-foto' | 'heic' | 'pesada' | 'gigante'

const TEXTO: Record<MotivoFoto, string> = {
  danada: 'No pudimos abrir esta foto: el archivo está dañado o incompleto. Prueba con otra.',
  'no-es-foto': 'No pudimos abrir este archivo: no parece una foto o está dañado. Prueba con otra foto, en JPG o PNG.',
  heic: 'No pudimos abrir esta foto. Está en formato HEIC, el de los iPhone, y este navegador no lo abre. Guárdala como JPG o toma una captura de pantalla de la foto y prueba con esa.',
  pesada: `Esta foto es demasiado pesada: el máximo es ${MAX_MB} MB. Prueba con otra o con una captura de pantalla de la foto.`,
  gigante: `Esta foto es demasiado grande para abrirla sin trabar tu dispositivo: el máximo es ${MAX_MEGAPIXELES} megapíxeles. Prueba con otra o con una captura de pantalla de la foto.`,
}

/** La foto no se pudo abrir; el mensaje ya está escrito para mostrarlo. */
export class ErrorFoto extends Error {
  constructor(motivo: MotivoFoto) {
    super(TEXTO[motivo])
    this.name = 'ErrorFoto'
  }
}

const dice = (b: Uint8Array, i: number, texto: string) => [...texto].every((c, k) => b[i + k] === c.charCodeAt(0))
const esJpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
const esPng = (b: Uint8Array) => b[0] === 0x89 && dice(b, 1, 'PNG\r\n')
const esWebp = (b: Uint8Array) => dice(b, 0, 'RIFF') && dice(b, 8, 'WEBP')
const esHeic = (b: Uint8Array) => dice(b, 4, 'ftyp') && ['heic', 'heix', 'heim', 'heis', 'hevc', 'mif1', 'msf1'].some((m) => dice(b, 8, m))
const esOtraImagen = (b: Uint8Array) => dice(b, 0, 'GIF8') || dice(b, 0, 'BM') || (dice(b, 4, 'ftyp') && dice(b, 8, 'avif'))

/** Tamaño en píxeles que declara el archivo, sin abrir la imagen; null si no se encuentra. */
export function dimensiones(b: Uint8Array): { ancho: number; alto: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (esPng(b) && b.length >= 24) return { ancho: v.getUint32(16), alto: v.getUint32(20) }
  if (esWebp(b) && b.length >= 30) {
    if (dice(b, 12, 'VP8 ')) return { ancho: v.getUint16(26, true) & 0x3fff, alto: v.getUint16(28, true) & 0x3fff }
    if (dice(b, 12, 'VP8L')) {
      const n = v.getUint32(21, true)
      return { ancho: (n & 0x3fff) + 1, alto: ((n >>> 14) & 0x3fff) + 1 }
    }
    if (dice(b, 12, 'VP8X')) return { ancho: (v.getUint32(24, true) & 0xffffff) + 1, alto: (v.getUint32(26, true) >>> 8) + 1 }
  }
  if (esJpeg(b)) {
    let i = 2
    while (i + 9 <= b.length && b[i] === 0xff) {
      const marca = b[i + 1]
      if (marca === 0xff) { i++; continue } // relleno
      // C0 a CF describen la imagen, menos C4, C8 y CC, que son tablas.
      if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) return { ancho: v.getUint16(i + 7), alto: v.getUint16(i + 5) }
      i += 2 + v.getUint16(i + 2)
    }
  }
  return null
}

/** null si el archivo ya no se puede leer: se borró o está en la nube sin conexión. */
async function inicio(archivo: Blob, n: number): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await archivo.slice(0, n).arrayBuffer())
  } catch {
    return null
  }
}

/** Lo que conviene rechazar antes de abrir, porque puede agotar la memoria. null si se puede intentar. */
export async function revisarFoto(archivo: Blob): Promise<MotivoFoto | null> {
  if (archivo.size > MAX_MB * 1024 * 1024) return 'pesada'
  const b = await inicio(archivo, CABECERA)
  const d = b && dimensiones(b)
  return d && d.ancho * d.alto > MAX_MEGAPIXELES * 1e6 ? 'gigante' : null
}

/** Por qué el navegador no pudo abrirla. Se mira el contenido, porque el nombre y el tipo pueden mentir. */
export async function motivoDeFallo(archivo: Blob): Promise<MotivoFoto> {
  const b = await inicio(archivo, 32)
  if (!b || b.length === 0) return 'danada'
  if (esHeic(b)) return 'heic'
  return esJpeg(b) || esPng(b) || esWebp(b) || esOtraImagen(b) ? 'danada' : 'no-es-foto'
}
