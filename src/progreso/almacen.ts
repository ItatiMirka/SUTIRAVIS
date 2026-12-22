import { useMemo, useSyncExternalStore } from 'react'
import { DatosPractica, Registro, resumir } from './registros'

/** Los registros viven en este dispositivo (localStorage) y se comparten entre pestañas. */

export const CLAVE = 'suturavis:progreso'
const VACIO: Registro[] = []

let texto: string | null = null
let lista: Registro[] = VACIO
/** Hay cambios que no cupieron o no se pudieron guardar: manda la copia en memoria. */
let soloMemoria = false
const oyentes = new Set<() => void>()

/** Un registro dañado o de una versión desconocida se ignora, sin perder los demás. */
function interpretar(t: string | null): Registro[] {
  if (!t) return VACIO
  try {
    const datos: unknown = JSON.parse(t)
    if (!Array.isArray(datos)) return VACIO
    return datos.flatMap((x) => {
      const r = Registro.safeParse(x)
      return r.success ? [r.data] : []
    })
  } catch {
    return VACIO
  }
}

/** Devuelve la misma lista mientras nada cambie, como pide useSyncExternalStore. */
export function leerRegistros(): Registro[] {
  if (soloMemoria) return lista
  let actual: string | null
  try {
    actual = localStorage.getItem(CLAVE)
  } catch {
    return lista // almacenamiento bloqueado
  }
  if (actual !== texto) {
    texto = actual
    lista = interpretar(actual)
  }
  return lista
}

function escribir(nueva: Registro[]) {
  lista = nueva
  try {
    const t = JSON.stringify(nueva)
    localStorage.setItem(CLAVE, t)
    texto = t
    soloMemoria = false
  } catch {
    // Navegación privada, sin espacio o vista previa incrustada: dura lo que la página abierta.
    soloMemoria = true
  }
  oyentes.forEach((f) => f())
}

/** Agrega un registro, o reemplaza el que tenga el mismo id. */
export function guardarRegistro(r: Registro) {
  const valido = Registro.parse(r)
  const antes = leerRegistros()
  escribir(antes.some((x) => x.id === valido.id) ? antes.map((x) => (x.id === valido.id ? valido : x)) : [...antes, valido])
}

/** Guarda el resumen de una práctica con cámara al terminarla. Con el mismo id, la corrección reemplaza a la anterior. */
export function registrarPractica(datos: DatosPractica, id = nuevoId()) {
  guardarRegistro({ ...DatosPractica.parse(datos), tipo: 'practica', id })
}

export const borrarHistorial = () => escribir([])

/** crypto.randomUUID no existe en páginas sin https, como al probar desde el celular en la red local. */
export const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export function suscribir(f: () => void) {
  const otraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE || e.key === null) f()
  }
  oyentes.add(f)
  window.addEventListener('storage', otraPestana)
  return () => {
    oyentes.delete(f)
    window.removeEventListener('storage', otraPestana)
  }
}

export function useProgreso() {
  const registros = useSyncExternalStore(suscribir, leerRegistros)
  return useMemo(() => resumir(registros), [registros])
}
