import { describe, expect, it } from 'vitest'
import { agujas, envases, evaluador, fuentes, fuentesDe, hilos, instrumentos, rubrica, tecnicas } from '.'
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
    const listas = [
      ...agujas.map((a) => a.fuentes),
      ...hilos.map((h) => h.fuentes),
      ...evaluador.escenarios.map((s) => s.fuentes),
      ...evaluador.reglas.map((r) => r.fuentes),
      ...instrumentos.map((i) => i.fuentes),
      ...tecnicas.map((t) => t.fuentes),
      ...rubrica.criterios.map((c) => c.fuentes),
    ]
    const citadas = new Set(listas.flat())
    for (const l of listas) expect(() => fuentesDe(l)).not.toThrow()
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

  it('hay unos 12 hilos, con id único, absorbibles y no absorbibles, mono y multifilamento', () => {
    expect(hilos.length).toBeGreaterThanOrEqual(12)
    expect(new Set(hilos.map((h) => h.id)).size).toBe(hilos.length)
    expect(hilos.some((h) => h.absorbible)).toBe(true)
    expect(hilos.some((h) => !h.absorbible)).toBe(true)
    expect(new Set(hilos.map((h) => h.estructura)).size).toBe(3)
  })

  it('en los absorbibles los tiempos van en orden: mitad de fuerza, sin fuerza, absorción', () => {
    for (const h of hilos.filter((x) => x.absorbible)) {
      expect(h.mitadFuerzaDias!.min, h.id).toBeLessThanOrEqual(h.sinFuerzaDias!.min)
      expect(h.sinFuerzaDias!.max, h.id).toBeLessThanOrEqual(h.absorcionDias!.max)
    }
  })
})
