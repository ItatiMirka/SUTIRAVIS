import { describe, expect, it } from 'vitest'
import { agujas, envases, fuentes, fuentesDe } from '.'
import { CATEGORIAS, FichaAguja, FORMAS, PUNTAS, UNIONES } from './schema'

describe('contenido', () => {
  it('todas las fichas cumplen el esquema y tienen id único', () => {
    expect(agujas.length).toBeGreaterThan(0)
    const ids = agujas.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('una ficha "revisado" sin firma ni fecha se rechaza', () => {
    const r = FichaAguja.safeParse({
      ...agujas[0],
      revision: { estado: 'revisado', revisadoPor: null, fecha: null },
    })
    expect(r.success).toBe(false)
  })

  it('hay una ficha por cada forma, punta y unión que dibuja el generador', () => {
    const formas = new Set(agujas.filter((a) => a.categoria === 'forma').map((a) => a.parametros.forma))
    const puntas = new Set(agujas.filter((a) => a.categoria === 'punta').map((a) => a.parametros.punta))
    const uniones = new Set(agujas.filter((a) => a.categoria === 'union').map((a) => a.parametros.union))
    expect([...formas].sort()).toEqual([...FORMAS].sort())
    expect([...puntas].sort()).toEqual([...PUNTAS].sort())
    expect([...uniones].sort()).toEqual([...UNIONES].sort())
    for (const c of CATEGORIAS) expect(agujas.some((a) => a.categoria === c)).toBe(true)
  })

  it('cada fuente citada existe y cada fuente se cita al menos una vez', () => {
    const citadas = new Set(agujas.flatMap((a) => a.fuentes))
    for (const a of agujas) expect(() => fuentesDe(a.fuentes)).not.toThrow()
    const sinUso = fuentes.filter((f) => !citadas.has(f.id) && f.id !== 'iso-15223-1')
    expect(sinUso.map((f) => f.id)).toEqual([])
  })

  it('los envases tienen imagen con licencia libre y autoría', () => {
    const libres = /^(CC0|CC BY|CC BY-SA|Dominio público)/
    for (const e of envases) {
      expect(e.imagen.licencia).toMatch(libres)
      expect(e.imagen.autoria.length).toBeGreaterThan(0)
      expect(new Set(e.marcas.map((m) => `${m.x},${m.y}`)).size).toBe(e.marcas.length)
    }
    expect(new Set(envases.map((e) => e.id)).size).toBe(envases.length)
  })
})
