import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contarLogrados, resumir, type DatosPractica, type RegistroQuiz } from './registros'

const quiz = (id: string, inicio: string, pares: [string, string][]): RegistroQuiz => ({
  tipo: 'quiz',
  id,
  actividad: 'reconocer-instrumentos',
  inicio,
  total: 10,
  respuestas: pares.map(([pregunta, elegida]) => ({ pregunta, elegida })),
})

const practica: DatosPractica = {
  version: 1,
  tecnica: 'punto-simple',
  inicio: '2026-12-22T10:00:00.000Z',
  duracionS: null,
  modo: 'foto',
  puntaje: null,
  criterios: [{ id: 'separacion-media', nombre: 'Separación media', valor: null, unidad: 'mm', logrado: null }],
  errores: [],
  notas: null,
}

describe('resumir', () => {
  it('cuenta aciertos, ordena por fecha e ignora rondas sin respuestas', () => {
    const r = resumir([
      quiz('b', '2026-12-22T00:00:00.000Z', [['kelly', 'kelly'], ['kelly', 'kocher']]),
      quiz('vacia', '2026-12-23T00:00:00.000Z', []),
      quiz('a', '2026-12-21T00:00:00.000Z', [['allis', 'babcock'], ['kelly', 'kocher']]),
    ])
    expect(r.rondas.map((x) => x.id)).toEqual(['a', 'b'])
    expect(r.respuestas).toEqual({ bien: 1, total: 4 })
    expect(r.porPregunta.get('kelly')).toEqual({ bien: 1, total: 3 })
    expect(r.confusiones[0]).toEqual({ pregunta: 'kelly', elegida: 'kocher', veces: 2 })
    expect(r.confusiones).toHaveLength(2)
  })

  it('lo que no se vio en el video no cuenta como evaluado', () => {
    const c = (logrado: boolean | null) => ({ id: 'x', nombre: 'x', valor: null, unidad: null, logrado })
    expect(contarLogrados([c(true), c(false), c(null)])).toEqual({ logrados: 1, evaluados: 2 })
  })
})

describe('almacén', () => {
  let datos: Map<string, string>
  let almacen: typeof import('./almacen')

  beforeEach(async () => {
    datos = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
    })
    vi.resetModules()
    almacen = await import('./almacen')
  })

  it('guarda una ronda a medida que se responde, sin duplicarla', () => {
    almacen.guardarRegistro(quiz('a', '2026-12-21T00:00:00.000Z', [['kelly', 'kelly']]))
    almacen.guardarRegistro(quiz('a', '2026-12-21T00:00:00.000Z', [['kelly', 'kelly'], ['allis', 'allis']]))
    expect(almacen.leerRegistros()).toHaveLength(1)
    expect(resumir(almacen.leerRegistros()).respuestas.total).toBe(2)
    expect(almacen.leerRegistros()).toBe(almacen.leerRegistros())
  })

  it('conserva lo que escribió otra pestaña', () => {
    almacen.guardarRegistro(quiz('a', '2026-12-21T00:00:00.000Z', []))
    datos.set(almacen.CLAVE, JSON.stringify([quiz('otra', '2026-12-21T00:00:00.000Z', [])]))
    almacen.guardarRegistro(quiz('b', '2026-12-21T00:00:00.000Z', []))
    expect(almacen.leerRegistros().map((r) => r.id)).toEqual(['otra', 'b'])
  })

  it('ignora un registro dañado sin perder los demás', () => {
    datos.set(almacen.CLAVE, JSON.stringify([{ tipo: 'quiz' }, quiz('a', '2026-12-21T00:00:00.000Z', [])]))
    expect(almacen.leerRegistros().map((r) => r.id)).toEqual(['a'])
    datos.set(almacen.CLAVE, '{roto')
    expect(almacen.leerRegistros()).toEqual([])
  })

  it('sigue funcionando en memoria si el navegador no deja guardar', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('sin espacio')
      },
    })
    almacen.guardarRegistro(quiz('a', '2026-12-21T00:00:00.000Z', []))
    almacen.guardarRegistro(quiz('b', '2026-12-21T00:00:00.000Z', []))
    expect(almacen.leerRegistros()).toHaveLength(2)
  })

  it('guarda una práctica con la forma de la fase 5 y rechaza un puntaje', () => {
    almacen.registrarPractica(practica)
    expect(resumir(almacen.leerRegistros()).practicas[0]).toMatchObject(practica)
    expect(() => almacen.registrarPractica({ ...practica, puntaje: 80 } as never)).toThrow()
  })

  it('borra el historial', () => {
    almacen.registrarPractica(practica)
    almacen.borrarHistorial()
    expect(almacen.leerRegistros()).toEqual([])
  })
})
