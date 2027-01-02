import { CORREO_CONTACTO } from '../data/legal'
import { MODULOS } from '../data/modulos'

export const TIPOS = [
  { id: 'mejora', texto: 'Pedir una mejora', ejemplo: 'Por ejemplo: que la animación del nudo de cirujano se pueda ver más lento.' },
  { id: 'idea', texto: 'Dar una idea', ejemplo: 'Por ejemplo: agregar un quiz de hilos.' },
  { id: 'error', texto: 'Avisar de un error', ejemplo: 'Cuenta qué viste y qué debería decir. Si es un dato clínico, agrega la fuente si la tienes.' },
] as const

export type Tipo = (typeof TIPOS)[number]['id']

export const TODA_LA_WEB = 'Toda la web'
export const PARTES = [TODA_LA_WEB, ...MODULOS.map((m) => m.titulo), 'Mi progreso']

// Las tildes ocupan seis letras en el enlace y algunos programas de correo cortan los enlaces largos.
export const MAX_MENSAJE = 1000

export interface Comentario {
  tipo: Tipo
  parte: string
  mensaje: string
  nombre: string
  /** Página desde la que se abrió el formulario, como «/hilos/comparar?a=seda». */
  desde: string | null
}

/** La dirección llega en el enlace y cualquiera puede escribirla: solo se acepta una ruta corta de esta web. */
export function paginaValida(desde: string | null): string | null {
  return desde && /^\/(?!\/)\S{1,199}$/.test(desde) ? desde : null
}

export function parteDePagina(desde: string | null): string {
  if (!desde) return TODA_LA_WEB
  const primera = desde.split(/[/?#]/)[1]
  if (primera === 'progreso') return 'Mi progreso'
  return MODULOS.find((m) => m.ruta === primera)?.titulo ?? TODA_LA_WEB
}

export function redactar(c: Comentario): { asunto: string; cuerpo: string } {
  const tipo = TIPOS.find((t) => t.id === c.tipo)!.texto
  const lineas = [c.mensaje.trim(), '', `Tipo: ${tipo}`, `Parte de la web: ${c.parte}`]
  if (c.desde) lineas.push(`Página: ${c.desde}`)
  if (c.nombre.trim()) lineas.push(`Nombre: ${c.nombre.trim()}`)
  return { asunto: `SUTURAVIS: ${tipo.toLowerCase()} (${c.parte})`, cuerpo: lineas.join('\r\n') }
}

export function enlaceCorreo(c: Comentario): string {
  const { asunto, cuerpo } = redactar(c)
  return `mailto:${CORREO_CONTACTO}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`
}

export function enlaceGmail(c: Comentario): string {
  const { asunto, cuerpo } = redactar(c)
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CORREO_CONTACTO)}&su=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`
}
