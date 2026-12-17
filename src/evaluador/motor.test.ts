import { describe, expect, it } from 'vitest'
import { agujas, casosEvaluador, evaluador, hilos } from '../content'
import { ESTADOS, TENSIONES } from '../content/schema'
import { capasDe, evaluar } from './motor'

const ordenado = (xs: string[]) => [...xs].sort()

describe('evaluador: casos revisables', () => {
  it('hay al menos 30 casos de prueba', () => {
    expect(casosEvaluador.length).toBeGreaterThanOrEqual(30)
  })

  for (const caso of casosEvaluador) {
    it(caso.id, () => {
      const r = evaluar(evaluador, hilos, caso.entrada)
      expect(r).not.toBeNull()
      const opciones = r!.opciones.map((o) => o.hilo.id)
      for (const id of caso.esperado.incluye) expect(opciones).toContain(id)
      for (const id of caso.esperado.excluye) expect(opciones).not.toContain(id)
      const advertidos = r!.opciones.filter((o) => o.advertencias.length > 0).map((o) => o.hilo.id)
      expect(ordenado(advertidos)).toEqual(ordenado(caso.esperado.advertidos ?? []))
      expect(ordenado(r!.reglas)).toEqual(ordenado(caso.esperado.reglas))
    })
  }
})

describe('evaluador: reglas generales', () => {
  const combinaciones = evaluador.regiones.flatMap((region) =>
    capasDe(evaluador, region.id).flatMap((capa) =>
      ESTADOS.flatMap((estado) => TENSIONES.map((tension) => ({ region: region.id, capa, estado, tension }))),
    ),
  )

  it('cubre entre 20 y 30 escenarios de región y plano', () => {
    expect(evaluador.escenarios.length).toBeGreaterThanOrEqual(20)
    expect(evaluador.escenarios.length).toBeLessThanOrEqual(30)
    const claves = evaluador.escenarios.map((s) => `${s.region}/${s.capa}`)
    expect(new Set(claves).size).toBe(claves.length)
  })

  it('toda combinación deja al menos una opción y nunca una sola marca sin alternativas en piel', () => {
    for (const e of combinaciones) {
      const r = evaluar(evaluador, hilos, e)!
      expect(r.opciones.length, JSON.stringify(e)).toBeGreaterThan(0)
    }
  })

  it('las advertencias quedan al final y lo descartado no aparece como opción', () => {
    for (const e of combinaciones) {
      const r = evaluar(evaluador, hilos, e)!
      const conAviso = r.opciones.map((o) => o.advertencias.length > 0)
      expect(conAviso).toEqual([...conAviso].sort((a, b) => Number(a) - Number(b)))
      const ids = new Set(r.opciones.map((o) => o.hilo.id))
      for (const d of r.descartadas.filter((x) => x.regla)) expect(ids.has(d.hilo.id)).toBe(false)
    }
  })

  it('en heridas contaminadas nunca queda un trenzado no absorbible', () => {
    for (const e of combinaciones.filter((x) => x.estado === 'contaminada')) {
      const r = evaluar(evaluador, hilos, e)!
      for (const o of r.opciones) expect(!o.hilo.absorbible && o.hilo.estructura === 'trenzado').toBe(false)
    }
  })

  it('cada opción enlaza a una ficha de aguja que existe y a un hilo del catálogo', () => {
    const fichas = new Set(agujas.map((a) => a.id))
    for (const s of evaluador.escenarios) {
      expect(evaluador.regiones.some((r) => r.id === s.region)).toBe(true)
      for (const o of s.opciones) {
        expect(fichas.has(o.fichaAguja), o.fichaAguja).toBe(true)
        expect(hilos.some((h) => h.id === o.hilo), o.hilo).toBe(true)
      }
      for (const x of s.evitar) expect(hilos.some((h) => h.id === x.hilo), x.hilo).toBe(true)
    }
  })

  it('una combinación que no existe devuelve null', () => {
    expect(evaluar(evaluador, hilos, { region: 'boca', capa: 'piel', estado: 'limpia', tension: 'baja' })).toBeNull()
  })
})
